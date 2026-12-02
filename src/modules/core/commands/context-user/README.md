# User Context Commands

## Purpose

Contains commands shown under Apps when a user is targeted.

## Loading

Files are validated with `kind: "context-user"` and registered as application commands.

## Adding a command

Copy `user-info.js`, choose `ApplicationCommandType.User`, update metadata, and read `interaction.targetUser`.

## Example

`User Info` returns the target username and ID privately.

## Common mistakes

Do not use chat-input options or set the message application type.
