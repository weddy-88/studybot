const path = require("node:path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  FileBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  TextDisplayBuilder,
} = require("discord.js");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const { DomainRuleError } = require("../../../app/errors/errors");
const { buildCustomId } = require("../../../interactions/custom-id");

const WIDTH = 1280;
const STAFF_WIDTH = 1600;
const STAFF_HEIGHT = 1000;
const USER_HEIGHT = 760;
const STAFF_CARD_HEIGHT = 118;
const STAFF_CARD_GAP = 16;
const STAFF_COLUMNS = 3;
const STAFF_PAGE_SIZE = 15;
const AVATAR_LOAD_CONCURRENCY = 6;
const MENTION_PAGE_SIZE = 20;
const MENTION_PAGINATION_THRESHOLD = 25;

const THEME = Object.freeze({
  bg: "#070504",
  bg2: "#140904",
  panel: "#0D0B08",
  panel2: "#12100D",
  stroke: "#74461D",
  line: "#9D581A",
  accent: "#C97724",
  gold: "#EEAA4D",
  goldHi: "#FACC69",
  text: "#F4F7FB",
  muted: "#B99A73",
  dim: "#6C5233",
  green: "#17B86A",
  red: "#A33A3A",
  blue: "#60A5FA",
});

const STAFF_PROFILES = Object.freeze([
  {
    value: "admin",
    label: "إدارة",
    userLabel: "إداري",
    htmlClass: "admin",
    color: "#C97724",
    aliases: [
      "ادارة",
      "إدارة",
      "الإدارة",
      "اداري",
      "إداري",
      "admin",
      "administrator",
      "management",
      "staff",
    ],
  },
  {
    value: "manager",
    label: "مدير",
    htmlClass: "manager",
    color: "#FACC69",
    aliases: ["مدير", "مديرين", "مدراء", "manager", "director", "leader", "owner"],
  },
  {
    value: "event",
    label: "إيفنت",
    userLabel: "إيفنت",
    htmlClass: "event",
    color: "#60A5FA",
    aliases: ["ايفنت", "إيفنت", "ايفنتات", "event", "events", "host"],
  },
  {
    value: "teacher",
    label: "معلم",
    htmlClass: "teacher",
    color: "#17B86A",
    aliases: ["معلم", "معلمين", "مدرس", "مدرسين", "teacher", "teachers", "mentor", "instructor"],
  },
]);

const MEMBER_PROFILE = Object.freeze({
  value: "member",
  label: "عضو",
  userLabel: "عضو",
  htmlClass: "member",
  color: "#B99A73",
  aliases: [],
});

const PROFILE_BY_VALUE = new Map(STAFF_PROFILES.map((profile) => [profile.value, profile]));
const FONT_DIR = path.resolve(__dirname, "../../../assets/fonts");
GlobalFonts.registerFromPath(path.join(FONT_DIR, "Cairo.ttf"), "TempVCPanelArabic");

async function buildStaffCardPayload(
  guild,
  modeValue,
  roleConfig = {},
  rosterConfig = {},
  options = {},
) {
  const mode = profileForMode(modeValue);
  const generatedAt = new Date();
  const { members, matchingRoles } = await collectStaffMembers(
    guild,
    mode,
    roleConfig,
    rosterConfig,
  );
  const pageInfo = staffPageInfo(members.length, options.page);
  const mentionPageInfo = staffMentionPageInfo(members.length, options.mentionPage);
  const renderedMembers = members.slice(pageInfo.offset, pageInfo.offset + pageInfo.pageSize);
  const [serverIcon, avatars] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 512 })),
    loadMemberAvatars(renderedMembers, 128),
  ]);
  const image = await renderStaffBoard({
    avatars,
    generatedAt,
    guild,
    matchingRoles,
    members,
    mode,
    pageInfo,
    renderedMembers,
    serverIcon,
  });
  const html = renderStaffHtml({ generatedAt, guild, matchingRoles, members, mode });
  const imageName = `staff-${mode.value}-${guild.id}-p${pageInfo.current}.png`;
  const htmlName = `staff-${mode.value}-${guild.id}.html`;

  return componentsV2Payload({
    accentColor: 0x9d581a,
    actionRows: staffPaginationRows(mode, pageInfo, mentionPageInfo),
    description: "Staff board",
    html,
    htmlName,
    image,
    imageName,
    mentionContainer: staffMentionContainer(guild, mode, members, pageInfo, mentionPageInfo),
    text: staffSummaryText(guild, mode, members, matchingRoles, renderedMembers.length, pageInfo),
  });
}

async function buildUserCardPayload(guild, user, roleConfig = {}, options = {}) {
  let member = await resolveGuildMember(guild, user.id);
  if (!member) {
    member = {
      id: user.id,
      user: user,
      displayName: user.globalName ?? user.username,
      displayColor: 0,
      joinedAt: null,
      guild: guild,
      roles: {
        cache: new Map(),
        highest: null,
      },
      displayAvatarURL: (opts) => user.displayAvatarURL(opts),
    };
  }

  const generatedAt = new Date();
  const classification = classifyMember(member, roleConfig);

  const rosterConfig = options.rosterConfig ?? {};
  const isTeacher = classification.profile.value === "teacher";
  const teacherRoster = Array.isArray(rosterConfig.teacher) ? rosterConfig.teacher : [];
  const hasTeacherRoster = teacherRoster.length > 0;
  const isUnlistedTeacher = isTeacher && hasTeacherRoster && !teacherRoster.includes(member.id);

  const [serverIcon, avatar] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 512 })),
    loadImageFromUrl(memberAvatarUrl(member, 512)),
  ]);
  const image = await renderUserCard({
    avatar,
    classification,
    generatedAt,
    guild,
    member,
    serverIcon,
    blacklist: options.blacklist,
    previousBlacklistsCount: options.previousBlacklistsCount,
    isUnlistedTeacher,
  });
  const html = renderUserHtml({
    auditProfile: options.auditProfile,
    classification,
    generatedAt,
    guild,
    member,
    blacklist: options.blacklist,
    previousBlacklistsCount: options.previousBlacklistsCount,
    isUnlistedTeacher,
  });
  const imageName = `user-${member.id}-${guild.id}.png`;
  const htmlName = `user-${member.id}-${guild.id}.html`;

  return componentsV2Payload({
    accentColor: isUnlistedTeacher ? 0xff1744 : 0x9d581a,
    description: "User rank card",
    html,
    htmlName,
    image,
    imageName,
    text: userSummaryText(
      guild,
      member,
      classification,
      options.roleOwnerships,
      options.blacklist,
      options.previousBlacklistsCount,
      isUnlistedTeacher,
    ),
  });
}

function componentsV2Payload({
  accentColor,
  actionRows = [],
  description,
  html,
  htmlName,
  image,
  imageName,
  mentionContainer = null,
  text,
}) {
  const container = new ContainerBuilder()
    .setAccentColor(accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription(description),
      ),
    );

  if (actionRows.length) {
    container.addActionRowComponents(...actionRows);
  }

  container.addFileComponents(new FileBuilder().setURL(`attachment://${htmlName}`));

  const components = mentionContainer ? [container, mentionContainer] : [container];

  return {
    allowedMentions: { parse: [] },
    components,
    files: [
      new AttachmentBuilder(image, { name: imageName }),
      new AttachmentBuilder(Buffer.from(html, "utf8"), { name: htmlName }),
    ],
    flags: MessageFlags.IsComponentsV2,
  };
}

function profileForMode(modeValue) {
  const profile = PROFILE_BY_VALUE.get(String(modeValue ?? ""));
  if (!profile) throw new DomainRuleError("اختار Mode صحيح من الخيارات الموجودة.");
  return profile;
}

function parseStaffPagePayload(payload) {
  const { mode, staffPage, mentionPage } = parseStaffPagerPayload(payload);
  return { mentionPage, mode, page: staffPage };
}

function parseStaffMentionPagePayload(payload) {
  const { mode, staffPage, mentionPage } = parseStaffPagerPayload(payload);
  return { mode, page: mentionPage, staffPage };
}

function parseStaffPagerPayload(payload) {
  const [modeValue, staffPageValue, mentionPageValue] = String(payload ?? "").split(".");
  profileForMode(modeValue);
  return {
    mentionPage: parsePositiveInteger(mentionPageValue, 1),
    mode: modeValue,
    staffPage: parsePositiveInteger(staffPageValue, 1),
  };
}

function staffPageInfo(totalItems, requestedPage = 1) {
  const total = Math.max(0, Number(totalItems) || 0);
  const totalPages = Math.max(1, Math.ceil(total / STAFF_PAGE_SIZE));
  const current = clamp(parsePositiveInteger(requestedPage, 1), 1, totalPages);
  return {
    current,
    hasNext: current < totalPages,
    hasPrevious: current > 1,
    offset: (current - 1) * STAFF_PAGE_SIZE,
    pageSize: STAFF_PAGE_SIZE,
    totalItems: total,
    totalPages,
  };
}

function staffMentionPageInfo(totalItems, requestedPage = 1) {
  const total = Math.max(0, Number(totalItems) || 0);
  const pageSize = total <= MENTION_PAGINATION_THRESHOLD ? Math.max(1, total) : MENTION_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = clamp(parsePositiveInteger(requestedPage, 1), 1, totalPages);
  return {
    current,
    hasNext: current < totalPages,
    hasPrevious: current > 1,
    offset: (current - 1) * pageSize,
    pageSize,
    showControls: total > MENTION_PAGINATION_THRESHOLD,
    totalItems: total,
    totalPages,
  };
}

function staffPaginationRows(mode, pageInfo, mentionPageInfo) {
  if (pageInfo.totalPages <= 1) return [];
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(
          staffPageCustomId(
            mode.value,
            clamp(pageInfo.current - 1, 1, pageInfo.totalPages),
            mentionPageInfo.current,
          ),
        )
        .setLabel("السابق")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!pageInfo.hasPrevious),
      new ButtonBuilder()
        .setCustomId(
          staffPageCustomId(
            mode.value,
            clamp(pageInfo.current + 1, 1, pageInfo.totalPages),
            mentionPageInfo.current,
          ),
        )
        .setLabel("التالي")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!pageInfo.hasNext),
    ),
  ];
}

function staffMentionPaginationRows(mode, pageInfo, mentionPageInfo) {
  if (!mentionPageInfo.showControls || mentionPageInfo.totalPages <= 1) return [];
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(
          staffMentionPageCustomId(
            mode.value,
            pageInfo.current,
            clamp(mentionPageInfo.current - 1, 1, mentionPageInfo.totalPages),
          ),
        )
        .setLabel("السابق")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!mentionPageInfo.hasPrevious),
      new ButtonBuilder()
        .setCustomId(
          staffMentionPageCustomId(
            mode.value,
            pageInfo.current,
            clamp(mentionPageInfo.current + 1, 1, mentionPageInfo.totalPages),
          ),
        )
        .setLabel("التالي")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(!mentionPageInfo.hasNext),
    ),
  ];
}

function staffPageCustomId(modeValue, staffPage, mentionPage) {
  return buildCustomId({
    module: "community",
    feature: "staff",
    action: "page",
    payload: staffPagerPayload(modeValue, staffPage, mentionPage),
  });
}

function staffMentionPageCustomId(modeValue, staffPage, mentionPage) {
  return buildCustomId({
    module: "community",
    feature: "staff",
    action: "mentions",
    payload: staffPagerPayload(modeValue, staffPage, mentionPage),
  });
}

function staffPagerPayload(modeValue, staffPage, mentionPage) {
  return `${modeValue}.${staffPage}.${mentionPage}`;
}

function parsePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

async function collectStaffMembers(guild, mode, roleConfig = {}, rosterConfig = {}) {
  const members = await fetchFreshMembers(guild);
  const matchingRoles = rolesForProfile(guild, mode, roleConfig);
  const roster = rosterSetFor(mode, rosterConfig);
  const entries = [];

  for (const member of collectionValues(members)) {
    if (member.user?.bot) continue;
    const matchedRole = highestRoleForProfile(member, mode, roleConfig);
    if (!matchedRole) continue;
    entries.push({
      classification: classifyMember(member, roleConfig),
      matchedRole,
      member,
      rosterStatus: {
        enabled: roster.size > 0,
        listed: roster.size === 0 || roster.has(member.id),
        unlisted: roster.size > 0 && !roster.has(member.id),
      },
    });
  }

  entries.sort(compareStaffEntries);
  return { matchingRoles, members: entries };
}

function rosterSetFor(profile, rosterConfig = {}) {
  const values = Array.isArray(rosterConfig?.[profile.value]) ? rosterConfig[profile.value] : [];
  return new Set(values.map((id) => String(id ?? "").trim()).filter(Boolean));
}

async function fetchFreshMembers(guild) {
  let members = guild.members.cache;
  try {
    members = await guild.members.fetch({ withPresences: false });
  } catch {
    try {
      members = await guild.members.fetch();
    } catch {
      members = guild.members.cache;
    }
  }
  return members || guild.members.cache;
}

async function resolveGuildMember(guild, userId) {
  return guild.members.cache.get(userId) ?? guild.members.fetch(userId).catch(() => null);
}

function rolesForProfile(guild, profile, roleConfig = {}) {
  const configured = configuredRoleIdsFor(profile, roleConfig);
  const roles = collectionValues(guild.roles?.cache).filter((role) => role?.id !== guild.id);
  if (configured.length) {
    const configuredSet = new Set(configured);
    return roles.filter((role) => configuredSet.has(role.id)).sort(compareRolesDesc);
  }
  return roles
    .filter((role) => roleMatchesProfile(role, profile, roleConfig))
    .sort(compareRolesDesc);
}

function highestRoleForProfile(member, profile, roleConfig = {}) {
  return collectionValues(member.roles?.cache)
    .filter((role) => roleMatchesProfile(role, profile, roleConfig))
    .sort(compareRolesDesc)[0];
}

function classifyMember(member, roleConfig = {}) {
  const matches = collectionValues(member.roles?.cache)
    .flatMap((role) => matchingProfilesForRole(role, roleConfig))
    .sort(compareRoleMatches);

  if (!matches.length) return { allMatches: [], matchedRole: null, profile: MEMBER_PROFILE };
  return { allMatches: matches, matchedRole: matches[0].role, profile: matches[0].profile };
}

function classifyRole(role, roleConfig = {}) {
  const matches = STAFF_PROFILES.map((profile, index) => ({
    configured: isRoleConfiguredForProfile(role, profile, roleConfig),
    index,
    profile,
    role,
    score: roleMatchScore(role, profile, roleConfig),
  }))
    .filter((match) => match.score > 0)
    .sort(compareRoleMatches);
  return matches[0]?.profile ?? null;
}

function matchingProfilesForRole(role, roleConfig = {}) {
  return STAFF_PROFILES.map((profile, index) => ({
    configured: isRoleConfiguredForProfile(role, profile, roleConfig),
    index,
    profile,
    role,
    score: roleMatchScore(role, profile, roleConfig),
  })).filter((match) => match.score > 0);
}

function roleMatchesProfile(role, profile, roleConfig = {}) {
  return roleMatchScore(role, profile, roleConfig) > 0;
}

function roleMatchScore(role, profile, roleConfig = {}) {
  const configured = configuredRoleIdsFor(profile, roleConfig);
  if (configured.length) return configured.includes(role?.id) ? 10_000 : 0;

  const normalizedName = normalizeRoleName(role?.name);
  if (!normalizedName) return 0;

  let best = 0;
  for (const alias of profile.aliases) {
    const normalizedAlias = normalizeRoleName(alias);
    if (!normalizedAlias) continue;
    if (normalizedName === normalizedAlias) best = Math.max(best, 1000 + normalizedAlias.length);
    else if (hasNormalizedToken(normalizedName, normalizedAlias)) {
      best = Math.max(best, 700 + normalizedAlias.length);
    } else if (normalizedName.includes(normalizedAlias)) {
      best = Math.max(best, 300 + normalizedAlias.length);
    }
  }
  return best;
}

function configuredRoleIdsFor(profile, roleConfig = {}) {
  const value = roleConfig?.[profile.value];
  if (!Array.isArray(value)) return [];
  return value.map((roleId) => String(roleId ?? "").trim()).filter(Boolean);
}

function isRoleConfiguredForProfile(role, profile, roleConfig = {}) {
  return configuredRoleIdsFor(profile, roleConfig).includes(role?.id);
}

function normalizeRoleName(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}

function hasNormalizedToken(name, alias) {
  const pattern = new RegExp(`(^|\\s)${escapeRegExp(alias)}(\\s|$)`, "u");
  return pattern.test(name);
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compareStaffEntries(left, right) {
  return (
    compareRolesDesc(left.matchedRole, right.matchedRole) ||
    compareRolesDesc(highestRole(left.member), highestRole(right.member)) ||
    safeDisplayName(left.member).localeCompare(safeDisplayName(right.member), "ar", {
      numeric: true,
      sensitivity: "base",
    })
  );
}

function compareRoleMatches(left, right) {
  return (
    compareRolesDesc(left.role, right.role) ||
    Number(Boolean(right.configured)) - Number(Boolean(left.configured)) ||
    Number(right.score ?? 0) - Number(left.score ?? 0) ||
    STAFF_PROFILES.indexOf(left.profile) - STAFF_PROFILES.indexOf(right.profile)
  );
}

function compareRolesDesc(left, right) {
  return Number(right?.position ?? 0) - Number(left?.position ?? 0);
}

function highestRole(member) {
  return collectionValues(member.roles?.cache).sort(compareRolesDesc)[0] ?? null;
}

function collectionValues(collection) {
  if (!collection) return [];
  if (typeof collection.values === "function") return Array.from(collection.values());
  return Array.isArray(collection) ? collection : [];
}

async function loadMemberAvatars(entries, size) {
  return mapLimit(entries, AVATAR_LOAD_CONCURRENCY, (entry) =>
    loadImageFromUrl(memberAvatarUrl(entry.member, size)),
  );
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

const imageCache = new Map();

async function loadImageFromUrl(url) {
  if (!url) return null;
  if (imageCache.has(url)) {
    try {
      return await loadImage(imageCache.get(url));
    } catch {
      imageCache.delete(url);
    }
  }
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    const buffer = Buffer.from(await response.arrayBuffer());

    imageCache.set(url, buffer);
    if (imageCache.size > 150) {
      const firstKey = imageCache.keys().next().value;
      imageCache.delete(firstKey);
    }

    return await loadImage(buffer);
  } catch {
    return null;
  }
}

async function renderStaffBoard(data) {
  const canvas = createCanvas(STAFF_WIDTH, STAFF_HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawBackground(ctx, STAFF_WIDTH, STAFF_HEIGHT);
  drawStaffHeader(ctx, data);
  drawRoleStrip(ctx, data.matchingRoles, data.mode);
  drawStaffGrid(ctx, data);

  return encodePng(canvas);
}

async function renderUserCard({
  avatar,
  classification,
  generatedAt,
  guild,
  member,
  serverIcon,
  blacklist,
  previousBlacklistsCount,
  isUnlistedTeacher,
}) {
  const canvas = createCanvas(WIDTH, USER_HEIGHT);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  drawBackground(ctx, WIDTH, USER_HEIGHT);
  drawUserHeader(ctx, guild, serverIcon, generatedAt);
  drawUserHero(
    ctx,
    member,
    classification,
    avatar,
    blacklist,
    previousBlacklistsCount,
    isUnlistedTeacher,
  );
  drawUserRoleStack(ctx, classification);

  return encodePng(canvas);
}

function encodePng(canvas) {
  if (typeof canvas.encode === "function") return canvas.encode("png");
  return canvas.toBuffer("image/png");
}

function drawBackground(ctx, width, height) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, THEME.bg);
  bg.addColorStop(0.42, THEME.bg2);
  bg.addColorStop(1, "#2A1004");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  drawGlow(ctx, 170, 108, 190, "rgba(201,119,36,0.16)");
  drawGlow(ctx, 1100, Math.min(height - 180, 680), 250, "rgba(238,170,77,0.09)");
  ctx.strokeStyle = "rgba(238,170,77,0.18)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-80, 178);
  ctx.bezierCurveTo(180, 88, 318, 222, 546, 142);
  ctx.bezierCurveTo(766, 66, 928, 154, 1138, 98);
  ctx.bezierCurveTo(1238, 72, 1306, 56, 1390, 74);
  ctx.stroke();
  ctx.strokeStyle = "rgba(157,88,26,0.18)";
  ctx.beginPath();
  ctx.moveTo(-70, Math.min(height - 210, 610));
  ctx.bezierCurveTo(190, 500, 350, 668, 592, 560);
  ctx.bezierCurveTo(790, 472, 958, 548, 1190, 502);
  ctx.bezierCurveTo(1286, 484, 1348, 454, 1410, 468);
  ctx.stroke();
}

function drawGlow(ctx, x, y, r, color) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawStaffHeader(ctx, { generatedAt, guild, members, mode, pageInfo, serverIcon }) {
  const panelWidth = STAFF_WIDTH - 88;
  drawPanel(ctx, 44, 42, panelWidth, 148, 30);
  drawGoldTop(ctx, 44, 42, panelWidth);
  drawServerIcon(ctx, guild, serverIcon, 124, 122, 64);

  ctx.fillStyle = THEME.goldHi;
  setLatinFont(ctx, 21, "bold");
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("STAFF BOARD", 212, 86);

  setDisplayFont(ctx, guild.name, guild.name.length > 21 ? 38 : 46, 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(truncate(ctx, guild.name, 820), 212, 132);
  setArabicFont(ctx, 22, 800);
  ctx.fillStyle = THEME.muted;
  const pageLabel =
    pageInfo?.totalPages > 1 ? ` | Page ${pageInfo.current}/${pageInfo.totalPages}` : "";
  ctx.fillText(`Mode: ${mode.label}${pageLabel} | ${formatDate(generatedAt)}`, 214, 164);

  fillRoundRect(ctx, STAFF_WIDTH - 394, 70, 300, 86, 24, THEME.panel2, THEME.stroke, 2);
  setArabicFont(ctx, 22, 900);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("عدد الأعضاء", STAFF_WIDTH - 120, 104);
  setLatinFont(ctx, 42, 800);
  ctx.fillStyle = THEME.text;
  ctx.fillText(formatNumber(members.length), STAFF_WIDTH - 120, 146);
}

function drawRoleStrip(ctx, roles, mode) {
  const panelWidth = STAFF_WIDTH - 88;
  drawPanel(ctx, 44, 214, panelWidth, 58, 24);
  setArabicFont(ctx, 22, 900);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("الرولات المطابقة", STAFF_WIDTH - 84, 250);

  const roleNames = roles.length
    ? roles.slice(0, 4).map((role) => role.name)
    : ["لم يتم العثور على رول مطابق"];
  let x = 92;
  for (const roleName of roleNames) {
    const text = truncate(ctx, roleName, 214);
    const width = Math.min(252, Math.max(120, ctx.measureText(text).width + 42));
    fillRoundRect(ctx, x, 230, width, 28, 14, "rgba(238,170,77,0.11)", mode.color, 1);
    setDisplayFont(ctx, text, 16, 800);
    ctx.fillStyle = THEME.text;
    ctx.textAlign = "center";
    ctx.fillText(text, x + width / 2, 250);
    x += width + 16;
  }
}

function drawStaffGrid(ctx, { avatars, mode, renderedMembers }) {
  if (!renderedMembers.length) {
    drawPanel(ctx, 44, 310, STAFF_WIDTH - 88, 220, 30);
    setArabicFont(ctx, 38, 900);
    ctx.fillStyle = THEME.text;
    ctx.textAlign = "center";
    ctx.fillText("لا يوجد أعضاء في هذا الـ Mode حاليا", STAFF_WIDTH / 2, 414);
    setArabicFont(ctx, 24, 800);
    ctx.fillStyle = THEME.muted;
    ctx.fillText("تأكد من اسم الرول أو ترتيبه داخل السيرفر", STAFF_WIDTH / 2, 456);
    return;
  }

  const startX = 44;
  const startY = 302;
  const cardWidth = Math.floor(
    (STAFF_WIDTH - startX * 2 - STAFF_CARD_GAP * (STAFF_COLUMNS - 1)) / STAFF_COLUMNS,
  );
  renderedMembers.forEach((entry, index) => {
    const column = index % STAFF_COLUMNS;
    const row = Math.floor(index / STAFF_COLUMNS);
    const x = startX + column * (cardWidth + STAFF_CARD_GAP);
    const y = startY + row * (STAFF_CARD_HEIGHT + STAFF_CARD_GAP);
    drawStaffMemberCard(ctx, x, y, cardWidth, STAFF_CARD_HEIGHT, entry, avatars[index], mode);
  });
}

function drawStaffMemberCard(ctx, x, y, w, h, entry, avatar, mode) {
  const alert = entry.rosterStatus?.unlisted;
  drawPanel(ctx, x, y, w, h, 22, alert ? THEME.red : THEME.stroke, alert ? 3 : 2);
  drawAvatar(ctx, avatar, x + 58, y + 58, 38, safeDisplayName(entry.member));

  const name = safeDisplayName(entry.member);
  setDisplayFont(ctx, name, name.length > 18 ? 22 : 25, 800);
  ctx.fillStyle = THEME.text;
  ctx.textAlign = "left";
  ctx.fillText(truncate(ctx, name, w - 226), x + 112, y + 46);

  setLatinFont(ctx, 15, 700);
  ctx.fillStyle = THEME.dim;
  ctx.fillText(`ID ${entry.member.id}`, x + 114, y + 74);

  const roleName = entry.matchedRole?.name ?? mode.label;
  drawChip(ctx, x + w - 160, y + 30, 124, 34, roleName, alert ? THEME.red : mode.color);
  setArabicFont(ctx, 15, 800);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText(
    alert
      ? "خارج ملف المعلمين"
      : (entry.classification.profile.userLabel ?? entry.classification.profile.label),
    x + w - 38,
    y + 94,
  );
}

function drawUserHeader(ctx, guild, serverIcon, generatedAt) {
  drawPanel(ctx, 44, 42, 1192, 138, 30);
  drawGoldTop(ctx, 44, 42, 1192);
  drawServerIcon(ctx, guild, serverIcon, 124, 111, 58);
  setLatinFont(ctx, 21, "bold");
  ctx.fillStyle = THEME.goldHi;
  ctx.textAlign = "left";
  ctx.fillText("USER CARD", 212, 86);
  setDisplayFont(ctx, guild.name, guild.name.length > 21 ? 39 : 46, 700);
  ctx.fillStyle = THEME.text;
  ctx.fillText(truncate(ctx, guild.name, 660), 212, 130);
  setArabicFont(ctx, 21, 800);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(`آخر تحديث: ${formatDate(generatedAt)}`, 214, 160);
}

function drawUserHero(
  ctx,
  member,
  classification,
  avatar,
  blacklist = null,
  previousBlacklistsCount = 0,
  isUnlistedTeacher = false,
) {
  drawPanel(ctx, 44, 220, 1192, 318, 34);
  drawAvatar(ctx, avatar, 214, 379, 112, safeDisplayName(member));

  const profile = classification.profile;
  const displayColor = isUnlistedTeacher ? "#ff1744" : profile.color;
  const displayLabel = isUnlistedTeacher
    ? "خارج ملف المعلمين"
    : (profile.userLabel ?? profile.label);
  const name = safeDisplayName(member);
  setDisplayFont(ctx, name, name.length > 22 ? 44 : 58, 900);
  ctx.fillStyle = THEME.text;
  ctx.textAlign = "left";
  ctx.fillText(truncate(ctx, name, 560), 370, 336);

  setLatinFont(ctx, 24, 700);
  ctx.fillStyle = THEME.muted;
  ctx.fillText(userTag(member), 374, 376);
  ctx.fillStyle = THEME.dim;
  ctx.fillText(`ID ${member.id}`, 374, 416);

  fillRoundRect(ctx, 898, 288, 248, 128, 28, THEME.panel2, displayColor, 2);
  setArabicFont(ctx, 26, 900);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("نوع العضو", 1114, 330);
  setArabicFont(ctx, displayLabel.length > 12 ? 30 : 52, 900);
  ctx.fillStyle = displayColor;
  ctx.fillText(displayLabel, 1114, 394);

  const roleLabel = classification.matchedRole?.name ?? "بدون رول إداري";
  drawChip(ctx, 372, 454, 326, 42, roleLabel, displayColor);

  // Draw Blacklist and History info on the card itself
  if (blacklist || previousBlacklistsCount > 0) {
    const panelColor = blacklist ? "#ff1744" : THEME.stroke;
    const panelBg = THEME.panel2;
    fillRoundRect(ctx, 898, 434, 248, 80, 20, panelBg, panelColor, 2);

    ctx.textAlign = "center";
    if (blacklist) {
      const typeLabels = { images: "صور", links: "روابط", both: "صور وروابط" };
      const typeStr = typeLabels[blacklist.type] ?? blacklist.type;

      setArabicFont(ctx, 16, 900);
      ctx.fillStyle = "#ff1744";
      ctx.fillText(`بلاك ليست: ${typeStr}`, 898 + 124, 462);

      let dateText = "غير معروف";
      const dueTime = new Date(blacklist.dueAt).getTime();
      if (!isNaN(dueTime)) {
        dateText = formatDate(new Date(dueTime));
      }
      const dateTextFinal = blacklist.isPermanent ? "دائم" : dateText;

      setArabicFont(ctx, 14, 800);
      ctx.fillStyle = THEME.text;
      ctx.fillText(`ينتهي: ${dateTextFinal}`, 898 + 124, 492);
    } else {
      setArabicFont(ctx, 16, 900);
      ctx.fillStyle = THEME.goldHi;
      ctx.fillText("سوابق البلاك ليست", 898 + 124, 462);

      setArabicFont(ctx, 16, 800);
      ctx.fillStyle = THEME.text;
      ctx.fillText(`${previousBlacklistsCount} بلاك ليست`, 898 + 124, 492);
    }
  }
}

function drawUserRoleStack(ctx, classification) {
  drawPanel(ctx, 44, 580, 1192, 116, 28);
  setArabicFont(ctx, 25, 900);
  ctx.fillStyle = THEME.muted;
  ctx.textAlign = "right";
  ctx.fillText("الرولات المؤثرة في التصنيف", 1198, 625);

  const matches = classification.allMatches.length
    ? classification.allMatches.slice(0, 5)
    : [{ profile: MEMBER_PROFILE, role: { name: "عضو عادي", position: 0 } }];
  let x = 84;
  for (const match of matches) {
    const label = match.role?.name ?? match.profile.label;
    const width = Math.min(250, Math.max(132, measureChipWidth(ctx, label)));
    drawChip(ctx, x, 638, width, 38, label, match.profile.color);
    x += width + 18;
  }
}

function drawServerIcon(ctx, guild, serverIcon, x, y, radius) {
  drawAvatar(ctx, serverIcon, x, y, radius, guild.name);
}

function drawAvatar(ctx, avatar, cx, cy, radius, fallbackText) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#090806";
  ctx.fill();
  ctx.lineWidth = Math.max(3, Math.floor(radius / 15));
  ctx.strokeStyle = THEME.goldHi;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 8, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    coverImage(ctx, avatar, cx - radius + 8, cy - radius + 8, (radius - 8) * 2, (radius - 8) * 2);
  } else {
    ctx.fillStyle = THEME.panel2;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    setDisplayFont(ctx, fallbackInitial(fallbackText), radius * 0.86, 900);
    ctx.fillStyle = THEME.goldHi;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fallbackInitial(fallbackText), cx, cy + radius * 0.08);
  }
  ctx.restore();
}

function drawChip(ctx, x, y, w, h, label, color) {
  fillRoundRect(ctx, x, y, w, h, Math.floor(h / 2), "rgba(238,170,77,0.10)", color, 1.5);
  const text = truncate(ctx, label, w - 30);
  setDisplayFont(ctx, text, h > 40 ? 20 : 17, 800);
  ctx.fillStyle = THEME.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(text, x + w / 2, y + Math.floor(h * 0.68));
}

function measureChipWidth(ctx, label) {
  setDisplayFont(ctx, label, 17, 800);
  return ctx.measureText(String(label ?? "")).width + 48;
}

function drawPanel(ctx, x, y, w, h, r = 30, stroke = THEME.stroke, lineWidth = 2) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 15;
  fillRoundRect(ctx, x, y, w, h, r, THEME.panel, stroke, lineWidth);
  ctx.restore();
}

function drawGoldTop(ctx, x, y, w) {
  const line = ctx.createLinearGradient(x, y, x + w, y);
  line.addColorStop(0, THEME.accent);
  line.addColorStop(0.5, THEME.goldHi);
  line.addColorStop(1, THEME.line);
  fillRoundRect(ctx, x, y, w, 7, 4, line);
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function coverImage(ctx, image, x, y, w, h) {
  const scale = Math.max(w / image.width, h / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image, x + (w - width) / 2, y + (h - height) / 2, width, height);
}

function renderStaffHtml({ generatedAt, guild, matchingRoles, members, mode }) {
  const cards = members
    .map(
      (entry, index) => `
        <article class="member-card${entry.rosterStatus?.unlisted ? " unlisted" : ""}">
          <span class="index">${index + 1}</span>
          <img src="${escapeHtml(memberAvatarUrl(entry.member, 128))}" alt="${escapeHtml(safeDisplayName(entry.member))}">
          <div class="identity">
            <h2>${escapeHtml(safeDisplayName(entry.member))}</h2>
            <p>${escapeHtml(userTag(entry.member))}</p>
            <code>${escapeHtml(entry.member.id)}</code>
          </div>
          <div class="role">
            <strong>${escapeHtml(entry.matchedRole?.name ?? mode.label)}</strong>
            <span>${escapeHtml(entry.rosterStatus?.unlisted ? "خارج ملف المعلمين" : (entry.classification.profile.userLabel ?? entry.classification.profile.label))}</span>
          </div>
        </article>`,
    )
    .join("");
  const empty = members.length
    ? ""
    : `<section class="empty">لا يوجد أعضاء مطابقين لهذا الـ Mode حاليا.</section>`;
  const roleList = matchingRoles.length
    ? matchingRoles.map((role) => `<span>${escapeHtml(role.name)}</span>`).join("")
    : "<span>لا يوجد رول مطابق</span>";

  return htmlDocument({
    body: `
      <header>
        <p>STAFF BOARD</p>
        <h1>${escapeHtml(guild.name)} - ${escapeHtml(mode.label)}</h1>
        <div class="meta">
          <span>الأعضاء: ${formatNumber(members.length)}</span>
          <span>التاريخ: ${escapeHtml(formatDate(generatedAt))}</span>
        </div>
      </header>
      <section class="roles">${roleList}</section>
      <main class="staff-grid">${cards}${empty}</main>`,
    title: `${guild.name} Staff ${mode.label}`,
  });
}

function renderUserHtml({
  auditProfile,
  classification,
  generatedAt,
  guild,
  member,
  blacklist = null,
  previousBlacklistsCount = 0,
  isUnlistedTeacher = false,
}) {
  const profile = classification.profile;
  const displayLabel = isUnlistedTeacher
    ? "خارج ملف المعلمين"
    : (profile.userLabel ?? profile.label);
  const htmlClass = isUnlistedTeacher ? "unlisted-teacher" : profile.htmlClass;
  const matches = classification.allMatches.length
    ? classification.allMatches
        .map(
          (match) =>
            `<span class="${escapeHtml(match.profile.htmlClass)}">${escapeHtml(
              match.role?.name ?? match.profile.label,
            )}</span>`,
        )
        .join("")
    : `<span class="member">عضو عادي</span>`;
  const auditHtml = renderUserAuditHtml(auditProfile, member);
  const membershipTimelineHtml = renderMembershipTimeline(member, auditProfile);
  const currentRolesHtml = renderCurrentRolesHtml(member);
  const blacklistHtml = renderBlacklistHtml(blacklist, previousBlacklistsCount);

  return htmlDocument({
    body: `
      <header>
        <p>USER CARD</p>
        <h1>${escapeHtml(safeDisplayName(member))}</h1>
        <div class="meta">
          <span>${escapeHtml(guild.name)}</span>
          <span>${escapeHtml(formatDate(generatedAt))}</span>
        </div>
      </header>
      <main class="profile-main">
        <article class="profile-card ${escapeHtml(htmlClass)}">
          <img src="${escapeHtml(memberAvatarUrl(member, 512))}" alt="${escapeHtml(safeDisplayName(member))}">
          <section>
            <h2>${escapeHtml(displayLabel)}</h2>
            <p>${escapeHtml(userTag(member))}</p>
            <code>${escapeHtml(member.id)}</code>
            <div class="roles">${matches}</div>
          </section>
        </article>
        ${blacklistHtml}
        ${membershipTimelineHtml}
        ${currentRolesHtml}
        ${auditHtml}
      </main>`,
    title: `${guild.name} User ${safeDisplayName(member)}`,
  });
}

function renderBlacklistHtml(blacklist, previousBlacklistsCount) {
  if (!blacklist && previousBlacklistsCount === 0) {
    return "";
  }

  let activeStatusHtml = "";
  if (blacklist) {
    const typeLabels = { images: "صور", links: "روابط", both: "صور وروابط" };
    const typeStr = typeLabels[blacklist.type] ?? blacklist.type;
    const dateText = blacklist.isPermanent ? "دائم" : formatDateTime(blacklist.dueAt);
    activeStatusHtml = `
      <div class="blacklist-card active">
        <span class="badge red">بلاك ليست نشط</span>
        <p><strong>نوع الحظر:</strong> ${escapeHtml(typeStr)}</p>
        <p><strong>تاريخ الانتهاء:</strong> ${escapeHtml(dateText)}</p>
        ${blacklist.reason ? `<p><strong>السبب:</strong> ${escapeHtml(blacklist.reason)}</p>` : ""}
      </div>`;
  }

  const historyHtml =
    previousBlacklistsCount > 0
      ? `<div class="blacklist-card history">
         <span class="badge orange">سجل السوابق</span>
         <p>تم إدراج العضو في البلاك ليست عدد <strong>${previousBlacklistsCount}</strong> مرة سابقاً.</p>
       </div>`
      : "";

  return `
    <section class="blacklist-section">
      <h3>حالة البلاك ليست والرقابة</h3>
      <div class="blacklist-grid">
        ${activeStatusHtml}
        ${historyHtml}
      </div>
    </section>
  `;
}

function renderMembershipTimeline(member, auditProfile) {
  const events = Array.isArray(auditProfile?.events) ? auditProfile.events : [];
  const lastLeave = latestEventDate(events, "GUILD_MEMBER_LEAVE");
  const joinedAt =
    member.joinedAt ?? (member.joinedTimestamp ? new Date(member.joinedTimestamp) : null);
  return `
        <section class="membership-timeline">
          <article>
            <span>دخل السيرفر</span>
            <strong>${escapeHtml(formatDateTime(joinedAt))}</strong>
          </article>
          <article>
            <span>آخر خروج محفوظ</span>
            <strong>${escapeHtml(lastLeave ? formatDateTime(lastLeave) : "مفيش خروج محفوظ")}</strong>
          </article>
        </section>`;
}

function latestEventDate(events, type) {
  const event = events.find((item) => item.type === type);
  return event?.createdAt ?? null;
}

function renderCurrentRolesHtml(member) {
  const roles = collectionValues(member.roles?.cache)
    .filter((role) => role?.id && role.id !== member.guild?.id)
    .sort(compareRolesDesc);
  const roleItems = roles.length
    ? roles
        .map(
          (role) =>
            `<span><b>${escapeHtml(role.name)}</b><code>${escapeHtml(role.id)}</code></span>`,
        )
        .join("")
    : `<em>العضو ممعهوش رولات ظاهرة حاليا.</em>`;
  return `
        <section class="current-roles">
          <div>
            <p>CURRENT ROLES</p>
            <h2>الرولات الحالية</h2>
          </div>
          <div class="current-role-list">${roleItems}</div>
        </section>`;
}

function renderUserAuditHtml(auditProfile, member) {
  if (!auditProfile) return "";
  const metrics = auditProfile.metrics ?? {};
  const events = Array.isArray(auditProfile.events) ? auditProfile.events : [];
  const categories = auditProfile.categories ?? {};
  const categoryOptions = Object.entries(categories)
    .map(
      ([value, label]) =>
        `<option value="${escapeHtml(value === "all" ? "" : value)}">${escapeHtml(label)}</option>`,
    )
    .join("");
  const notes = (auditProfile.notes ?? []).map((note) => `<li>${escapeHtml(note)}</li>`).join("");
  const rows = events.map((event) => auditEventRow(event)).join("");
  return `
        <section class="audit-dashboard">
          <div class="audit-head">
            <div>
              <p>AUDIT PROFILE</p>
              <h2>ملف نشاط ${escapeHtml(safeDisplayName(member))}</h2>
            </div>
            <span>${escapeHtml(formatDate(auditProfile.generatedAt))}</span>
          </div>
          <div class="audit-stats">
            ${auditStat("دخول السيرفر", metrics.joins)}
            ${auditStat("خروج من السيرفر", metrics.leaves)}
            ${auditStat("رسائل", metrics.messagesSent)}
            ${auditStat("لينكات", metrics.linksSent)}
            ${auditStat("صور", metrics.imagesSent)}
            ${auditStat("أوامر", metrics.commandsUsed)}
            ${auditStat("أوامر فشلت", metrics.commandFailures)}
            ${auditStat("دخل صوت", metrics.voiceJoins)}
            ${auditStat("خرج صوت", metrics.voiceLeaves)}
            ${auditStat("نقل صوت", metrics.voiceMoves)}
            ${auditStat("فتح كاميرا", metrics.cameraOn)}
            ${auditStat("قفل كاميرا", metrics.cameraOff)}
            ${auditStat("بدأ Stream", metrics.streamStarts)}
            ${auditStat("Self Mute", metrics.selfMutes)}
            ${auditStat("Self Deafen", metrics.selfDeafens)}
            ${auditStat("عمل Mute", metrics.serverMutesGiven)}
            ${auditStat("اتعمله Mute", metrics.serverMutesReceived)}
            ${auditStat("عمل Deafen", metrics.serverDeafensGiven)}
            ${auditStat("اتعمله Deafen", metrics.serverDeafensReceived)}
            ${auditStat("Kick عليه", metrics.kicksReceived)}
            ${auditStat("Ban عليه", metrics.bansReceived)}
            ${auditStat("عمل Ban", metrics.bansGiven)}
            ${auditStat("عمل Kick", metrics.kicksGiven)}
            ${auditStat("أدى Timeout", metrics.timeoutsGiven)}
            ${auditStat("Timeout عليه", metrics.timeoutsReceived)}
            ${auditStat("خد رولات", metrics.rolesReceived)}
            ${auditStat("اتشال منه رولات", metrics.rolesLost)}
            ${auditStat("أضاف رولات", metrics.rolesGiven)}
            ${auditStat("شال رولات", metrics.rolesRemoved)}
            ${auditStat("مسح رسائل", metrics.messageDeletes)}
            ${auditStat("ستيكر/إيموجي", metrics.stickerChanges)}
          </div>
          <ul class="audit-notes">${notes}</ul>
          <div class="audit-controls">
            <input id="auditSearch" type="search" placeholder="دور بالاسم، ID، reason، الرول، نوع الحدث..." autocomplete="off">
            <select id="auditFilter">${categoryOptions}</select>
            <strong id="auditCount">${events.length}</strong>
          </div>
          <div class="audit-table-wrap">
            <table class="audit-table">
              <thead>
                <tr>
                  <th>الوقت</th>
                  <th>النوع</th>
                  <th>العلاقة</th>
                  <th>مين عمل</th>
                  <th>على مين / إيه</th>
                  <th>التفاصيل</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>${rows || emptyAuditRow()}</tbody>
            </table>
          </div>
        </section>
        <script>
          (() => {
            const search = document.getElementById("auditSearch");
            const filter = document.getElementById("auditFilter");
            const count = document.getElementById("auditCount");
            const rows = [...document.querySelectorAll("[data-audit-row]")];
            const apply = () => {
              const q = search.value.trim().toLowerCase();
              const category = filter.value;
              let visible = 0;
              for (const row of rows) {
                const okCategory = !category || row.dataset.category === category;
                const okSearch = !q || row.dataset.search.includes(q);
                const show = okCategory && okSearch;
                row.hidden = !show;
                if (show) visible += 1;
              }
              count.textContent = String(visible);
            };
            search.addEventListener("input", apply);
            filter.addEventListener("change", apply);
            apply();
          })();
        </script>`;
}

function auditStat(label, value) {
  return `<article><span>${escapeHtml(label)}</span><strong>${formatNumber(value ?? 0)}</strong></article>`;
}

function auditEventRow(event) {
  const search = [
    event.label,
    event.category,
    event.relation,
    event.actor?.name,
    event.actor?.id,
    event.target?.name,
    event.target?.id,
    event.details,
    roleNamesForSearch(event),
    event.reason,
    event.source,
  ]
    .join(" ")
    .toLowerCase();
  return `
                <tr data-audit-row data-category="${escapeHtml(event.category)}" data-search="${escapeHtml(search)}">
                  <td>${escapeHtml(formatDateTime(event.createdAt))}<small>${escapeHtml(event.source ?? "")}</small></td>
                  <td><b>${escapeHtml(event.label ?? "")}</b><small>${escapeHtml(event.type ?? "")}</small></td>
                  <td>${escapeHtml(relationLabel(event.relation))}</td>
                  <td>${auditEntity(event.actor)}</td>
                  <td>${auditEntity(event.target)}</td>
                  <td>${auditDetails(event)}</td>
                  <td>${escapeHtml(event.reason || "بدون reason")}</td>
                </tr>`;
}

function auditDetails(event) {
  const roles = Array.isArray(event.meta?.roles) ? event.meta.roles : [];
  const roleBadges = roles.length
    ? `<div class="audit-role-list">${roles
        .map(
          (role) =>
            `<span>${escapeHtml(role.name)}${role.id ? `<code>${escapeHtml(role.id)}</code>` : ""}</span>`,
        )
        .join("")}</div>`
    : "";
  const details = event.details ? `<p>${escapeHtml(event.details)}</p>` : "";
  return `${details}${roleBadges}` || "";
}

function auditEntity(entity) {
  if (!entity) return `<span class="audit-entity"><b>غير معروف</b></span>`;
  const avatar = entity.avatarUrl
    ? `<img src="${escapeHtml(entity.avatarUrl)}" alt="${escapeHtml(entity.name ?? "user")}">`
    : `<span class="audit-avatar">${escapeHtml(fallbackInitial(entity.name ?? entity.id))}</span>`;
  return `<span class="audit-entity">${avatar}<span><b>${escapeHtml(entity.name ?? "غير معروف")}</b><code>${escapeHtml(entity.id ?? "")}</code></span></span>`;
}

function roleNamesForSearch(event) {
  const roles = Array.isArray(event.meta?.roles) ? event.meta.roles : [];
  return roles.map((role) => `${role.name ?? ""} ${role.id ?? ""}`).join(" ");
}

function emptyAuditRow() {
  return `<tr><td colspan="7">لا يوجد Audit Log متاح للشخص ده حاليا.</td></tr>`;
}

function relationLabel(value) {
  if (value === "actor") return "هو اللي عمل";
  if (value === "target") return "اتعمل عليه";
  if (value === "reason") return "مذكور في reason";
  return "مرتبط";
}

function htmlDocument({ body, title }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #070504;
      --panel: #0d0b08;
      --panel-2: #12100d;
      --stroke: #74461d;
      --accent: #c97724;
      --gold: #facc69;
      --text: #f4f7fb;
      --muted: #b99a73;
      --dim: #6c5233;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      font-family: "Cairo", "Segoe UI", Tahoma, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at 10% 0%, rgba(201, 119, 36, 0.18), transparent 30rem),
        linear-gradient(135deg, var(--bg), #140904 48%, #2a1004);
      padding: 32px;
    }
    header {
      border: 1px solid var(--stroke);
      border-radius: 24px;
      background: rgba(13, 11, 8, 0.92);
      padding: 28px 32px;
      box-shadow: 0 24px 80px rgba(0, 0, 0, 0.35);
    }
    header p {
      margin: 0 0 8px;
      color: var(--gold);
      font-weight: 900;
      letter-spacing: 0;
    }
    h1, h2 { margin: 0; }
    h1 { font-size: clamp(34px, 5vw, 64px); line-height: 1.1; }
    .meta, .roles {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-top: 18px;
    }
    .meta span, .roles span {
      border: 1px solid rgba(250, 204, 105, 0.42);
      border-radius: 999px;
      background: rgba(238, 170, 77, 0.1);
      color: var(--muted);
      padding: 8px 14px;
      font-weight: 800;
    }
    main {
      display: grid;
      gap: 16px;
      margin-top: 22px;
    }
    .member-card, .profile-card {
      position: relative;
      display: grid;
      grid-template-columns: auto 1fr auto;
      align-items: center;
      gap: 18px;
      border: 1px solid var(--stroke);
      border-radius: 22px;
      background: rgba(13, 11, 8, 0.9);
      padding: 18px;
    }
    .staff-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .member-card.unlisted, .profile-card.unlisted-teacher {
      border-color: #a33a3a;
      box-shadow: 0 0 0 2px rgba(163, 58, 58, 0.38), 0 24px 80px rgba(0, 0, 0, 0.35);
    }
    .profile-card.unlisted-teacher h2 {
      color: #ff1744 !important;
    }
    .member-card.unlisted .role {
      border-color: rgba(163, 58, 58, 0.85);
      background: rgba(163, 58, 58, 0.13);
    }
    .member-card img, .profile-card img {
      width: 74px;
      height: 74px;
      border-radius: 50%;
      border: 3px solid var(--gold);
      object-fit: cover;
    }
    .identity h2 { font-size: 26px; }
    .identity p, .profile-card p {
      margin: 4px 0;
      color: var(--muted);
      font-weight: 800;
    }
    code {
      direction: ltr;
      display: inline-block;
      color: var(--dim);
      font-weight: 900;
    }
    .index {
      position: absolute;
      top: 14px;
      left: 18px;
      color: var(--dim);
      font-weight: 900;
    }
    .role {
      min-width: 180px;
      text-align: center;
      border-radius: 18px;
      border: 1px solid rgba(250, 204, 105, 0.45);
      background: rgba(238, 170, 77, 0.1);
      padding: 12px;
    }
    .role strong, .role span { display: block; }
    .role span { color: var(--muted); margin-top: 4px; }
    .profile-card {
      grid-template-columns: auto 1fr;
      padding: 30px;
    }
    .profile-card img {
      width: 190px;
      height: 190px;
    }
    .profile-card h2 {
      color: var(--gold);
      font-size: clamp(46px, 8vw, 92px);
      line-height: 1;
    }
    .membership-timeline {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 12px;
    }
    .membership-timeline article {
      border: 1px solid var(--stroke);
      border-radius: 18px;
      background: rgba(13, 11, 8, 0.9);
      padding: 18px;
    }
    .membership-timeline span {
      display: block;
      color: var(--muted);
      font-weight: 900;
      margin-bottom: 8px;
    }
    .membership-timeline strong {
      color: var(--goldHi);
      font-size: clamp(18px, 2.4vw, 28px);
      overflow-wrap: anywhere;
    }
    .current-roles {
      border: 1px solid var(--stroke);
      border-radius: 22px;
      background: rgba(13, 11, 8, 0.9);
      padding: 22px;
    }
    .current-roles p {
      margin: 0 0 6px;
      color: var(--gold);
      font-weight: 900;
    }
    .current-roles h2 {
      font-size: clamp(28px, 4vw, 44px);
      line-height: 1.15;
    }
    .current-role-list {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 16px;
    }
    .current-role-list span {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      max-width: 100%;
      border: 1px solid rgba(250, 204, 105, 0.34);
      border-radius: 999px;
      background: rgba(238, 170, 77, 0.1);
      padding: 8px 12px;
      overflow-wrap: anywhere;
    }
    .current-role-list em {
      color: var(--muted);
      font-weight: 800;
      font-style: normal;
    }
    .empty {
      border: 1px solid var(--stroke);
      border-radius: 22px;
      background: rgba(13, 11, 8, 0.9);
      color: var(--muted);
      padding: 42px;
      text-align: center;
      font-size: 28px;
      font-weight: 900;
    }
    .audit-dashboard {
      border: 1px solid var(--stroke);
      border-radius: 22px;
      background: rgba(13, 11, 8, 0.9);
      padding: 22px;
      overflow: hidden;
    }
    .audit-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      margin-bottom: 18px;
    }
    .audit-head p {
      margin: 0 0 6px;
      color: var(--gold);
      font-weight: 900;
    }
    .audit-head h2 {
      font-size: clamp(28px, 4vw, 44px);
      line-height: 1.15;
    }
    .audit-head > span {
      color: var(--muted);
      font-weight: 900;
      white-space: nowrap;
    }
    .audit-stats {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .audit-stats article {
      border: 1px solid rgba(250, 204, 105, 0.28);
      border-radius: 16px;
      background: rgba(18, 16, 13, 0.82);
      padding: 14px;
      min-width: 0;
    }
    .audit-stats span {
      display: block;
      color: var(--muted);
      font-weight: 800;
      font-size: 14px;
    }
    .audit-stats strong {
      display: block;
      color: var(--text);
      font-size: 28px;
      margin-top: 4px;
    }
    .audit-notes {
      list-style: none;
      margin: 0 0 16px;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    .audit-notes li {
      border: 1px solid rgba(96, 165, 250, 0.24);
      border-radius: 14px;
      background: rgba(96, 165, 250, 0.08);
      color: var(--muted);
      padding: 10px 12px;
      line-height: 1.55;
    }
    .audit-controls {
      display: grid;
      grid-template-columns: minmax(220px, 1fr) minmax(180px, 260px) auto;
      gap: 10px;
      align-items: center;
      margin-bottom: 14px;
    }
    .audit-controls input,
    .audit-controls select {
      width: 100%;
      min-height: 44px;
      border: 1px solid var(--stroke);
      border-radius: 14px;
      background: rgba(7, 5, 4, 0.82);
      color: var(--text);
      padding: 0 14px;
      font: inherit;
      font-weight: 800;
    }
    .audit-controls strong {
      min-width: 54px;
      text-align: center;
      border: 1px solid rgba(250, 204, 105, 0.42);
      border-radius: 14px;
      color: var(--gold);
      padding: 10px 12px;
    }
    .audit-table-wrap {
      overflow-x: auto;
      border: 1px solid rgba(250, 204, 105, 0.18);
      border-radius: 16px;
    }
    .audit-table {
      width: 100%;
      min-width: 980px;
      border-collapse: collapse;
      background: rgba(7, 5, 4, 0.44);
    }
    .audit-table th,
    .audit-table td {
      text-align: right;
      vertical-align: top;
      border-bottom: 1px solid rgba(250, 204, 105, 0.12);
      padding: 12px;
      line-height: 1.5;
    }
    .audit-table th {
      color: var(--gold);
      background: rgba(18, 16, 13, 0.86);
      font-size: 14px;
    }
    .audit-table small {
      display: block;
      color: var(--dim);
      font-weight: 800;
      margin-top: 4px;
    }
    .audit-table p {
      margin: 0 0 8px;
    }
    .audit-role-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .audit-role-list span {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: 100%;
      border: 1px solid rgba(250, 204, 105, 0.34);
      border-radius: 999px;
      background: rgba(238, 170, 77, 0.1);
      color: var(--text);
      padding: 6px 10px;
      font-weight: 900;
      overflow-wrap: anywhere;
    }
    .audit-role-list code {
      color: var(--muted);
      font-size: 12px;
    }
    .audit-entity {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: 10px;
      min-width: 190px;
    }
    .audit-entity img,
    .audit-avatar {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 2px solid var(--gold);
      object-fit: cover;
    }
    .audit-avatar {
      display: inline-grid;
      place-items: center;
      background: var(--panel-2);
      color: var(--gold);
      font-weight: 900;
    }
    .audit-entity b,
    .audit-entity code {
      max-width: 220px;
      overflow-wrap: anywhere;
    }
    .blacklist-section {
      border: 1px solid var(--stroke);
      border-radius: 22px;
      background: rgba(13, 11, 8, 0.9);
      padding: 22px;
    }
    .blacklist-section h3 {
      margin: 0 0 16px;
      color: var(--gold);
      font-size: 24px;
      font-weight: 900;
    }
    .blacklist-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .blacklist-card {
      border: 1px solid var(--stroke);
      border-radius: 16px;
      background: rgba(18, 16, 13, 0.82);
      padding: 18px;
    }
    .blacklist-card.active {
      border-color: #ff1744;
      box-shadow: 0 0 12px rgba(255, 23, 68, 0.15);
    }
    .blacklist-card.history {
      border-color: var(--stroke);
    }
    .blacklist-card p {
      margin: 8px 0 0;
      color: var(--text);
    }
    .blacklist-card p strong {
      color: var(--muted);
    }
    .badge {
      display: inline-block;
      padding: 4px 10px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 900;
    }
    .badge.red {
      background: rgba(255, 23, 68, 0.16);
      color: #ff1744;
      border: 1px solid rgba(255, 23, 68, 0.35);
    }
    .badge.orange {
      background: rgba(250, 166, 26, 0.16);
      color: var(--gold);
      border: 1px solid rgba(250, 166, 26, 0.35);
    }
    @media (max-width: 760px) {
      body { padding: 16px; }
      .staff-grid { grid-template-columns: 1fr; }
      .member-card, .profile-card { grid-template-columns: 1fr; text-align: center; }
      .role { width: 100%; }
      .profile-card img { margin: 0 auto; }
      .meta, .roles { justify-content: center; }
      .audit-head { display: grid; }
      .audit-controls { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
${body}
</body>
</html>`;
}

function staffMentionContainer(guild, mode, members, pageInfo, mentionPageInfo) {
  const container = new ContainerBuilder()
    .setAccentColor(0x74461d)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(staffMentionText(guild, mode, members, mentionPageInfo)),
    );

  const rows = staffMentionPaginationRows(mode, pageInfo, mentionPageInfo);
  if (rows.length) container.addActionRowComponents(...rows);
  return container;
}

function staffMentionText(guild, mode, members, mentionPageInfo) {
  const lines = [
    `### منشنات ${mode.label} - ${guild.name}`,
    `> الصفحة \`${mentionPageInfo.current}/${mentionPageInfo.totalPages}\` | العدد \`${members.length}\` | بدون تنبيهات`,
  ];

  if (!members.length) {
    lines.push("", "لا يوجد أعضاء مطابقين لهذا الـ Mode حاليا.");
    return lines.join("\n");
  }

  const pageMembers = members.slice(
    mentionPageInfo.offset,
    mentionPageInfo.offset + mentionPageInfo.pageSize,
  );
  for (const [index, entry] of pageMembers.entries()) {
    const number = mentionPageInfo.offset + index + 1;
    const name = markdownInlineCode(safeDisplayName(entry.member));
    const status = entry.rosterStatus?.unlisted ? " - خارج ملف المعلمين" : "";
    lines.push(`${number}. <@${entry.member.id}> ${name}${status}`);
  }

  return lines.join("\n");
}

function staffSummaryText(guild, mode, members, matchingRoles, renderedCount, pageInfo) {
  const unlistedCount = members.filter((entry) => entry.rosterStatus?.unlisted).length;
  const lines = [
    `### Staff Board - ${mode.label}`,
    `> **Server:** ${guild.name}`,
    `> **Members:** \`${members.length}\``,
    `> **Rendered:** \`${renderedCount}\``,
    `> **Page:** \`${pageInfo.current}/${pageInfo.totalPages}\``,
    `> **Matching Roles:** ${matchingRoles.length ? matchingRoles.map((role) => `\`${role.name}\``).join(", ") : "`None`"}`,
  ];
  if (unlistedCount) lines.push(`> **خارج ملف Excel:** \`${unlistedCount}\``);
  if (pageInfo.totalPages > 1) lines.push("> استخدم الأزرار للتنقل بين صفحات الصورة.");
  if (members.length > renderedCount) lines.push("> ملف HTML يحتوي كل الأعضاء كاملين.");
  return lines.join("\n");
}

function userSummaryText(
  guild,
  member,
  classification,
  roleOwnerships = [],
  _blacklist = null,
  _previousBlacklistsCount = 0,
  isUnlistedTeacher = false,
) {
  const profile = classification.profile;
  const premiumRoles = roleOwnerships.filter((record) => record.type === "PREMIUM");
  const privateRoles = roleOwnerships.filter((record) => record.type === "PRIVATE");
  const displayLabel = isUnlistedTeacher
    ? "خارج ملف المعلمين"
    : (profile.userLabel ?? profile.label);
  const lines = [
    "### User Card",
    `> **Server:** ${guild.name}`,
    `> **Member:** ${safeDisplayName(member)}`,
    `> **ID:** \`${member.id}\``,
    `> **Type:** \`${displayLabel}\``,
  ];
  if (classification.matchedRole)
    lines.push(`> **Highest Matched Role:** \`${classification.matchedRole.name}\``);

  if (premiumRoles.length) {
    lines.push("> **Premium Member:** `Yes`");
    lines.push(`> **Premium Roles:** ${roleMentions(premiumRoles)}`);
  }
  if (privateRoles.length) {
    lines.push(`> **Private Roles:** ${roleMentions(privateRoles)}`);
  }
  return lines.join("\n");
}

function roleMentions(records) {
  return records.map((record) => `<@&${record.roleId}>`).join(", ");
}

function displayName(member) {
  return (
    member?.nickname ||
    member?.displayName ||
    member?.user?.globalName ||
    member?.user?.username ||
    member?.user?.tag ||
    "Unknown"
  );
}

function safeDisplayName(member) {
  const name = displayName(member);
  if (!shouldPreferUsername(name)) return name;
  return member?.user?.username || member?.user?.tag || name;
}

function shouldPreferUsername(value) {
  const text = String(value ?? "");
  return Array.from(text).some((char) => {
    const codePoint = char.codePointAt(0);
    return codePoint > 0x7f && (codePoint < 0x0600 || codePoint > 0x06ff);
  });
}

function userTag(member) {
  return member?.user?.tag || member?.user?.username || displayName(member);
}

function markdownInlineCode(value) {
  const text = String(value ?? "Unknown").replace(/`/g, "'");
  return `\`${text}\``;
}

function memberAvatarUrl(member, size = 256) {
  if (typeof member?.displayAvatarURL === "function") {
    return member.displayAvatarURL({ extension: "png", size });
  }
  if (typeof member?.user?.displayAvatarURL === "function") {
    return member.user.displayAvatarURL({ extension: "png", size });
  }
  return member?.user?.avatarURL?.({ extension: "png", size }) ?? null;
}

function fallbackInitial(value) {
  return (
    String(value ?? "?")
      .trim()
      .charAt(0)
      .toUpperCase() || "?"
  );
}

function truncate(ctx, value, maxWidth) {
  const text = String(value ?? "Unknown");
  if (ctx.measureText(text).width <= maxWidth) return text;
  let low = 0;
  let high = text.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}...`).width <= maxWidth) low = mid;
    else high = mid - 1;
  }
  return `${text.slice(0, low)}...`;
}

function formatDate(date) {
  if (!date) return "غير معروف";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatDateTime(date) {
  if (!date) return "غير معروف";
  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(Number(value || 0));
}

function hasArabic(value) {
  return /[\u0600-\u06FF]/.test(String(value || ""));
}

function setLatinFont(ctx, size, weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", sans-serif`;
}

function setArabicFont(ctx, size, weight = 700) {
  ctx.font = `${weight} ${size}px "TempVCPanelArabic", "Segoe UI", sans-serif`;
}

function setDisplayFont(ctx, value, size, weight = 700) {
  if (hasArabic(value)) setArabicFont(ctx, size, weight);
  else setLatinFont(ctx, size, weight);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

module.exports = {
  MEMBER_PROFILE,
  STAFF_PAGE_SIZE,
  STAFF_PROFILES,
  buildStaffCardPayload,
  buildUserCardPayload,
  classifyMember,
  classifyRole,
  normalizeRoleName,
  parseStaffMentionPagePayload,
  parseStaffPagePayload,
  rolesForProfile,
  safeDisplayName,
  staffMentionPageInfo,
  staffPageInfo,
};
