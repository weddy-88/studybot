# Prefix Commands

## Purpose

Contains optional message-based commands for compatibility; slash commands remain primary.

## Loading

Files are validated as prefix exports and indexed by lowercase name. The listener is bound only when enabled.

## Adding a prefix command

Copy `ping.js`, update its name, description, shared metadata, and `execute({ app, message, args })`.

## Example

`ping.js` returns a reply string and uses the shared cooldown policy.

## Common mistakes

Do not enable Message Content unless needed, bypass shared metadata, or duplicate slash-first business logic.
