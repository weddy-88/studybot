# Components

## Purpose

Groups button, select-menu, and modal-submit handlers.

## Loading

Each subfolder maps to a component kind; routes are indexed as `module:feature:action`.

## Adding a component

Build the message custom ID with `buildCustomId`, then create a matching route handler in the correct folder.

## Example

The `/components` command connects to all three subfolders.

## Common mistakes

Do not put mutable state in custom IDs, exceed 100 characters, or reuse a route.
