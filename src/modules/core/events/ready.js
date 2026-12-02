module.exports = {
  event: "clientReady",
  once: true,
  execute(app) {
    app.logger.info(
      { user: app.client.user?.tag, guilds: app.client.guilds.cache.size },
      "Discord client ready",
    );
  },
};
