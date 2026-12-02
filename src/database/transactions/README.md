# Transactions

## Purpose

Provides the small `inTransaction` helper for atomic multi-write invariants.

## Loading

Repositories import it explicitly when one operation requires several Prisma writes.

## Adding code

Pass a function that uses the restricted transaction client and returns its domain result.

## Example

`inTransaction(prisma, (tx) => tx.auditLog.create({ data }))`.

## Common mistakes

Do not call Discord, HTTP APIs, Redis, or long-running work inside a database transaction.
