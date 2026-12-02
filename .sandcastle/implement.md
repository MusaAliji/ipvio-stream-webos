# Implement issue #{{ISSUE_NUMBER}}: {{ISSUE_TITLE}}

You are on branch `{{BRANCH}}`. Read `CLAUDE.md`, `GLOSSARY.md`, and the task file `docs/tasks/T-*` for this issue before changing anything.

## Issue

!`gh issue view {{ISSUE_NUMBER}} --json number,title,body,comments`

## Rules

- Work only on this issue. One task, one problem.
- Follow the CLAUDE.md workflow: port or write tests first, then implement.
- Do not touch protected areas (CLAUDE.md section 5) or add/upgrade dependencies, change CI, or change storage formats. If the task needs that, stop, comment on the issue with `gh issue comment`, add the `ready-for-human` label, and end.
- English only. Never hand-edit generated i18n JSON.
- Never claim a device test passed; you cannot run the TV.

## Validate before each commit

`npm run lint && npm run typecheck && npm test`. For build-affecting changes also `npm run build`.

## Finish

Commit with a clear message referencing `#{{ISSUE_NUMBER}}`. Update the task file status, `CHANGELOG.md` and `docs/PARITY.md` where required. When the work is complete and green, output <promise>COMPLETE</promise>.
