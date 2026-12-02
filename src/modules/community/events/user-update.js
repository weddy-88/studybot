module.exports = {
  event: "userUpdate",
  async execute(app, oldUser, newUser) {
    if (JSON.stringify(oldUser.primaryGuild) === JSON.stringify(newUser.primaryGuild)) return;
    const guild = app.client.guilds.cache.get(app.env.TAG_REWARD_GUILD_ID);
    const member = guild?.members.cache.get(newUser.id);
    if (member) await app.services.tagReward.syncMember(member, "primary server tag changed");
  },
};
