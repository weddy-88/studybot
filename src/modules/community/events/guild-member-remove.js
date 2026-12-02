module.exports = {
  event: "guildMemberRemove",
  async execute(app, member) {
    await app.services.auditLogs
      ?.create({
        guildId: member.guild.id,
        actorId: member.user.id,
        action: "GUILD_MEMBER_LEAVE",
        targetId: member.user.id,
        metadata: {
          username: member.user.tag || member.user.username || null,
        },
      })
      .catch((error) =>
        app.logger.warn(
          { error, guildId: member.guild.id },
          "member leave audit persistence failed",
        ),
      );
  },
};
