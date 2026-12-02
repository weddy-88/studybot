# Configuration

## Purpose

Converts validated environment values into the stable settings used by runtime code.

## Loading

Bootstrap calls `createConfig` immediately after `loadEnv`.

## Adding configuration

Add the raw value to the env schema, then derive the runtime shape in `config.js`.

## Example

Environment flags become the nested `features.jobs` and `features.prefixCommands` booleans.

## Common mistakes

Do not read `process.env` throughout feature code or parse booleans ad hoc.
