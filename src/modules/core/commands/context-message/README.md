# Message Context Commands

## Purpose

Contains commands shown under Apps when a message is targeted.

## Loading

Files are validated with `kind: "context-message"` and registered with slash commands.

## Adding a command

Copy `message-info.js`, choose `ApplicationCommandType.Message`, and read `interaction.targetMessage`.

## Example

`Message Info` reports the author, message ID, and content length.

## Common mistakes

Do not parse a message ID option or assume the target belongs to another channel.
