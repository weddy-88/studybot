# Scripts

## Purpose

Contains direct Node operations for command registration, locale checks, health checks, and startup verification.

## Loading

Package scripts execute these CommonJS files directly; they reuse production env and discovery code.

## Adding a script

Export helpers if tests need them, handle top-level rejection, print a concise result, and set a nonzero exit code on failure.

## Example

`startup-check.js` validates config and every handler without Discord, PostgreSQL, or Redis connections.

## Common mistakes

Do not report success before awaited work completes or duplicate runtime validation logic.
