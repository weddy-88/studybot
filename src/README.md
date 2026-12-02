# Source

## Purpose

`src` is the JavaScript CommonJS application. Node executes `index.js` directly; there is no build output.

## Loading

Bootstrap composes infrastructure, then module discovery loads feature manifests and their known handler folders.

## Adding code

Put Discord behavior in `modules`, shared persistence in `database`, transport behavior in `interactions`, and process wiring in `app`.

## Example

Follow `modules/core` for a complete feature layout.

## Common mistakes

Do not add a second startup path, direct Prisma calls in commands, or module-level connection side effects.
