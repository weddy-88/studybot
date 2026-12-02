const { STAFF_PROFILES } = require("./staff-card.service");

const STAFF_ROLE_TYPES = Object.freeze(STAFF_PROFILES.map((profile) => profile.value));

class StaffRoleConfigService {
  constructor(guildSettings) {
    this.guildSettings = guildSettings;
  }

  async config(guildId) {
    const settings = await this.guildSettings.find(guildId);
    return normalizeStaffRoleMap(settings?.staffRoleMap);
  }

  async rosterConfig(guildId) {
    const settings = await this.guildSettings.find(guildId);
    return normalizeStaffRosterMap(settings?.staffRosterMap);
  }

  async setRoles(guildId, guildName, values) {
    const current = await this.config(guildId);
    const next = { ...current };
    for (const [type, roleIds] of Object.entries(values)) {
      if (!STAFF_ROLE_TYPES.includes(type)) continue;
      next[type] = uniqueRoleIds(roleIds);
    }
    return this.save(guildId, guildName, next);
  }

  async addRole(guildId, guildName, type, roleId) {
    const current = await this.config(guildId);
    current[type] = uniqueRoleIds([...(current[type] ?? []), roleId]);
    return this.save(guildId, guildName, current);
  }

  async removeRole(guildId, guildName, type, roleId) {
    const current = await this.config(guildId);
    current[type] = uniqueRoleIds((current[type] ?? []).filter((id) => id !== roleId));
    return this.save(guildId, guildName, current);
  }

  async clearType(guildId, guildName, type) {
    const current = await this.config(guildId);
    current[type] = [];
    return this.save(guildId, guildName, current);
  }

  async save(guildId, guildName, roleMap) {
    await this.guildSettings.ensure(guildId, guildName);
    const settings = await this.guildSettings.update(guildId, {
      staffRoleMap: normalizeStaffRoleMap(roleMap),
    });
    return normalizeStaffRoleMap(settings.staffRoleMap);
  }

  async setRoster(guildId, guildName, type, userIds) {
    const current = await this.rosterConfig(guildId);
    current[type] = uniqueRoleIds(userIds);
    await this.guildSettings.ensure(guildId, guildName);
    const settings = await this.guildSettings.update(guildId, {
      staffRosterMap: normalizeStaffRosterMap(current),
    });
    return normalizeStaffRosterMap(settings.staffRosterMap);
  }

  async clearRoster(guildId, guildName, type) {
    return this.setRoster(guildId, guildName, type, []);
  }
}

function normalizeStaffRoleMap(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  return Object.fromEntries(
    STAFF_ROLE_TYPES.map((type) => [type, uniqueRoleIds(source[type] ?? [])]),
  );
}

function normalizeStaffRosterMap(input) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  return Object.fromEntries(
    STAFF_ROLE_TYPES.map((type) => [type, uniqueRoleIds(source[type] ?? [])]),
  );
}

function uniqueRoleIds(values) {
  const roleIds = Array.isArray(values) ? values : [values];
  return [...new Set(roleIds.map((value) => String(value ?? "").trim()).filter(Boolean))];
}

module.exports = {
  STAFF_ROLE_TYPES,
  StaffRoleConfigService,
  normalizeStaffRoleMap,
  normalizeStaffRosterMap,
};
