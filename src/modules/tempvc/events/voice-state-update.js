module.exports = {
  event: "voiceStateUpdate",
  async execute(app, oldState, newState) {
    await app.services.tempVoice.handleVoiceStateUpdate(oldState, newState);
  },
};
