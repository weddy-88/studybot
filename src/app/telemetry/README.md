# Telemetry

## Purpose

Records interaction start, completion, duration, and success independently of feature handlers.

## Loading

Bootstrap creates the telemetry object with a Pino child logger; the executor calls it.

## Adding telemetry

Keep the same method contract and swap the implementation during composition if a metrics backend is needed.

## Example

Every application command records its kind, name, duration, and outcome.

## Common mistakes

Do not collect sensitive option content or make metrics failure break user commands.
