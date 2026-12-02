"use strict";
const path = require("node:path");
const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  TextDisplayBuilder,
} = require("discord.js");
const { createCanvas, GlobalFonts, loadImage } = require("@napi-rs/canvas");
const { buildCustomId } = require("../../../interactions/custom-id");

// ─── Constants ─────────────────────────────────────────────────────────────────
const CANVAS_W = 1280;
const CANVAS_H = 460;

GlobalFonts.registerFromPath(
  path.resolve(__dirname, "../../../assets/fonts/Cairo.ttf"),
  "UnbanArabic",
);

const T = Object.freeze({
  bg: "#070504",
  bg2: "#140904",
  panel: "#0D0B08",
  stroke: "#74461D",
  goldHi: "#FACC69",
  goldLo: "#C97724",
  line: "#9D581A",
  text: "#F4F7FB",
  muted: "#B99A73",
  dim: "#6C5233",
  green: "#17B86A",
});

const STATE_META = Object.freeze({
  scheduled: { accentColor: 0x2b2d31, chipHex: "#808080", label: "مجدول" },
  due: { accentColor: 0xed4245, chipHex: "#ED4245", label: "حان الوقت" },
  extended: { accentColor: 0xfaa61a, chipHex: "#FAA61A", label: "تم التزويد" },
  completed: { accentColor: 0x57f287, chipHex: "#17B86A", label: "تم فك البان" },
  missing: { accentColor: 0xfee75c, chipHex: "#C8A80E", label: "لم يكن محظوراً" },
});

function getUnbanMeta(state, isPerm, isPendingDuration = false) {
  const normState = String(state ?? "").toLowerCase();
  if (isPendingDuration && normState === "scheduled") {
    return { accentColor: 0xfee75c, chipHex: "#FEE75C", label: "في انتظار التحديد" };
  }
  if (isPerm && normState === "scheduled") {
    return { accentColor: 0xed4245, chipHex: "#ED4245", label: "بان دائم" };
  }
  return STATE_META[normState] ?? STATE_META.scheduled;
}

const CANUNBAN_STATE_META = Object.freeze({
  pending: { accentColor: 0x5865f2, chipHex: "#5865F2", label: "طلب تسريع" },
  approved: { accentColor: 0x57f287, chipHex: "#17B86A", label: "تم القبول" },
  rejected: { accentColor: 0xed4245, chipHex: "#ED4245", label: "تم الرفض" },
});

const CANUNBAN_META = Object.freeze({
  pending: { accentColor: 0x5865f2 },
  approved: { accentColor: 0x57f287 },
  rejected: { accentColor: 0xed4245 },
});

// ─── Action row builders ───────────────────────────────────────────────────────
function unbanActionRow(recordId, { disabled = false } = {}) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "unban",
          action: "extend",
          payload: recordId,
        }),
      )
      .setLabel("تزويد المدة")
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "unban",
          action: "release",
          payload: recordId,
        }),
      )
      .setLabel("فك البان")
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
  );
}

function canUnbanActionRow(requestId, { disabled = false } = {}) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "canunban",
          action: "approve",
          payload: requestId,
        }),
      )
      .setLabel("قبول")
      .setStyle(ButtonStyle.Success)
      .setDisabled(disabled),
    new ButtonBuilder()
      .setCustomId(
        buildCustomId({
          module: "community",
          feature: "canunban",
          action: "reject",
          payload: requestId,
        }),
      )
      .setLabel("رفض")
      .setStyle(ButtonStyle.Danger)
      .setDisabled(disabled),
  );
}

function extractBanningModerator(banReason, guild) {
  if (!banReason) return null;
  const match1 = banReason.match(/Ban Command used by:\s*([^\s-]+)/i);
  if (match1) {
    return cleanAndResolveMod(match1[1], guild);
  }
  const match2 = banReason.match(/Banned by:\s*([^\s-]+)/i);
  if (match2) {
    return cleanAndResolveMod(match2[1], guild);
  }
  return null;
}

function cleanAndResolveMod(rawVal, guild) {
  const mentionMatch = rawVal.match(/^<@!?(\d+)>/);
  if (mentionMatch) {
    return { id: mentionMatch[1], tag: `<@${mentionMatch[1]}>` };
  }
  if (/^\d{17,20}$/.test(rawVal)) {
    return { id: rawVal, tag: `<@${rawVal}>` };
  }
  const username = rawVal.replace(/^@/, "").trim();
  if (guild && guild.members && guild.members.cache) {
    const member = guild.members.cache.find(
      (m) =>
        m.user &&
        m.user.username &&
        (m.user.username.toLowerCase() === username.toLowerCase() ||
          (m.user.displayName && m.user.displayName.toLowerCase() === username.toLowerCase())),
    );
    if (member) {
      return { id: member.id, tag: `<@${member.id}>` };
    }
  }
  return { id: null, tag: `@${username}` };
}

function cleanBanReason(banReason) {
  if (!banReason) return "لم يتم إرفاق سبب";

  let reason = banReason.trim();

  const matchCommandReason = reason.match(/Ban Command used by:[^-]+-\s*Reason:\s*(.*)/i);
  if (matchCommandReason) {
    reason = matchCommandReason[1].trim();
  } else {
    reason = reason.replace(/Ban Command used by:\s*[^\s-]+/i, "").trim();
  }

  const matchBannedBy = reason.match(/^Banned by\s+[^\s:]+:\s*(.*)/i);
  if (matchBannedBy) {
    reason = matchBannedBy[1].trim();
  }

  reason = reason.replace(/^[\s\-:|]+/, "").trim();

  if (!reason) return "لم يتم إرفاق سبب";
  return reason;
}

// ─── Text content builders ─────────────────────────────────────────────────────
function unbanNotificationText(record, banReason, state, guild = null) {
  const emojiMap = { scheduled: "📋", due: "🔔", extended: "⏰", completed: "✅", missing: "⚠️" };
  const titleMap = {
    scheduled: "جدول فك البان",
    due: "حان ميعاد فك البان",
    extended: "تم تزويد المدة",
    completed: "تم فك البان",
    missing: "العضو لم يكن محظوراً",
  };

  const isPending = record.isPendingDuration;
  const isPerm =
    (record.isPermanent ||
      record.durationDays === 0 ||
      /دائم/i.test(record.reason || "") ||
      /دائم/i.test(banReason || "")) &&
    !isPending;
  const lines = [
    `### ${emojiMap[state] ?? "📋"} ${titleMap[state] ?? "جدول فك البان"}`,
    `> **العضو:** <@${record.userId}>`,
    `> **User ID:** \`${record.userId}\``,
    `> **المدة:** \`${isPending ? "لم تُحدد (في انتظار التحديد)" : isPerm ? "دائم" : `${record.durationDays} يوم`}\``,
  ];

  if (state !== "completed" && state !== "missing" && !isPerm && !isPending) {
    const dueUnix = Math.floor(new Date(record.dueAt).getTime() / 1000);
    lines.push(`> **معاد الفك:** <t:${dueUnix}:F> | <t:${dueUnix}:R>`);
  } else if (isPending) {
    lines.push(`> **معاد الفك:** \`في انتظار التحديد\``);
  }
  const cleanedReason = cleanBanReason(banReason);
  lines.push(`> **سبب البان:** ${cleanedReason}`);
  const mod = extractBanningModerator(banReason, guild);
  if (mod) {
    lines.push(`> **البان بواسطة:** ${mod.tag}`);
  }
  if (record.reason) lines.push(`> **سبب البان المسجل:** ${record.reason}`);
  const proofUrlsArr = record.proofUrls ?? (record.proofUrl ? [record.proofUrl] : []);
  if (proofUrlsArr.length === 1) {
    lines.push(`> **دليل البان:** [رابط الدليل](${proofUrlsArr[0]})`);
  } else if (proofUrlsArr.length > 1) {
    lines.push(`> **الأدلة:** ${proofUrlsArr.map((u, i) => `[دليل ${i + 1}](${u})`).join(" • ")}`);
  }
  lines.push(`> **سجله:** <@${record.requestedById}>`);
  if (record.extensionCount > 0) {
    lines.push(`> **عدد التزويدات:** \`${record.extensionCount}\``);
  }
  if (record.lastExtendedById) {
    lines.push(
      `> **آخر تزويد:** بواسطة <@${record.lastExtendedById}> (+${record.lastExtendedDays ?? "?"} يوم)`,
    );
  }
  if (record.completedById && (state === "completed" || state === "missing"))
    lines.push(`> **فك البان بواسطة:** <@${record.completedById}>`);
  const ea = record.earlyApprovals ?? [];
  if (ea.length > 0 && state === "scheduled") lines.push(`> **موافقات مبكرة:** \`${ea.length}/3\``);

  return lines.join("\n");
}

function canUnbanText(
  request,
  state,
  { approvalCount = 0, approverIds = [], rejectionReason = null } = {},
) {
  const emojiMap = { pending: "🔔", approved: "✅", rejected: "❌" };
  const titleMap = {
    pending: "طلب تسريع فك البان",
    approved: "تم قبول طلب تسريع فك البان",
    rejected: "تم رفض طلب تسريع فك البان",
  };

  const lines = [
    `### ${emojiMap[state] ?? "🔔"} ${titleMap[state] ?? "طلب تسريع فك البان"}`,
    `> **العضو:** <@${request.userId}>`,
    `> **User ID:** \`${request.userId}\``,
  ];

  if (state === "pending") {
    lines.push(`> **طالب التسريع:** <@${request.requestedById}>`);
    lines.push(`> **السبب:** ${request.reason ?? "لم يتم كتابة سبب"}`);
    lines.push(`> **الموافقات:** \`${approvalCount}/3\``);
    if (approverIds.length)
      lines.push(`> **وافق:** ${approverIds.map((id) => `<@${id}>`).join(", ")}`);
    if (request.originalDueAt) {
      const unix = Math.floor(new Date(request.originalDueAt).getTime() / 1000);
      lines.push(`> **ميعاد الفك المسجل:** <t:${unix}:F>`);
    } else {
      lines.push(`> **ميعاد مسجل:** لا يوجد \`/setunban\` نشط`);
    }
  } else if (state === "approved") {
    if (request.alreadyUnbanned) lines.push(`> ⚠️ العضو لم يكن محظوراً أصلاً`);
    if (approverIds.length)
      lines.push(`> **وافق:** ${approverIds.map((id) => `<@${id}>`).join(", ")}`);
    if (request.decidedById) lines.push(`> **تم فك البان بواسطة:** <@${request.decidedById}>`);
    if (request.decidedAt) {
      const unix = Math.floor(new Date(request.decidedAt).getTime() / 1000);
      lines.push(`> **وقت القرار:** <t:${unix}:F>`);
    }
  } else if (state === "rejected") {
    if (request.decidedById) lines.push(`> **رفض بواسطة:** <@${request.decidedById}>`);
    const reason = rejectionReason ?? request.rejectionReason;
    if (reason) lines.push(`> **سبب الرفض:** ${reason}`);
    if (request.decidedAt) {
      const unix = Math.floor(new Date(request.decidedAt).getTime() / 1000);
      lines.push(`> **وقت القرار:** <t:${unix}:F>`);
    }
  }

  return lines.join("\n");
}

// ─── Payload builders ──────────────────────────────────────────────────────────
async function buildUnbanNotificationPayload(
  record,
  user,
  guild,
  banReason,
  state,
  { disabled = false, mentionRoleId = null } = {},
) {
  const normState = String(state ?? "").toLowerCase();
  const isPending = record.isPendingDuration;
  const isPerm =
    (record.isPermanent ||
      record.durationDays === 0 ||
      /دائم/i.test(record.reason || "") ||
      /دائم/i.test(banReason || "")) &&
    !isPending;
  const meta = getUnbanMeta(normState, isPerm, isPending);
  const imageName = `unban-${record.id}.png`;
  const isDone = normState === "completed" || normState === "missing";

  // Load all proof images (up to 9)
  const proofUrls = record.proofUrls ?? (record.proofUrl ? [record.proofUrl] : []);
  const [serverIcon, avatar, ...proofImgs] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
    ...proofUrls.slice(0, 9).map((u) => loadImageFromUrl(u)),
  ]);
  const image = await renderUnbanCard({
    avatar,
    guild,
    record,
    serverIcon,
    state: normState,
    banReason,
    proofImgs,
  });

  let text = unbanNotificationText(record, banReason, normState, guild);
  if (isPending) {
    text = `تنبيه المشرف: <@${record.requestedById}>\n${text}`;
  } else if (mentionRoleId) {
    text = `<@&${mentionRoleId}>\n${text}`;
  }
  const gallery = new MediaGalleryBuilder().addItems(
    new MediaGalleryItemBuilder()
      .setURL(`attachment://${imageName}`)
      .setDescription("Unban notification card"),
  );

  const container = new ContainerBuilder()
    .setAccentColor(meta.accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(gallery);

  const discordReason = (banReason ?? "").trim();
  const hasNoReason =
    !discordReason || /no reason/i.test(discordReason) || discordReason === "لم يتم إرفاق سبب";
  const recordHasNoReason =
    !record.reason || /no reason/i.test(record.reason) || record.reason === "لم يتم إرفاق سبب";
  const showAddReasonButton = hasNoReason && recordHasNoReason && !isDone && !disabled;

  if (isPending) {
    const selectDurationRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "setunban_pending",
            action: "select",
            payload: record.id,
          }),
        )
        .setLabel("تحديد المدة")
        .setStyle(ButtonStyle.Primary),
    );
    if (showAddReasonButton) {
      selectDurationRow.addComponents(
        new ButtonBuilder()
          .setCustomId(
            buildCustomId({
              module: "community",
              feature: "unban",
              action: "add_reason",
              payload: record.id,
            }),
          )
          .setLabel("إضافة سبب")
          .setStyle(ButtonStyle.Primary),
      );
    }
    container.addActionRowComponents(selectDurationRow);
  } else if (!isDone) {
    const actionRow = new ActionRowBuilder();

    if (!isPerm) {
      actionRow.addComponents(
        new ButtonBuilder()
          .setCustomId(
            buildCustomId({
              module: "community",
              feature: "unban",
              action: "extend",
              payload: record.id,
            }),
          )
          .setLabel("تزويد المدة")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled),
        new ButtonBuilder()
          .setCustomId(
            buildCustomId({
              module: "community",
              feature: "unban",
              action: "release",
              payload: record.id,
            }),
          )
          .setLabel("فك البان")
          .setStyle(ButtonStyle.Success)
          .setDisabled(disabled),
      );
    }

    actionRow.addComponents(
      new ButtonBuilder()
        .setCustomId(
          buildCustomId({
            module: "community",
            feature: "unban",
            action: "edit_proof_prompt",
            payload: record.id,
          }),
        )
        .setLabel("تعديل الأدلة")
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(disabled),
    );

    if (proofUrls.length > 0) {
      actionRow.addComponents(
        new ButtonBuilder()
          .setCustomId(
            buildCustomId({
              module: "community",
              feature: "unban",
              action: "view_proofs",
              payload: record.id,
            }),
          )
          .setLabel("عرض الأدلة")
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(disabled),
      );
    }

    if (showAddReasonButton) {
      actionRow.addComponents(
        new ButtonBuilder()
          .setCustomId(
            buildCustomId({
              module: "community",
              feature: "unban",
              action: "add_reason",
              payload: record.id,
            }),
          )
          .setLabel("إضافة سبب")
          .setStyle(ButtonStyle.Primary)
          .setDisabled(disabled),
      );
    }

    container.addActionRowComponents(actionRow);
  }

  return {
    allowedMentions: {
      users: [record.requestedById],
      roles: mentionRoleId ? [mentionRoleId] : [],
    },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function buildCanUnbanPayload(
  request,
  user,
  guild,
  state,
  {
    approvalCount = 0,
    approverIds = [],
    rejectionReason = null,
    disabled = false,
    mentionRoleId = null,
  } = {},
) {
  const meta = CANUNBAN_STATE_META[state] ?? CANUNBAN_STATE_META.pending;
  const isDone = state === "approved" || state === "rejected";
  const imageName = `canunban-${request.id}.png`;

  const [serverIcon, avatar] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
  ]);
  const image = await renderCanUnbanCard({
    avatar,
    guild,
    request,
    serverIcon,
    state,
    approvalCount,
    rejectionReason,
  });

  let text = canUnbanText(request, state, { approvalCount, approverIds, rejectionReason });
  if (mentionRoleId) {
    text = `<@&${mentionRoleId}>\n${text}`;
  }
  const actionRow = canUnbanActionRow(request.id, { disabled: isDone || disabled });

  const container = new ContainerBuilder()
    .setAccentColor(meta.accentColor)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder()
          .setURL(`attachment://${imageName}`)
          .setDescription("CanUnban request card"),
      ),
    )
    .addActionRowComponents(actionRow);

  return {
    allowedMentions: mentionRoleId ? { roles: [mentionRoleId] } : { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

// ─── Canvas rendering ──────────────────────────────────────────────────────────
async function renderCanUnbanCard({
  avatar,
  guild,
  request,
  serverIcon,
  state,
  approvalCount,
  rejectionReason,
}) {
  const canvas = createCanvas(CANVAS_W, CANVAS_H);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);

  // Header
  const meta = CANUNBAN_STATE_META[state] ?? CANUNBAN_STATE_META.pending;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();
  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("UNBAN REQUEST", 186, 60);
  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);
  const cw = 210;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", meta.chipHex, 2);
  _setFont(ctx, meta.label, 20, 900);
  ctx.fillStyle = meta.chipHex;
  ctx.textAlign = "center";
  ctx.fillText(meta.label, cx2 + cw / 2, 80);

  // Content Panel
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Avatar
  _circleImg(ctx, avatar, 184, 303, 88, request.userId);

  // Left info
  const LX = 308;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: ${request.userId}`, LX, 208);

  // Approvals Badge
  _rr(ctx, LX, 218, 186, 36, 18, "rgba(238,170,77,0.10)", meta.chipHex, 1.5);
  _setFont(ctx, `الموافقات: ${approvalCount}/3`, 17, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "center";
  ctx.fillText(`الموافقات: ${approvalCount}/3`, LX + 93, 243);

  // Original due or request type
  _setFont(ctx, "طالب التسريع:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("طالب التسريع:", LX, 282);
  ctx.font = '500 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.fillText(_trunc(ctx, request.requestedById, 270), LX + 120, 282);

  // Created at date
  _setFont(ctx, "تاريخ الطلب:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("تاريخ الطلب:", LX, 312);
  ctx.font = '700 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.text;
  ctx.fillText(_fmtDate(new Date(request.createdAt)), LX + 100, 312);

  // Right column info
  const RX = CANVAS_W - 68;
  if (state === "rejected") {
    _setFont(ctx, "سبب الرفض:", 20, 900);
    ctx.fillStyle = "#ED4245";
    ctx.textAlign = "right";
    ctx.fillText("سبب الرفض:", RX, 208);

    const rejReason = rejectionReason ?? request.rejectionReason ?? "غير محدد";
    _setFont(ctx, rejReason, 20, 800);
    ctx.fillStyle = T.text;
    ctx.textAlign = "right";
    ctx.fillText(_trunc(ctx, rejReason, 460), RX, 242);
  } else {
    _setFont(ctx, "سبب التسريع:", 20, 900);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText("سبب التسريع:", RX, 208);

    const reqReason = request.reason ?? "غير محدد";
    _setFont(ctx, reqReason, 20, 800);
    ctx.fillStyle = T.text;
    ctx.textAlign = "right";
    ctx.fillText(_trunc(ctx, reqReason, 460), RX, 242);
  }

  if (state === "approved") {
    _setFont(ctx, "✓ تم القبول والفك", 18, 800);
    ctx.fillStyle = T.green;
    ctx.textAlign = "right";
    ctx.fillText("✓ تم القبول والفك", RX, 282);
  } else if (state === "rejected") {
    _setFont(ctx, "✗ تم الرفض", 18, 800);
    ctx.fillStyle = "#ED4245";
    ctx.textAlign = "right";
    ctx.fillText("✗ تم الرفض", RX, 282);
  }

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

async function renderUnbanCard({
  avatar,
  guild,
  record,
  serverIcon,
  state,
  banReason,
  proofImgs = [],
  proofImg = null,
}) {
  // Support both old single proofImg and new proofImgs array
  const imgs =
    proofImgs.filter(Boolean).length > 0 ? proofImgs.filter(Boolean) : proofImg ? [proofImg] : [];
  const count = imgs.length;

  // Calculate canvas height: base + proof section height
  let proofSectionH = 0;
  if (count === 1) proofSectionH = 490;
  else if (count >= 2 && count <= 3) proofSectionH = 290;
  else if (count >= 4 && count <= 6)
    proofSectionH = 520; // 2 rows
  else if (count >= 7) proofSectionH = 750; // 3 rows
  const cardH = count > 0 ? CANVAS_H + proofSectionH : CANVAS_H;

  const canvas = createCanvas(CANVAS_W, cardH);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const isPending = record.isPendingDuration;
  const isPerm =
    (record.isPermanent ||
      record.durationDays === 0 ||
      /دائم/i.test(record.reason || "") ||
      /دائم/i.test(banReason || "")) &&
    !isPending;
  _drawBg(ctx);
  _drawHeader(ctx, guild, serverIcon, state, isPerm, isPending);
  _drawContent(ctx, record, avatar, state, banReason, guild);

  if (count > 0) {
    _drawProofGrid(ctx, imgs, CANVAS_H - 10, CANVAS_W - 88, proofSectionH);
  }

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function _drawBg(ctx) {
  const h = ctx.canvas.height;
  const g = ctx.createLinearGradient(0, 0, CANVAS_W, h);
  g.addColorStop(0, T.bg);
  g.addColorStop(0.42, T.bg2);
  g.addColorStop(1, "#2A1004");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, h);
  _glow(ctx, 180, 110, 200, "rgba(201,119,36,0.14)");
  _glow(ctx, 1080, 350, 230, "rgba(238,170,77,0.08)");
  if (h > 500) {
    _glow(ctx, CANVAS_W / 2, 650, 250, "rgba(218,55,60,0.08)");
  }
  ctx.strokeStyle = "rgba(238,170,77,0.12)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-80, 160);
  ctx.bezierCurveTo(280, 80, 480, 200, 680, 130);
  ctx.bezierCurveTo(860, 66, 1000, 140, 1200, 90);
  ctx.stroke();
}

function _drawHeader(ctx, guild, serverIcon, state, isPerm = false, isPendingDuration = false) {
  const meta = getUnbanMeta(state, isPerm, isPendingDuration);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();
  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);
  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("UNBAN CARD", 186, 60);
  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);
  const cw = 192;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", meta.chipHex, 2);
  _setFont(ctx, meta.label, 22, 900);
  ctx.fillStyle = meta.chipHex;
  ctx.textAlign = "center";
  ctx.fillText(meta.label, cx2 + cw / 2, 80);
}

function _drawContent(ctx, record, avatar, state, banReason, guild = null) {
  const isPending = record.isPendingDuration;
  const isPerm =
    (record.isPermanent ||
      record.durationDays === 0 ||
      /دائم/i.test(record.reason || "") ||
      /دائم/i.test(banReason || "")) &&
    !isPending;
  const meta = getUnbanMeta(state, isPerm, isPending);
  const dueStr = isPending ? "في انتظار التحديد" : _fmtDate(new Date(record.dueAt));
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Avatar
  _circleImg(ctx, avatar, 184, 303, 88, record.userId);

  // Left info
  const LX = 308;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: ${record.userId}`, LX, 208);

  _rr(ctx, LX, 218, 186, 36, 18, "rgba(238,170,77,0.10)", meta.chipHex, 1.5);
  const durStr = isPending ? "لم يُحدد" : isPerm ? "دائم" : `${record.durationDays} يوم`;
  _setFont(ctx, durStr, 19, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "center";
  ctx.fillText(durStr, LX + 93, 243);

  _setFont(ctx, "معاد الفك:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("معاد الفك:", LX, 282);
  ctx.font = '700 17px "Segoe UI", sans-serif';
  ctx.fillStyle = T.text;
  const dueValStr = isPending ? "في انتظار التحديد" : isPerm ? "لا يوجد (دائم)" : dueStr;
  ctx.fillText(dueValStr, LX + 108, 282);

  _setFont(ctx, "سجله:", 16, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("سجله:", LX, 312);
  ctx.font = '500 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.fillText(_trunc(ctx, record.requestedById, 270), LX + 72, 312);

  const mod = extractBanningModerator(banReason, guild);
  if (mod) {
    let modDisplayName = mod.tag;
    if (mod.id && guild) {
      const member = guild.members.cache.get(mod.id);
      if (member) modDisplayName = getCleanMemberName(member.user, member);
    }
    _setFont(ctx, "المبند:", 16, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("المبند:", LX, 342);
    ctx.font = '500 15px "Segoe UI", sans-serif';
    ctx.fillStyle = T.dim;
    ctx.fillText(_trunc(ctx, modDisplayName, 250), LX + 72, 342);
  }

  if (record.extensionCount > 0) {
    const extY = mod ? 372 : 342;
    let extInfo = `تم التزويد ${record.extensionCount} مرة`;
    if (record.lastExtendedById) {
      let extName = record.lastExtendedById;
      if (guild) {
        const member = guild.members.cache.get(record.lastExtendedById);
        if (member) extName = getCleanMemberName(member.user, member);
      }
      extInfo += ` (+${record.lastExtendedDays ?? "?"} يوم بواسطة ${extName})`;
    }
    _setFont(ctx, extInfo, 14, 700);
    ctx.fillStyle = "#FAA61A";
    ctx.textAlign = "left";
    ctx.fillText(_trunc(ctx, extInfo, 420), LX, extY);
  }

  // Right column: ban reason
  const RX = CANVAS_W - 68;
  _setFont(ctx, "سبب البان:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("سبب البان:", RX, 208);

  const reasonRaw = cleanBanReason(banReason);
  _setFont(ctx, reasonRaw, 20, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, reasonRaw, 460), RX, 242);

  const ea = record.earlyApprovals ?? [];
  if (ea.length > 0 && state === "scheduled") {
    _setFont(ctx, `موافقات مبكرة: ${ea.length}/3`, 17, 700);
    ctx.fillStyle = "#FAA61A";
    ctx.textAlign = "right";
    ctx.fillText(`موافقات مبكرة: ${ea.length}/3`, RX, 282);
  }
  if (record.completedById && (state === "completed" || state === "missing")) {
    _setFont(ctx, "تم فك البان ✓", 18, 800);
    ctx.fillStyle = T.green;
    ctx.textAlign = "right";
    ctx.fillText("✓ تم فك البان", RX, 282);
  }

  let nextRightY = 312;
  if (record.reason) {
    _setFont(ctx, "سبب البان المسجل:", 17, 900);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText("سبب البان المسجل:", RX, nextRightY);

    _setFont(ctx, record.reason, 16, 700);
    ctx.fillStyle = T.text;
    ctx.textAlign = "right";
    ctx.fillText(_trunc(ctx, record.reason, 460), RX, nextRightY + 26);
    nextRightY += 56;
  }
  if (record.proofUrl) {
    _setFont(ctx, "دليل البان:", 17, 900);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "right";
    ctx.fillText("دليل البان:", RX, nextRightY);

    _setFont(ctx, "✓ متوفر ومرفق", 16, 800);
    ctx.fillStyle = T.green;
    ctx.textAlign = "right";
    ctx.fillText("✓ متوفر ومرفق", RX, nextRightY + 26);
  }
}

// ─── Canvas helpers ────────────────────────────────────────────────────────────
function _glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function _rr(ctx, x, y, w, h, r, fill, stroke = null, lw = 1.5) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function _circleImg(ctx, img, cx, cy, r, fallback) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#090806";
  ctx.fill();
  ctx.lineWidth = Math.max(3, Math.floor(r / 14));
  ctx.strokeStyle = T.goldHi;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 7, 0, Math.PI * 2);
  ctx.clip();
  if (img) {
    const d = (r - 7) * 2;
    const scale = Math.max(d / img.width, d / img.height);
    const iw = img.width * scale;
    const ih = img.height * scale;
    ctx.drawImage(img, cx - r + 7 + (d - iw) / 2, cy - r + 7 + (d - ih) / 2, iw, ih);
  } else {
    ctx.fillStyle = "#12100D";
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.font = `900 ${Math.floor(r * 0.85)}px "Segoe UI"`;
    ctx.fillStyle = T.goldHi;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      String(fallback ?? "?")
        .charAt(0)
        .toUpperCase(),
      cx,
      cy,
    );
  }
  ctx.restore();
}

function _setFont(ctx, text, size, weight = 700) {
  const hasAr = /[\u0600-\u06FF]/.test(String(text ?? ""));
  ctx.font = hasAr
    ? `${weight} ${size}px "UnbanArabic", "Segoe UI", sans-serif`
    : `${weight} ${size}px "Segoe UI", sans-serif`;
}

function _trunc(ctx, text, maxW) {
  const t = String(text ?? "");
  if (ctx.measureText(t).width <= maxW) return t;
  let lo = 0,
    hi = t.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${t.slice(0, mid)}...`).width <= maxW) lo = mid;
    else hi = mid - 1;
  }
  return `${t.slice(0, lo)}...`;
}

function _fmtDate(date) {
  if (!date) return "غير معروف";
  return new Intl.DateTimeFormat("ar-EG", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

async function loadImageFromUrl(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });
    if (!res.ok) return null;
    return loadImage(Buffer.from(await res.arrayBuffer()));
  } catch {
    return null;
  }
}

function userAvatarUrl(user, size = 256) {
  if (!user) return null;
  if (typeof user.displayAvatarURL === "function")
    return user.displayAvatarURL({ extension: "png", size });
  if (typeof user.avatarURL === "function") return user.avatarURL({ extension: "png", size });
  return null;
}

async function buildBannedUserLookupPayload(guild, user, ban, unbanRecord) {
  const imageName = `banned-${user.id}.png`;
  const proofUrls = unbanRecord?.proofUrls ?? (unbanRecord?.proofUrl ? [unbanRecord.proofUrl] : []);
  const [serverIcon, avatar, ...proofImgs] = await Promise.all([
    loadImageFromUrl(guild.iconURL?.({ extension: "png", size: 256 })),
    loadImageFromUrl(userAvatarUrl(user)),
    ...proofUrls.slice(0, 9).map((u) => loadImageFromUrl(u)),
  ]);

  const image = await renderBannedUserProfileCard({
    avatar,
    guild,
    user,
    ban,
    unbanRecord,
    serverIcon,
    proofImgs,
  });

  const lines = [
    `### ❌ الملف الشخصي لعضو محظور`,
    `العضو <@${user.id}> محظور حالياً من السيرفر.`,
    `> **ID العضو:** \`${user.id}\``,
  ];

  const banReasonText = unbanRecord?.reason ?? ban?.reason;
  if (banReasonText) {
    lines.push(`> **سبب الحظر:** \`${banReasonText}\``);
    const mod = extractBanningModerator(banReasonText, guild);
    if (mod) {
      lines.push(`> **البان بواسطة:** ${mod.tag}`);
    }
  } else {
    lines.push(`> **سبب الحظر:** \`غير محدد\``);
  }

  if (unbanRecord) {
    const isPerm = unbanRecord.isPermanent || unbanRecord.durationDays === 0;
    if (isPerm) {
      lines.push(`> **ميعاد فك البان التلقائي:** \`لا يوجد (بان دائم)\``);
    } else {
      const dueUnix = Math.floor(new Date(unbanRecord.dueAt).getTime() / 1000);
      lines.push(`> **ميعاد فك البان التلقائي:** <t:${dueUnix}:F> (<t:${dueUnix}:R>)`);
    }
    if (unbanRecord.reason) {
      lines.push(`> **سبب البان المسجل:** ${unbanRecord.reason}`);
    }
    if (unbanRecord?.proofUrls?.length > 1) {
      lines.push(
        `> **الأدلة المرفقة:** ${unbanRecord.proofUrls.map((u, i) => `[دليل ${i + 1}](${u})`).join(" • ")}`,
      );
    } else if (unbanRecord?.proofUrl) {
      lines.push(`> **دليل البان:** [رابط الدليل](${unbanRecord.proofUrl})`);
    }
  }

  const text = lines.join("\n");

  const gallery = new MediaGalleryBuilder().addItems(
    new MediaGalleryItemBuilder()
      .setURL(`attachment://${imageName}`)
      .setDescription("Banned user profile card"),
  );

  const container = new ContainerBuilder()
    .setAccentColor(0xed4245)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
    .addMediaGalleryComponents(gallery);

  return {
    allowedMentions: { parse: [] },
    components: [container],
    files: [new AttachmentBuilder(image, { name: imageName })],
    flags: MessageFlags.IsComponentsV2,
  };
}

async function renderBannedUserProfileCard({
  avatar,
  guild,
  user,
  ban,
  unbanRecord,
  serverIcon,
  proofImgs = [],
  proofImg = null,
}) {
  const imgs =
    proofImgs.filter(Boolean).length > 0 ? proofImgs.filter(Boolean) : proofImg ? [proofImg] : [];
  const count = imgs.length;
  let proofSectionH = 0;
  if (count === 1) proofSectionH = 490;
  else if (count >= 2 && count <= 3) proofSectionH = 290;
  else if (count >= 4 && count <= 6)
    proofSectionH = 520; // 2 rows
  else if (count >= 7) proofSectionH = 750; // 3 rows
  const cardH = count > 0 ? CANVAS_H + proofSectionH : CANVAS_H;
  const canvas = createCanvas(CANVAS_W, cardH);
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  _drawBg(ctx);

  // Header Panel
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 28, CANVAS_W - 88, 116, 26, T.panel, T.stroke, 2);
  ctx.restore();

  const goldG = ctx.createLinearGradient(44, 28, CANVAS_W - 44, 28);
  goldG.addColorStop(0, T.goldLo);
  goldG.addColorStop(0.5, T.goldHi);
  goldG.addColorStop(1, T.line);
  _rr(ctx, 44, 28, CANVAS_W - 88, 6, 3, goldG);
  _circleImg(ctx, serverIcon, 120, 86, 42, guild.name);

  ctx.font = 'bold 16px "Segoe UI", sans-serif';
  ctx.fillStyle = T.goldHi;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("BANNED USER PROFILE", 186, 60);

  const gn = guild.name ?? "Server";
  _setFont(ctx, gn, gn.length > 24 ? 30 : 36, 700);
  ctx.fillStyle = T.text;
  ctx.fillText(_trunc(ctx, gn, 650), 186, 104);

  const cw = 192;
  const cx2 = CANVAS_W - 44 - cw - 12;
  _rr(ctx, cx2, 44, cw, 56, 22, "rgba(0,0,0,0.3)", "#ED4245", 2);
  _setFont(ctx, "محظور", 20, 900);
  ctx.fillStyle = "#ED4245";
  ctx.textAlign = "center";
  ctx.fillText("محظور", cx2 + cw / 2, 80);

  // Content Panel
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 12;
  _rr(ctx, 44, 172, CANVAS_W - 88, 262, 26, T.panel, T.stroke, 2);
  ctx.restore();

  // Red border outline for banned user avatar in the center
  const avatarBorderGrad = ctx.createLinearGradient(CANVAS_W / 2 - 88, 303, CANVAS_W / 2 + 88, 303);
  avatarBorderGrad.addColorStop(0, "#DA373C");
  avatarBorderGrad.addColorStop(1, "#5F1214");

  _circleImg(ctx, avatar, CANVAS_W / 2, 303, 88, "U", avatarBorderGrad);

  // User Name under avatar
  const cleanName = getCleanMemberName(user);
  _setFont(ctx, cleanName, 20, 800);
  ctx.textAlign = "center";
  const nameW = ctx.measureText(cleanName).width;
  const nameGrad = ctx.createLinearGradient(
    CANVAS_W / 2 - nameW / 2,
    416,
    CANVAS_W / 2 + nameW / 2,
    416,
  );
  nameGrad.addColorStop(0, "#DA373C");
  nameGrad.addColorStop(1, "#EEAA4D");
  ctx.fillStyle = nameGrad;
  ctx.fillText(_trunc(ctx, cleanName, 200), CANVAS_W / 2, 416);

  // Left column info
  const LX = 100;
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = T.dim;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(`ID: ${user.id}`, LX, 208);

  _setFont(ctx, "حالة البان:", 17, 700);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "left";
  ctx.fillText("حالة البان:", LX, 252);
  _setFont(ctx, "نشط (Banned)", 17, 800);
  ctx.fillStyle = "#ED4245";
  ctx.fillText("نشط (Banned)", LX + 90, 252);

  if (unbanRecord) {
    const isPending = unbanRecord.isPendingDuration;
    const isPerm = (unbanRecord.isPermanent || unbanRecord.durationDays === 0) && !isPending;

    _setFont(ctx, "معاد الفك:", 17, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("معاد الفك:", LX, 292);
    const dueValStr = isPending
      ? "في انتظار التحديد"
      : isPerm
        ? "لا يوجد (دائم)"
        : _fmtDate(new Date(unbanRecord.dueAt));
    _setFont(ctx, dueValStr, 17, 800);
    ctx.fillStyle = T.text;
    ctx.fillText(dueValStr, LX + 90, 292);

    _setFont(ctx, "المتبقي:", 17, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("المتبقي:", LX, 332);
    const remValStr = isPending ? "لم تُحدد" : isPerm ? "دائم" : `${unbanRecord.durationDays} يوم`;
    _setFont(ctx, remValStr, 17, 800);
    ctx.fillStyle = T.text;
    ctx.fillText(remValStr, LX + 80, 332);
  }

  const banReasonText = unbanRecord?.reason ?? ban?.reason;
  const mod = extractBanningModerator(banReasonText, guild);
  if (mod) {
    let modDisplayName = mod.tag;
    if (mod.id && guild) {
      const member = guild.members.cache.get(mod.id);
      if (member) modDisplayName = getCleanMemberName(member.user, member);
    }
    const modY = unbanRecord ? 372 : 292;
    _setFont(ctx, "المبند:", 17, 700);
    ctx.fillStyle = T.muted;
    ctx.textAlign = "left";
    ctx.fillText("المبند:", LX, modY);
    _setFont(ctx, modDisplayName, 17, 800);
    ctx.fillStyle = T.text;
    ctx.fillText(_trunc(ctx, modDisplayName, 200), LX + 90, modY);
  }

  // Right column info: reason
  const RX = CANVAS_W - 100;
  _setFont(ctx, "سبب البان:", 20, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText("سبب البان:", RX, 208);

  const reasonRaw = cleanBanReason(unbanRecord?.reason ?? ban.reason);
  _setFont(ctx, reasonRaw, 20, 800);
  ctx.fillStyle = T.text;
  ctx.textAlign = "right";
  ctx.fillText(_trunc(ctx, reasonRaw, 460), RX, 242);

  if (unbanRecord) {
    let nextRightY = 302;
    if (unbanRecord.reason) {
      _setFont(ctx, "سبب البان المسجل:", 17, 900);
      ctx.fillStyle = T.muted;
      ctx.textAlign = "right";
      ctx.fillText("سبب البان المسجل:", RX, nextRightY);

      _setFont(ctx, unbanRecord.reason, 16, 700);
      ctx.fillStyle = T.text;
      ctx.textAlign = "right";
      ctx.fillText(_trunc(ctx, unbanRecord.reason, 460), RX, nextRightY + 26);
      nextRightY += 56;
    }
    if (unbanRecord.proofUrl) {
      const proofCount = unbanRecord.proofUrls?.length ?? 1;
      _setFont(ctx, "دليل البان:", 17, 900);
      ctx.fillStyle = T.muted;
      ctx.textAlign = "right";
      ctx.fillText("دليل البان:", RX, nextRightY);

      _setFont(ctx, `✓ ${proofCount} ${proofCount === 1 ? "دليل مرفق" : "أدلة مرفقة"}`, 16, 800);
      ctx.fillStyle = T.green;
      ctx.textAlign = "right";
      ctx.fillText(
        `✓ ${proofCount} ${proofCount === 1 ? "دليل مرفق" : "أدلة مرفقة"}`,
        RX,
        nextRightY + 26,
      );
    }
  }

  if (count > 0) {
    _drawProofGrid(ctx, imgs, CANVAS_H - 10, CANVAS_W - 88, proofSectionH);
  }

  return typeof canvas.encode === "function" ? canvas.encode("png") : canvas.toBuffer("image/png");
}

function getCleanMemberName(user, member = null) {
  const displayName = member?.displayName ?? user?.globalName ?? user?.username ?? "Unknown";
  const cleanRegex =
    /^[\u0020-\u007F\u0600-\u06FF\u00A0-\u00FF\s0-9.,!@#$%^&*()_\-+={}[\];:'",<>/?\\|`~]*$/;
  if (!cleanRegex.test(displayName)) {
    return user?.username ?? displayName;
  }
  return displayName;
}

/**
 * Draw a responsive proof image grid.
 * 1 img  → full width, tall
 * 2-3    → side by side in one row
 * 4-6    → 3 per row, 2 rows
 * 7-9    → 3 per row, up to 3 rows
 */
function _drawProofGrid(ctx, imgs, y, w, h) {
  const count = imgs.length;
  const PAD = 44;
  const GAP = 8;
  const LABEL_H = 50;

  // Section background
  _rr(ctx, PAD, y, w, h, 26, T.panel, T.stroke, 2);

  // Header label
  _setFont(ctx, `📎 الأدلة المرفقة (${count}):`, 18, 900);
  ctx.fillStyle = T.muted;
  ctx.textAlign = "right";
  ctx.fillText(`📎 الأدلة المرفقة (${count}):`, CANVAS_W - PAD - 12, y + 36);

  const contentY = y + LABEL_H;
  const contentH = h - LABEL_H - 12;
  const contentW = w - GAP * 2;
  const startX = PAD + GAP;

  let cols, rows;
  if (count === 1) {
    cols = 1;
    rows = 1;
  } else if (count === 2) {
    cols = 2;
    rows = 1;
  } else if (count <= 6) {
    cols = 3;
    rows = Math.ceil(count / 3);
  } else {
    cols = 3;
    rows = Math.ceil(count / 3);
  } // up to 9 (3x3)

  const cellW = Math.floor((contentW - GAP * (cols - 1)) / cols);
  const cellH = Math.floor((contentH - GAP * (rows - 1)) / rows);

  imgs.forEach((img, i) => {
    if (!img) return;
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = startX + col * (cellW + GAP);
    const cy = contentY + row * (cellH + GAP);

    // Fit image maintaining aspect ratio
    const ratio = Math.min(cellW / img.width, cellH / img.height);
    const dw = img.width * ratio;
    const dh = img.height * ratio;
    const dx = cx + (cellW - dw) / 2;
    const dy = cy + (cellH - dh) / 2;

    ctx.save();
    // Rounded clip per cell
    ctx.beginPath();
    const r = 10;
    ctx.moveTo(cx + r, cy);
    ctx.lineTo(cx + cellW - r, cy);
    ctx.arcTo(cx + cellW, cy, cx + cellW, cy + r, r);
    ctx.lineTo(cx + cellW, cy + cellH - r);
    ctx.arcTo(cx + cellW, cy + cellH, cx + cellW - r, cy + cellH, r);
    ctx.lineTo(cx + r, cy + cellH);
    ctx.arcTo(cx, cy + cellH, cx, cy + cellH - r, r);
    ctx.lineTo(cx, cy + r);
    ctx.arcTo(cx, cy, cx + r, cy, r);
    ctx.closePath();

    // Cell bg
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();

    // Border
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + r, cy);
    ctx.lineTo(cx + cellW - r, cy);
    ctx.arcTo(cx + cellW, cy, cx + cellW, cy + r, r);
    ctx.lineTo(cx + cellW, cy + cellH - r);
    ctx.arcTo(cx + cellW, cy + cellH, cx + cellW - r, cy + cellH, r);
    ctx.lineTo(cx + r, cy + cellH);
    ctx.arcTo(cx, cy + cellH, cx, cy + cellH - r, r);
    ctx.lineTo(cx, cy + r);
    ctx.arcTo(cx, cy, cx + r, cy, r);
    ctx.closePath();
    ctx.strokeStyle = "rgba(238,170,77,0.25)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Number badge (top-left)
    if (count > 1) {
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.beginPath();
      ctx.arc(cx + 14, cy + 14, 11, 0, Math.PI * 2);
      ctx.fill();
      _setFont(ctx, String(i + 1), 11, 900);
      ctx.fillStyle = T.goldHi;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), cx + 14, cy + 14);
      ctx.textBaseline = "alphabetic";
      ctx.restore();
    }
  });
}

module.exports = {
  CANUNBAN_META,
  STATE_META,
  buildCanUnbanPayload,
  buildUnbanNotificationPayload,
  canUnbanActionRow,
  canUnbanText,
  unbanActionRow,
  unbanNotificationText,
  buildBannedUserLookupPayload,
  renderBannedUserProfileCard,
  renderUnbanCard,
};
