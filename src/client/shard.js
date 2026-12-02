const { ShardingManager } = require("discord.js");

function createShardManager(entryFile, token) {
  return new ShardingManager(entryFile, { token, totalShards: "auto", respawn: true });
}

module.exports = { createShardManager };
