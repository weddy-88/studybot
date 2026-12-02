const readXlsxFileModule = require("read-excel-file/node");

const readXlsxFile = readXlsxFileModule.default || readXlsxFileModule;
const SNOWFLAKE_PATTERN = /\b\d{17,20}\b/g;
const LOCALIZED_DIGIT_PATTERN = /[\u0660-\u0669\u06f0-\u06f9]/g;

async function parseTeacherRosterWorkbook(buffer) {
  const parsed = await readXlsxFile(buffer);
  const rows = normalizeWorkbookRows(parsed);
  return extractTeacherRoster(rows);
}

function normalizeWorkbookRows(parsed) {
  if (!Array.isArray(parsed)) return [];
  if (parsed.every((entry) => entry && Array.isArray(entry.data))) {
    return parsed.flatMap((entry) => entry.data);
  }
  return parsed;
}

function extractTeacherRoster(rows) {
  const userIds = [];
  const unsafeNumericValues = [];
  let cellsScanned = 0;
  let rowsScanned = 0;

  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    rowsScanned += 1;
    for (const value of row) {
      cellsScanned += 1;
      if (typeof value === "number" && Math.abs(value) > Number.MAX_SAFE_INTEGER) {
        unsafeNumericValues.push(String(Math.trunc(value)));
        continue;
      }
      for (const id of extractSnowflakeIds(value)) {
        userIds.push(id);
      }
    }
  }

  return {
    cellsScanned,
    rowsScanned,
    unsafeNumericValues: [...new Set(unsafeNumericValues)],
    userIds: [...new Set(userIds)],
  };
}

function extractSnowflakeIds(value) {
  const normalized = normalizeLocalizedDigits(String(value ?? ""));
  return normalized.match(SNOWFLAKE_PATTERN) ?? [];
}

function normalizeLocalizedDigits(input) {
  return String(input ?? "").replace(LOCALIZED_DIGIT_PATTERN, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code <= 0x0669 ? code - 0x0660 : code - 0x06f0);
  });
}

module.exports = {
  extractSnowflakeIds,
  extractTeacherRoster,
  parseTeacherRosterWorkbook,
};
