# Environment

## Purpose

Validates all untrusted process environment strings with Zod before connections open.

## Loading

Bootstrap and operational scripts call the same `loadEnv` function.

## Adding a variable

Add it to `envSchema`, choose a safe default when appropriate, and document it in `.env.example`.

## Example

`OWNER_IDS` becomes a validated array of Discord IDs; feature switches become booleans.

## Common mistakes

Do not log secret values, accept loose boolean spellings, or make optional infrastructure mandatory.
