const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require("discord.js");
const { DomainRuleError, PermissionError } = require("../../../app/errors/errors");
const {
  afterDocument,
  ensureGuildAndUsers,
  newDocumentId,
  toCanUnbanRequest,
  toScheduledUnban,
} = require("../../../database/mongo/community-documents");
const { buildCustomId } = require("../../../interactions/custom-id");
const { buildCanUnbanPayload, buildUnbanNotificationPayload } = require("./unban-card.service");

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 36500; // ~100 years max
const REQUIRED_APPROVALS = 3;
const UNBAN_NOTIFICATION_CHANNEL_ID = "1522484842183397426";
const UNBAN_ACTION_ROLE_ID = "1477355302704910396";
const UNBAN_EXTENSION_DAYS_INPUT_ID = "extra_days";

class ScheduledUnbanService {
  constructor(app) {
    this.app = app;
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.timer) return;
    const run = () => {
      this.dispatchDueNotifications().catch((error) =>
        this.app.logger.error({ error }, "scheduled unban notification failed"),
      );
    };
    const initial = setTimeout(run, 5_000);
    initial.unref?.();
    this.timer = setInterval(run, 60_000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.running = false;
  }

  async ensureIndexes() {
    const collection = await this.collection();
    const requests = await this.canUnbanRequestCollection();
    const collectionSpecs = [
      { key: { guild_id: 1, user_id: 1 }, name: "guild_user_unique", unique: true },
      { key: { status: 1, due_at: 1 }, name: "status_due_at" },
    ];
    const requestsSpecs = [
      { key: { guild_id: 1, user_id: 1, status: 1 }, name: "guild_user_status" },
      { key: { status: 1, created_at: -1 }, name: "status_created_at" },
    ];

    for (const spec of collectionSpecs) {
      try {
        const { key, ...options } = spec;
        await collection.createIndex(key, options);
      } catch (error) {
        if (error.code === 85 || error.message?.includes("already exists with a different name")) {
          continue;
        }
        throw error;
      }
    }

    for (const spec of requestsSpecs) {
      try {
        const { key, ...options } = spec;
        await requests.createIndex(key, options);
      } catch (error) {
        if (error.code === 85 || error.message?.includes("already exists with a different name")) {
          continue;
        }
        throw error;
      }
    }
  }

  async collection() {
    return this.app.mongo.collection("scheduled_unbans");
  }

  async canUnbanRequestCollection() {
    return this.app.mongo.collection("can_unban_requests");
  }

  async schedule({
    days,
    guildId,
    guildName,
    requestedById,
    userId,
    reason = null,
    proofUrl = null,
    proofUrls = null,
    isPermanent = false,
    isPendingDuration = false,
  }) {
    const durationDays = isPendingDuration ? null : isPermanent ? 0 : normalizeDays(days);
    const dueAt = isPendingDuration
      ? null
      : isPermanent
        ? new Date("9999-12-31T23:59:59.999Z")
        : new Date(Date.now() + durationDays * DAY_MS);
    const now = new Date();

    await ensureGuildAndUsers(this.app.mongo, guildId, guildName, [requestedById, userId]);
    const collection = await this.collection();
    const result = await collection.findOneAndUpdate(
      { guild_id: guildId, user_id: userId },
      {
        $set: {
          completed_at: null,
          completed_by_id: null,
          due_at: dueAt,
          duration_days: durationDays,
          early_approvals: [],
          extension_count: 0,
          guild_id: guildId,
          last_extended_by_id: null,
          notification_channel_id: null,
          notification_message_id: null,
          notified_at: null,
          requested_by_id: requestedById,
          status: "SCHEDULED",
          updated_at: now,
          user_id: userId,
          reason: reason ? String(reason).trim() : null,
          proof_url: proofUrl ? String(proofUrl).trim() : null,
          proof_urls:
            Array.isArray(proofUrls) && proofUrls.length > 0
              ? proofUrls
                  .map((u) => String(u).trim())
                  .filter(Boolean)
                  .slice(0, 9)
              : proofUrl
                ? [String(proofUrl).trim()]
                : null,
          is_permanent: isPermanent,
          is_pending_duration: isPendingDuration,
        },
        $setOnInsert: {
          _id: newDocumentId(),
          created_at: now,
        },
      },
      { returnDocument: "after", upsert: true },
    );
    return toScheduledUnban(afterDocument(result));
  }

  async postScheduledUnban(record, guild) {
    const channel = await this.resolveGuildChannel(guild, UNBAN_NOTIFICATION_CHANNEL_ID);
    if (!channel?.send) return record;

    const user = await this.resolveUser(record.userId);
    const banReason = await this.fetchBanReason(guild, record.userId);
    const payload = await buildUnbanNotificationPayload(
      record,
      user,
      guild,
      banReason,
      "scheduled",
    );
    const message = await channel.send(payload);

    const collection = await this.collection();
    const updated = await collection.findOneAndUpdate(
      { _id: record.id },
      {
        $set: {
          notification_channel_id: channel.id,
          notification_message_id: message.id,
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    return toScheduledUnban(afterDocument(updated));
  }

  async updateScheduledUnbanMessage(record, guild) {
    if (!record.notificationChannelId || !record.notificationMessageId) return record;

    const channel = await this.resolveGuildChannel(guild, record.notificationChannelId);
    if (!channel?.messages) return record;

    const message = await channel.messages.fetch(record.notificationMessageId).catch(() => null);
    if (!message?.edit) return record;

    const user = await this.resolveUser(record.userId);
    const banReason = await this.fetchBanReason(guild, record.userId);
    const payload = await buildUnbanNotificationPayload(
      record,
      user,
      guild,
      banReason,
      "scheduled",
    );

    await message.edit(payload).catch(() => null);
    return record;
  }

  // Schedules the ban AND sends the initial grey Components V2 message to the room.
  async scheduleAndPost({
    days,
    guild,
    requestedById,
    userId,
    reason = null,
    proofUrl = null,
    isPermanent = false,
  }) {
    const record = await this.schedule({
      days,
      guildId: guild.id,
      guildName: guild.name,
      requestedById,
      userId,
      reason,
      proofUrl,
      isPermanent,
    });

    const posted = await this.postScheduledUnban(record, guild);
    return { record: posted, user: await this.resolveUser(userId) };
  }

  async record(recordId) {
    const collection = await this.collection();
    return toScheduledUnban(await collection.findOne({ _id: recordId }));
  }

  async activeRecordForUser(guildId, userId) {
    const collection = await this.collection();
    return toScheduledUnban(
      await collection.findOne(
        { guild_id: guildId, status: { $in: ["SCHEDULED", "NOTIFIED"] }, user_id: userId },
        { sort: { due_at: 1 } },
      ),
    );
  }

  async canUnbanRequest(recordId) {
    const collection = await this.canUnbanRequestCollection();
    return toCanUnbanRequest(await collection.findOne({ _id: recordId }));
  }

  async createCanUnbanRequest({ guild, reason, requestedById, userId }) {
    const scheduled = await this.activeRecordForUser(guild.id, userId);
    const now = new Date();
    const requestId = newDocumentId();

    await ensureGuildAndUsers(this.app.mongo, guild.id, guild.name, [requestedById, userId]);
    const collection = await this.canUnbanRequestCollection();
    await collection.insertOne({
      _id: requestId,
      already_unbanned: false,
      approvals: [],
      created_at: now,
      decided_at: null,
      decided_by_id: null,
      guild_id: guild.id,
      notification_channel_id: null,
      notification_message_id: null,
      original_due_at: scheduled?.dueAt ?? null,
      reason: cleanReason(reason),
      rejection_reason: null,
      requested_by_id: requestedById,
      scheduled_unban_id: scheduled?.id ?? null,
      status: "PENDING",
      updated_at: now,
      user_id: userId,
    });

    const request = await this.canUnbanRequest(requestId);
    const channel = await this.resolveGuildChannel(guild, UNBAN_NOTIFICATION_CHANNEL_ID);
    if (!channel?.send) throw new DomainRuleError("لم أستطع الوصول لروم طلبات فك البان.");

    const user = await this.resolveUser(userId);
    const payload = await buildCanUnbanPayload(request, user, guild, "pending", {
      approvalCount: 0,
      mentionRoleId: UNBAN_ACTION_ROLE_ID,
    });
    const message = await channel.send(payload);

    const updated = await collection.findOneAndUpdate(
      { _id: request.id },
      {
        $set: {
          notification_channel_id: channel.id,
          notification_message_id: message.id,
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    return toCanUnbanRequest(afterDocument(updated));
  }

  async dispatchDueNotifications(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const collection = await this.collection();
      const documents = await collection
        .find({ due_at: { $lte: now }, status: "SCHEDULED" })
        .sort({ due_at: 1 })
        .limit(25)
        .toArray();
      const records = documents.map(toScheduledUnban);
      for (const record of records) {
        await this.sendDueNotification(record).catch((error) =>
          this.app.logger.warn(
            { error, recordId: record.id, guildId: record.guildId, userId: record.userId },
            "could not send scheduled unban notification",
          ),
        );
      }
    } finally {
      this.running = false;
    }
  }

  async sendDueNotification(record) {
    const fresh = await this.record(record.id);
    if (!fresh || fresh.status !== "SCHEDULED" || fresh.dueAt.getTime() > Date.now()) return null;

    const guild = await this.resolveGuild(fresh.guildId);
    const user = await this.resolveUser(fresh.userId);
    const banReason = await this.fetchBanReason(guild, fresh.userId);
    const payload = await buildUnbanNotificationPayload(fresh, user, guild, banReason, "due", {
      mentionRoleId: UNBAN_ACTION_ROLE_ID,
    });

    let channel, message;

    if (fresh.notificationChannelId && fresh.notificationMessageId) {
      // Edit existing scheduled message to "due" state
      channel = await this.resolveGuildChannel(guild, fresh.notificationChannelId);
      const existingMsg = await channel?.messages
        ?.fetch(fresh.notificationMessageId)
        .catch(() => null);
      if (existingMsg?.edit) {
        await existingMsg.edit(payload);
        message = existingMsg;
      } else {
        // Message not found – send fresh
        channel = await this.resolveGuildChannel(guild, UNBAN_NOTIFICATION_CHANNEL_ID);
        if (!channel?.send) throw new DomainRuleError("لم أستطع الوصول لروم إشعارات فك البان.");
        message = await channel.send(payload);
      }
    } else {
      channel = await this.resolveGuildChannel(guild, UNBAN_NOTIFICATION_CHANNEL_ID);
      if (!channel?.send) throw new DomainRuleError("لم أستطع الوصول لروم إشعارات فك البان.");
      message = await channel.send(payload);
    }

    const collection = await this.collection();
    const result = await collection.findOneAndUpdate(
      { _id: fresh.id },
      {
        $set: {
          notification_channel_id: channel?.id ?? fresh.notificationChannelId,
          notification_message_id: message?.id ?? fresh.notificationMessageId,
          notified_at: new Date(),
          status: "NOTIFIED",
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    return toScheduledUnban(afterDocument(result));
  }

  async complete(recordId, actorId) {
    const record = await this.record(recordId);
    if (!record) throw new DomainRuleError("طلب فك البان غير موجود.");

    const guild = await this.resolveGuild(record.guildId);
    let alreadyUnbanned = false;
    try {
      await guild.bans.remove(record.userId, `Scheduled unban approved by ${actorId}`);
    } catch (error) {
      if (error.code === 10026) alreadyUnbanned = true;
      else throw error;
    }

    const collection = await this.collection();
    const result = await collection.findOneAndUpdate(
      { _id: record.id },
      {
        $set: {
          completed_at: new Date(),
          completed_by_id: actorId,
          status: "COMPLETED",
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    const updated = toScheduledUnban(afterDocument(result));

    return {
      alreadyUnbanned,
      record: updated,
      user: await this.resolveUser(record.userId),
    };
  }

  async approveCanUnbanRequest(recordId, actorId) {
    const request = await this.canUnbanRequest(recordId);
    if (!request) throw new DomainRuleError("طلب تسريع فك البان غير موجود.");
    if (request.status !== "PENDING") {
      return { record: request, user: await this.resolveUser(request.userId), alreadyDone: true };
    }

    // Prevent duplicate votes
    const { isDev } = require("../../../interactions/policies");
    const isDeveloper = isDev(actorId, this.app);

    const currentApprovals = request.approvals ?? [];
    if (!isDeveloper && currentApprovals.includes(actorId)) {
      throw new DomainRuleError("سبق وسجلت موافقتك على هذا الطلب.");
    }

    const newApprovals = isDeveloper ? currentApprovals : [...currentApprovals, actorId];
    const isComplete = isDeveloper || newApprovals.length >= REQUIRED_APPROVALS;
    const requests = await this.canUnbanRequestCollection();

    if (isComplete) {
      const guild = await this.resolveGuild(request.guildId);
      let alreadyUnbanned = false;
      try {
        await guild.bans.remove(request.userId, `Can-unban approved by ${newApprovals.join(", ")}`);
      } catch (error) {
        if (error.code === 10026) alreadyUnbanned = true;
        else throw error;
      }

      const now = new Date();
      const result = await requests.findOneAndUpdate(
        { _id: request.id },
        {
          $set: {
            already_unbanned: alreadyUnbanned,
            approvals: newApprovals,
            decided_at: now,
            decided_by_id: actorId,
            status: "APPROVED",
            updated_at: now,
          },
        },
        { returnDocument: "after" },
      );
      const updated = toCanUnbanRequest(afterDocument(result));

      if (updated.scheduledUnbanId) {
        await this.markScheduledUnbanCompleted(updated.scheduledUnbanId, actorId).catch((error) =>
          this.app.logger.warn(
            { error, requestId: updated.id, scheduledUnbanId: updated.scheduledUnbanId },
            "could not complete scheduled unban after can-unban approval",
          ),
        );
      }
      return {
        record: updated,
        user: await this.resolveUser(request.userId),
        approvalCount: newApprovals.length,
        isComplete: true,
        alreadyDone: false,
      };
    } else {
      // Just register the vote
      const result = await requests.findOneAndUpdate(
        { _id: request.id },
        { $set: { approvals: newApprovals, updated_at: new Date() } },
        { returnDocument: "after" },
      );
      return {
        record: toCanUnbanRequest(afterDocument(result)),
        user: await this.resolveUser(request.userId),
        approvalCount: newApprovals.length,
        isComplete: false,
        alreadyDone: false,
      };
    }
  }

  async rejectCanUnbanRequest(recordId, actorId, reason = null) {
    const request = await this.canUnbanRequest(recordId);
    if (!request) throw new DomainRuleError("طلب تسريع فك البان غير موجود.");
    if (request.status !== "PENDING") {
      return { record: request, user: await this.resolveUser(request.userId) };
    }

    const collection = await this.canUnbanRequestCollection();
    const result = await collection.findOneAndUpdate(
      { _id: request.id },
      {
        $set: {
          decided_at: new Date(),
          decided_by_id: actorId,
          rejection_reason: reason ? String(reason).trim().slice(0, 1000) : null,
          status: "REJECTED",
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    return {
      record: toCanUnbanRequest(afterDocument(result)),
      user: await this.resolveUser(request.userId),
    };
  }

  // Accumulate early-release approvals (before due date). When 3 are reached, completes.
  async addEarlyApproval(recordId, actorId) {
    const record = await this.record(recordId);
    if (!record) throw new DomainRuleError("طلب فك البان غير موجود.");
    if (record.status !== "SCHEDULED" && record.status !== "NOTIFIED") {
      throw new DomainRuleError("هذا الطلب غير نشط.");
    }

    const { isDev } = require("../../../interactions/policies");
    const isDeveloper = isDev(actorId, this.app);

    const current = record.earlyApprovals ?? [];
    if (!isDeveloper && current.includes(actorId)) {
      throw new DomainRuleError("سبق وسجلت موافقتك المبكرة على هذا الطلب.");
    }

    const newApprovals = isDeveloper ? current : [...current, actorId];
    const isComplete = isDeveloper || newApprovals.length >= REQUIRED_APPROVALS;
    const collection = await this.collection();

    if (isComplete) {
      const guild = await this.resolveGuild(record.guildId);
      let alreadyUnbanned = false;
      try {
        await guild.bans.remove(
          record.userId,
          `Early unban approved by ${newApprovals.join(", ")}`,
        );
      } catch (error) {
        if (error.code === 10026) alreadyUnbanned = true;
        else throw error;
      }

      const result = await collection.findOneAndUpdate(
        { _id: record.id },
        {
          $set: {
            completed_at: new Date(),
            completed_by_id: actorId,
            early_approvals: newApprovals,
            status: "COMPLETED",
            updated_at: new Date(),
          },
        },
        { returnDocument: "after" },
      );
      return {
        alreadyUnbanned,
        record: toScheduledUnban(afterDocument(result)),
        user: await this.resolveUser(record.userId),
        approvalCount: newApprovals.length,
        isComplete: true,
      };
    } else {
      const result = await collection.findOneAndUpdate(
        { _id: record.id },
        { $set: { early_approvals: newApprovals, updated_at: new Date() } },
        { returnDocument: "after" },
      );
      const updated = toScheduledUnban(afterDocument(result));
      return {
        record: updated,
        user: await this.resolveUser(record.userId),
        approvalCount: newApprovals.length,
        isComplete: false,
      };
    }
  }

  async markScheduledUnbanCompleted(recordId, actorId) {
    const collection = await this.collection();
    const result = await collection.findOneAndUpdate(
      { _id: recordId },
      {
        $set: {
          completed_at: new Date(),
          completed_by_id: actorId,
          status: "COMPLETED",
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    return toScheduledUnban(afterDocument(result));
  }

  async extend(recordId, days, actorId) {
    const extraDays = normalizeDays(days);
    const record = await this.record(recordId);
    if (!record) throw new DomainRuleError("طلب فك البان غير موجود.");

    const baseTime = Math.max(Date.now(), new Date(record.dueAt).getTime());
    const dueAt = new Date(baseTime + extraDays * DAY_MS);
    const collection = await this.collection();
    const result = await collection.findOneAndUpdate(
      { _id: record.id },
      {
        $inc: { duration_days: extraDays, extension_count: 1 },
        $set: {
          completed_at: null,
          completed_by_id: null,
          due_at: dueAt,
          early_approvals: [],
          last_extended_by_id: actorId,
          last_extended_days: extraDays,
          notified_at: null,
          status: "SCHEDULED",
          updated_at: new Date(),
        },
      },
      { returnDocument: "after" },
    );
    const updated = toScheduledUnban(afterDocument(result));

    await this.editStoredNotification(updated, "extended").catch((error) =>
      this.app.logger.warn({ error, recordId }, "could not edit extended unban notification"),
    );

    return {
      extraDays,
      record: updated,
      user: await this.resolveUser(record.userId),
    };
  }

  assertCanUseActions(member) {
    const { isDev } = require("../../../interactions/policies");
    if (isDev(member?.id, this.app)) return;
    if (!member?.roles?.cache?.has(UNBAN_ACTION_ROLE_ID)) {
      throw new PermissionError("الزرار ده متاح فقط للرول المسموح لها بإدارة فك البان.");
    }
  }

  addReasonModal(recordId) {
    return new ModalBuilder()
      .setCustomId(unbanCustomId("add_reason_submit", recordId))
      .setTitle("إضافة سبب للبان")
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("ban_reason")
            .setLabel("السبب الجديد")
            .setPlaceholder("اكتب سبب البان الجديد هنا...")
            .setRequired(true)
            .setStyle(TextInputStyle.Paragraph)
            .setMaxLength(500),
        ),
      );
  }

  extensionModal(recordId) {
    return new ModalBuilder()
      .setCustomId(unbanCustomId("extend", recordId))
      .setTitle("تزويد مدة البان")
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId(UNBAN_EXTENSION_DAYS_INPUT_ID)
            .setLabel("عدد الأيام الإضافية")
            .setPlaceholder("مثال: 7 أو 14 أو 365")
            .setRequired(true)
            .setStyle(TextInputStyle.Short),
        ),
      );
  }

  canUnbanRejectModal(requestId) {
    return new ModalBuilder()
      .setCustomId(canUnbanCustomId("reject", requestId))
      .setTitle("سبب رفض طلب تسريع فك البان")
      .addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId("reject_reason")
            .setLabel("سبب الرفض")
            .setPlaceholder("اكتب سبب الرفض هنا...")
            .setRequired(true)
            .setStyle(TextInputStyle.Paragraph)
            .setMaxLength(500),
        ),
      );
  }

  // Builds the full Components V2 + canvas payload for a scheduled unban record
  async buildUnbanPayload(record, state, options = {}) {
    const guild = await this.resolveGuild(record.guildId);
    const user = await this.resolveUser(record.userId);
    const banReason = await this.fetchBanReason(guild, record.userId);
    return buildUnbanNotificationPayload(record, user, guild, banReason, state, options);
  }

  // Builds the Components V2 payload for a canunban request
  async buildCanUnbanPayloadFor(request, state, options = {}) {
    const guild = await this.resolveGuild(request.guildId);
    const user = await this.resolveUser(request.userId);
    return buildCanUnbanPayload(request, user, guild, state, options);
  }

  // Fetches the Discord ban reason for a user (returns null if not banned or error)
  async fetchBanReason(guild, userId) {
    try {
      const ban = await guild.bans.fetch(userId);
      return ban?.reason ?? null;
    } catch {
      return null;
    }
  }

  unbanActionRow(recordId, { disabled = false } = {}) {
    return new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(unbanCustomId("extend", recordId))
        .setLabel("تزويد المدة")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(disabled),
      new ButtonBuilder()
        .setCustomId(unbanCustomId("release", recordId))
        .setLabel("فك البان")
        .setStyle(ButtonStyle.Success)
        .setDisabled(disabled),
    );
  }

  canUnbanActionRow(recordId, { disabled = false } = {}) {
    return new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(canUnbanCustomId("approve", recordId))
        .setLabel("قبول الطلب")
        .setStyle(ButtonStyle.Success)
        .setDisabled(disabled),
      new ButtonBuilder()
        .setCustomId(canUnbanCustomId("reject", recordId))
        .setLabel("رفض الطلب")
        .setStyle(ButtonStyle.Danger)
        .setDisabled(disabled),
    );
  }

  notificationEmbed(record, user, state) {
    const dueUnix = Math.floor(new Date(record.dueAt).getTime() / 1000);
    const statusText = {
      completed: "تم فك البان",
      due: "ميعاد فك البان وصل",
      extended: "تم تزويد المدة",
      missing: "العضو لم يكن محظورا",
    }[state];
    const color = {
      completed: 0x57f287,
      due: 0xed4245,
      extended: 0xfaa61a,
      missing: 0xfee75c,
    }[state];

    const embed = new EmbedBuilder()
      .setColor(color ?? 0x2b2d31)
      .setTitle(statusText ?? "تنبيه فك بان")
      .setDescription(`العضو: <@${record.userId}>`)
      .addFields(
        { name: "User ID", value: `\`${record.userId}\``, inline: true },
        { name: "المدة المسجلة", value: `\`${record.durationDays} يوم\``, inline: true },
        { name: "معاد الفك", value: `<t:${dueUnix}:F>\n<t:${dueUnix}:R>`, inline: false },
        { name: "تم التسجيل بواسطة", value: `<@${record.requestedById}>`, inline: true },
      )
      .setTimestamp();

    if (record.lastExtendedById) {
      embed.addFields({
        name: "آخر تزويد بواسطة",
        value: `<@${record.lastExtendedById}>`,
        inline: true,
      });
    }
    if (record.completedById) {
      embed.addFields({
        name: "تم فك البان بواسطة",
        value: `<@${record.completedById}>`,
        inline: true,
      });
    }
    if (user?.displayAvatarURL) {
      embed.setThumbnail(user.displayAvatarURL({ extension: "png", size: 512 }));
    }
    return embed;
  }

  canUnbanRequestEmbed(record, user, state) {
    const statusText = {
      approved: record.alreadyUnbanned ? "تم قبول الطلب - العضو لم يكن محظورا" : "تم قبول الطلب",
      pending: "طلب تسريع فك البان",
      rejected: "تم رفض الطلب",
    }[state];
    const color = {
      approved: record.alreadyUnbanned ? 0xfee75c : 0x57f287,
      pending: 0x5865f2,
      rejected: 0xed4245,
    }[state];
    const embed = new EmbedBuilder()
      .setColor(color ?? 0x2b2d31)
      .setTitle(statusText ?? "طلب تسريع فك البان")
      .setDescription(`العضو: <@${record.userId}>`)
      .addFields(
        { name: "User ID", value: `\`${record.userId}\``, inline: true },
        { name: "طالب التسريع", value: `<@${record.requestedById}>`, inline: true },
        {
          name: "السبب",
          value: record.reason ? record.reason.slice(0, 1024) : "`لم يتم كتابة سبب`",
          inline: false,
        },
      )
      .setTimestamp();

    if (record.originalDueAt) {
      const dueUnix = Math.floor(new Date(record.originalDueAt).getTime() / 1000);
      embed.addFields({
        name: "ميعاد الفك المسجل",
        value: `<t:${dueUnix}:F>\n<t:${dueUnix}:R>`,
        inline: false,
      });
    } else {
      embed.addFields({
        name: "ميعاد مسجل",
        value: "`لا يوجد /setunban نشط لهذا العضو`",
        inline: false,
      });
    }
    if (record.decidedById) {
      embed.addFields({
        name: state === "rejected" ? "تم الرفض بواسطة" : "تم القبول بواسطة",
        value: `<@${record.decidedById}>`,
        inline: true,
      });
    }
    if (record.decidedAt) {
      embed.addFields({
        name: "وقت القرار",
        value: `<t:${Math.floor(new Date(record.decidedAt).getTime() / 1000)}:F>`,
        inline: true,
      });
    }
    if (user?.displayAvatarURL) {
      embed.setThumbnail(user.displayAvatarURL({ extension: "png", size: 512 }));
    }
    return embed;
  }

  async editStoredNotification(record, state) {
    if (!record.notificationChannelId || !record.notificationMessageId) return null;
    const guild = await this.resolveGuild(record.guildId).catch(() => null);
    if (!guild) return null;
    const channel = await this.resolveGuildChannel(guild, record.notificationChannelId);
    const message = await channel?.messages?.fetch(record.notificationMessageId).catch(() => null);
    if (!message?.edit) return null;
    const payload = await this.buildUnbanPayload(record, state);
    return message.edit(payload).catch(() => null);
  }

  // Edits the stored notification message for a canunban request
  async editStoredCanUnbanNotification(request, state, options = {}) {
    if (!request.notificationChannelId || !request.notificationMessageId) return null;
    const guild = await this.resolveGuild(request.guildId).catch(() => null);
    if (!guild) return null;
    const channel = await this.resolveGuildChannel(guild, request.notificationChannelId);
    const message = await channel?.messages?.fetch(request.notificationMessageId).catch(() => null);
    if (!message?.edit) return null;
    const user = await this.resolveUser(request.userId);
    const payload = await buildCanUnbanPayload(request, user, guild, state, {
      ...options,
      disabled: true,
    });
    return message.edit(payload).catch(() => null);
  }

  async resolveGuild(guildId) {
    const guild =
      this.app.client.guilds.cache.get(guildId) ??
      (await this.app.client.guilds.fetch(guildId).catch(() => null));
    if (!guild) throw new DomainRuleError("لم أستطع الوصول للسيرفر الخاص بطلب فك البان.");
    return guild;
  }

  async resolveGuildChannel(guild, channelId) {
    return guild.channels.cache.get(channelId) ?? guild.channels.fetch(channelId).catch(() => null);
  }

  async resolveUser(userId) {
    return (
      this.app.client.users.cache.get(userId) ??
      (await this.app.client.users.fetch(userId).catch(() => null))
    );
  }
}

function unbanCustomId(action, recordId) {
  return buildCustomId({ action, feature: "unban", module: "community", payload: recordId });
}

function canUnbanCustomId(action, recordId) {
  return buildCustomId({ action, feature: "canunban", module: "community", payload: recordId });
}

function normalizeDays(value) {
  const days = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
    throw new DomainRuleError(`المدة لازم تكون رقم أيام من 1 لحد ${MAX_DAYS} يوم.`);
  }
  return days;
}

function cleanReason(value) {
  const reason = String(value ?? "").trim();
  return reason ? reason.slice(0, 1000) : null;
}

module.exports = {
  REQUIRED_APPROVALS,
  ScheduledUnbanService,
  UNBAN_ACTION_ROLE_ID,
  UNBAN_EXTENSION_DAYS_INPUT_ID,
  UNBAN_NOTIFICATION_CHANNEL_ID,
};
