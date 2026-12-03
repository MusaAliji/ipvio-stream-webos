# Merge

Merge these branches into the current branch (`{{TARGET_BRANCH}}`):

{{BRANCHES}}

Issues:

{{ISSUES}}

## Steps

1. For each branch: `git merge --no-ff <branch>`; resolve conflicts carefully, preserving both sides' intent.
2. After all merges run `npm ci && npm run lint && npm run typecheck && npm test && npm run build`. Fix breakage caused by merging.
3. For each issue whose branch merged and is green, close it: `gh issue close <n> --comment "Implemented and merged into {{TARGET_BRANCH}} by sandcastle. Device test on the 55UR80 still needed."`.
4. Do not push. Leave the merged result in the working branch for the maintainer.

When finished, output <promise>COMPLETE</promise>.
