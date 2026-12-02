const { TempVoiceService } = require("./services/temp-voice.service");

module.exports = {
  name: "tempvc",
  async onStart(app) {
    const service = new TempVoiceService(app);
    app.services.tempVoice = service;
    await service.start();
  },
  onStop(app) {
    app.services.tempVoice?.stop();
  },
};
