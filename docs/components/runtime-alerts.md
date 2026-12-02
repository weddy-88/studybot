# Runtime And Developer Alerts

This document covers process startup, shutdown, logging, developer alerts, and
jobs.

## Runtime Entrypoints

| File                                  | Purpose                                                                      |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| `src/index.js`                        | Main process entrypoint. Handles startup, signals, and fatal process errors. |
| `src/app/bootstrap/start.js`          | Builds and starts the app.                                                   |
| `src/app/logger/logger.js`            | Pino logger setup.                                                           |
| `src/app/alerts/dev-alerts.js`        | Developer alert delivery.                                                    |
| `src/app/runtime/runtime-watchdog.js` | Runtime heartbeat and unexpected downtime detection.                         |
| `src/jobs/job-runtime.js`             | Optional BullMQ runtime.                                                     |

## Developer Alert Triggers

Alerts are sent only when:

```env
DEV_ALERT_ENABLED=true
```

Alert types:

| Method                                    | Trigger                                                  | Mention developer         |
| ----------------------------------------- | -------------------------------------------------------- | ------------------------- |
| `notifyStartup()`                         | Bot is ready after startup/restart.                      | No                        |
| `notifyShutdown(reason)`                  | Process receives `SIGINT` or `SIGTERM`.                  | Yes                       |
| `notifyFatal(error, origin)`              | `uncaughtException` or `unhandledRejection`.             | Yes                       |
| `notifyStartupFailure(error)`             | Startup failed after alert service exists.               | Yes                       |
| `notifyUnexpectedDowntime(details)`       | Bot restarts after a stale unclean heartbeat.            | Yes                       |
| `notifyError(error, context)`             | Unexpected command/component/event/dispatch error.       | Yes                       |
| `sendEmergencyStartupFailureAlert(error)` | Startup failed before full alert service initialization. | Yes, through webhook only |

## Alert Destinations

The service tries:

1. DM to `DEV_ALERT_USER_ID` if the Discord client is ready.
2. Channel message to `DEV_ALERT_CHANNEL_ID` if the Discord client is ready.
3. Webhook message to `DEV_ALERT_WEBHOOK_URL`.

Recommended production/Railway setup:

```env
DEV_ALERT_ENABLED=true
DEV_ALERT_USER_ID=620362017231994911
DEV_ALERT_CHANNEL_ID=1505477174759788642
DEV_ALERT_WEBHOOK_URL=https://discord.com/api/webhooks/replace/replace
DEV_ALERT_OFFLINE_AFTER_SECONDS=180
RUNTIME_HEARTBEAT_INTERVAL_SECONDS=60
```

Use placeholders in committed docs/config. Keep real webhook URLs private.

## Alert Safety

The alert service:

- throttles repeated `notifyError` alerts by source for 15 seconds.
- times out alert sending after 4.5 seconds.
- truncates long fields.
- redacts Discord webhook tokens from text fields.
- restricts mentions to the configured developer user only when mention is
  intended.

## What Alerts Cannot Catch

An in-process bot cannot send an alert if the host kills the process instantly
without giving Node a signal or execution time.

For hosts such as Railway:

- A graceful stop may produce a shutdown alert.
- A hard kill cannot send an immediate shutdown alert from inside the killed
  process.
- The runtime watchdog stores a heartbeat in MongoDB. On the next startup, it
  sends an unexpected downtime alert if the last unclean heartbeat is older than
  `DEV_ALERT_OFFLINE_AFTER_SECONDS`.
- The regular startup alert confirms the bot came back online.

## Logging

Config:

```env
LOG_LEVEL=info
LOG_FILE_ENABLED=true
LOG_FILE_DIR=logs/temp
LOG_FILE_RETENTION_DAYS=7
```

Useful log messages:

- `Application startup failed`
- `module event failed`
- `interaction dispatch failed`
- `command failed`
- `component failed`
- `Temp VC recovery complete`
- `Temp VC cleanup removed stale rooms`

## Jobs

File:

```text
src/jobs/job-runtime.js
```

Disabled mode:

- `enabled: false`
- `enqueue()` logs debug and does nothing.
- `scheduleMaintenance()` does nothing.
- `close()` does nothing.

Enabled mode:

- Uses BullMQ.
- Queue name: `discord-handler`.
- Default attempts: `3`.
- Backoff: exponential, 2 seconds.
- Removes completed/failed jobs after limits.

Job names:

- `maintenance-cleanup`
- `send-reminder`
- `sync-audit-events`

The current worker logs example processing for these jobs. TempVC room cleanup
is not a BullMQ job.

## AI Agent Notes

- For any error-reporting task, inspect `src/app/alerts/dev-alerts.js` and
  `src/index.js`. For downtime recovery behavior, also inspect
  `src/app/runtime/runtime-watchdog.js`.
- Do not print real webhook URLs from `.env`.
- If the user asks for "alert when hosting stops the bot", explain the limit:
  graceful signal can alert before stop; hard kill can only be reported on the
  next startup by comparing the stored heartbeat with
  `DEV_ALERT_OFFLINE_AFTER_SECONDS`.
