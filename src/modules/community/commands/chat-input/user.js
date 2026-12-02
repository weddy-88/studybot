const { PermissionFlagsBits, SlashCommandBuilder } = require("discord.js");
const { commandMetadata } = require("../../../../interactions/contracts");
const { buildUserCardPayload } = require("../../services/staff-card.service");
const { buildUserAuditProfile } = require("../../services/user-audit-profile.service");

module.exports = {
  kind: "chat-input",
  definition: new SlashCommandBuilder()
    .setName("user")
    .setDescription("Generate a premium user rank card")
    .setDefaultMemberPermissions(PermissionFlagsBits.ViewAuditLog)
    .addUserOption((option) =>
      option.setName("member").setDescription("Member to inspect").setRequired(false),
    )
    .toJSON(),
  metadata: commandMetadata({
    category: "information",
    module: "community",
    guildOnly: true,
    defaultVisibility: "public",
    cooldownSeconds: 8,
    requiredUserPermissions: [PermissionFlagsBits.ViewAuditLog],
    requiredBotPermissions: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.AttachFiles,
    ],
    tags: ["user", "roles", "image", "html"],
  }),
  async execute({ app, interaction, responder }) {
    const target = interaction.options.getUser("member", false) ?? interaction.user;

    const ban = await interaction.guild.bans.fetch(target.id).catch(() => null);
    if (ban) {
      const unbanRecord = await app.services.scheduledUnbans.activeRecordForUser(
        interaction.guildId,
        target.id,
      );
      const { buildBannedUserLookupPayload } = require("../../services/unban-card.service");
      const payload = await buildBannedUserLookupPayload(
        interaction.guild,
        target,
        ban,
        unbanRecord,
      );

      // Check if there is an archived transcript for this banned user
      const transcriptCollection = await app.mongo.collection("banned_user_transcripts");
      const transcriptDoc = await transcriptCollection
        .find({ userId: target.id, guildId: interaction.guildId })
        .sort({ createdAt: -1 })
        .limit(1)
        .next();

      if (transcriptDoc && transcriptDoc.html) {
        const { AttachmentBuilder } = require("discord.js");
        const attachment = new AttachmentBuilder(Buffer.from(transcriptDoc.html, "utf-8"), {
          name: `banned-${target.id}-transcript.html`,
        });
        payload.files = payload.files || [];
        payload.files.push(attachment);
      }

      await responder.reply({ ...payload, visibility: "public" });
      return;
    }

    const [
      roleConfig,
      rosterConfig,
      auditProfile,
      roleOwnerships,
      blacklist,
      previousBlacklistsCount,
    ] = await Promise.all([
      app.services.communityStaffRoles?.config(interaction.guildId),
      app.services.communityStaffRoles?.rosterConfig(interaction.guildId),
      buildUserAuditProfile(interaction.guild, target, {
        auditLogs: app.services.auditLogs,
        commandUsage: app.services.commandUsage,
      }),
      app.services.roleOwnerships?.userOwnerships(interaction.guildId, target.id).catch(() => []) ?? [],
      app.services.blacklist?.activeBlacklistForUser(interaction.guildId, target.id).catch(() => null),
      app.services.blacklist?.previousBlacklistCountForUser(interaction.guildId, target.id).catch(() => 0) ?? 0,
    ]);

    const payload = await buildUserCardPayload(interaction.guild, target, roleConfig, {
      auditProfile,
      roleOwnerships,
      blacklist,
      previousBlacklistsCount,
      rosterConfig,
    });
    await responder.reply({ ...payload, visibility: "public" });
  },
};
