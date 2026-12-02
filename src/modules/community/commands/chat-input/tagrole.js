const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { DomainRuleError, PermissionError } = require("../../../../app/errors/errors");
const { commandMetadata } = require("../../../../interactions/contracts");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("tagrole")
    .setDescription("Manage the Server Tag Reward role system")
    .addSubcommand((subcommand) =>
      subcommand.setName("sync").setDescription("Manually sync tag roles for all members"),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "moderation",
    module: "community",
    guildOnly: true,
    defaultVisibility: "private",
    tags: ["tag", "role", "staff"],
  }),
  async execute({ app, interaction, responder }) {
    if (
      !interaction.member.permissions.has(PermissionFlagsBits.Administrator) &&
      !interaction.member.permissions.has(PermissionFlagsBits.ManageRoles)
    ) {
      throw new PermissionError(
        "❌ You need **Administrator** or **Manage Roles** permission to use this command.",
      );
    }
    if (!app.env.TAG_REWARD_ENABLED || interaction.guildId !== app.env.TAG_REWARD_GUILD_ID) {
      throw new DomainRuleError(
        "❌ Tag Reward is not configured or enabled. Check `TAG_REWARD_ENABLED` and `TAG_REWARD_GUILD_ID`.",
      );
    }
    await responder.reply({
      content: "🔄 Syncing tag roles... This may take a moment.",
      visibility: "private",
    });
    const result = await app.services.tagReward.syncGuild(interaction.guild);
    await responder.reply({
      content: `✅ Sync complete!\n- **Checked:** ${result.checked}\n- **Added:** ${result.added}\n- **Removed:** ${result.removed}\n- **Skipped:** ${result.skipped}\n- **Errors:** ${result.errors}`,
      visibility: "private",
    });
  },
};
