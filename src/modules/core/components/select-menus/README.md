# Select Menus

## Purpose

Contains routed handlers for string and other Discord select menu interactions.

## Loading

Files use `kind: "select-menu"`; the dispatcher accepts any Discord select-menu interaction.

## Adding a select

Copy `color.js`, change its route, validate selected values, and respond through the provided responder.

## Example

`color.js` reads `interaction.values` from the demo string select.

## Common mistakes

Do not trust values when they influence permissions or persistence; validate them first.
