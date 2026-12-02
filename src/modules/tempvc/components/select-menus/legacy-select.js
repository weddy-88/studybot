const {
  ActionRowBuilder,
  EmbedBuilder,
  RoleSelectMenuBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  UserSelectMenuBuilder,
} = require("discord.js");
const { PermissionError } = require("../../../../app/errors/errors");
const {
  BOT_EMOJIS,
  PANEL_BUTTONS,
  SELECT_MENUS,
  legacyT,
  renderPreview,
} = require("../../utils/panel");

module.exports = {
  kind: "select-menu",
  route: { module: "tempvc", feature: "legacy", action: "select" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const id = customId.payload;
    const service = app.services.tempVoice;

    if (id === SELECT_MENUS.STAFF_SETUP) {
      await handleStaffSetup(service, interaction);
      return;
    }
    if (id === SELECT_MENUS.STAFF_OWNER) {
      await ensureBotOwner(service, interaction);
      const result = await service.toggleGlobalOwners(interaction.values, interaction.user.id);
      await interaction.update({
        content: interaction.locale?.startsWith("ar")
          ? `✅ تم التحديث بنجاح. تمت إضافة ${result.added} وإزالة ${result.removed} من الملاك المميزين.`
          : `✅ Successfully updated. Added ${result.added} and removed ${result.removed} privileged owners.`,
        components: [],
      });
      return;
    }
    if (id === SELECT_MENUS.STAFF_ROLE) {
      await ensureBotOwner(service, interaction);
      const result = await service.toggleGlobalStaffRoles(interaction.values, interaction.user.id);
      await interaction.update({
        content: interaction.locale?.startsWith("ar")
          ? `✅ تم التحديث بنجاح. تمت إضافة ${result.added} وإزالة ${result.removed} من أدوار الإدارة.`
          : `✅ Successfully updated. Added ${result.added} and removed ${result.removed} staff roles.`,
        components: [],
      });
      return;
    }

    if (
      [
        SELECT_MENUS.EMOJI_SOURCE,
        SELECT_MENUS.EMOJI_TARGET,
        SELECT_MENUS.EMOJI_BOT,
        SELECT_MENUS.EMOJI_SERVER,
      ].includes(id)
    ) {
      await handleEmojiPicker(service, interaction, id);
      return;
    }

    const { room, channel } = await service.resolveManagedRoom(interaction);
    if (id === SELECT_MENUS.PRIVACY) {
      const message = await service.setPrivacy(interaction, room, channel, interaction.values[0]);
      await interaction.update({
        content: null,
        embeds: [new EmbedBuilder().setColor(0x2b2d31).setDescription(message)],
        components: [],
      });
      return;
    }
    if (id === SELECT_MENUS.TRUST) {
      for (const userId of interaction.values)
        await service.trust(interaction, room, channel, userId, true);
      await interaction.update({
        content: legacyT(interaction, "commands.trust.success", {
          users: interaction.values.map((userId) => `<@${userId}>`).join(", "),
        }),
        components: [],
      });
      return;
    }
    if (id === SELECT_MENUS.INVITE) {
      const results = [];
      for (const userId of interaction.values) {
        results.push(await service.invite(interaction, room, channel, userId));
      }
      await interaction.update({
        content: service.inviteSummary(interaction, results),
        components: [],
      });
      return;
    }
    if (id === SELECT_MENUS.UNTRUST) {
      for (const userId of interaction.values)
        await service.trust(interaction, room, channel, userId, false);
      await interaction.update({
        content: legacyT(interaction, "commands.untrust.success_untrust", {
          tag: interaction.values.map((userId) => `<@${userId}>`).join(", "),
        }),
        components: [],
      });
      return;
    }
    if (id === SELECT_MENUS.KICK) {
      const userId = interaction.values[0];
      await service.kick(interaction, room, channel, userId);
      await interaction.update({
        content: legacyT(interaction, "commands.kick.success", { user: `<@${userId}>` }),
        components: [],
      });
      return;
    }
    if (id === SELECT_MENUS.TRANSFER) {
      const userId = interaction.values[0];
      await service.transfer(interaction, room, channel, userId);
      await interaction.update({
        content: legacyT(interaction, "commands.transfer.success", { user: `<@${userId}>` }),
        components: [],
      });
      return;
    }

    await responder.reply({
      content: legacyT(interaction, "errors.unknown_button"),
      visibility: "private",
    });
  },
};

async function handleStaffSetup(service, interaction) {
  await ensureBotOwner(service, interaction);
  if (interaction.values[0] === "owners") {
    await interaction.reply({
      content: interaction.locale?.startsWith("ar")
        ? "👑 **إدارة الملاك المميزين**\nاختر المستخدمين لمنحهم أو سحب صلاحيات المالك منهم:"
        : "👑 **Manage Privileged Owners**\nSelect users to toggle privileged owner access:",
      components: [
        new ActionRowBuilder().addComponents(
          new UserSelectMenuBuilder()
            .setCustomId(SELECT_MENUS.STAFF_OWNER)
            .setPlaceholder(
              interaction.locale?.startsWith("ar")
                ? "اختر المستخدمين لإضافتهم كملاك مميزين..."
                : "Select users to add as privileged owners...",
            )
            .setMinValues(1)
            .setMaxValues(10),
        ),
      ],
      ephemeral: true,
    });
    return;
  }
  if (interaction.values[0] === "staffRoles") {
    await interaction.reply({
      content: interaction.locale?.startsWith("ar")
        ? "🛡️ **إدارة أدوار الإدارة**\nاختر الأدوار لمنحها أو سحب صلاحيات الإدارة منها:"
        : "🛡️ **Manage Staff Roles**\nSelect roles to toggle staff access:",
      components: [
        new ActionRowBuilder().addComponents(
          new RoleSelectMenuBuilder()
            .setCustomId(SELECT_MENUS.STAFF_ROLE)
            .setPlaceholder(
              interaction.locale?.startsWith("ar")
                ? "اختر الأدوار لإضافتها كأدوار إدارة..."
                : "Select roles to add as staff roles...",
            )
            .setMinValues(1)
            .setMaxValues(10),
        ),
      ],
      ephemeral: true,
    });
    return;
  }
  await interaction.reply({
    content: legacyT(interaction, "errors.invalid_input"),
    ephemeral: true,
  });
}

async function handleEmojiPicker(service, interaction, id) {
  const locale = await service.guildLocale(interaction.guildId);
  if (!(await service.isPrivilegedAdmin(interaction))) {
    await interaction.reply({
      content: legacyT(locale, "commands.panel.only_owner_emoji"),
      ephemeral: true,
    });
    return;
  }
  const panel = await service.globalPanel();
  const emojisMap = panel.buttonEmojis || {};
  const value = interaction.values[0];

  if (value === "cancel") {
    await updatePreview(service, interaction);
    return;
  }

  if (id === SELECT_MENUS.EMOJI_SOURCE) {
    const isBot = value === "source_bot";
    const options = PANEL_BUTTONS.map((button) =>
      new StringSelectMenuOptionBuilder()
        .setLabel(`${emojisMap[button.customId] ? "✓ " : ""}${button.label}`)
        .setValue(`${isBot ? "bot" : "srv"}_${button.customId}`)
        .setEmoji(emojisMap[button.customId] ? BOT_EMOJIS.seen : BOT_EMOJIS.untrust),
    );
    options.push(cancelOption(locale));
    await interaction.update({
      content: legacyT(
        locale,
        isBot
          ? "commands.panel.picker_step1_bot_content"
          : "commands.panel.picker_step1_server_content",
      ),
      components: [
        new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(SELECT_MENUS.EMOJI_TARGET)
            .setPlaceholder(
              legacyT(
                locale,
                isBot
                  ? "commands.panel.picker_step1_bot_placeholder"
                  : "commands.panel.picker_step1_server_placeholder",
              ),
            )
            .addOptions(options),
        ),
      ],
    });
    return;
  }

  if (id === SELECT_MENUS.EMOJI_TARGET) {
    const isBot = value.startsWith("bot_");
    const buttonId = value.replace("bot_", "").replace("srv_", "");
    const button = PANEL_BUTTONS.find((candidate) => candidate.customId === buttonId);
    const source = isBot
      ? interaction.client.application?.emojis?.cache
      : interaction.guild?.emojis?.cache;
    if (!source || source.size === 0) {
      await interaction.update({
        content: legacyT(
          locale,
          isBot ? "commands.panel.picker_no_bot_emojis" : "commands.panel.picker_no_server_emojis",
        ),
        components: [],
      });
      return;
    }
    const options = [];
    for (const emoji of source.values()) {
      if (options.length >= 23) break;
      options.push(
        new StringSelectMenuOptionBuilder()
          .setLabel((emoji.name || "emoji").slice(0, 100))
          .setValue(`${buttonId}::${emoji.id}`)
          .setEmoji({ id: emoji.id, name: emoji.name, animated: emoji.animated }),
      );
    }
    options.push(
      new StringSelectMenuOptionBuilder()
        .setLabel(legacyT(locale, "commands.panel.picker_remove_emoji"))
        .setDescription(legacyT(locale, "commands.panel.picker_remove_emoji_desc"))
        .setValue(`${buttonId}::reset`)
        .setEmoji(BOT_EMOJIS.cancel),
      cancelOption(locale),
    );
    await interaction.update({
      content: legacyT(
        locale,
        isBot
          ? "commands.panel.picker_step2_bot_content"
          : "commands.panel.picker_step2_server_content",
        { button: button?.label || buttonId },
      ),
      components: [
        new ActionRowBuilder().addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(isBot ? SELECT_MENUS.EMOJI_BOT : SELECT_MENUS.EMOJI_SERVER)
            .setPlaceholder(
              legacyT(
                locale,
                isBot
                  ? "commands.panel.picker_step2_bot_placeholder"
                  : "commands.panel.picker_step2_server_placeholder",
                { button: button?.label || buttonId },
              ),
            )
            .addOptions(options),
        ),
      ],
    });
    return;
  }

  const [buttonId, emojiId] = value.split("::");
  const button = PANEL_BUTTONS.find((candidate) => candidate.customId === buttonId);
  const next = { ...emojisMap };
  if (emojiId === "reset") {
    delete next[buttonId];
    await service.saveGlobalPanel({ buttonEmojis: next }, interaction.user.id);
    await updatePreview(
      service,
      interaction,
      legacyT(locale, "commands.panel.emoji_success_reset", {
        button: button?.label || buttonId,
      }),
    );
    return;
  }
  const source =
    id === SELECT_MENUS.EMOJI_BOT
      ? interaction.client.application?.emojis?.cache
      : interaction.guild?.emojis?.cache;
  const emoji = source?.get(emojiId);
  if (emoji) {
    next[buttonId] = { id: emoji.id, name: emoji.name, animated: emoji.animated };
    await service.saveGlobalPanel({ buttonEmojis: next }, interaction.user.id);
    await updatePreview(
      service,
      interaction,
      legacyT(locale, "commands.panel.emoji_success_set", {
        button: button?.label || buttonId,
      }),
    );
  }
}

function cancelOption(locale) {
  return new StringSelectMenuOptionBuilder()
    .setLabel(legacyT(locale, "commands.panel.picker_cancel_label"))
    .setDescription(legacyT(locale, "commands.panel.picker_cancel_desc"))
    .setValue("cancel")
    .setEmoji(BOT_EMOJIS.cancel);
}

async function updatePreview(service, interaction, suffix = "") {
  const locale = await service.guildLocale(interaction.guildId);
  const { embed, rows, files } = await renderPreview(locale, await service.globalPanel());
  await interaction.update({
    content: `${legacyT(locale, "commands.panel.preview_main_title")}\n${legacyT(
      locale,
      "commands.panel.preview_main_desc",
    )}${suffix ? `\n\n${suffix}` : ""}`,
    embeds: [embed],
    components: rows,
    files,
  });
}

async function ensureBotOwner(service, interaction) {
  if (!service.isConfiguredBotOwner(interaction.user.id)) {
    throw new PermissionError(legacyT(interaction, "errors.permission_denied"));
  }
}
