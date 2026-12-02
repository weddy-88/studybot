# Slash Commands

## Purpose

Contains one chat-input slash command per `.js` file.

## Loading

Files are loaded as `chat-input` handlers and registered from their serialized discord.js definitions.

## Adding a command

Export `{ kind, definition, metadata, execute }` with `module.exports`; use `commandMetadata` and await the responder.

## Example

Copy `ping.js` for a simple command or `settings.js` for options, permissions, Zod, and repositories.

## Common mistakes

Do not omit `.toJSON()`, send two initial replies, or place business workflows directly in the handler.
