# Utilities

## Purpose

Contains framework helpers with no feature ownership, currently validated CommonJS module discovery.

## Loading

Bootstrap and command registration both call the same discovery functions.

## Adding a utility

Keep it deterministic, side-effect free where practical, CommonJS-exported, and covered by a focused test.

## Example

`findJavaScriptFiles` recursively returns sorted `.js` handler paths.

## Common mistakes

Do not turn utilities into a miscellaneous dependency container or hide network/database work here.
