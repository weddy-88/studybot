# Core Services

## Purpose

Contains reusable business services owned by the core module.

## Loading

Services are imported by the app container or handlers explicitly; the folder loader does not instantiate them.

## Adding a service

Export a CommonJS class with constructor dependencies and narrow domain methods.

## Example

`FeatureFlagService` resolves a guild override before the global default. `GuildSettingsService` caches locale and prefix settings and invalidates its cache on writes.

## Common mistakes

Do not read process globals or create database clients inside a service.
