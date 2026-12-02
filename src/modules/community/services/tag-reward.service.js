const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");

class TagRewardService {
  constructor(app) {
    this.app = app;
    this.timer = null;
    this.running = false;
  }

  start() {
    if (!this.app.env.TAG_REWARD_ENABLED || this.timer) return;
    const interval = this.app.env.TAG_REWARD_SYNC_INTERVAL_MINUTES * 60 * 1000;
    const run = () => {
      this.syncConfiguredGuild().catch((error) =>
        this.app.logger.error({ error }, "tag reward synchronization failed"),
      );
    };
    run();
    this.timer = setInterval(run, interval);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  eligible(member) {
    const primary = member.user?.primaryGuild;
    return (
      primary?.identityGuildId === this.app.env.TAG_REWARD_GUILD_ID &&
      primary?.identityEnabled === true
    );
  }

  async syncMember(member, reason = "tag reward sync") {
    const env = this.app.env;
    if (!env.TAG_REWARD_ENABLED || member.user.bot || member.guild.id !== env.TAG_REWARD_GUILD_ID) {
      return "skipped";
    }
    const role = member.guild.roles.cache.get(env.TAG_REWARD_ROLE_ID);
    const bot = member.guild.members.me;
    if (!role || !bot?.permissions.has(PermissionFlagsBits.ManageRoles)) return "skipped";
    if (role.position >= bot.roles.highest.position) return "skipped";
    const shouldHaveRole = this.eligible(member);
    const hasRole = member.roles.cache.has(role.id);
    let action = "unchanged";
    if (shouldHaveRole && !hasRole) {
      await member.roles.add(role, reason);
      action = "added";
    } else if (!shouldHaveRole && hasRole) {
      await member.roles.remove(role, reason);
      action = "removed";
    }
    if (action !== "unchanged") await this.log(member, role, action, reason);
    return action;
  }

  async syncGuild(guild) {
    if (this.running) return { checked: 0, added: 0, removed: 0, skipped: 0 };
    this.running = true;
    const result = { checked: 0, added: 0, removed: 0, skipped: 0 };
    try {
      const members = await guild.members.fetch().catch(() => guild.members.cache);
      for (const member of members.values()) {
        if (member.user.bot) continue;
        result.checked += 1;
        const action = await this.syncMember(member);
        if (action === "added") result.added += 1;
        else if (action === "removed") result.removed += 1;
        else if (action === "skipped") result.skipped += 1;
      }
      return result;
    } finally {
      this.running = false;
    }
  }

  async syncConfiguredGuild() {
    const guildId = this.app.env.TAG_REWARD_GUILD_ID;
    if (!guildId) return null;
    const guild = this.app.client.guilds.cache.get(guildId);
    return guild ? this.syncGuild(guild) : null;
  }

  async log(member, role, action, reason) {
    const channelId = this.app.env.TAG_REWARD_LOG_CHANNEL_ID;
    if (!channelId) return;
    const channel =
      member.guild.channels.cache.get(channelId) ??
      (await member.guild.channels.fetch(channelId).catch(() => null));
    if (!channel?.send) return;
    const embed = new EmbedBuilder()
      .setColor(action === "added" ? 0x57f287 : 0xed4245)
      .setTitle(`Tag reward role ${action}`)
      .setDescription(`${member} ${action === "added" ? "received" : "lost"} ${role}.`)
      .addFields({ name: "Reason", value: reason })
      .setTimestamp();
    await channel.send({ embeds: [embed] }).catch(() => undefined);
  }
}

module.exports = { TagRewardService };
