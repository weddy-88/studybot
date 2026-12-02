const { DomainRuleError, PermissionError } = require("../../../../app/errors/errors");
const { INPUTS, MODALS, legacyT, renderPreview } = require("../../utils/panel");

module.exports = {
  kind: "modal",
  route: { module: "tempvc", feature: "legacy", action: "modal" },
  defaultVisibility: "private",
  async execute({ app, interaction, customId, responder }) {
    const id = customId.payload;
    const service = app.services.tempVoice;

    if ([MODALS.PANEL_BASIC, MODALS.PANEL_AUTHOR, MODALS.PANEL_FOOTER].includes(id)) {
      await handlePanelModal(service, interaction, id);
      return;
    }

    const { room, channel } = await service.resolveManagedRoom(interaction);

    if (id === MODALS.RENAME) {
      const name = interaction.fields.getTextInputValue(INPUTS.NAME);
      await service.updateRoom(interaction, room, channel, { name }, "TEMPVC_RENAME");
      await responder.reply({
        content: legacyT(interaction, "commands.rename.success", { name }),
        visibility: "private",
      });
      return;
    }

    if (id === MODALS.LIMIT) {
      const raw = interaction.fields.getTextInputValue(INPUTS.LIMIT);
      const limit = Number.parseInt(raw, 10);
      if (!Number.isInteger(limit) || limit < 0 || limit > 99) {
        throw new DomainRuleError(legacyT(interaction, "errors.invalid_input"));
      }
      await service.updateRoom(interaction, room, channel, { userLimit: limit }, "TEMPVC_LIMIT");
      await responder.reply({
        content: legacyT(
          interaction,
          limit === 0 ? "commands.limit.success_removed" : "commands.limit.success",
          { limit },
        ),
        visibility: "private",
      });
      return;
    }

    if (
      [
        MODALS.TRUST,
        MODALS.UNTRUST,
        MODALS.BAN,
        MODALS.UNBAN,
        MODALS.INVITE,
        MODALS.KICK,
        MODALS.TRANSFER,
      ].includes(id)
    ) {
      const inputId = modalInputId(id);
      const target = await resolveMember(
        interaction,
        interaction.fields.getTextInputValue(inputId),
      );
      if (!target) throw new DomainRuleError(legacyT(interaction, "errors.invalid_input"));

      if (id === MODALS.TRUST) {
        await service.trust(interaction, room, channel, target.id, true);
        await responder.reply({
          content: legacyT(interaction, "commands.permit.success", { target: target.toString() }),
          visibility: "private",
        });
      } else if (id === MODALS.UNTRUST) {
        await service.trust(interaction, room, channel, target.id, false);
        await responder.reply({
          content: legacyT(interaction, "commands.untrust.success_untrust", {
            tag: target.user.tag,
          }),
          visibility: "private",
        });
      } else if (id === MODALS.BAN) {
        await service.ban(interaction, room, channel, target.id, true);
        await responder.reply({
          content: legacyT(interaction, "commands.ban.success", { user: target.toString() }),
          visibility: "private",
        });
      } else if (id === MODALS.UNBAN) {
        await service.ban(interaction, room, channel, target.id, false);
        await responder.reply({
          content: legacyT(interaction, "commands.unban.success", { user: target.toString() }),
          visibility: "private",
        });
      } else if (id === MODALS.INVITE) {
        const result = await service.invite(interaction, room, channel, target.id);
        await responder.reply({
          content: service.inviteFeedback(interaction, target, result),
          visibility: "private",
        });
      } else if (id === MODALS.KICK) {
        await service.kick(interaction, room, channel, target.id);
        await responder.reply({
          content: legacyT(interaction, "commands.kick.success", { user: target.toString() }),
          visibility: "private",
        });
      } else {
        await service.transfer(interaction, room, channel, target.id);
        await responder.reply({
          content: legacyT(interaction, "commands.transfer.success", { user: target.toString() }),
          visibility: "public",
        });
      }
      return;
    }

    await responder.reply({
      content: legacyT(interaction, "errors.unknown_button"),
      visibility: "private",
    });
  },
};

async function handlePanelModal(service, interaction, id) {
  const locale = await service.guildLocale(interaction.guildId);
  if (!(await service.isPrivilegedAdmin(interaction))) {
    throw new PermissionError(legacyT(locale, "commands.panel.preview_not_owner"));
  }

  if (id === MODALS.PANEL_BASIC) {
    const color = interaction.fields.getTextInputValue(INPUTS.PANEL_COLOR);
    if (color && !/^#?[0-9A-Fa-f]{6}$/.test(color)) {
      await interaction.reply({
        content: legacyT(locale, "commands.panel.invalid_color"),
        ephemeral: true,
      });
      return;
    }
    await service.saveGlobalPanel(
      {
        title: interaction.fields.getTextInputValue(INPUTS.PANEL_TITLE),
        description: interaction.fields.getTextInputValue(INPUTS.PANEL_DESC),
        color,
      },
      interaction.user.id,
    );
    await replyPreview(service, interaction, legacyT(locale, "commands.panel.basic_success"));
    return;
  }

  if (id === MODALS.PANEL_AUTHOR) {
    await service.saveGlobalPanel(
      {
        authorName: interaction.fields.getTextInputValue(INPUTS.PANEL_AUTH_NAME),
        authorIcon: interaction.fields.getTextInputValue(INPUTS.PANEL_AUTH_ICON),
      },
      interaction.user.id,
    );
    await replyPreview(service, interaction, legacyT(locale, "commands.panel.author_success"));
    return;
  }

  if (id === MODALS.PANEL_FOOTER) {
    await service.saveGlobalPanel(
      {
        footerText: interaction.fields.getTextInputValue(INPUTS.PANEL_FOOT_TEXT),
        footerIcon: interaction.fields.getTextInputValue(INPUTS.PANEL_FOOT_ICON),
      },
      interaction.user.id,
    );
    await replyPreview(service, interaction, legacyT(locale, "commands.panel.footer_success"));
    return;
  }

  throw new PermissionError(legacyT(locale, "errors.unknown_button"));
}

async function replyPreview(service, interaction, suffix) {
  const locale = await service.guildLocale(interaction.guildId);
  const { embed, rows, files } = await renderPreview(locale, await service.globalPanel());
  const payload = {
    content: `${legacyT(locale, "commands.panel.preview_main_title")}\n${legacyT(
      locale,
      "commands.panel.preview_main_desc",
    )}\n\n${suffix}`,
    embeds: [embed],
    components: rows,
    files,
  };
  if (typeof interaction.update === "function" && interaction.message) {
    await interaction
      .update(payload)
      .catch(() => interaction.reply({ ...payload, ephemeral: true }));
  } else {
    await interaction.reply({ ...payload, ephemeral: true });
  }
}

function modalInputId(modalId) {
  return {
    [MODALS.TRUST]: INPUTS.TRUST,
    [MODALS.UNTRUST]: INPUTS.UNTRUST,
    [MODALS.BAN]: INPUTS.BAN,
    [MODALS.UNBAN]: INPUTS.UNBAN,
    [MODALS.INVITE]: INPUTS.INVITE,
    [MODALS.KICK]: INPUTS.KICK,
    [MODALS.TRANSFER]: INPUTS.TRANSFER,
  }[modalId];
}

async function resolveMember(interaction, input) {
  const cleanId = input.replace(/[^0-9]/g, "");
  if (cleanId) {
    const member = await interaction.guild.members.fetch(cleanId).catch(() => null);
    if (member) return member;
  }
  const matches = await interaction.guild.members
    .search({ query: input.toLowerCase(), limit: 5 })
    .catch(() => null);
  return matches?.first() ?? null;
}
