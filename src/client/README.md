# Discord Client

## Purpose

Creates the discord.js client, binds framework and feature events, and exposes sharding support.

## Loading

Bootstrap calls `createDiscordClient`, then `registerEvents` after modules are validated.

## Adding code

Add client-wide event plumbing here; add feature events under the owning module's `events` folder.

## Example

The optional prefix adapter is bound only when `ENABLE_PREFIX_COMMANDS=true`.

## Common mistakes

Do not enable privileged intents by default or register the same Discord event in two framework locations.
