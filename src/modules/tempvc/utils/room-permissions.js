const { OverwriteType, PermissionFlagsBits, PermissionsBitField } = require("discord.js");

function mergeOverwrite(map, id, type, allow = [], deny = []) {
  const current = map.get(id) ?? {
    id,
    type,
    allow: new PermissionsBitField(),
    deny: new PermissionsBitField(),
  };
  current.allow.add(allow);
  current.deny.add(deny);
  for (const permission of allow) current.deny.remove(permission);
  for (const permission of deny) current.allow.remove(permission);
  map.set(id, current);
}

function roomOverwrites(guild, category, room, botId) {
  const overwrites = new Map();
  for (const overwrite of category?.permissionOverwrites.cache.values() ?? []) {
    overwrites.set(overwrite.id, {
      id: overwrite.id,
      type: overwrite.type,
      allow: new PermissionsBitField(overwrite.allow),
      deny: new PermissionsBitField(overwrite.deny),
    });
  }

  const everyoneDeny = [];
  if (room.locked) everyoneDeny.push(PermissionFlagsBits.Connect);
  if (room.hidden) everyoneDeny.push(PermissionFlagsBits.ViewChannel);
  if (room.privateChat) everyoneDeny.push(PermissionFlagsBits.SendMessages);
  mergeOverwrite(overwrites, guild.roles.everyone.id, OverwriteType.Role, [], everyoneDeny);

  const managerAllow = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ReadMessageHistory,
  ];
  mergeOverwrite(overwrites, room.ownerId, OverwriteType.Member, managerAllow);
  for (const id of room.coOwnerIds ?? []) {
    mergeOverwrite(overwrites, id, OverwriteType.Member, managerAllow);
  }
  for (const id of room.trustedUserIds ?? []) {
    const trustedAllow = [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.Connect,
      PermissionFlagsBits.Speak,
    ];
    if (room.privateChat) trustedAllow.push(PermissionFlagsBits.SendMessages);
    mergeOverwrite(overwrites, id, OverwriteType.Member, trustedAllow);
  }
  for (const id of room.trustedRoleIds ?? []) {
    const trustedAllow = [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.Connect,
      PermissionFlagsBits.Speak,
    ];
    if (room.privateChat) trustedAllow.push(PermissionFlagsBits.SendMessages);
    mergeOverwrite(overwrites, id, OverwriteType.Role, trustedAllow);
  }
  for (const id of room.bannedUserIds ?? []) {
    mergeOverwrite(
      overwrites,
      id,
      OverwriteType.Member,
      [],
      [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
    );
  }
  for (const id of room.bannedRoleIds ?? []) {
    mergeOverwrite(
      overwrites,
      id,
      OverwriteType.Role,
      [],
      [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak],
    );
  }
  mergeOverwrite(overwrites, botId, OverwriteType.Member, [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.Connect,
    PermissionFlagsBits.Speak,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.MoveMembers,
    PermissionFlagsBits.ManageMessages,
  ]);
  return [...overwrites.values()];
}

function textOverwrites(guild, room, botId, participantIds = []) {
  const overwrites = new Map();
  mergeOverwrite(
    overwrites,
    guild.roles.everyone.id,
    OverwriteType.Role,
    [],
    [PermissionFlagsBits.ViewChannel],
  );
  const access = [
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ReadMessageHistory,
  ];
  const allowedIds = [
    room.ownerId,
    ...(room.coOwnerIds ?? []),
    ...(room.trustedUserIds ?? []),
    ...participantIds,
  ];
  for (const id of new Set(allowedIds)) {
    mergeOverwrite(overwrites, id, OverwriteType.Member, access);
  }
  for (const id of room.trustedRoleIds ?? []) {
    mergeOverwrite(overwrites, id, OverwriteType.Role, access);
  }
  mergeOverwrite(overwrites, botId, OverwriteType.Member, [
    ...access,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageMessages,
  ]);
  return [...overwrites.values()];
}

module.exports = { roomOverwrites, textOverwrites };
