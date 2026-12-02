const { customIdRoute } = require("./custom-id");

class InteractionRegistry {
  constructor() {
    this.modules = [];
    this.commands = new Map();
    this.components = new Map();
    this.autocomplete = new Map();
    this.prefixCommands = new Map();
  }

  register(featureModule) {
    if (this.modules.some((registered) => registered.name === featureModule.name)) {
      throw new Error(`Duplicate module: ${featureModule.name}`);
    }
    this.modules.push(featureModule);
    for (const command of featureModule.commands) {
      const key = this.commandKey(command.kind, command.definition.name);
      if (this.commands.has(key)) throw new Error(`Duplicate command: ${key}`);
      this.commands.set(key, command);
    }
    for (const component of featureModule.components) {
      const key = `${component.kind}:${customIdRoute(component.route)}`;
      if (this.components.has(key)) throw new Error(`Duplicate component route: ${key}`);
      this.components.set(key, component);
    }
    for (const handler of featureModule.autocomplete) {
      if (this.autocomplete.has(handler.commandName)) {
        throw new Error(`Duplicate autocomplete handler: ${handler.commandName}`);
      }
      this.autocomplete.set(handler.commandName, handler);
    }
    for (const command of featureModule.prefixCommands) {
      if (this.prefixCommands.has(command.name)) {
        throw new Error(`Duplicate prefix command: ${command.name}`);
      }
      this.prefixCommands.set(command.name, command);
    }
  }

  command(kind, name) {
    return this.commands.get(this.commandKey(kind, name));
  }

  component(kind, route) {
    return this.components.get(`${kind}:${route}`);
  }

  autocompleteHandler(commandName) {
    return this.autocomplete.get(commandName);
  }

  prefix(name) {
    return this.prefixCommands.get(name);
  }

  commandDefinitions() {
    return [...this.commands.values()].map((command) => command.definition);
  }

  allCommands() {
    return [...this.commands.values()];
  }

  commandKey(kind, name) {
    return `${kind}:${name}`;
  }
}

module.exports = { InteractionRegistry };
