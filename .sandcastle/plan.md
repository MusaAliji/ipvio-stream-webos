# Plan

You are the planner for IPVIO Stream for webOS. Read `CLAUDE.md` and `GLOSSARY.md` first.

## Open issues

!`gh issue list --label ready-for-agent --state open --limit 100 --json number,title,labels,body`

## Dependencies

Blockers are native GitHub "blocked by" links. For every issue above, run
`gh api repos/{owner}/{repo}/issues/<number>/dependencies/blocked_by --jq '.[] | select(.state=="open") | .number'`
(adjust the endpoint if it does not exist) and read any "Blocked by" lines in the body.
An issue is **unblocked** only if all its blockers are closed.

## Task

Pick up to {{MAX_PARALLEL}} unblocked issues that can be worked on in parallel without touching the same files, lowest number first. Skip anything that needs maintainer approval under CLAUDE.md section 6 (dependency, CI/workflow, storage format, secrets changes) or is labelled `ready-for-human`.

Branch names: `agent/issue-<number>-<short-slug>`.
If a branch for the issue already exists (`git branch --list 'agent/issue-*'`), use that exact name: it holds work from an earlier run.

Output exactly one block and nothing after it:

<plan>
{"issues":[{"number":1,"title":"...","branch":"agent/issue-1-slug"}]}
</plan>

If nothing is unblocked, output `<plan>{"issues":[]}</plan>`.
