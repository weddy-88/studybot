const enUS = require("./en-US/common.json");
const ar = require("./ar/common.json");

const catalogs = { "en-US": enUS, ar };

class LocalizationService {
  constructor(fallback = "en-US") {
    this.fallback = fallback;
  }

  translate(key, locale, variables = {}) {
    const supported = Object.hasOwn(catalogs, locale) ? locale : this.fallback;
    const template = catalogs[supported][key] ?? catalogs[this.fallback][key] ?? key;
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) =>
      String(variables[name] ?? `{${name}}`),
    );
  }

  availableLocales() {
    return Object.keys(catalogs);
  }
}

module.exports = { LocalizationService };
