# Events

## Purpose

Contains feature-owned Discord event handlers.

## Loading

Files export an event name, optional `once`, and `execute`; client registration binds them after discovery.

## Adding an event

Copy `ready.js`, use a discord.js event name, and handle asynchronous rejection inside `execute` naturally.

## Example

`ready.js` logs the connected user and guild count once.

## Common mistakes

Do not bind listeners at import time or duplicate framework interaction dispatch.
