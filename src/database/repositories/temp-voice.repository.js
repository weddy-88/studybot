class TempVoiceRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }

  config(guildId) {
    return this.prisma.tempVoiceConfig.findUnique({ where: { guildId } });
  }

  configs() {
    return this.prisma.tempVoiceConfig.findMany();
  }

  async saveConfig(guildId, guildName, values) {
    await this.prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId, name: guildName },
      update: guildName ? { name: guildName } : {},
    });
    return this.prisma.tempVoiceConfig.upsert({
      where: { guildId },
      create: { guildId, ...values },
      update: values,
    });
  }

  updateConfig(guildId, values) {
    return this.prisma.tempVoiceConfig.update({ where: { guildId }, data: values });
  }

  room(channelId) {
    if (!isNonEmptyString(channelId)) return null;
    return this.prisma.tempVoiceRoom.findUnique({ where: { channelId } });
  }

  roomByOwner(guildId, ownerId) {
    return this.prisma.tempVoiceRoom.findUnique({
      where: { guildId_ownerId: { guildId, ownerId } },
    });
  }

  roomsForGuild(guildId) {
    return this.prisma.tempVoiceRoom.findMany({ where: { guildId } });
  }

  rooms() {
    return this.prisma.tempVoiceRoom.findMany();
  }

  createRoom(values) {
    return this.prisma.tempVoiceRoom.create({ data: values });
  }

  updateRoom(channelId, values) {
    return this.prisma.tempVoiceRoom.update({ where: { channelId }, data: values });
  }

  deleteRoom(channelId) {
    return this.prisma.tempVoiceRoom.deleteMany({ where: { channelId } });
  }

  preference(userId) {
    if (!isNonEmptyString(userId)) return null;
    return this.prisma.tempVoicePreference.findUnique({ where: { userId } });
  }

  savePreference(userId, values) {
    if (!isNonEmptyString(userId)) return null;
    return this.prisma.tempVoicePreference.upsert({
      where: { userId },
      create: { userId, ...values },
      update: values,
    });
  }

  async addBlockedInviter(userId, inviterId) {
    if (!isNonEmptyString(userId) || !isNonEmptyString(inviterId)) return null;
    const current = await this.preference(userId);
    const blockedInviterIds = new Set(current?.blockedInviterIds ?? []);
    blockedInviterIds.add(inviterId);
    return this.savePreference(userId, { blockedInviterIds: [...blockedInviterIds] });
  }

  setBlockAllInvites(userId, enabled = true) {
    if (!isNonEmptyString(userId)) return null;
    return this.savePreference(userId, { blockAllInvites: Boolean(enabled) });
  }

  async incrementStat(guildId, field) {
    await this.prisma.guild.upsert({
      where: { id: guildId },
      create: { id: guildId },
      update: {},
    });
    return this.prisma.tempVoiceStats.upsert({
      where: { guildId },
      create: { guildId, [field]: 1 },
      update: { [field]: { increment: 1 } },
    });
  }

  stats(guildId) {
    return this.prisma.tempVoiceStats.findUnique({ where: { guildId } });
  }

  globalConfig() {
    return this.prisma.tempVoiceGlobalConfig.upsert({
      where: { id: "global" },
      create: { id: "global", panel: {} },
      update: {},
    });
  }

  updateGlobalPanel(fields, updatedBy) {
    return this.prisma.tempVoiceGlobalConfig.upsert({
      where: { id: "global" },
      create: { id: "global", panel: fields, updatedBy },
      update: { panel: fields, updatedBy },
    });
  }

  updateGlobalPermissions(values, updatedBy) {
    return this.prisma.tempVoiceGlobalConfig.upsert({
      where: { id: "global" },
      create: { id: "global", panel: {}, ...values, updatedBy },
      update: { ...values, updatedBy },
    });
  }
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

module.exports = { TempVoiceRepository };
