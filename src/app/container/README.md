# Container

## Purpose

Composes repositories and services into one plain application context without an injection framework.

## Loading

Bootstrap passes concrete dependencies to `createAppContext`; handlers receive the resulting `app` object.

## Adding a service

Require its constructor, instantiate it once with explicit dependencies, and add a discoverable key under `services`.

## Example

`FeatureFlagService` receives `FeatureFlagRepository`, which receives the shared Prisma client.

## Common mistakes

Do not use hidden globals, string tokens, or create services separately in command files.
