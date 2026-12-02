const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} = require("discord.js");
const {
  BOT_EMOJIS,
  BUTTONS,
  INPUTS,
  MODALS,
  PRIVACY_OPTION_EMOJIS,
  SELECT_MENUS,
  emojiText,
  legacyT,
} = require("../../utils/panel");

module.exports = {
  kind: "button",
  route: { module: "tempvc", feature: "legacy", action: "button" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const id = customId.payload;
    const service = app.services.tempVoice;

    if (id.startsWith("btn_dm_block_inviter_")) {
      const inviterId = id.replace("btn_dm_block_inviter_", "");
      await service.blockInviteFrom(interaction.user.id, inviterId);
      await responder.reply({
        content: legacyT(interaction, "commands.invite.block_inviter_success"),
        visibility: "private",
      });
      return;
    }
    if (id === "btn_dm_block_invites") {
      await service.blockAllInvites(interaction.user.id);
      await responder.reply({
        content: legacyT(interaction, "commands.invite.block_all_success"),
        visibility: "private",
      });
      return;
    }

    if (id.startsWith("force_claim_confirm_")) {
      await service.forceClaim(interaction, id.replace("force_claim_confirm_", ""));
      await interaction.update({
        content: legacyT(interaction, "commands.claim.force_success"),
        components: [],
      });
      return;
    }
    if (id.startsWith("force_claim_cancel_")) {
      await interaction.update({
        content: legacyT(interaction, "commands.claim.force_cancelled"),
        components: [],
      });
      return;
    }
    if (id.startsWith("btn_delete_room_confirm_")) {
      const channelId = id.replace("btn_delete_room_confirm_", "");
      await interaction.update({
        content: legacyT(interaction, "delete_room.deleting"),
        embeds: [],
        components: [],
      });
      await service.deleteRoom(interaction.guild, channelId, interaction.user.id, "panel-confirm");
      return;
    }
    if (id.startsWith("btn_clear_chat_confirm_")) {
      const channelId = id.replace("btn_clear_chat_confirm_", "");
      const room = await service.room(channelId);
      if (!room) {
        await responder.reply({
          content: legacyT(interaction, "delete_room.not_found"),
          visibility: "private",
        });
        return;
      }
      await interaction.update({
        content: legacyT(interaction, "commands.delete_chat.clearing"),
        embeds: [],
        components: [],
      });
      await service.clearChat(interaction, room);
      await service.sendOrRefreshPanel(interaction.guild, room);
      await interaction.followUp({
        content: `${emojiText(BOT_EMOJIS.clearChat)} ${legacyT(
          interaction,
          "commands.delete_chat.success",
        )}`,
        ephemeral: true,
      });
      return;
    }

    if ([BUTTONS.PANEL_BASIC, BUTTONS.PANEL_AUTHOR, BUTTONS.PANEL_FOOTER].includes(id)) {
      await handlePanelEditButton(service, interaction, id);
      return;
    }
    if (id === BUTTONS.PANEL_EMOJIS) {
      const locale = await service.guildLocale(interaction.guildId);
      if (!(await service.isPrivilegedAdmin(interaction))) {
        await responder.reply({
          content: legacyT(locale, "commands.panel.only_owner_emoji"),
          visibility: "private",
        });
        return;
      }
      const row = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(SELECT_MENUS.EMOJI_SOURCE)
          .setPlaceholder(legacyT(locale, "commands.panel.picker_source_placeholder"))
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel(legacyT(locale, "commands.panel.picker_source_bot_label"))
              .setDescription(legacyT(locale, "commands.panel.picker_source_bot_desc"))
              .setValue("source_bot")
              .setEmoji(BOT_EMOJIS.ves),
            new StringSelectMenuOptionBuilder()
              .setLabel(legacyT(locale, "commands.panel.picker_source_server_label"))
              .setDescription(legacyT(locale, "commands.panel.picker_source_server_desc"))
              .setValue("source_server")
              .setEmoji(BOT_EMOJIS.privacy),
          ),
      );
      await responder.reply({
        content: legacyT(locale, "commands.panel.picker_source_content"),
        components: [row],
        visibility: "private",
      });
      return;
    }

    if (id === BUTTONS.CLAIM) {
      await handleClaimButton(service, interaction, responder);
      return;
    }

    const { room, channel } = await service.resolveManagedRoom(interaction);
    if (id === BUTTONS.RENAME) {
      await showSingleInputModal(
        interaction,
        MODALS.RENAME,
        "modals.rename.title",
        INPUTS.NAME,
        "modals.rename.label",
        "modals.rename.placeholder",
      );
      return;
    }
    if (id === BUTTONS.LIMIT) {
      await showSingleInputModal(
        interaction,
        MODALS.LIMIT,
        "modals.limit.title",
        INPUTS.LIMIT,
        "modals.limit.label",
        "modals.limit.placeholder",
      );
      return;
    }
    if (id === BUTTONS.BAN) {
      await showSingleInputModal(
        interaction,
        MODALS.BAN,
        "modals.ban.title",
        INPUTS.BAN,
        "modals.ban.label",
        "modals.ban.placeholder",
      );
      return;
    }
    if (id === BUTTONS.UNBAN) {
      await showSingleInputModal(
        interaction,
        MODALS.UNBAN,
        "modals.unban.title",
        INPUTS.UNBAN,
        "modals.unban.label",
        "modals.unban.placeholder",
      );
      return;
    }
    if (id === BUTTONS.PRIVACY) {
      await responder.reply({ components: [privacyRow(interaction)], visibility: "private" });
      return;
    }
    if (id === BUTTONS.TRUST || id === BUTTONS.INVITE) {
      const selectId = id === BUTTONS.TRUST ? SELECT_MENUS.TRUST : SELECT_MENUS.INVITE;
      const modalKey = id === BUTTONS.TRUST ? "trust" : "invite";
      const row = new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
          .setCustomId(selectId)
          .setPlaceholder(legacyT(interaction, `modals.${modalKey}.label`))
          .setMinValues(1)
          .setMaxValues(10),
      );
      await responder.reply({
        content: `${emojiText(id === BUTTONS.TRUST ? BOT_EMOJIS.trust : BOT_EMOJIS.invite)} ${legacyT(
          interaction,
          `modals.${modalKey}.title`,
        )}:`,
        components: [row],
        visibility: "private",
      });
      return;
    }
    if (id === BUTTONS.UNTRUST) {
      await sendExistingMemberSelect(
        interaction,
        responder,
        room.trustedUserIds ?? [],
        SELECT_MENUS.UNTRUST,
        {
          empty: "commands.untrust.no_members",
          content: "commands.untrust.select_prompt",
          placeholder: "modals.untrust.placeholder",
          emoji: BOT_EMOJIS.untrust,
        },
      );
      return;
    }
    if (id === BUTTONS.KICK) {
      const ids = channel.members
        .filter(
          (member) =>
            !member.user.bot && member.id !== interaction.user.id && member.id !== room.ownerId,
        )
        .map((member) => member.id);
      await sendExistingMemberSelect(interaction, responder, ids, SELECT_MENUS.KICK, {
        empty: "commands.kick.no_members",
        content: "modals.kick.title",
        placeholder: "modals.kick.label",
        emoji: BOT_EMOJIS.kick,
      });
      return;
    }
    if (id === BUTTONS.TRANSFER) {
      if (room.ownerId !== interaction.user.id && !(await service.isPrivilegedAdmin(interaction))) {
        await responder.reply({
          content: legacyT(interaction, "errors.not_owner"),
          visibility: "private",
        });
        return;
      }
      const row = new ActionRowBuilder().addComponents(
        new UserSelectMenuBuilder()
          .setCustomId(SELECT_MENUS.TRANSFER)
          .setPlaceholder(legacyT(interaction, "modals.transfer.label"))
          .setMinValues(1)
          .setMaxValues(1),
      );
      await responder.reply({
        content: `${emojiText(BOT_EMOJIS.transfer)} ${legacyT(interaction, "modals.transfer.title")}:`,
        components: [row],
        visibility: "private",
      });
      return;
    }
    if (id === BUTTONS.LOCK) {
      const updated = await service.updateRoom(
        interaction,
        room,
        channel,
        { locked: !room.locked },
        "TEMPVC_LOCK_TOGGLE",
      );
      const key = updated.locked ? "privacy.menu.lock_success" : "privacy.menu.unlock_success";
      await responder.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2d31)
            .setDescription(legacyT(interaction, key, { channel: `<#${channel.id}>` })),
        ],
        visibility: "private",
      });
      return;
    }
    if (id === BUTTONS.CANCEL) {
      await responder.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2d31)
            .setDescription(legacyT(interaction, "delete_room.confirm_prompt")),
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`btn_delete_room_confirm_${channel.id}`)
              .setEmoji(BOT_EMOJIS.cancel)
              .setStyle(ButtonStyle.Secondary),
          ),
        ],
        visibility: "private",
      });
      return;
    }
    if (id === BUTTONS.DELETE_CHAT) {
      await responder.reply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2d31)
            .setDescription(legacyT(interaction, "commands.delete_chat.confirm_prompt")),
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`btn_clear_chat_confirm_${channel.id}`)
              .setEmoji(BOT_EMOJIS.cancel)
              .setStyle(ButtonStyle.Secondary),
          ),
        ],
        visibility: "private",
      });
      return;
    }

    await responder.reply({
      content: legacyT(interaction, "errors.unknown_button"),
      visibility: "private",
    });
  },
};

async function handlePanelEditButton(service, interaction, id) {
  const locale = await service.guildLocale(interaction.guildId);
  if (!(await service.isPrivilegedAdmin(interaction))) {
    await interaction.reply({
      content: legacyT(locale, "commands.panel.preview_not_owner"),
      ephemeral: true,
    });
    return;
  }
  const panel = await service.globalPanel();
  if (id === BUTTONS.PANEL_BASIC) {
    await showPanelModal(
      locale,
      interaction,
      MODALS.PANEL_BASIC,
      "commands.panel.basic_modal_title",
      [
        [
          INPUTS.PANEL_TITLE,
          "commands.panel.field_title",
          "commands.panel.placeholder_title",
          panel.title || "",
          TextInputStyle.Short,
        ],
        [
          INPUTS.PANEL_DESC,
          "commands.panel.field_desc",
          "commands.panel.placeholder_desc",
          panel.description || "",
          TextInputStyle.Paragraph,
        ],
        [
          INPUTS.PANEL_COLOR,
          "commands.panel.field_color",
          "commands.panel.placeholder_color",
          panel.color || "",
          TextInputStyle.Short,
        ],
      ],
    );
  } else if (id === BUTTONS.PANEL_AUTHOR) {
    await showPanelModal(
      locale,
      interaction,
      MODALS.PANEL_AUTHOR,
      "commands.panel.author_modal_title",
      [
        [
          INPUTS.PANEL_AUTH_NAME,
          "commands.panel.field_author_name",
          "commands.panel.placeholder_author_name",
          panel.authorName || "",
          TextInputStyle.Short,
        ],
        [
          INPUTS.PANEL_AUTH_ICON,
          "commands.panel.field_author_icon",
          "commands.panel.placeholder_author_icon",
          panel.authorIcon || "",
          TextInputStyle.Short,
        ],
      ],
    );
  } else if (id === BUTTONS.PANEL_FOOTER) {
    await showPanelModal(
      locale,
      interaction,
      MODALS.PANEL_FOOTER,
      "commands.panel.footer_modal_title",
      [
        [
          INPUTS.PANEL_FOOT_TEXT,
          "commands.panel.field_footer_text",
          "commands.panel.placeholder_footer_text",
          panel.footerText || "",
          TextInputStyle.Short,
        ],
        [
          INPUTS.PANEL_FOOT_ICON,
          "commands.panel.field_footer_icon",
          "commands.panel.placeholder_footer_icon",
          panel.footerIcon || "",
          TextInputStyle.Short,
        ],
      ],
    );
  }
}

async function handleClaimButton(service, interaction, responder) {
  const channel = interaction.member?.voice?.channel;
  if (!channel) {
    await responder.reply({
      content: legacyT(interaction, "errors.not_in_voice"),
      visibility: "private",
    });
    return;
  }
  const room = await service.room(channel.id);
  if (!room) {
    await responder.reply({
      content: legacyT(interaction, "commands.claim.not_temp"),
      visibility: "private",
    });
    return;
  }
  if (channel.members.has(room.ownerId)) {
    if (!(await service.isPrivilegedAdmin(interaction))) {
      await responder.reply({
        content: legacyT(interaction, "commands.claim.owner_present"),
        visibility: "private",
      });
      return;
    }
    await responder.reply({
      content: legacyT(interaction, "commands.claim.force_prompt"),
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId(`force_claim_confirm_${channel.id}`)
            .setLabel(legacyT(interaction, "commands.claim.force_confirm"))
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId(`force_claim_cancel_${channel.id}`)
            .setLabel(legacyT(interaction, "commands.claim.force_cancel"))
            .setStyle(ButtonStyle.Danger),
        ),
      ],
      visibility: "private",
    });
    return;
  }
  await service.claim(interaction);
  await responder.reply({
    content: legacyT(interaction, "commands.claim.success"),
    visibility: "public",
  });
}

function privacyRow(interaction) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(SELECT_MENUS.PRIVACY)
      .setPlaceholder(legacyT(interaction, "privacy.menu.placeholder"))
      .addOptions(
        option(
          interaction,
          "privacy.menu.hide_label",
          "privacy.menu.hide_desc",
          "hide_channel",
          PRIVACY_OPTION_EMOJIS.hide_channel,
        ),
        option(
          interaction,
          "privacy.menu.show_label",
          "privacy.menu.show_desc",
          "show_channel",
          PRIVACY_OPTION_EMOJIS.show_channel,
        ),
        option(
          interaction,
          "privacy.menu.lock_label",
          "privacy.menu.lock_desc",
          "lock_channel",
          PRIVACY_OPTION_EMOJIS.lock_channel,
        ),
        option(
          interaction,
          "privacy.menu.unlock_label",
          "privacy.menu.unlock_desc",
          "unlock_channel",
          PRIVACY_OPTION_EMOJIS.unlock_channel,
        ),
        option(
          interaction,
          "privacy.menu.private_chat_label",
          "privacy.menu.private_chat_desc",
          "private_chat",
          PRIVACY_OPTION_EMOJIS.private_chat,
        ),
        option(
          interaction,
          "privacy.menu.public_chat_label",
          "privacy.menu.public_chat_desc",
          "public_chat",
          PRIVACY_OPTION_EMOJIS.public_chat,
        ),
      ),
  );
}

function option(interaction, labelKey, descriptionKey, value, emoji) {
  return new StringSelectMenuOptionBuilder()
    .setLabel(legacyT(interaction, labelKey))
    .setDescription(legacyT(interaction, descriptionKey))
    .setValue(value)
    .setEmoji(emoji);
}

async function sendExistingMemberSelect(interaction, responder, ids, customId, options) {
  if (!ids.length) {
    await responder.reply({ content: legacyT(interaction, options.empty), visibility: "private" });
    return;
  }
  const choices = [];
  for (const id of ids.slice(0, 25)) {
    const member = await interaction.guild.members.fetch(id).catch(() => null);
    choices.push(
      new StringSelectMenuOptionBuilder()
        .setLabel((member?.displayName || member?.user?.username || `User ID: ${id}`).slice(0, 100))
        .setDescription((member?.user?.tag || id).slice(0, 100))
        .setValue(id)
        .setEmoji(options.emoji),
    );
  }
  await responder.reply({
    content: legacyT(interaction, options.content),
    components: [
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(customId)
          .setPlaceholder(legacyT(interaction, options.placeholder))
          .addOptions(choices),
      ),
    ],
    visibility: "private",
  });
}

async function showSingleInputModal(
  interaction,
  modalId,
  titleKey,
  inputId,
  labelKey,
  placeholderKey,
) {
  const modal = new ModalBuilder().setCustomId(modalId).setTitle(legacyT(interaction, titleKey));
  modal.addComponents(
    new ActionRowBuilder().addComponents(
      new TextInputBuilder()
        .setCustomId(inputId)
        .setLabel(legacyT(interaction, labelKey))
        .setPlaceholder(legacyT(interaction, placeholderKey))
        .setStyle(TextInputStyle.Short)
        .setRequired(true),
    ),
  );
  await interaction.showModal(modal);
}

async function showPanelModal(locale, interaction, modalId, titleKey, fields) {
  const modal = new ModalBuilder().setCustomId(modalId).setTitle(legacyT(locale, titleKey));
  for (const [id, label, placeholder, value, style] of fields) {
    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId(id)
          .setLabel(legacyT(locale, label))
          .setPlaceholder(legacyT(locale, placeholder))
          .setStyle(style)
          .setRequired(false)
          .setValue(value),
      ),
    );
  }
  await interaction.showModal(modal);
}
