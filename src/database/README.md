# Database

## Purpose

Owns the Prisma schema, PostgreSQL migrations, seed, transactions, and shared repositories.

## Loading

Bootstrap creates one Prisma client; the app container injects it into repository instances.

## Adding code

Change the schema, create a forward migration, then expose a concrete repository through `app.services`.

## Example

`GuildSettingsRepository` ensures parent guild records before settings writes.

## Common mistakes

Do not instantiate Prisma per command, scatter direct queries through handlers, or edit deployed migrations.
