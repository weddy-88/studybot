# Logging

## Purpose

Creates structured Pino logging with secret redaction and readable local output.

## Loading

Bootstrap creates one root logger; subsystems receive child loggers with stable context.

## Adding logs

Put searchable values in the first object and a stable human message second.

## Example

Interaction failures log command and interaction IDs that match the user's reference.

## Common mistakes

Do not interpolate secrets into messages or use unstructured `console.log` in runtime code.
