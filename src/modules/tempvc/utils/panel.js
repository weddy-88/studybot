const fs = require("node:fs");
const path = require("node:path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
} = require("discord.js");
const en = require("../locales/en.json");
const ar = require("../locales/ar.json");

const BUTTONS = {
  RENAME: "btn_rename",
  LIMIT: "btn_limit",
  PRIVACY: "btn_privacy",
  TRUST: "btn_trust",
  UNTRUST: "btn_untrust",
  BAN: "btn_ban",
  UNBAN: "btn_unban",
  INVITE: "btn_invite",
  KICK: "btn_kick",
  CANCEL: "btn_cancel",
  CLAIM: "btn_claim",
  TRANSFER: "btn_transfer",
  LOCK: "btn_lock",
  DELETE_CHAT: "btn_delete_chat",
  PANEL_BASIC: "btn_panel_basic",
  PANEL_AUTHOR: "btn_panel_author",
  PANEL_FOOTER: "btn_panel_footer",
  PANEL_EMOJIS: "btn_panel_emojis",
};

const MODALS = {
  RENAME: "modal_rename",
  LIMIT: "modal_limit",
  TRUST: "modal_trust",
  UNTRUST: "modal_untrust",
  BAN: "modal_ban",
  UNBAN: "modal_unban",
  INVITE: "modal_invite",
  KICK: "modal_kick",
  TRANSFER: "modal_transfer",
  PANEL_BASIC: "modal_panel_basic",
  PANEL_AUTHOR: "modal_panel_author",
  PANEL_FOOTER: "modal_panel_footer",
};

const INPUTS = {
  NAME: "txt_name",
  LIMIT: "txt_limit",
  TRUST: "txt_trust",
  UNTRUST: "txt_untrust",
  BAN: "txt_ban",
  UNBAN: "txt_unban",
  INVITE: "txt_invite",
  KICK: "txt_kick",
  TRANSFER: "txt_transfer",
  PANEL_TITLE: "txt_panel_title",
  PANEL_DESC: "txt_panel_desc",
  PANEL_COLOR: "txt_panel_color",
  PANEL_AUTH_NAME: "txt_panel_auth_name",
  PANEL_AUTH_ICON: "txt_panel_auth_icon",
  PANEL_FOOT_TEXT: "txt_panel_foot_text",
  PANEL_FOOT_ICON: "txt_panel_foot_icon",
};

const SELECT_MENUS = {
  PRIVACY: "menu_ephemeral_privacy",
  TRUST: "menu_ephemeral_trust",
  UNTRUST: "menu_ephemeral_untrust",
  INVITE: "menu_ephemeral_invite",
  KICK: "menu_ephemeral_kick",
  TRANSFER: "menu_ephemeral_transfer",
  STAFF_SETUP: "menu_staff_setup",
  STAFF_OWNER: "menu_setupstaff_add_owner",
  STAFF_ROLE: "menu_setupstaff_add_role",
  EMOJI_SOURCE: "menu_emoji_source_select",
  EMOJI_TARGET: "menu_emoji_target_select",
  EMOJI_BOT: "menu_emoji_bot_select",
  EMOJI_SERVER: "menu_emoji_server_select",
};

function botEmoji(name, id) {
  return Object.freeze({ name, id, animated: false });
}

function emojiText(emoji) {
  if (!emoji) return "";
  if (typeof emoji === "string") return emoji;
  if (emoji.id && emoji.name) return `<${emoji.animated ? "a" : ""}:${emoji.name}:${emoji.id}>`;
  return emoji.name || "";
}

const BOT_EMOJIS = Object.freeze({
  unlock: botEmoji("unlock", "1506396012669960282"),
  unseen: botEmoji("unseen", "1506396011013341400"),
  seen: botEmoji("seen", "1506396009234694214"),
  unves: botEmoji("unves", "1506396007406112778"),
  ves: botEmoji("ves", "1506396005711483032"),
  rename: botEmoji("rename", "1505848927986122752"),
  limit: botEmoji("limit", "1505848907761057862"),
  privacy: botEmoji("privacy", "1505848879893975050"),
  trust: botEmoji("trust", "1505848848046886943"),
  untrust: botEmoji("untrust", "1505848799984222319"),
  ban: botEmoji("ban", "1505848768321556540"),
  unban: botEmoji("unban", "1505848729259872276"),
  invite: botEmoji("invite", "1505848681645998100"),
  kick: botEmoji("kick", "1505848647462682624"),
  cancel: botEmoji("cancel", "1505848579795976202"),
  claim: botEmoji("claim", "1505848553849753810"),
  transfer: botEmoji("transfer", "1505848357128765500"),
  clearChat: botEmoji("Clearchat", "1518921210778620035"),
});

const DEFAULT_BUTTON_EMOJIS = Object.freeze({
  [BUTTONS.RENAME]: BOT_EMOJIS.rename,
  [BUTTONS.LIMIT]: BOT_EMOJIS.limit,
  [BUTTONS.PRIVACY]: BOT_EMOJIS.privacy,
  [BUTTONS.TRUST]: BOT_EMOJIS.trust,
  [BUTTONS.UNTRUST]: BOT_EMOJIS.untrust,
  [BUTTONS.BAN]: BOT_EMOJIS.ban,
  [BUTTONS.UNBAN]: BOT_EMOJIS.unban,
  [BUTTONS.INVITE]: BOT_EMOJIS.invite,
  [BUTTONS.KICK]: BOT_EMOJIS.kick,
  [BUTTONS.CANCEL]: BOT_EMOJIS.cancel,
  [BUTTONS.CLAIM]: BOT_EMOJIS.claim,
  [BUTTONS.TRANSFER]: BOT_EMOJIS.transfer,
  [BUTTONS.LOCK]: BOT_EMOJIS.unlock,
  [BUTTONS.DELETE_CHAT]: BOT_EMOJIS.clearChat,
});

const PRIVACY_OPTION_EMOJIS = Object.freeze({
  hide_channel: BOT_EMOJIS.unseen,
  show_channel: BOT_EMOJIS.seen,
  lock_channel: BOT_EMOJIS.ves,
  unlock_channel: BOT_EMOJIS.unlock,
  private_chat: BOT_EMOJIS.unves,
  public_chat: BOT_EMOJIS.ves,
});

const PANEL_BUTTONS = [
  {
    customId: BUTTONS.RENAME,
    defaultEmoji: "✏️",
    label: "Rename",
    style: ButtonStyle.Secondary,
    row: 0,
  },
  {
    customId: BUTTONS.LIMIT,
    defaultEmoji: "👥",
    label: "Limit",
    style: ButtonStyle.Secondary,
    row: 0,
  },
  {
    customId: BUTTONS.PRIVACY,
    defaultEmoji: "🛡️",
    label: "Privacy",
    style: ButtonStyle.Secondary,
    row: 0,
  },
  {
    customId: BUTTONS.TRUST,
    defaultEmoji: "➕",
    label: "Trust",
    style: ButtonStyle.Secondary,
    row: 0,
  },
  {
    customId: BUTTONS.UNTRUST,
    defaultEmoji: "➖",
    label: "Untrust",
    style: ButtonStyle.Secondary,
    row: 0,
  },
  { customId: BUTTONS.BAN, defaultEmoji: "🚫", label: "Ban", style: ButtonStyle.Secondary, row: 1 },
  {
    customId: BUTTONS.UNBAN,
    defaultEmoji: "🔓",
    label: "Unban",
    style: ButtonStyle.Secondary,
    row: 1,
  },
  {
    customId: BUTTONS.INVITE,
    defaultEmoji: "📞",
    label: "Invite",
    style: ButtonStyle.Secondary,
    row: 1,
  },
  {
    customId: BUTTONS.KICK,
    defaultEmoji: "👢",
    label: "Kick",
    style: ButtonStyle.Secondary,
    row: 1,
  },
  {
    customId: BUTTONS.CANCEL,
    defaultEmoji: "❌",
    label: "Cancel",
    style: ButtonStyle.Secondary,
    row: 1,
  },
  {
    customId: BUTTONS.CLAIM,
    defaultEmoji: "👑",
    label: "Claim",
    style: ButtonStyle.Secondary,
    row: 2,
  },
  {
    customId: BUTTONS.TRANSFER,
    defaultEmoji: "🔄",
    label: "Transfer",
    style: ButtonStyle.Secondary,
    row: 2,
  },
  {
    customId: BUTTONS.LOCK,
    defaultEmoji: "🔒",
    label: "Lock",
    style: ButtonStyle.Secondary,
    row: 2,
  },
  {
    customId: BUTTONS.DELETE_CHAT,
    defaultEmoji: "🧹",
    label: "Clear Chat",
    style: ButtonStyle.Secondary,
    row: 2,
  },
];

function normalizeLocale(value) {
  if (value === "ar" || value === "ar-EG") return "ar";
  if (value?.startsWith?.("ar")) return "ar";
  return "en";
}

function resolveLegacyLocale(context, configured = "en") {
  if (context?.locale?.startsWith?.("ar")) return "ar";
  if (configured?.startsWith?.("ar")) return "ar";
  return "en";
}

function legacyT(contextOrLocale, key, variables = {}) {
  const locale =
    typeof contextOrLocale === "string"
      ? normalizeLocale(contextOrLocale)
      : resolveLegacyLocale(contextOrLocale, contextOrLocale?.configuredLocale);
  const value = getNested(locale === "ar" ? ar : en, key) ?? getNested(en, key) ?? key;
  return interpolate(value, variables);
}

function getNested(source, key) {
  return key.split(".").reduce((value, part) => (value ? value[part] : undefined), source);
}

function interpolate(value, variables) {
  if (typeof value !== "string") return value;
  return value.replace(/\{(\w+)}/g, (match, name) =>
    variables[name] === undefined ? match : String(variables[name]),
  );
}

function resolveEmoji(stored) {
  if (!stored) return null;
  if (typeof stored === "string") return stored;
  if (stored.id) return { id: stored.id, name: stored.name, animated: Boolean(stored.animated) };
  return null;
}

function defaultButtonEmoji(button) {
  return DEFAULT_BUTTON_EMOJIS[button.customId] || button.defaultEmoji;
}

async function resolvePanelImage(_panel, fileArray, locale) {
  const norm = normalizeLocale(locale);
  let fileName = "mainpanal.png";
  if (norm === "ar") {
    const arImage = resolveLocalAsset("mainpanal_ar.png");
    if (arImage) fileName = "mainpanal_ar.png";
  } else if (norm === "en") {
    const enImage = resolveLocalAsset("mainpanal_en.png");
    if (enImage) fileName = "mainpanal_en.png";
  }
  const canvaImage = resolveLocalAsset(fileName) || resolveLocalAsset("mainpanal.png");
  if (!canvaImage) return null;
  const attachmentName = path.basename(canvaImage);
  fileArray.push(new AttachmentBuilder(canvaImage, { name: attachmentName }));
  return `attachment://${attachmentName}`;
}

function resolveLocalAsset(fileName) {
  const pathsToTry = [
    path.resolve(process.cwd(), "src/assets", fileName),
    path.resolve(process.cwd(), "assets", fileName),
  ];
  return pathsToTry.find((candidate) => fs.existsSync(candidate)) ?? null;
}

async function createPanelEmbed(context = null, options = {}) {
  const panel = options.panel || {};
  const files = options.files || [];
  const locale = normalizeLocale(options.locale);
  const roomId =
    context && typeof context === "object"
      ? context.channelId || context.roomId || context.voiceChannelId
      : null;

  const defaultArTitle = legacyT("ar", "embeds.panel.title");
  const defaultEnTitle = legacyT("en", "embeds.panel.title");
  const isDefaultTitle =
    !panel.title ||
    panel.title === defaultArTitle ||
    panel.title === defaultEnTitle ||
    panel.title === "إعدادات البرايفت روم," ||
    panel.title === "إعدادات البرايفت روم";

  const defaultArDesc = legacyT("ar", "embeds.panel.description");
  const defaultEnDesc = legacyT("en", "embeds.panel.description");
  const isDefaultDesc =
    !panel.description ||
    panel.description === defaultArDesc ||
    panel.description === defaultEnDesc ||
    panel.description === "هنا شرح لكل زر يجعلك تتحكم في كل خصائص الروم الخاصة بك." ||
    panel.description === "هذا شرح لكل زر يجعلك تتحكم في كل خصائص الروم الخاصة بك.";

  const embed = new EmbedBuilder()
    .setTitle(isDefaultTitle ? legacyT(locale, "embeds.panel.title") : panel.title)
    .setDescription(isDefaultDesc ? legacyT(locale, "embeds.panel.description") : panel.description)
    .setColor(parseColor(panel.color))
    .setFooter({
      text: `${panel.footerText || legacyT(locale, "embeds.panel.footer")}${roomId ? ` | room:${roomId}` : ""}`,
      iconURL: panel.footerIcon || undefined,
    })
    .setImage(await resolvePanelImage(panel, files, locale));

  if (panel.authorName)
    embed.setAuthor({ name: panel.authorName, iconURL: panel.authorIcon || undefined });
  if (context?.ownerId) {
    embed.addFields({
      name: legacyT(locale, "embeds.panel.fields.owner"),
      value: `<@${context.ownerId}>`,
      inline: true,
    });
  }
  return embed;
}

function createPanelButtons(options = {}) {
  const panel = options.panel || {};
  const buttonEmojis = panel.buttonEmojis || {};
  const rows = [[], [], []];

  for (const definition of PANEL_BUTTONS) {
    rows[definition.row].push(
      new ButtonBuilder()
        .setCustomId(definition.customId)
        .setStyle(definition.style)
        .setEmoji(
          resolveEmoji(buttonEmojis[definition.customId]) || defaultButtonEmoji(definition),
        ),
    );
  }

  return rows
    .filter(Boolean)
    .filter((row) => row.length)
    .map((row) => new ActionRowBuilder().addComponents(row));
}

async function roomPanel(room, locale = "en", panel = {}, guild = null) {
  const files = [];
  return {
    embeds: [await createPanelEmbed(room, { panel, files, locale })],
    components: createPanelButtons({ guild, room, panel }),
    files,
  };
}

async function masterPanel(locale = "en", panel = {}) {
  const files = [];
  return {
    embeds: [await createPanelEmbed(null, { panel, files, locale })],
    components: createPanelButtons({ panel }),
    files,
  };
}

async function renderPreview(locale = "en", panel = {}) {
  const files = [];
  const embed = new EmbedBuilder()
    .setTitle(panel.title || legacyT(locale, "panel_preview.title_not_set"))
    .setDescription(panel.description || legacyT(locale, "panel_preview.desc_not_set"))
    .setColor(parseColor(panel.color))
    .setFooter({
      text: panel.footerText || legacyT(locale, "embeds.panel.footer"),
      iconURL: panel.footerIcon || undefined,
    })
    .setImage(await resolvePanelImage(panel, files, locale));

  if (panel.authorName)
    embed.setAuthor({ name: panel.authorName, iconURL: panel.authorIcon || undefined });

  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(BUTTONS.PANEL_BASIC)
      .setLabel(legacyT(locale, "panel_preview.basic_info"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(BUTTONS.PANEL_AUTHOR)
      .setLabel(legacyT(locale, "panel_preview.author"))
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(BUTTONS.PANEL_FOOTER)
      .setLabel(legacyT(locale, "panel_preview.footer"))
      .setStyle(ButtonStyle.Secondary),
  );
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(BUTTONS.PANEL_EMOJIS)
      .setLabel(legacyT(locale, "panel_preview.button_emojis"))
      .setStyle(ButtonStyle.Secondary),
  );

  return { embed, rows: [row1, row2], files };
}

function parseColor(color) {
  if (!color) return 0x2f3136;
  const parsed = Number.parseInt(String(color).replace("#", ""), 16);
  return Number.isFinite(parsed) ? parsed : 0x2f3136;
}

module.exports = {
  BOT_EMOJIS,
  BUTTONS,
  DEFAULT_BUTTON_EMOJIS,
  INPUTS,
  MODALS,
  PANEL_BUTTONS,
  PRIVACY_OPTION_EMOJIS,
  SELECT_MENUS,
  createPanelButtons,
  createPanelEmbed,
  emojiText,
  legacyT,
  masterPanel,
  renderPreview,
  roomPanel,
};
