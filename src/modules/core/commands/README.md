# Commands

## Purpose

Groups application-command handlers by Discord command kind.

## Loading

The module loader scans the three documented subfolders and validates every `.js` export.

## Adding a command

Choose the matching subfolder, copy its smallest example, update the definition, metadata, and `execute` function.

## Example

`chat-input/ping.js` is the minimal slash command.

## Common mistakes

Do not put prefix commands here or mismatch a file's `kind` with its folder.
