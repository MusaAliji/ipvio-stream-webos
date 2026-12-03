// Sandcastle orchestrator: plan -> (implement -> review) per issue in parallel -> merge.
// Run with `npm run sandcastle`. Needs Docker and .sandcastle/.env (see .env.example).
import { execFileSync } from 'node:child_process';
import { claudeCode, createSandbox, run } from '@ai-hero/sandcastle';
import { docker } from '@ai-hero/sandcastle/sandboxes/docker';
import { z } from 'zod';

const MAX_CYCLES = 10; // plan/execute/merge rounds, so newly unblocked issues are picked up
const MAX_PARALLEL = Number(process.env.SANDCASTLE_MAX_PARALLEL ?? 3);
const IMAGE = 'sandcastle:ipvio';

const PLAN_MODEL = process.env.SANDCASTLE_PLAN_MODEL ?? 'claude-opus-4-8';
const IMPLEMENT_MODEL = process.env.SANDCASTLE_IMPLEMENT_MODEL ?? 'claude-opus-4-8';
const REVIEW_MODEL = process.env.SANDCASTLE_REVIEW_MODEL ?? 'claude-sonnet-4-6';
const MERGE_MODEL = process.env.SANDCASTLE_MERGE_MODEL ?? 'claude-opus-4-8';

const PlanSchema = z.object({
  issues: z.array(z.object({ number: z.number(), title: z.string(), branch: z.string() })),
});

const sandbox = () => docker({ imageName: IMAGE });

// Commits on the branch not yet on the host branch, including ones from an earlier, interrupted run.
const commitsAhead = (branch: string) =>
  Number(execFileSync('git', ['rev-list', '--count', `HEAD..${branch}`], { encoding: 'utf8' }).trim());

// Installs project dependencies in a worktree sandbox. Never use it with the default "head"
// strategy: that bind-mounts the host checkout, and a Linux `npm ci` replaces the Windows node_modules.
const hooks = {
  sandbox: { onSandboxReady: [{ command: 'npm ci', timeoutMs: 600_000 }] },
};

for (let cycle = 1; cycle <= MAX_CYCLES; cycle++) {
  console.log(`\n=== Cycle ${cycle}/${MAX_CYCLES}: planning ===`);

  const planRun = await run({
    name: 'planner',
    agent: claudeCode(PLAN_MODEL),
    sandbox: sandbox(), // head mode (host checkout), read-only work: no install hook
    promptFile: '.sandcastle/plan.md',
    promptArgs: { MAX_PARALLEL: String(MAX_PARALLEL) },
  });

  const match = planRun.stdout.match(/<plan>([\s\S]*?)<\/plan>/);
  if (!match?.[1]) {
    console.log('Planner produced no <plan>. Stopping.');
    break;
  }
  const { issues } = PlanSchema.parse(JSON.parse(match[1]));
  if (issues.length === 0) {
    console.log('No unblocked ready-for-agent issues. Done.');
    break;
  }
  console.log(`Plan: ${issues.map((i) => `#${i.number}`).join(', ')}`);

  // Implement, then review, each issue in its own sandbox on its own branch.
  const results = await Promise.allSettled(
    issues.map(async (issue) => {
      await using box = await createSandbox({
        branch: issue.branch,
        sandbox: sandbox(),
        hooks,
      });
      const promptArgs = {
        ISSUE_NUMBER: String(issue.number),
        ISSUE_TITLE: issue.title,
        BRANCH: issue.branch,
      };
      await box.run({
        name: `implement #${issue.number}`,
        agent: claudeCode(IMPLEMENT_MODEL),
        promptFile: '.sandcastle/implement.md',
        promptArgs,
        maxIterations: 20,
      });
      if (commitsAhead(issue.branch) === 0) return { issue, branch: issue.branch, commits: 0 };

      await box.run({
        name: `review #${issue.number}`,
        agent: claudeCode(REVIEW_MODEL),
        promptFile: '.sandcastle/review.md',
        promptArgs,
        maxIterations: 1,
      });
      return {
        issue,
        branch: issue.branch,
        commits: commitsAhead(issue.branch),
      };
    }),
  );

  const ready: { number: number; title: string; branch: string }[] = [];
  results.forEach((r, i) => {
    const issue = issues[i]!;
    if (r.status === 'rejected') {
      console.error(`#${issue.number} failed:`, r.reason);
    } else if (r.value.commits === 0) {
      console.warn(`#${issue.number} produced no commits; skipping.`);
    } else {
      ready.push(issue);
    }
  });
  if (ready.length === 0) {
    console.log('Nothing to merge this cycle. Stopping.');
    break;
  }

  console.log(`\n=== Cycle ${cycle}: merging ${ready.map((i) => `#${i.number}`).join(', ')} ===`);
  await run({
    name: 'merger',
    agent: claudeCode(MERGE_MODEL),
    sandbox: sandbox(),
    // Own worktree, merged back into the host branch, so its npm ci and build stay off the host.
    branchStrategy: { type: 'merge-to-head' },
    hooks,
    promptFile: '.sandcastle/merge.md',
    promptArgs: {
      BRANCHES: ready.map((i) => `- ${i.branch}`).join('\n'),
      ISSUES: ready.map((i) => `- #${i.number}: ${i.title}`).join('\n'),
    },
    maxIterations: 5,
  });
}
