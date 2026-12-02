# Repositories

## Purpose

Provides narrow persistence APIs for guild settings, command usage, audit logs, and feature flags.

## Loading

`app/container/container.js` constructs repositories once with the shared Prisma client.

## Adding a repository

Export a CommonJS class, accept Prisma in the constructor, use domain-named methods, and compose it in the container.

## Example

```js
class WidgetRepository {
  constructor(prisma) {
    this.prisma = prisma;
  }
  find(id) {
    return this.prisma.widget.findUnique({ where: { id } });
  }
}
module.exports = { WidgetRepository };
```

## Common mistakes

Avoid generic CRUD base classes, hidden global clients, and Discord API calls inside database transactions.
