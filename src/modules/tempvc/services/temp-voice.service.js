const fs = require("node:fs");
const path = require("node:path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  OverwriteType,
  PermissionFlagsBits,
} = require("discord.js");
const { DomainRuleError, NotFoundError, PermissionError } = require("../../../app/errors/errors");
const { TempVoiceRepository } = require("../../../database/repositories/temp-voice.repository");
const { KeyedLock } = require("../utils/keyed-lock");
const { translate } = require("../utils/locale");
const { BOT_EMOJIS, legacyT, masterPanel, roomPanel } = require("../utils/panel");
const { roomOverwrites, textOverwrites } = require("../utils/room-permissions");

const INVITE_COOLDOWN_MS = 60 * 1000;
const RENAME_COOLDOWN_MS = 5 * 60 * 1000;
const DM_BLOCK_INVITER_PREFIX = "btn_dm_block_inviter_";
const DM_BLOCK_INVITES = "btn_dm_block_invites";

class TempVoiceService {
  constructor(app) {
    this.app = app;
    this.repository = new TempVoiceRepository(app.prisma);
    this.configs = new Map();
    this.rooms = new Map();
    this.globalConfigCache = null;
    this.creationLocks = new KeyedLock();
    this.deletionLocks = new KeyedLock();
    this.inviteCooldowns = new Map();
    this.cleanupTimer = null;
    this.panelRefreshTimers = new Map();
  }

  async start() {
    for (const config of await this.repository.configs()) this.configs.set(config.guildId, config);
    for (const room of await this.repository.rooms()) this.rooms.set(room.channelId, room);
    this.globalConfigCache = await this.repository.globalConfig();
    const interval = this.app.env.TEMPVC_CLEANUP_INTERVAL_SECONDS * 1000;
    this.cleanupTimer = setInterval(() => {
      this.cleanup().catch((error) =>
        this.app.logger.error({ error }, "Temp VC periodic cleanup failed"),
      );
    }, interval);
    this.cleanupTimer.unref?.();
  }

  stop() {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
    this.cleanupTimer = null;
    for (const timer of this.panelRefreshTimers.values()) clearTimeout(timer);
    this.panelRefreshTimers.clear();
  }

  async config(guildId) {
    if (this.configs.has(guildId)) return this.configs.get(guildId);
    const config = await this.repository.config(guildId);
    if (config) this.configs.set(guildId, config);
    return config;
  }

  async guildLocale(guildId) {
    if (!guildId) return this.app.config.defaultLocale;
    const settings = await this.app.services.guildSettings.find(guildId);
    return settings?.locale ?? this.app.config.defaultLocale;
  }

  async globalConfig() {
    if (this.globalConfigCache) return this.globalConfigCache;
    this.globalConfigCache = await this.repository.globalConfig();
    return this.globalConfigCache;
  }

  async globalPanel() {
    const config = await this.globalConfig();
    return config?.panel && typeof config.panel === "object" ? config.panel : {};
  }

  async saveGlobalPanel(fields, updatedBy) {
    const current = await this.globalPanel();
    this.globalConfigCache = await this.repository.updateGlobalPanel(
      { ...current, ...fields },
      updatedBy,
    );
    await this.refreshAllPanels();
    return this.globalConfigCache;
  }

  async toggleGlobalOwners(userIds, updatedBy) {
    const config = await this.globalConfig();
    const owners = new Set(config.ownerIds ?? []);
    let added = 0;
    let removed = 0;
    for (const id of userIds) {
      if (owners.has(id)) {
        owners.delete(id);
        removed += 1;
      } else {
        owners.add(id);
        added += 1;
      }
    }
    this.globalConfigCache = await this.repository.updateGlobalPermissions(
      { ownerIds: [...owners] },
      updatedBy,
    );
    return { added, removed, config: this.globalConfigCache };
  }

  async toggleGlobalStaffRoles(roleIds, updatedBy) {
    const config = await this.globalConfig();
    const roles = new Set(config.staffRoleIds ?? []);
    let added = 0;
    let removed = 0;
    for (const id of roleIds) {
      if (roles.has(id)) {
        roles.delete(id);
        removed += 1;
      } else {
        roles.add(id);
        added += 1;
      }
    }
    this.globalConfigCache = await this.repository.updateGlobalPermissions(
      { staffRoleIds: [...roles] },
      updatedBy,
    );
    return { added, removed, config: this.globalConfigCache };
  }

  isConfiguredBotOwner(userId) {
    return this.app.config.owners.includes(userId);
  }

  async isPrivilegedAdmin(interaction, userId = interaction.user.id) {
    if (this.isConfiguredBotOwner(userId)) return true;
    if (interaction.client?.application?.owner?.id === userId) return true;
    const config = await this.globalConfig();
    return (config.ownerIds ?? []).includes(userId);
  }

  async isStaffMember(member) {
    if (!member) return false;
    const config = await this.globalConfig();
    return member.roles.cache.some((role) => (config.staffRoleIds ?? []).includes(role.id));
  }

  async setup(guild, actor, input) {
    const previous = await this.config(guild.id);
    if (previous) {
      const oldCategory = await this.fetchChannel(guild, previous.categoryId);
      const oldCreator = await this.fetchChannel(guild, previous.creatorChannelId);
      if (oldCategory && oldCreator) {
        throw new DomainRuleError("TempVoice is already configured in this guild.");
      }
    }

    const category = input.category;
    if (!category || category.type !== ChannelType.GuildCategory) {
      throw new DomainRuleError("Choose a valid category channel.");
    }
    this.requireBotPermissions(category, [PermissionFlagsBits.ManageChannels]);
    const creator = await guild.channels.create({
      name: input.creatorName || "Join to Create",
      type: ChannelType.GuildVoice,
      parent: category.id,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          type: OverwriteType.Role,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
          deny: [PermissionFlagsBits.Speak],
        },
        {
          id: guild.members.me.id,
          type: OverwriteType.Member,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.MoveMembers,
          ],
        },
      ],
      reason: `Temp VC setup by ${actor.id}`,
    });

    try {
      const config = await this.repository.saveConfig(guild.id, guild.name, {
        categoryId: category.id,
        creatorChannelId: creator.id,
        logChannelId: input.logChannel?.id ?? null,
        defaultRoomName: input.defaultRoomName,
        defaultUserLimit: input.defaultUserLimit,
        defaultBitrate: input.defaultBitrate,
        createTextChannel: input.createTextChannel,
        enabled: true,
      });
      this.configs.set(guild.id, config);
      await this.log(config, actor.id, "TEMPVC_SETUP", creator.id, {
        categoryId: category.id,
      });
      return { config, creator };
    } catch (error) {
      await creator.delete("Rolling back failed Temp VC setup").catch(() => undefined);
      throw error;
    }
  }

  async configure(guild, actor, values) {
    const current = await this.config(guild.id);
    if (!current) throw new NotFoundError("Temp VC is not configured in this server.");
    const config = await this.repository.updateConfig(guild.id, values);
    this.configs.set(guild.id, config);
    await this.log(config, actor.id, "TEMPVC_CONFIGURE", guild.id, values);
    return config;
  }

  async setStaffRole(guild, actor, roleId, add) {
    const config = await this.config(guild.id);
    if (!config) throw new NotFoundError("Temp VC is not configured in this server.");
    const roles = new Set(config.staffRoleIds);
    if (add) roles.add(roleId);
    else roles.delete(roleId);
    return this.configure(guild, actor, { staffRoleIds: [...roles] });
  }

  async handleVoiceStateUpdate(oldState, newState) {
    const member = newState?.member ?? oldState?.member;
    const oldChannelId = normalizeChannelId(oldState?.channelId);
    const newChannelId = normalizeChannelId(newState?.channelId);
    const guild = newState?.guild ?? oldState?.guild ?? member?.guild;
    if (!member || member.user?.bot || oldChannelId === newChannelId || !guild) return;

    if (newChannelId) {
      const config = await this.config(guild.id);
      if (config?.enabled && newChannelId === config.creatorChannelId) {
        await this.createFor(guild, member, config);
      } else {
        const room = await this.room(newChannelId);
        if (room) await this.handleRoomJoin(guild, member, room);
      }
    }
    if (oldChannelId) {
      this.checkAndGenerateExternalTranscript(
        oldState?.guild ?? guild,
        oldChannelId,
        oldState.channel,
      ).catch(() => null);

      const room = await this.room(oldChannelId);
      if (room) await this.handleRoomLeave(oldState?.guild ?? guild, member, room);
    }
  }

  async createFor(guild, member, suppliedConfig) {
    return this.creationLocks.run(`${guild.id}:${member.id}`, async () => {
      const config = suppliedConfig ?? (await this.config(guild.id));
      if (!config?.enabled || member.voice.channelId !== config.creatorChannelId) return null;

      const existing = await this.repository.roomByOwner(guild.id, member.id);
      if (existing) {
        const existingChannel = await this.fetchChannel(guild, existing.channelId);
        if (existingChannel) {
          await member.voice.setChannel(existingChannel, "Returning owner to active Temp VC room");
          this.rooms.set(existing.channelId, existing);
          return existing;
        }
        await this.repository.deleteRoom(existing.channelId);
        this.rooms.delete(existing.channelId);
      }

      const category = await this.fetchChannel(guild, config.categoryId);
      if (!category || category.type !== ChannelType.GuildCategory) {
        await this.disableBrokenConfig(config, "Configured category is missing");
        throw new NotFoundError("The configured Temp VC category no longer exists.");
      }
      this.requireBotPermissions(category, [
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.MoveMembers,
      ]);
      const preference = await this.repository.preference(member.id);
      const roomName = this.roomName(preference?.roomName || config.defaultRoomName, member);
      const roomData = {
        guildId: guild.id,
        ownerId: member.id,
        coOwnerIds: [],
        trustedUserIds: [],
        bannedUserIds: [],
        invitedUserIds: [],
        trustedRoleIds: [],
        bannedRoleIds: [],
        locked: preference?.locked ?? false,
        hidden: preference?.hidden ?? false,
        privateChat: false,
        name: roomName,
        userLimit: preference?.userLimit ?? config.defaultUserLimit,
        bitrate: this.validBitrate(preference?.bitrate ?? config.defaultBitrate, guild),
      };
      let voiceChannel;
      let textChannel;
      try {
        voiceChannel = await guild.channels.create({
          name: roomData.name,
          type: ChannelType.GuildVoice,
          parent: category.id,
          userLimit: roomData.userLimit,
          bitrate: roomData.bitrate,
          permissionOverwrites: roomOverwrites(guild, category, roomData, guild.members.me.id),
          reason: `Temporary room for ${member.user.tag}`,
        });
        roomData.channelId = voiceChannel.id;
        await member.voice.setChannel(voiceChannel, "Created temporary voice room");

        if (config.createTextChannel) {
          textChannel = await guild.channels.create({
            name: this.textName(member.displayName),
            type: ChannelType.GuildText,
            parent: category.id,
            permissionOverwrites: textOverwrites(guild, roomData, guild.members.me.id, [member.id]),
            reason: `Linked chat for temporary room ${voiceChannel.id}`,
          });
          roomData.textChannelId = textChannel.id;
        }

        const room = await this.repository.createRoom(roomData);
        this.rooms.set(room.channelId, room);
        this.queuePanelRefresh(guild, room);
        await this.repository.incrementStat(guild.id, "roomsCreated").catch(() => undefined);
        await this.log(config, member.id, "TEMPVC_CREATE", room.channelId, {
          textChannelId: room.textChannelId,
        });
        return room;
      } catch (error) {
        await textChannel?.delete("Rolling back failed Temp VC creation").catch(() => undefined);
        await voiceChannel?.delete("Rolling back failed Temp VC creation").catch(() => undefined);
        throw error;
      }
    });
  }

  async handleRoomJoin(guild, member, room) {
    if (room.bannedUserIds.includes(member.id)) {
      await member.voice.disconnect("Banned from temporary room").catch(() => undefined);
      return;
    }
    await this.syncTextChannel(guild, room);
  }

  async handleRoomLeave(guild, member, room) {
    const channel = await this.fetchChannel(guild, room.channelId);
    const humans = channel?.members.filter((candidate) => !candidate.user.bot);
    if (!channel || humans.size === 0) {
      await this.deleteRoom(guild, room.channelId, member.id, "empty");
      return;
    }
    await this.syncTextChannel(guild, room);
    if (room.ownerId !== member.id || channel.members.has(member.id)) return;

    const candidates = [
      ...room.coOwnerIds.filter((id) => channel.members.has(id)),
      ...humans.filter((candidate) => candidate.id !== member.id).map((candidate) => candidate.id),
    ];
    for (const candidateId of new Set(candidates)) {
      if (await this.repository.roomByOwner(guild.id, candidateId)) continue;
      const updated = await this.repository.updateRoom(room.channelId, {
        ownerId: candidateId,
        coOwnerIds: room.coOwnerIds.filter((id) => id !== candidateId),
      });
      this.rooms.set(updated.channelId, updated);
      await this.applyPermissions(channel, updated);
      await this.syncTextChannel(guild, updated);
      this.queuePanelRefresh(guild, updated);
      const config = await this.config(guild.id);
      await this.log(config, candidateId, "TEMPVC_AUTO_TRANSFER", room.channelId, {
        previousOwnerId: member.id,
      });
      break;
    }
  }

  async room(channelId) {
    const normalized = normalizeChannelId(channelId);
    if (!normalized) return null;
    if (this.rooms.has(normalized)) return this.rooms.get(normalized);
    const room = await this.repository.room(normalized);
    if (room) this.rooms.set(normalized, room);
    return room;
  }

  async resolveManagedRoom(interaction, hint = "owned") {
    let room = null;
    const boundRoomId = this.extractPanelRoomId(interaction);
    if (boundRoomId) room = await this.room(boundRoomId);
    if (!room && hint && hint !== "owned") room = await this.room(hint);
    if (!room && interaction.member?.voice?.channelId) {
      room = await this.room(interaction.member.voice.channelId);
    }
    if (!room) room = await this.repository.roomByOwner(interaction.guildId, interaction.user.id);
    if (!room || room.guildId !== interaction.guildId) {
      const locale = await this.guildLocale(interaction.guildId);
      throw new NotFoundError(translate(locale, "noRoom"));
    }
    const channel = await this.fetchChannel(interaction.guild, room.channelId);
    if (!channel) throw new NotFoundError("The temporary voice channel no longer exists.");
    await this.assertManager(interaction, room);
    return { room, channel };
  }

  extractPanelRoomId(interaction) {
    const footerText = interaction.message?.embeds?.[0]?.footer?.text;
    const match = footerText?.match(/room:([0-9]+)/);
    return match?.[1] ?? null;
  }

  async assertManager(interaction, room) {
    if (room.ownerId === interaction.user.id || room.coOwnerIds.includes(interaction.user.id))
      return;
    const config = await this.config(interaction.guildId);
    const member = interaction.member;
    const globalConfig = await this.globalConfig();
    const staff =
      (await this.isPrivilegedAdmin(interaction)) ||
      member.permissions.has(PermissionFlagsBits.ManageChannels) ||
      member.roles.cache.some(
        (role) =>
          config?.staffRoleIds.includes(role.id) ||
          (globalConfig.staffRoleIds ?? []).includes(role.id),
      );
    if (!staff) {
      const locale = await this.guildLocale(interaction.guildId);
      throw new PermissionError(translate(locale, "notManager"));
    }
  }

  async updateRoom(interaction, room, channel, values, action) {
    if (values.name !== undefined) {
      const name = String(values.name).trim().slice(0, 100);
      if (!name) throw new DomainRuleError("Room names cannot be empty.");
      const lastRenamedAt = timestampMs(room.lastRenamedAt);
      if (lastRenamedAt && Date.now() - lastRenamedAt < RENAME_COOLDOWN_MS) {
        throw new DomainRuleError(legacyT(interaction, "commands.rename.cooldown"));
      }
      await channel.setName(name, `Temp VC ${action} by ${interaction.user.id}`);
      values.name = name;
      values.lastRenamedAt = new Date();
      if (room.ownerId === interaction.user.id) {
        await this.repository.savePreference(room.ownerId, { roomName: name });
      }
    }
    if (values.userLimit !== undefined) {
      if (!Number.isInteger(values.userLimit) || values.userLimit < 0 || values.userLimit > 99) {
        throw new DomainRuleError("The room limit must be between 0 and 99.");
      }
      await channel.setUserLimit(values.userLimit, `Temp VC ${action} by ${interaction.user.id}`);
    }
    if (values.bitrate !== undefined) {
      values.bitrate = this.validBitrate(values.bitrate, interaction.guild);
      await channel.setBitrate(values.bitrate, `Temp VC ${action} by ${interaction.user.id}`);
    }
    const updated = await this.repository.updateRoom(room.channelId, values);
    this.rooms.set(updated.channelId, updated);
    if (
      ["locked", "hidden", "trustedUserIds", "bannedUserIds", "coOwnerIds"].some(
        (key) => key in values,
      )
    ) {
      await this.applyPermissions(channel, updated);
      await this.syncTextChannel(interaction.guild, updated);
    }
    if (values.name !== undefined) {
      await this.repository.incrementStat(room.guildId, "renames").catch(() => undefined);
    }
    this.queuePanelRefresh(interaction.guild, updated);
    await this.log(
      await this.config(room.guildId),
      interaction.user.id,
      action,
      room.channelId,
      values,
    );
    return updated;
  }

  async trust(interaction, room, channel, userId, trusted) {
    this.validateTarget(interaction, room, userId, { allowOwner: false });
    const trustedIds = new Set(room.trustedUserIds);
    const bannedIds = new Set(room.bannedUserIds);
    if (trusted) {
      trustedIds.add(userId);
      bannedIds.delete(userId);
    } else trustedIds.delete(userId);
    return this.updateRoom(
      interaction,
      room,
      channel,
      { trustedUserIds: [...trustedIds], bannedUserIds: [...bannedIds] },
      trusted ? "TEMPVC_TRUST" : "TEMPVC_UNTRUST",
    );
  }

  async permitMentionable(interaction, room, channel, target, permitted) {
    const isRole = target?.members !== undefined;
    const id = target?.id;
    if (!id) throw new DomainRuleError("Choose a valid user or role.");

    if (!isRole) {
      const userId = target.user?.id ?? target.id;
      if (permitted) return this.trust(interaction, room, channel, userId, true);
      return this.ban(interaction, room, channel, userId, true);
    }

    const trustedRoleIds = new Set(room.trustedRoleIds ?? []);
    const bannedRoleIds = new Set(room.bannedRoleIds ?? []);
    if (permitted) {
      trustedRoleIds.add(id);
      bannedRoleIds.delete(id);
    } else {
      bannedRoleIds.add(id);
      trustedRoleIds.delete(id);
    }
    return this.updateRoom(
      interaction,
      room,
      channel,
      { trustedRoleIds: [...trustedRoleIds], bannedRoleIds: [...bannedRoleIds] },
      permitted ? "TEMPVC_PERMIT_ROLE" : "TEMPVC_REJECT_ROLE",
    );
  }

  async ban(interaction, room, channel, userId, banned) {
    this.validateTarget(interaction, room, userId, { allowOwner: false, allowCoOwner: false });
    const bannedIds = new Set(room.bannedUserIds);
    const trustedIds = new Set(room.trustedUserIds);
    if (banned) {
      bannedIds.add(userId);
      trustedIds.delete(userId);
    } else bannedIds.delete(userId);
    const updated = await this.updateRoom(
      interaction,
      room,
      channel,
      { bannedUserIds: [...bannedIds], trustedUserIds: [...trustedIds] },
      banned ? "TEMPVC_BAN" : "TEMPVC_UNBAN",
    );
    if (banned) await channel.members.get(userId)?.voice.disconnect("Banned from Temp VC");
    return updated;
  }

  async setPrivacy(interaction, room, channel, selection) {
    const map = {
      hide_channel: {
        values: { hidden: true },
        key: "privacy.menu.hide_success",
        action: "TEMPVC_HIDE",
      },
      show_channel: {
        values: { hidden: false },
        key: "privacy.menu.show_success",
        action: "TEMPVC_SHOW",
      },
      lock_channel: {
        values: { locked: true },
        key: "privacy.menu.lock_success",
        action: "TEMPVC_LOCK",
      },
      unlock_channel: {
        values: { locked: false },
        key: "privacy.menu.unlock_success",
        action: "TEMPVC_UNLOCK",
      },
      private_chat: {
        values: { privateChat: true },
        key: "privacy.menu.private_chat_success",
        action: "TEMPVC_PRIVATE_CHAT",
      },
      public_chat: {
        values: { privateChat: false },
        key: "privacy.menu.public_chat_success",
        action: "TEMPVC_PUBLIC_CHAT",
      },
    };
    const next = map[selection];
    if (!next) throw new DomainRuleError("Unknown privacy option.");
    await this.updateRoom(interaction, room, channel, next.values, next.action);
    return legacyT(interaction, next.key, { channel: `<#${room.channelId}>` });
  }

  async coOwner(interaction, room, channel, userId, enabled) {
    this.validateTarget(interaction, room, userId, { allowOwner: false });
    if (
      interaction.user.id !== room.ownerId &&
      !this.app.config.owners.includes(interaction.user.id)
    ) {
      throw new PermissionError("Only the room owner can change co-owners.");
    }
    const ids = new Set(room.coOwnerIds);
    if (enabled) ids.add(userId);
    else ids.delete(userId);
    return this.updateRoom(
      interaction,
      room,
      channel,
      { coOwnerIds: [...ids] },
      enabled ? "TEMPVC_COOWNER_ADD" : "TEMPVC_COOWNER_REMOVE",
    );
  }

  async transfer(interaction, room, channel, userId) {
    this.validateTarget(interaction, room, userId, { allowOwner: false });
    if (
      interaction.user.id !== room.ownerId &&
      !this.app.config.owners.includes(interaction.user.id)
    ) {
      throw new PermissionError("Only the room owner can transfer ownership.");
    }
    if (!channel.members.has(userId))
      throw new DomainRuleError("The new owner must be in the room.");
    if (await this.repository.roomByOwner(room.guildId, userId)) {
      throw new DomainRuleError("That member already owns another temporary room.");
    }
    const updated = await this.repository.updateRoom(room.channelId, {
      ownerId: userId,
      coOwnerIds: room.coOwnerIds.filter((id) => id !== userId),
    });
    this.rooms.set(room.channelId, updated);
    await this.applyPermissions(channel, updated);
    await this.syncTextChannel(interaction.guild, updated);
    this.queuePanelRefresh(interaction.guild, updated);
    await this.log(
      await this.config(room.guildId),
      interaction.user.id,
      "TEMPVC_TRANSFER",
      room.channelId,
      {
        ownerId: userId,
      },
    );
    return updated;
  }

  async claim(interaction) {
    const channelId = interaction.member?.voice?.channelId;
    const room = channelId ? await this.room(channelId) : null;
    if (!room) throw new NotFoundError("Join the temporary room you want to claim.");
    const channel = interaction.member.voice.channel;
    const ownerPresent = channel.members.has(room.ownerId);
    const config = await this.config(interaction.guildId);
    const isStaff =
      interaction.member.permissions.has(PermissionFlagsBits.ManageChannels) ||
      config?.staffRoleIds.some((id) => interaction.member.roles.cache.has(id));
    if (ownerPresent && !isStaff && !this.app.config.owners.includes(interaction.user.id)) {
      throw new DomainRuleError("The current owner is still in the room.");
    }
    if (await this.repository.roomByOwner(room.guildId, interaction.user.id)) {
      throw new DomainRuleError("You already own another temporary room.");
    }
    const updated = await this.repository.updateRoom(room.channelId, {
      ownerId: interaction.user.id,
      coOwnerIds: room.coOwnerIds.filter((id) => id !== interaction.user.id),
    });
    this.rooms.set(room.channelId, updated);
    await this.applyPermissions(channel, updated);
    this.queuePanelRefresh(interaction.guild, updated);
    return updated;
  }

  async forceClaim(interaction, channelId) {
    if (!(await this.isPrivilegedAdmin(interaction))) {
      throw new PermissionError(legacyT(interaction, "errors.not_owner"));
    }
    const room = await this.room(channelId);
    if (!room) throw new NotFoundError(legacyT(interaction, "commands.claim.not_temp"));
    if (await this.repository.roomByOwner(room.guildId, interaction.user.id)) {
      throw new DomainRuleError("You already own another temporary room.");
    }
    const channel = await this.fetchChannel(interaction.guild, channelId);
    if (!channel) throw new NotFoundError(legacyT(interaction, "errors.not_in_voice"));
    const oldOwnerId = room.ownerId;
    const updated = await this.repository.updateRoom(channelId, {
      ownerId: interaction.user.id,
      coOwnerIds: room.coOwnerIds.filter((id) => id !== interaction.user.id),
    });
    this.rooms.set(channelId, updated);
    await this.applyPermissions(channel, updated);
    this.queuePanelRefresh(interaction.guild, updated);
    await this.log(
      await this.config(room.guildId),
      interaction.user.id,
      "TEMPVC_FORCE_CLAIM",
      channelId,
      {
        previousOwnerId: oldOwnerId,
      },
    );
    return updated;
  }

  async kick(interaction, room, channel, userId) {
    this.validateTarget(interaction, room, userId, { allowOwner: false });
    const target = channel.members.get(userId);
    if (!target) throw new DomainRuleError("That member is not in the room.");
    await target.voice.disconnect(`Kicked by Temp VC manager ${interaction.user.id}`);
    await this.log(
      await this.config(room.guildId),
      interaction.user.id,
      "TEMPVC_KICK",
      room.channelId,
      {
        userId,
      },
    );
  }

  async invite(interaction, room, channel, userId) {
    this.validateTarget(interaction, room, userId, { allowCoOwner: true });
    const inviterId = interaction.user.id;
    const preference = await this.repository.preference(userId);
    if (preference?.blockAllInvites) {
      return {
        userId,
        targetWasGrantedAccess: false,
        dmSent: false,
        dmSkippedReason: "blocked_all",
      };
    }
    if ((preference?.blockedInviterIds ?? []).includes(inviterId)) {
      return {
        userId,
        targetWasGrantedAccess: false,
        dmSent: false,
        dmSkippedReason: "blocked_inviter",
      };
    }

    const currentRoom = (await this.room(room.channelId)) ?? room;
    const trusted = new Set(currentRoom.trustedUserIds);
    const invited = new Set(currentRoom.invitedUserIds ?? []);
    trusted.add(userId);
    invited.add(userId);
    const updated = await this.updateRoom(
      interaction,
      currentRoom,
      channel,
      { trustedUserIds: [...trusted], invitedUserIds: [...invited] },
      "TEMPVC_INVITE",
    );

    const cooldownKey = `${inviterId}:${userId}`;
    if (this.inviteOnCooldown(cooldownKey)) {
      return {
        userId,
        room: updated,
        targetWasGrantedAccess: true,
        dmSent: false,
        dmSkippedReason: "cooldown",
      };
    }

    const user = await interaction.client.users.fetch(userId).catch(() => null);
    if (!user) {
      return {
        userId,
        room: updated,
        targetWasGrantedAccess: true,
        dmSent: false,
        dmSkippedReason: "user_unavailable",
      };
    }

    try {
      await user.send(this.inviteDmPayload(interaction, room, channel, preference));
      this.markInviteCooldown(cooldownKey);
      return {
        userId,
        room: updated,
        targetWasGrantedAccess: true,
        dmSent: true,
        dmSkippedReason: null,
      };
    } catch (error) {
      this.app.logger.warn({ error, userId, inviterId }, "could not send Temp VC invite DM");
      return {
        userId,
        room: updated,
        targetWasGrantedAccess: true,
        dmSent: false,
        dmSkippedReason: "dm_failed",
      };
    }
  }

  inviteDmPayload(interaction, room, channel, preference = null) {
    const locale = preference?.locale || interaction.locale || "en-US";
    const guildName = interaction.guild?.name || channel.guild?.name || "Discord";
    const owner = interaction.user?.toString?.() || `<@${interaction.user.id}>`;
    const url = `https://discord.com/channels/${interaction.guildId}/${room.channelId}`;
    const files = [];
    const embed = new EmbedBuilder()
      .setColor(0x2ecc71)
      .setTitle(legacyT(locale, "commands.invite.dm_title"))
      .setDescription(
        legacyT(locale, "commands.invite.dm_description", {
          owner,
          guild: guildName,
          channel: channel.name,
          url,
        }),
      )
      .setFooter({ text: legacyT(locale, "commands.invite.dm_footer") })
      .setTimestamp();

    const dividerPath = path.resolve(process.cwd(), "src/assets/divider.png");
    if (fs.existsSync(dividerPath)) {
      files.push(new AttachmentBuilder(dividerPath, { name: "divider.png" }));
      embed.setImage("attachment://divider.png");
    }

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`${DM_BLOCK_INVITER_PREFIX}${interaction.user.id}`)
        .setLabel(legacyT(locale, "commands.invite.dm_block_inviter"))
        .setEmoji(BOT_EMOJIS.ban)
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(DM_BLOCK_INVITES)
        .setLabel(legacyT(locale, "commands.invite.dm_block_all"))
        .setEmoji(BOT_EMOJIS.unves)
        .setStyle(ButtonStyle.Secondary),
    );

    return {
      content: legacyT(locale, "commands.invite.dm_content", {
        guild: guildName,
        channel: channel.name,
        url,
      }),
      embeds: [embed],
      files,
      components: [row],
    };
  }

  inviteOnCooldown(key) {
    const now = Date.now();
    for (const [storedKey, time] of this.inviteCooldowns.entries()) {
      if (now - time >= INVITE_COOLDOWN_MS) this.inviteCooldowns.delete(storedKey);
    }
    const lastSent = this.inviteCooldowns.get(key);
    return Boolean(lastSent && now - lastSent < INVITE_COOLDOWN_MS);
  }

  markInviteCooldown(key) {
    this.inviteCooldowns.set(key, Date.now());
  }

  inviteFeedback(context, user, result) {
    const target = typeof user === "string" ? user : user?.toString?.() || `<@${result.userId}>`;
    const key = {
      blocked_all: "commands.invite.blocked_all",
      blocked_inviter: "commands.invite.blocked_inviter",
      cooldown: "commands.invite.cooldown",
      dm_failed: "commands.invite.dm_failed",
      user_unavailable: "commands.invite.dm_failed",
    }[result.dmSkippedReason];
    return legacyT(context, key || "commands.invite.success", { user: target });
  }

  inviteSummary(context, results) {
    const sent = results.filter((result) => result.dmSent).map((result) => `<@${result.userId}>`);
    const grantedNoDm = results
      .filter((result) => result.targetWasGrantedAccess && !result.dmSent)
      .map((result) => `<@${result.userId}>`);
    const blocked = results
      .filter((result) => !result.targetWasGrantedAccess)
      .map((result) => `<@${result.userId}>`);

    const lines = [];
    if (sent.length) {
      lines.push(legacyT(context, "commands.invite.success_select", { users: sent.join(", ") }));
    }
    if (grantedNoDm.length) {
      lines.push(
        legacyT(context, "commands.invite.partial_select", {
          users: grantedNoDm.join(", "),
        }),
      );
    }
    if (blocked.length) {
      lines.push(legacyT(context, "commands.invite.blocked_select", { users: blocked.join(", ") }));
    }
    return lines.join("\n") || legacyT(context, "commands.invite.no_valid_users");
  }

  blockInviteFrom(userId, inviterId) {
    return this.repository.addBlockedInviter(userId, inviterId);
  }

  blockAllInvites(userId) {
    return this.repository.setBlockAllInvites(userId, true);
  }

  async clearChat(interaction, room) {
    const channelId = room.textChannelId ?? room.channelId;
    const channel = await this.fetchChannel(interaction.guild, channelId);
    if (!channel?.messages) throw new NotFoundError("The linked room chat could not be found.");
    const messages = await channel.messages.fetch({ limit: 100 });
    const deletable = messages.filter(
      (message) => message.id !== room.panelMessageId && message.deletable,
    );
    if (deletable.size) await channel.bulkDelete(deletable, true);
    await this.log(
      await this.config(room.guildId),
      interaction.user.id,
      "TEMPVC_CLEAR_CHAT",
      room.channelId,
      {
        deleted: deletable.size,
      },
    );
  }

  async deleteRoom(guild, channelId, actorId, reason = "manual") {
    return this.deletionLocks.run(channelId, async () => {
      const room = await this.room(channelId);
      if (!room) return false;
      const voiceChannel = await this.fetchChannel(guild, channelId);
      const textChannel = room.textChannelId
        ? await this.fetchChannel(guild, room.textChannelId)
        : null;
      if (textChannel) {
        await textChannel.delete(`Temp VC cleanup: ${reason}`).catch((error) => {
          this.app.logger.warn({ error, channelId: textChannel.id }, "linked text cleanup failed");
        });
      }
      if (voiceChannel) await voiceChannel.delete(`Temp VC cleanup: ${reason}`);
      await this.repository.deleteRoom(channelId);
      this.rooms.delete(channelId);
      await this.repository.incrementStat(guild.id, "roomsDeleted").catch(() => undefined);
      await this.log(await this.config(guild.id), actorId, "TEMPVC_DELETE", channelId, { reason });
      return true;
    });
  }

  async recover() {
    let recovered = 0;
    let removed = 0;
    for (const config of await this.repository.configs()) {
      this.configs.set(config.guildId, config);
      const guild = this.app.client.guilds.cache.get(config.guildId);
      if (!guild) continue;
      const category = await this.fetchChannel(guild, config.categoryId);
      const creator = await this.fetchChannel(guild, config.creatorChannelId);
      if ((!category || !creator) && config.enabled) {
        await this.disableBrokenConfig(config, "Configured category or creator channel is missing");
      }
    }

    for (const room of await this.repository.rooms()) {
      const guild = this.app.client.guilds.cache.get(room.guildId);
      if (!guild) {
        await this.repository.deleteRoom(room.channelId);
        this.rooms.delete(room.channelId);
        removed += 1;
        continue;
      }
      const channel = await this.fetchChannel(guild, room.channelId);
      if (!channel) {
        const text = room.textChannelId ? await this.fetchChannel(guild, room.textChannelId) : null;
        await text?.delete("Removing orphaned Temp VC text channel").catch(() => undefined);
        await this.repository.deleteRoom(room.channelId);
        this.rooms.delete(room.channelId);
        removed += 1;
        continue;
      }
      const humans = channel.members.filter((member) => !member.user.bot);
      this.rooms.set(room.channelId, room);
      if (humans.size === 0) {
        await this.deleteRoom(guild, room.channelId, this.app.client.user.id, "startup-empty");
        removed += 1;
        continue;
      }
      await this.applyPermissions(channel, room).catch((error) =>
        this.app.logger.warn(
          { error, channelId: room.channelId },
          "room permission recovery failed",
        ),
      );
      await this.syncTextChannel(guild, room);
      this.queuePanelRefresh(guild, room);
      recovered += 1;
    }
    const creator = await this.recoverCreatorOccupants();
    this.app.logger.info({ recovered, removed, creator }, "Temp VC recovery complete");
    return { recovered, removed, creator };
  }

  async recoverCreatorOccupants() {
    const result = { created: 0, skipped: 0, failed: 0 };
    for (const config of this.configs.values()) {
      if (!config.enabled) continue;
      const guild = this.app.client.guilds.cache.get(config.guildId);
      if (!guild) continue;
      const creator = await this.fetchChannel(guild, config.creatorChannelId);
      if (!creator || creator.type !== ChannelType.GuildVoice) continue;

      for (const member of await this.creatorOccupants(guild, creator)) {
        if (member.user?.bot) continue;
        if (member.voice?.channelId !== config.creatorChannelId) {
          result.skipped += 1;
          continue;
        }
        try {
          const room = await this.createFor(guild, member, config);
          if (room) result.created += 1;
          else result.skipped += 1;
        } catch (error) {
          result.failed += 1;
          this.app.logger.warn(
            {
              error,
              guildId: guild.id,
              userId: member.id,
              creatorChannelId: config.creatorChannelId,
            },
            "could not recover member from Join to Create",
          );
        }
      }
    }
    return result;
  }

  async creatorOccupants(guild, creator) {
    const members = new Map();
    for (const member of creator.members?.values?.() ?? []) {
      members.set(member.id, member);
    }
    for (const state of guild.voiceStates?.cache?.values?.() ?? []) {
      if (state.channelId !== creator.id) continue;
      let member = state.member ?? guild.members.cache.get(state.id);
      if (!member && guild.members.fetch) {
        member = await guild.members.fetch(state.id).catch(() => null);
      }
      if (member) members.set(member.id, member);
    }
    return [...members.values()];
  }

  async cleanup() {
    let removed = 0;
    for (const room of await this.repository.rooms()) {
      const guild = this.app.client.guilds.cache.get(room.guildId);
      if (!guild) continue;
      const channel = await this.fetchChannel(guild, room.channelId);
      if (!channel || channel.members.filter((member) => !member.user.bot).size === 0) {
        if (channel)
          await this.deleteRoom(guild, room.channelId, this.app.client.user.id, "periodic-empty");
        else {
          const text = room.textChannelId
            ? await this.fetchChannel(guild, room.textChannelId)
            : null;
          await text?.delete("Removing orphaned Temp VC text channel").catch(() => undefined);
          await this.repository.deleteRoom(room.channelId);
          this.rooms.delete(room.channelId);
        }
        removed += 1;
      }
    }
    if (removed) this.app.logger.info({ removed }, "Temp VC cleanup removed stale rooms");
    return removed;
  }

  async applyPermissions(channel, room) {
    await channel.permissionOverwrites.set(
      roomOverwrites(channel.guild, channel.parent, room, channel.guild.members.me.id),
      "Synchronizing Temp VC permissions",
    );
  }

  async syncTextChannel(guild, room) {
    if (!room.textChannelId) return;
    const textChannel = await this.fetchChannel(guild, room.textChannelId);
    const voiceChannel = await this.fetchChannel(guild, room.channelId);
    if (!textChannel) {
      const updated = await this.repository.updateRoom(room.channelId, { textChannelId: null });
      this.rooms.set(updated.channelId, updated);
      return;
    }
    const participants = voiceChannel
      ? voiceChannel.members.filter((member) => !member.user.bot).map((member) => member.id)
      : [];
    await textChannel.permissionOverwrites.set(
      textOverwrites(guild, room, guild.members.me.id, participants),
      "Synchronizing Temp VC chat access",
    );
  }

  async sendOrRefreshPanel(guild, room) {
    const target = await this.fetchChannel(guild, room.textChannelId ?? room.channelId);
    if (!target?.send) return;
    const locale = await this.guildLocale(guild.id);
    const payload = await roomPanel(room, locale, await this.globalPanel(), guild);
    let message = null;
    if (room.panelMessageId && target.messages) {
      message = await target.messages.fetch(room.panelMessageId).catch(() => null);
    }
    if (message) {
      await message.edit(payload).catch(() => undefined);
      return;
    }
    const sent = await target.send(payload).catch((error) => {
      this.app.logger.warn({ error, channelId: target.id }, "could not send Temp VC room panel");
      return null;
    });
    if (sent) {
      const updated = await this.repository.updateRoom(room.channelId, { panelMessageId: sent.id });
      this.rooms.set(updated.channelId, updated);
    }
  }

  queuePanelRefresh(guild, room) {
    if (!guild || !room?.channelId) return;
    const existing = this.panelRefreshTimers.get(room.channelId);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.panelRefreshTimers.delete(room.channelId);
      this.sendOrRefreshPanel(guild, room).catch((error) =>
        this.app.logger.warn(
          { error, channelId: room.channelId },
          "could not refresh Temp VC panel",
        ),
      );
    }, 100);
    timer.unref?.();
    this.panelRefreshTimers.set(room.channelId, timer);
  }

  async sendMasterPanel(channel, actorId) {
    this.requireBotPermissions(channel, [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
    ]);
    const config = await this.config(channel.guild.id);
    if (!config) throw new NotFoundError("TempVoice is not configured in this guild.");
    const locale = await this.guildLocale(channel.guild.id);
    const message = await channel.send(await masterPanel(locale, await this.globalPanel()));
    const latestConfig = await this.repository.updateConfig(channel.guild.id, {
      panelChannelId: channel.id,
      panelMessageId: message.id,
    });
    this.configs.set(latestConfig.guildId, latestConfig);
    await this.log(latestConfig, actorId, "TEMPVC_PANEL_SEND", channel.id, {
      messageId: message.id,
    });
    return message;
  }

  async refreshAllPanels() {
    for (const room of await this.repository.rooms()) {
      const guild = this.app.client.guilds.cache.get(room.guildId);
      if (!guild) continue;
      this.queuePanelRefresh(guild, room);
    }
  }

  validateTarget(interaction, room, userId, options = {}) {
    const targetMember = interaction.guild?.members.cache.get(userId);
    if (
      !userId ||
      targetMember?.user.bot ||
      userId === interaction.client.user.id ||
      userId === interaction.user.id
    ) {
      throw new DomainRuleError("Choose another non-bot member.");
    }
    if (!options.allowOwner && userId === room.ownerId) {
      throw new DomainRuleError("This action cannot target the room owner.");
    }
    if (!options.allowCoOwner && room.coOwnerIds.includes(userId)) {
      throw new DomainRuleError("Remove the co-owner first.");
    }
  }

  requireBotPermissions(channel, permissions) {
    const bot = channel.guild.members.me;
    if (!bot || !channel.permissionsFor(bot)?.has(permissions)) {
      throw new PermissionError("I am missing required permissions in the configured channel.");
    }
  }

  roomName(template, member) {
    return String(template || "{username}'s Room")
      .replaceAll("{username}", member.user.username)
      .replaceAll("{displayname}", member.displayName)
      .replaceAll("{id}", member.id)
      .slice(0, 100);
  }

  textName(displayName) {
    const clean = displayName
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return `${clean || "temp"}-room`.slice(0, 100);
  }

  validBitrate(value, guild) {
    const maximum = guild.maximumBitrate ?? 96000;
    return Math.min(Math.max(Number(value) || 64000, 8000), maximum);
  }

  async fetchChannel(guild, channelId) {
    if (!guild || !channelId) return null;
    return guild.channels.cache.get(channelId) ?? guild.channels.fetch(channelId).catch(() => null);
  }

  async disableBrokenConfig(config, reason) {
    const updated = await this.repository.updateConfig(config.guildId, { enabled: false });
    this.configs.set(config.guildId, updated);
    this.app.logger.warn({ guildId: config.guildId, reason }, "disabled stale Temp VC config");
  }

  async log(config, actorId, action, targetId, metadata) {
    if (!config) return;
    await this.app.services.auditLogs
      .create({ guildId: config.guildId, actorId, action, targetId, metadata })
      .catch((error) =>
        this.app.logger.warn({ error, action }, "Temp VC audit persistence failed"),
      );
    if (!config.logChannelId) return;
    const guild = this.app.client.guilds.cache.get(config.guildId);
    const channel = await this.fetchChannel(guild, config.logChannelId);
    if (!channel?.send) return;
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(action.replaceAll("_", " "))
      .addFields(
        { name: "Actor", value: actorId ? `<@${actorId}>` : "System", inline: true },
        { name: "Target", value: targetId ? `\`${targetId}\`` : "None", inline: true },
      )
      .setTimestamp();
    await channel
      .send({ embeds: [embed] })
      .catch((error) =>
        this.app.logger.warn({ error, channelId: channel.id }, "Temp VC Discord log failed"),
      );
  }

  async checkAndGenerateExternalTranscript(guild, channelId, channelState) {
    const ignoredChannels = ["1491090267040907304", "1500016229153374208", "1478716934672482415"];
    if (ignoredChannels.includes(channelId)) return;

    try {
      const channel = channelState || (await this.fetchChannel(guild, channelId));
      if (!channel || channel.parentId !== "1382976075319087156") return;

      const humans = channel.members.filter((m) => !m.user.bot);
      if (humans.size === 0) {
        await this.generateAndSendExternalRoomTranscript(guild, channel);
      }
    } catch (error) {
      this.app.logger.error({ error, channelId }, "Error in checkAndGenerateExternalTranscript");
    }
  }

  async generateAndSendExternalRoomTranscript(guild, channel) {
    const logChannelId = "1525987874170994688";
    const channelId = channel.id;
    const room = await this.room(channelId);
    let ownerId = room?.ownerId;
    if (channel.permissionOverwrites) {
      for (const [targetId, overwrite] of channel.permissionOverwrites.cache.entries()) {
        if (overwrite.type === 1) {
          // OverwriteType.Member
          if (overwrite.allow.has(require("discord.js").PermissionFlagsBits.SendMessages)) {
            try {
              const member = await guild.members.fetch(targetId).catch(() => null);
              if (member && !member.user.bot) {
                ownerId = targetId;
                break;
              }
            } catch {
              // ignore
            }
          }
        }
      }
    }
    try {
      // 1. Get messages from memory cache
      let cachedMessages = [];
      if (this.tempVcMessageCache && this.tempVcMessageCache.has(channelId)) {
        cachedMessages = this.tempVcMessageCache.get(channelId);
      }

      // 2. Try to fetch from Discord API
      let apiMessages = [];
      try {
        const batch = await channel.messages.fetch({ limit: 100 });
        apiMessages = [...batch.values()];
      } catch (err) {
        this.app.logger.warn(
          { err, channelId },
          "Could not fetch messages from Discord API (channel probably already deleted). Relying on memory cache.",
        );
      }

      // 3. Merge and deduplicate messages
      const allMessagesMap = new Map();
      for (const msg of cachedMessages) {
        allMessagesMap.set(msg.id, msg);
      }
      for (const msg of apiMessages) {
        allMessagesMap.set(msg.id, msg);
      }

      const mergedMessages = Array.from(allMessagesMap.values());

      // Filter out bot messages to check if any human spoke
      const humanMessages = mergedMessages.filter((msg) => msg.author && !msg.author.bot);
      if (humanMessages.length === 0) {
        if (this.tempVcMessageCache) this.tempVcMessageCache.delete(channelId);
        return;
      }

      // If we have messages, let's fetch more from the API if possible and we have exactly 100 API messages
      let finalMessages = [...mergedMessages];
      if (apiMessages.length === 100) {
        try {
          let before = apiMessages[apiMessages.length - 1].id;
          const extraMessages = [];
          for (let i = 0; i < 4; i++) {
            const nextBatch = await channel.messages.fetch({ limit: 100, before });
            if (!nextBatch.size) break;
            extraMessages.push(...nextBatch.values());
            before = nextBatch.lastKey();
            if (nextBatch.size < 100) break;
          }
          // Merge extra messages
          for (const msg of extraMessages) {
            allMessagesMap.set(msg.id, msg);
          }
          finalMessages = Array.from(allMessagesMap.values());
        } catch (fetchMoreErr) {
          this.app.logger.warn(
            { fetchMoreErr, channelId },
            "Channel deletion occurred during fetching extra messages",
          );
        }
      }

      // Clean up cache for this channel
      if (this.tempVcMessageCache) this.tempVcMessageCache.delete(channelId);

      const sortedMessages = finalMessages.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

      const {
        sanitizeMessagesForTranscript,
        injectDecorationsAndOwner,
      } = require("../utils/transcript-enhancer");
      const sanitizedMessages = sanitizeMessagesForTranscript(sortedMessages);

      const { generateFromMessages, ExportReturnType } = require("discord-html-transcripts");
      let transcriptHtml;
      try {
        const rawHtml = await generateFromMessages(sanitizedMessages, channel, {
          returnType: ExportReturnType.String,
          poweredBy: false,
          saveImages: false,
          hydrate: true,
          footerText: "Exported {number} room message{s}.",
        });

        transcriptHtml = await injectDecorationsAndOwner(
          this.app,
          guild,
          sanitizedMessages,
          rawHtml,
          ownerId,
        );
      } catch (err) {
        this.app.logger.error(
          { err, channelId: channel.id },
          "discord-html-transcripts generation failed",
        );
        return;
      }

      const counts = new Map();
      for (const message of sortedMessages) {
        const authorId = message.author?.id;
        if (authorId) {
          const current = counts.get(authorId) ?? 0;
          counts.set(authorId, current + 1);
        }
      }
      const participants = Array.from(counts.entries())
        .map(([userId, count]) => ({ userId, count }))
        .sort((a, b) => b.count - a.count);

      const pLines = [];
      if (participants.length) {
        for (const p of participants.slice(0, 15)) {
          pLines.push(`> <@${p.userId}> — **${p.count}** رسالة`);
        }
        if (participants.length > 15) {
          pLines.push(`> و ${participants.length - 15} مشاركين آخرين...`);
        }
      } else {
        pLines.push("> لا يوجد");
      }

      const textLines = [
        "### 📄 Room Transcript",
        `> **Channel:** 🔊 ${channel.name} (<#${channel.id}>)`,
        `> **Channel ID:** \`${channel.id}\``,
        ownerId ? `> **Room Owner:** <@${ownerId}>` : `> **Room Owner:** غير معروف`,
        `> **Messages:** \`${sortedMessages.length}\``,
        `> **Time:** <t:${Math.floor(Date.now() / 1000)}:f>`,
        "",
        "👥 **المشاركون في الترانسكريبت:**",
        ...pLines,
      ];

      const text = textLines.join("\n");
      const transcriptBuffer = Buffer.from(transcriptHtml, "utf-8");
      const attachmentName = `room-log-${channel.id}-${Date.now()}.html`;
      const { AttachmentBuilder } = require("discord.js");
      const transcriptAttachment = new AttachmentBuilder(transcriptBuffer, {
        name: attachmentName,
      });

      const {
        ContainerBuilder,
        TextDisplayBuilder,
        FileBuilder,
        MessageFlags,
      } = require("discord.js");
      const container = new ContainerBuilder()
        .setAccentColor(0x5865f2)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
        .addFileComponents(new FileBuilder().setURL(`attachment://${attachmentName}`));

      const logChannel =
        guild.channels.cache.get(logChannelId) ||
        (await guild.channels.fetch(logChannelId).catch(() => null));

      if (logChannel) {
        await logChannel
          .send({
            flags: MessageFlags.IsComponentsV2,
            components: [container],
            files: [transcriptAttachment],
          })
          .catch(async (error) => {
            this.app.logger.warn(
              { error },
              "Failed to send external room transcript using Components V2, falling back",
            );
            await logChannel.send({ content: text, files: [transcriptAttachment] }).catch((err) => {
              this.app.logger.error({ err }, "External room transcript fallback also failed");
            });
          });
      }
    } catch (error) {
      this.app.logger.error(
        { error, channelId: channel.id },
        "Failed in generateAndSendExternalRoomTranscript",
      );
    }
  }
}

function normalizeChannelId(channelId) {
  if (typeof channelId !== "string") return null;
  const value = channelId.trim();
  return value.length ? value : null;
}

function timestampMs(value) {
  if (!value) return 0;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

module.exports = { TempVoiceService };
