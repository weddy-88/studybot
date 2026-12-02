# Localization

## Purpose

Stores English and Arabic response catalogs with fallback and named interpolation.

## Loading

`LocalizationService` loads both JSON catalogs with CommonJS `require` during bootstrap.

## Adding a string

Add the identical key to both `common.json` files and run `npm run locales:check`.

## Example

`ping.response` uses a `{latency}` placeholder.

## Common mistakes

Do not concatenate translated fragments or add a key to only one catalog.
