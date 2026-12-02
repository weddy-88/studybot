# Bootstrap

## Purpose

Owns the startup, partial-start rollback, and graceful-shutdown sequence.

## Loading

`src/index.js` requires `start.js` and calls `startApplication` once.

## Adding startup work

Create the dependency before login, pass it through the app context, and add its close operation to `closeResources`.

## Example

Prisma connects before module discovery; jobs schedule before the Discord login.

## Common mistakes

Do not hide connections in imports or forget cleanup when startup fails halfway.
