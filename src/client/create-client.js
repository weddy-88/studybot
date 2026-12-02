const { Client, GatewayIntentBits, Partials } = require("discord.js");

function createDiscordClient(config) {
  const intents = [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
  ];
  const partials = new Set();
  if (config.reactionLogChannelId) {
    intents.push(GatewayIntentBits.GuildMessageReactions);
    partials.add(Partials.Channel);
    partials.add(Partials.Message);
    partials.add(Partials.Reaction);
    partials.add(Partials.User);
  }
  if (config.features.prefixCommands) {
    intents.push(
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.MessageContent,
    );
    partials.add(Partials.Channel);
    partials.add(Partials.Message);
  }
  return new Client({
    intents,
    partials: [...partials],
    allowedMentions: { parse: [], repliedUser: false },
  });
}

module.exports = { createDiscordClient };
