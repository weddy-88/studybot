# Autocomplete

## Purpose

Contains immediate option-suggestion handlers keyed by slash command name.

## Loading

Each file exports `commandName` and `execute`; the registry rejects duplicate command names.

## Adding autocomplete

Enable autocomplete on a slash option, copy `search.js`, match the command name, and return up to 25 choices.

## Example

`search.js` filters handler topics against the focused input.

## Common mistakes

Do not defer autocomplete, exceed 25 results, or perform slow database scans.
