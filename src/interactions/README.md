# Interactions

## Purpose

Defines validated handler exports, registry uniqueness, policies, custom IDs, response safety, routing, and execution.

## Loading

Feature files are validated by `contracts.js`, stored in `registry.js`, and invoked by `dispatcher.js` through `executor.js`.

## Adding code

Add cross-cutting policies here only when every feature should receive them. Feature-specific checks stay in services.

## Example

`commandMetadata` applies consistent cooldown, permission, owner, guild, NSFW, and feature-flag fields.

## Common mistakes

Do not reply directly after using `responder`, hardcode component IDs, or bypass export validation.
