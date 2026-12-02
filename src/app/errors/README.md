# Errors

## Purpose

Separates user-safe failures from internal details and produces consistent Discord messages.

## Loading

Policies and services throw error classes; executors call `toSafeError` at the transport boundary.

## Adding an error

Extend `AppError`, assign a stable code, and provide a message safe to expose when expected.

## Example

`PermissionError` exposes the permission explanation while unexpected errors receive a generic message.

## Common mistakes

Do not expose stack traces, tokens, database errors, or raw validation structures to users.
