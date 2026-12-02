module.exports = {
  event: "guildMemberAdd",
  async execute(app, member) {
    await app.services.tagReward.syncMember(member, "member joined");
    await app.services.auditLogs
      ?.create({
        guildId: member.guild.id,
        actorId: member.user.id,
        action: "GUILD_MEMBER_JOIN",
        targetId: member.user.id,
        metadata: {
          username: member.user.tag || member.user.username || null,
        },
      })
      .catch((error) =>
        app.logger.warn(
          { error, guildId: member.guild.id },
          "member join audit persistence failed",
        ),
      );
  },
};
