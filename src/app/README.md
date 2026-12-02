# Application Core

## Purpose

Owns startup order, validated configuration, composition, errors, logging, and telemetry.

## Loading

`index.js` imports `bootstrap/start.js`; bootstrap imports the other app subsystems explicitly.

## Adding code

Add only process-wide infrastructure here and compose concrete dependencies in `container/container.js`.

## Example

The job runtime and localization service are created in bootstrap and passed through the app context.

## Common mistakes

Do not place feature commands here or open external connections during module import.
