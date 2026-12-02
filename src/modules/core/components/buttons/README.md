# Buttons

## Purpose

Contains one routed button handler per `.js` file.

## Loading

Files must export `kind: "button"`, a route triple, visibility, and `execute`.

## Adding a button

Copy `confirm.js`, change its route, and use the same route when building the button custom ID.

## Example

`open-feedback.js` acknowledges a button by showing a modal.

## Common mistakes

Do not call `reply` after `showModal`; showing the modal is already the acknowledgement.
