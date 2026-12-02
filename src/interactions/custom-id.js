const { z } = require("zod");

const segmentSchema = z
  .string()
  .min(1)
  .max(24)
  .regex(/^[a-z0-9_-]+$/);
const customIdSchema = z.object({
  module: segmentSchema,
  feature: segmentSchema,
  action: segmentSchema,
  payload: z.string().max(64),
});

function buildCustomId(input) {
  const value = customIdSchema.parse(input);
  const customId = [
    value.module,
    value.feature,
    value.action,
    encodeURIComponent(value.payload),
  ].join(":");
  if (customId.length > 100) throw new Error("Custom ID exceeds Discord's 100-character limit");
  return customId;
}

function parseCustomId(customId) {
  const segments = customId.split(":");
  if (segments.length !== 4) return parseLegacyTempVoiceId(customId);
  const [moduleName, feature, action, encodedPayload] = segments;
  let payload;
  try {
    payload = decodeURIComponent(encodedPayload ?? "");
  } catch (error) {
    throw new Error("Custom ID payload is not valid URI encoding", { cause: error });
  }
  return customIdSchema.parse({ module: moduleName, feature, action, payload });
}

function parseLegacyTempVoiceId(customId) {
  if (
    customId.startsWith("btn_") ||
    customId.startsWith("clear_chat_") ||
    customId.startsWith("force_claim_")
  ) {
    return { module: "tempvc", feature: "legacy", action: "button", payload: customId };
  }
  if (customId.startsWith("menu_")) {
    return { module: "tempvc", feature: "legacy", action: "select", payload: customId };
  }
  if (customId.startsWith("modal_")) {
    return { module: "tempvc", feature: "legacy", action: "modal", payload: customId };
  }
  throw new Error("Custom ID must contain four segments");
}

function customIdRoute(id) {
  return `${id.module}:${id.feature}:${id.action}`;
}

module.exports = { buildCustomId, parseCustomId, customIdRoute };
