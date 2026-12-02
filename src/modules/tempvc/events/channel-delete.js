module.exports = {
  event: "channelDelete",
  async execute(app, channel) {
    if (app.services.tempVoice.tempVcMessageCache) {
      setTimeout(() => {
        app.services.tempVoice.tempVcMessageCache.delete(channel.id);
      }, 30000);
    }

    const room = await app.services.tempVoice.room(channel.id);
    if (!room) return;
    await app.services.tempVoice.repository.deleteRoom(room.channelId);
    app.services.tempVoice.rooms.delete(room.channelId);
    if (room.textChannelId && room.textChannelId !== channel.id) {
      const linked = await app.services.tempVoice.fetchChannel(channel.guild, room.textChannelId);
      await linked
        ?.delete("Removing linked chat after Temp VC voice channel deletion")
        .catch(() => undefined);
    }
  },
};
