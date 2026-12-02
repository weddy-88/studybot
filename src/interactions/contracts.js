const { z } = require("zod");

const COMMAND_KINDS = Object.freeze(["chat-input", "context-user", "context-message"]);
const COMPONENT_KINDS = Object.freeze(["button", "select-menu", "modal"]);

const metadataSchema = z.object({
  category: z.string().min(1),
  module: z.string().min(1),
  cooldownSeconds: z.number().int().min(0),
  requiredUserPermissions: z.array(z.union([z.string(), z.bigint()])),
  requiredBotPermissions: z.array(z.union([z.string(), z.bigint()])),
  guildOnly: z.boolean(),
  nsfw: z.boolean(),
  ownerOnly: z.boolean(),
  disabled: z.boolean(),
  examples: z.array(z.string()),
  tags: z.array(z.string()),
  defaultVisibility: z.enum(["private", "public"]),
  featureFlag: z.string().min(1).optional(),
});

function commandMetadata(input) {
  return metadataSchema.parse({
    cooldownSeconds: 0,
    requiredUserPermissions: [],
    requiredBotPermissions: [],
    guildOnly: false,
    nsfw: false,
    ownerOnly: false,
    disabled: false,
    examples: [],
    tags: [],
    defaultVisibility: "private",
    ...input,
  });
}

function validateHandlerExport(kind, value, file) {
  const fail = (message) => {
    throw new Error(`Invalid ${kind} export in ${file}: ${message}`);
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("expected an object");

  if (COMMAND_KINDS.includes(kind)) {
    if (value.kind !== kind) fail(`kind must be "${kind}"`);
    if (!value.definition || typeof value.definition.name !== "string") {
      fail("definition must be a serialized discord.js command with a name");
    }
    const metadata = metadataSchema.safeParse(value.metadata);
    if (!metadata.success) fail(`metadata is invalid: ${formatIssue(metadata.error.issues[0])}`);
    if (typeof value.execute !== "function") fail("execute must be a function");
    return value;
  }

  if (COMPONENT_KINDS.includes(kind)) {
    if (value.kind !== kind) fail(`kind must be "${kind}"`);
    if (!value.route || !value.route.module || !value.route.feature || !value.route.action) {
      fail("route must include module, feature, and action");
    }
    if (!["private", "public"].includes(value.defaultVisibility)) {
      fail("defaultVisibility must be private or public");
    }
    if (typeof value.execute !== "function") fail("execute must be a function");
    return value;
  }

  if (kind === "autocomplete") {
    if (typeof value.commandName !== "string" || !value.commandName)
      fail("commandName is required");
    if (typeof value.execute !== "function") fail("execute must be a function");
    return value;
  }

  if (kind === "event") {
    if (typeof value.event !== "string" || !value.event) fail("event is required");
    if (value.once !== undefined && typeof value.once !== "boolean") fail("once must be a boolean");
    if (typeof value.execute !== "function") fail("execute must be a function");
    return value;
  }

  if (kind === "prefix") {
    if (typeof value.name !== "string" || !value.name) fail("name is required");
    if (typeof value.description !== "string" || !value.description)
      fail("description is required");
    const metadata = metadataSchema.safeParse(value.metadata);
    if (!metadata.success) fail(`metadata is invalid: ${formatIssue(metadata.error.issues[0])}`);
    if (typeof value.execute !== "function") fail("execute must be a function");
    return value;
  }

  fail("unknown handler kind");
}

function formatIssue(issue) {
  if (!issue) return "unknown validation error";
  return `${issue.path.join(".") || "value"}: ${issue.message}`;
}

module.exports = {
  COMMAND_KINDS,
  COMPONENT_KINDS,
  commandMetadata,
  validateHandlerExport,
};
