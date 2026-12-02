# Jobs

## Purpose

Provides optional BullMQ queues, workers, retries, delays, and repeatable maintenance.

## Loading

Bootstrap creates the enabled Redis runtime or a safe disabled implementation with the same methods.

## Adding a job

Add a stable name to `JOB_NAMES`, validate its payload, and add a worker case before enqueueing it.

## Example

Generic examples include maintenance cleanup, reminders, and audit-event synchronization.

## Common mistakes

Do not silently drop unknown job names, enqueue secrets, or assume Redis exists when jobs are disabled.
