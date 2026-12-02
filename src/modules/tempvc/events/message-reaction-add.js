const { Events } = require("discord.js");
const { classifyReactionForLog, sendReactionUsageLog } = require("../utils/moderation-logs");

module.exports = {
  kind: "event",
  event: Events.MessageReactionAdd,
  async execute(app, reaction, user) {
    if (!app.config.reactionLogChannelId) return;

    const fullUser = await fetchPartial(user);
    if (!fullUser || fullUser.bot) return;

    const fullReaction = await fetchPartial(reaction);
    if (!fullReaction?.message) return;

    const message = await fetchPartial(fullReaction.message);
    if (!message?.guild) return;

    const classification = await classifyReactionForLog(fullReaction);
    if (!classification) return;

    await sendReactionUsageLog({
      app,
      classification,
      message,
      reaction: fullReaction,
      user: fullUser,
    });
  },
};

async function fetchPartial(value) {
  if (!value?.partial) return value;
  return value.fetch().catch(() => null);
}
