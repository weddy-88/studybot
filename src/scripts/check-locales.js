const enUS = require("../locales/en-US/common.json");
const ar = require("../locales/ar/common.json");

const baseKeys = Object.keys(enUS).sort();
const translatedKeys = Object.keys(ar).sort();
const missing = baseKeys.filter((key) => !translatedKeys.includes(key));
const extra = translatedKeys.filter((key) => !baseKeys.includes(key));
if (missing.length || extra.length) {
  throw new Error(
    `Locale catalogs differ. Missing in ar: ${missing.join(", ") || "none"}; extra in ar: ${extra.join(", ") || "none"}`,
  );
}
console.log(`Locale catalogs are synchronized (${baseKeys.length} keys).`);
