# Documentation Index

This folder documents the current TempVoice Bot codebase. The docs are written
for first-time human contributors and AI agents that need structured, safe
instructions.

## Start Here

- [Overview](overview.md): what the bot does and how the pieces fit.
- [Setup](setup.md): local setup, Discord setup, MongoDB, Railway notes.
- [Configuration](configuration.md): every environment variable and important
  config file.
- [Commands](commands.md): Discord slash commands, options, permissions, and
  examples.
- [Scripts](scripts.md): npm scripts and when to use them.

## Architecture And Components

- [Architecture](architecture.md): runtime lifecycle, interaction lifecycle,
  module discovery, shutdown.
- [TempVC](components/tempvc.md): temporary voice rooms, panels, permissions,
  recovery, cleanup.
- [Community](components/community.md): utility commands, stats card, tag reward
  role system.
- [Core interactions](components/core-interactions.md): registry, policies,
  executor, custom IDs.
- [Database](components/database.md): Prisma schema, repositories, MongoDB
  models.
- [Runtime and alerts](components/runtime-alerts.md): startup, shutdown,
  developer alerts, logging, jobs.

## Practical References

- [API surface](api.md): Discord gateway and interaction surfaces. There is no
  HTTP server in this repo.
- [Examples](examples.md): copy-paste workflows from the actual code.
- [Troubleshooting](troubleshooting.md): common failures and fixes.
- [Testing](testing.md): current test areas and how to add focused tests.
- [AI agent guide](ai-agent-guide.md): exact entrypoints, safe commands, and
  validation order.
- [Extension guide](extension-guide.md): how to add modules, commands,
  components, repositories, and locales.
- [Conventions](conventions.md): coding and handler rules.

## Historical Notes

- [Deep research report](deep-research-report.md)
- [Docs remediation plan](docs-remediation-plan.md)
