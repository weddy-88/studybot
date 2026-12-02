# Documentation Remediation Plan

This file summarizes the actionable work extracted from `docs/deep-research-report.md`.
The report is intentionally broad; this plan keeps the implementation order clear.

## Priority 1

- Add repository health files: `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, `CHANGELOG.md`.
- Add `.github/` assets: issue templates, pull request template, `CODEOWNERS`, and a docs quality workflow.
- Rewrite the root documentation README so it explains the repository purpose, audience, structure, support path, contribution path, and license.
- Add local docs quality checks for Markdown style, broken links, spelling, and workflow validity.

## Priority 2

- Expand skeletal section pages into useful overview pages:
  - `settings/overview/README.md`
  - `settings/permissions/README.md`
  - `settings/moderation/README.md`
  - `settings/others/README.md`
  - `commands/voice/README.md`
  - `commands/voice/user/README.md`
- Add maintainer docs for local editing, previewing, image policy, link checks, and release preparation.
- Add a versioning policy and keep `CHANGELOG.md` updated with `Added`, `Changed`, and `Fixed` sections.

## Priority 3

- Add architecture and reference pages for channel lifecycle, permission model, public API status, glossary, and localization workflow.
- Add accessibility fixes for images with empty alt text and pages that rely on screenshots as the only explanation.
- Add task-focused tutorials with goal, prerequisites, steps, expected result, and troubleshooting notes.

## Acceptance Criteria

- GitHub recognizes the main repository health files.
- The README links to contribution, support, security, changelog, and license files.
- New contributors can understand how to edit and validate docs locally.
- CI fails on broken links or Markdown errors.
- Section overview pages are no longer title-only placeholders.
- Existing user-facing documentation paths stay stable unless redirects or link updates are added.
