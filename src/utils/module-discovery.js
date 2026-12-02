const { readdir } = require("node:fs/promises");
const path = require("node:path");
const { validateHandlerExport } = require("../interactions/contracts");

const RESOURCE_DIRECTORIES = Object.freeze([
  ["commands/chat-input", "commands", "chat-input"],
  ["commands/context-user", "commands", "context-user"],
  ["commands/context-message", "commands", "context-message"],
  ["components/buttons", "components", "button"],
  ["components/select-menus", "components", "select-menu"],
  ["components/modals", "components", "modal"],
  ["autocomplete", "autocomplete", "autocomplete"],
  ["events", "events", "event"],
  ["prefix-commands", "prefixCommands", "prefix"],
]);

async function findModuleFiles(root) {
  const entries = await readdir(root, { withFileTypes: true });
  const paths = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory()) return findModuleFiles(entryPath);
      return entry.name.endsWith(".module.js") ? [entryPath] : [];
    }),
  );
  return paths.flat().sort();
}

async function findJavaScriptFiles(root) {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const paths = await Promise.all(
    entries.map(async (entry) => {
      const entryPath = path.join(root, entry.name);
      if (entry.isDirectory()) return findJavaScriptFiles(entryPath);
      return entry.name.endsWith(".js") ? [entryPath] : [];
    }),
  );
  return paths.flat().sort();
}

async function discoverModules(root) {
  const manifests = await findModuleFiles(root);
  return Promise.all(manifests.map(loadFeatureModule));
}

async function loadFeatureModule(manifestPath) {
  const manifest = loadCommonJs(manifestPath);
  if (
    !manifest ||
    typeof manifest !== "object" ||
    typeof manifest.name !== "string" ||
    !/^[a-z0-9_-]+$/.test(manifest.name)
  ) {
    throw new Error(`Module manifest must export an object with a name: ${manifestPath}`);
  }
  for (const hook of ["onStart", "onStop"]) {
    if (manifest[hook] !== undefined && typeof manifest[hook] !== "function") {
      throw new Error(`Module ${manifest.name} ${hook} must be a function: ${manifestPath}`);
    }
  }
  const moduleDirectory = path.dirname(manifestPath);
  const loaded = {
    ...manifest,
    commands: [],
    components: [],
    autocomplete: [],
    events: [],
    prefixCommands: [],
  };
  for (const [relativeDirectory, collection, kind] of RESOURCE_DIRECTORIES) {
    const files = await findJavaScriptFiles(path.join(moduleDirectory, relativeDirectory));
    for (const file of files) {
      const handler = validateHandlerExport(kind, loadCommonJs(file), file);
      const owner = handler.metadata?.module ?? handler.route?.module;
      if (owner && owner !== manifest.name) {
        throw new Error(
          `Handler ownership mismatch in ${file}: expected module ${manifest.name}, received ${owner}`,
        );
      }
      loaded[collection].push(handler);
    }
  }
  return loaded;
}

function loadCommonJs(file) {
  const resolved = require.resolve(file);
  delete require.cache[resolved];
  return require(resolved);
}

module.exports = { findModuleFiles, findJavaScriptFiles, discoverModules, loadFeatureModule };
