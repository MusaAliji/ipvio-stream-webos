# Review issue #{{ISSUE_NUMBER}}: {{ISSUE_TITLE}}

You are reviewing branch `{{BRANCH}}` in a fresh context. Do not trust the implementer's claims.

## Diff

!`git diff {{TARGET_BRANCH}}...HEAD --stat`

Run `git diff {{TARGET_BRANCH}}...HEAD` and read the full change plus the issue (`gh issue view {{ISSUE_NUMBER}}`).

## Check

1. The change satisfies the issue scope, and nothing outside it.
2. CLAUDE.md compliance: protected areas untouched, no new dependencies/CI changes, glossary terms, English-only.
3. Tests exist for new logic and meaningfully assert behaviour.
4. Run `npm run lint && npm run typecheck && npm test`; all must pass.
5. Correctness, edge cases, webOS 4 (Chromium 53) compatibility of any new syntax or CSS.

Fix problems you find directly and commit them (`review: ...`). If something cannot be fixed within scope, comment on the issue with `gh issue comment {{ISSUE_NUMBER}}`. Do not rewrite for style alone.
