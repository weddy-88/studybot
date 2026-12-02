# Modals

## Purpose

Contains modal-submit handlers; modal launch buttons live in the button folder.

## Loading

Files use `kind: "modal"` and a route matching the modal's namespaced custom ID.

## Adding a modal

Copy `feedback.js`, change its route and field IDs, then validate every submitted text value with Zod.

## Example

The feedback handler validates length before replying.

## Common mistakes

Do not trust modal text or use a route different from the modal builder.
