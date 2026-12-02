const fs = require("node:fs");
const path = require("node:path");
const pino = require("pino");

const MAX_ERROR_DETAILS = 8;
const MAX_STACK_LINES = 6;
const MAX_TEXT_LENGTH = 240;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const LOG_FILE_PATTERN = /^bot-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d+\.jsonl$/;

function createLogger(env, destination) {
  const options = {
    level: env.LOG_LEVEL,
    serializers: {
      err: serializeError,
      error: serializeError,
    },
    redact: {
      paths: [
        "token",
        "authorization",
        "req.headers.authorization",
        "config.discordToken",
        "error.requestBody",
        "err.requestBody",
      ],
      censor: "[REDACTED]",
    },
  };

  if (destination) return pino(options, destination);

  const fileInfo = {};
  const logger = pino(options, createDefaultDestination(env, fileInfo));
  if (fileInfo.path) {
    Object.defineProperty(logger, "logFilePath", { value: fileInfo.path });
    logger.info(
      { logFile: fileInfo.path, retentionDays: fileInfo.retentionDays },
      "file logging enabled",
    );
  }
  if (fileInfo.error) {
    logger.warn({ error: fileInfo.error }, "file logging disabled");
  }
  return logger;
}

function createDefaultDestination(env, fileInfo = {}) {
  const streams = [{ stream: createConsoleDestination(env) }];
  try {
    const prepared = prepareLogFile(env);
    if (prepared) {
      fileInfo.path = prepared.path;
      fileInfo.retentionDays = prepared.retentionDays;
      fileInfo.removed = prepared.removed;
      streams.push({
        stream: pino.destination({ dest: prepared.path, mkdir: true, sync: false }),
      });
    }
  } catch (error) {
    fileInfo.error = error;
  }
  return streams.length === 1 ? streams[0].stream : pino.multistream(streams);
}

function createConsoleDestination(env) {
  if (env.NODE_ENV === "development") {
    return pino.transport({
      target: "pino-pretty",
      options: { colorize: true, singleLine: true },
    });
  }
  return process.stdout;
}

function prepareLogFile(env, now = new Date()) {
  if (!fileLoggingEnabled(env)) return null;
  const directory = path.resolve(process.cwd(), env.LOG_FILE_DIR || "logs/temp");
  fs.mkdirSync(directory, { recursive: true });
  const retentionDays = Number.isFinite(env.LOG_FILE_RETENTION_DAYS)
    ? env.LOG_FILE_RETENTION_DAYS
    : 7;
  const removed = cleanupOldLogFiles(directory, retentionDays, now);
  const filePath = path.join(directory, `bot-${timestampForFile(now)}-${process.pid}.jsonl`);
  fs.closeSync(fs.openSync(filePath, "a"));
  return { path: filePath, retentionDays, removed };
}

function fileLoggingEnabled(env) {
  if (env.LOG_FILE_ENABLED === undefined) return env.NODE_ENV !== "test";
  if (typeof env.LOG_FILE_ENABLED === "boolean") return env.LOG_FILE_ENABLED;
  return String(env.LOG_FILE_ENABLED).toLowerCase() === "true";
}

function cleanupOldLogFiles(directory, retentionDays, now = new Date()) {
  if (!Number.isFinite(retentionDays) || retentionDays <= 0) return 0;
  const cutoff = now.getTime() - retentionDays * MS_PER_DAY;
  let removed = 0;
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !LOG_FILE_PATTERN.test(entry.name)) continue;
    const filePath = path.join(directory, entry.name);
    const stat = fs.statSync(filePath);
    if (stat.mtimeMs >= cutoff) continue;
    fs.unlinkSync(filePath);
    removed += 1;
  }
  return removed;
}

function timestampForFile(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    `${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`,
  ].join("_");
}

function serializeError(error, depth = 0) {
  if (!isObject(error)) return error;

  const output = {};
  addIfPresent(output, "name", error.name || error.constructor?.name);
  addIfPresent(output, "message", error.message);
  addIfPresent(output, "code", error.code);
  addIfPresent(output, "status", error.status ?? error.statusCode);
  addIfPresent(output, "method", error.method);
  addIfPresent(output, "url", sanitizeUrl(error.url));

  const rawError = error.rawError;
  if (isObject(rawError)) {
    addIfPresent(output, "discordCode", rawError.code);
    addIfPresent(output, "discordMessage", rawError.message);
  }

  const details = collectErrorDetails(error);
  if (details.length) output.details = details;

  const request = summarizeRequest(error.requestBody);
  if (request) output.request = request;

  if (Array.isArray(error.issues)) output.issues = summarizeIssues(error.issues);
  if (error.stack)
    output.stack = String(error.stack).split("\n").slice(0, MAX_STACK_LINES).join("\n");
  if (error.cause && depth < 2) output.cause = serializeError(error.cause, depth + 1);

  return Object.keys(output).length ? output : truncateText(String(error));
}

function collectErrorDetails(error) {
  const details = [];
  collectStructuredErrors(error.rawError?.errors, [], details);
  collectStructuredErrors(error.errors, [], details);
  return [...new Set(details)].slice(0, MAX_ERROR_DETAILS);
}

function collectStructuredErrors(node, path, details) {
  if (!isObject(node) || isBinary(node) || details.length >= MAX_ERROR_DETAILS) return;

  if (Array.isArray(node)) {
    node.forEach((item, index) => collectStructuredErrors(item, [...path, index], details));
    return;
  }

  if (Array.isArray(node._errors)) {
    for (const item of node._errors) {
      if (details.length >= MAX_ERROR_DETAILS) return;
      const location = path.length ? path.join(".") : "error";
      const code = item?.code ? `${item.code}: ` : "";
      const message = item?.message || String(item);
      details.push(truncateText(`${location}: ${code}${message}`));
    }
  }

  for (const [key, value] of Object.entries(node)) {
    if (key !== "_errors") collectStructuredErrors(value, [...path, key], details);
  }
}

function summarizeIssues(issues) {
  return issues.slice(0, MAX_ERROR_DETAILS).map((issue) => {
    const location =
      Array.isArray(issue.path) && issue.path.length ? issue.path.join(".") : "input";
    return truncateText(`${location}: ${issue.message || "invalid value"}`);
  });
}

function summarizeRequest(requestBody) {
  if (!isObject(requestBody)) return undefined;

  const summary = {};
  if (Array.isArray(requestBody.files)) summary.fileCount = requestBody.files.length;
  if (isObject(requestBody.json)) summary.jsonKeys = Object.keys(requestBody.json).slice(0, 12);

  return Object.keys(summary).length ? summary : undefined;
}

function addIfPresent(target, key, value) {
  if (value === undefined || value === null || value === "") return;
  target[key] = typeof value === "string" ? truncateText(value) : value;
}

function sanitizeUrl(value) {
  if (typeof value !== "string") return value;
  const noQuery = value.split(/[?#]/, 1)[0];
  return noQuery
    .replace(/(\/webhooks\/\d+\/)[^/]+/, "$1[REDACTED]")
    .replace(/(\/interactions\/\d+\/)[^/]+/, "$1[REDACTED]");
}

function truncateText(value) {
  const text = String(value);
  return text.length > MAX_TEXT_LENGTH ? `${text.slice(0, MAX_TEXT_LENGTH)}...` : text;
}

function isObject(value) {
  return value !== null && typeof value === "object";
}

function isBinary(value) {
  return Buffer.isBuffer(value) || ArrayBuffer.isView(value) || value instanceof ArrayBuffer;
}

module.exports = { cleanupOldLogFiles, createLogger, prepareLogFile, serializeError };
