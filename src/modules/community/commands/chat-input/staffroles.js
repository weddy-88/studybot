const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { DomainRuleError } = require("../../../../app/errors/errors");
const { commandMetadata } = require("../../../../interactions/contracts");
const { STAFF_PROFILES } = require("../../services/staff-card.service");

const TYPE_CHOICES = STAFF_PROFILES.map((profile) => ({
  name: profile.label,
  value: profile.value,
}));

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("staffroles")
    .setDescription("Configure the roles used by /staff and /user")
    .addSubcommand((subcommand) =>
      subcommand
        .setName("set")
        .setDescription("Set one role for one or more staff types")
        .addRoleOption((option) =>
          option.setName("admin").setDescription("Role for إدارة").setRequired(false),
        )
        .addRoleOption((option) =>
          option.setName("manager").setDescription("Role for مدير").setRequired(false),
        )
        .addRoleOption((option) =>
          option.setName("event").setDescription("Role for إيفنت").setRequired(false),
        )
        .addRoleOption((option) =>
          option.setName("teacher").setDescription("Role for معلم").setRequired(false),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("add")
        .setDescription("Add a role to a staff type")
        .addStringOption((option) =>
          option
            .setName("type")
            .setDescription("Staff type")
            .setRequired(true)
            .addChoices(...TYPE_CHOICES),
        )
        .addRoleOption((option) =>
          option.setName("role").setDescription("Role to add").setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("remove")
        .setDescription("Remove a role from a staff type")
        .addStringOption((option) =>
          option
            .setName("type")
            .setDescription("Staff type")
            .setRequired(true)
            .addChoices(...TYPE_CHOICES),
        )
        .addRoleOption((option) =>
          option.setName("role").setDescription("Role to remove").setRequired(true),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand
        .setName("clear")
        .setDescription("Clear all configured roles for a staff type")
        .addStringOption((option) =>
          option
            .setName("type")
            .setDescription("Staff type")
            .setRequired(true)
            .addChoices(...TYPE_CHOICES),
        ),
    )
    .addSubcommand((subcommand) =>
      subcommand.setName("list").setDescription("Show the configured staff roles"),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "configuration",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    cooldownSeconds: 3,
    requiredUserPermissions: [PermissionFlagsBits.ManageGuild],
    requiredBotPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
    tags: ["staff", "roles", "configuration"],
  }),
  async execute({ app, interaction, responder }) {
    const service = app.services.communityStaffRoles;
    const subcommand = interaction.options.getSubcommand(true);
    let config;

    if (subcommand === "set") {
      const updates = {};
      for (const profile of STAFF_PROFILES) {
        const role = interaction.options.getRole(profile.value, false);
        if (!role) continue;
        assertConfigurableRole(interaction.guild, role);
        updates[profile.value] = [role.id];
      }
      if (!Object.keys(updates).length) {
        throw new DomainRuleError("حدد رول واحد على الأقل. مثال: /staffroles set admin:@Admin");
      }
      config = await service.setRoles(interaction.guildId, interaction.guild.name, updates);
    } else if (subcommand === "add") {
      const type = interaction.options.getString("type", true);
      const role = interaction.options.getRole("role", true);
      assertConfigurableRole(interaction.guild, role);
      config = await service.addRole(interaction.guildId, interaction.guild.name, type, role.id);
    } else if (subcommand === "remove") {
      const type = interaction.options.getString("type", true);
      const role = interaction.options.getRole("role", true);
      assertConfigurableRole(interaction.guild, role);
      config = await service.removeRole(interaction.guildId, interaction.guild.name, type, role.id);
    } else if (subcommand === "clear") {
      const type = interaction.options.getString("type", true);
      config = await service.clearType(interaction.guildId, interaction.guild.name, type);
    } else {
      config = await service.config(interaction.guildId);
    }

    await responder.reply({
      allowedMentions: { parse: [] },
      content: staffRoleConfigText(interaction.guild, config),
      visibility: "private",
    });
  },
};

function assertConfigurableRole(guild, role) {
  if (!role || role.id === guild.id) {
    throw new DomainRuleError("اختار رول حقيقي غير @everyone.");
  }
}

function staffRoleConfigText(guild, config) {
  const lines = [`### Staff Roles Config - ${guild.name}`];
  for (const profile of STAFF_PROFILES) {
    const roleIds = Array.isArray(config?.[profile.value]) ? config[profile.value] : [];
    const value = roleIds.length
      ? roleIds.map((roleId) => `<@&${roleId}>`).join(", ")
      : "`Not set`";
    lines.push(`> **${profile.label}:** ${value}`);
  }
  lines.push("", "استخدم `/staffroles add` لو النوع الواحد له أكتر من رول.");
  return lines.join("\n");
}
