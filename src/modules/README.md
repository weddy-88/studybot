# Feature Modules

## Purpose

Each module owns its Discord handlers, services, examples, and local documentation.

## Loading

Discovery finds `<name>.module.js`, then scans only the documented command, component, autocomplete, event, and prefix folders.

## Adding a module

Create a named manifest and only the resource folders that feature needs. No central import list is required.

## Example

`core/core.module.js` plus its handler folders is the reference module.

## Common mistakes

Do not use import side effects, duplicate module names, or put unrelated bot features into `core`.
