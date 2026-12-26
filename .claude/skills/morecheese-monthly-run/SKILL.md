---
name: morecheese-monthly-run
description: The monthly More Cheese extension run — the weekly blog for every finished week, the next Loom data cycle planned by Gemini Argon, the month's new votes, the rebuilt spaces, elections and community plans, the internal staff bundles up to the new data end, every gate, then one pull request into next. USE THIS SKILL WHENEVER asked to run, resume, dry-run or debug the monthly run, the monthly routine, the scheduled More Cheese extension, "extend the dataset for <month>", "catch More Cheese up", or the cloud routine that does this. Not for writing a single blog week or internal week by hand (use morecheese-weekly-blog or morecheese-internal-comms).
---

# More Cheese — the monthly run

One run extends the ICF dataset by everything that has come due: blog weeks that have ended, Loom
cycles whose month has ended, and internal weeks the data now covers. It usually runs as a scheduled
Claude Code cloud routine on the 1st of the month, but it works the same in a local session.

**What the run may do.** Asking for this run is the user's request for **one** commit of its output
on a fresh branch, one push of that branch, and one pull request into `next` with **no reviewer**.
It never merges, never pushes to `next` or `main`, never edits code, config, skills or workflows (the
only config it commits is what §4's `build-spaces-plan.mjs` writes), and never commits a Loom
checkout, a symlink or a log. If a step fails, it says so in the PR and in its
final message; it does not work around a failing gate.

## 1. Set up

1. **Branch.** From the repo root: `git fetch --unshallow origin 2>/dev/null || git fetch origin`, then
   `git switch --no-track -c claude/monthly-$(date -u +%Y-%m-%d) origin/next`. A cloud clone is shallow and
   some gate specs read older commits, so fetch the history first. The branch tracks its own remote branch
   once pushed (CLAUDE.md rule 3); never `origin/next`.
2. **Loom.** The planner needs the Loom CI validates with: `node scripts/monthly-run.mjs loom-ref` prints
   the commit. In the cloud, the environment's setup script ([`cloud-setup.sh`](cloud-setup.sh), pasted into the
   environment's **Setup script**) has already built it at `/opt/loom` (log:
   `/opt/loom-build.log`); link it with `ln -sfn /opt/loom ../loom`, since `validate:loom` looks for
   `../loom`. Locally, use a checkout at `../loom` built at that commit (`git checkout --detach <ref>`,
   `corepack enable`, `pnpm install --frozen-lockfile`, then `pnpm --filter <pkg> build` for
   `@memberjunction/loom-contracts`, `-engine` and `-cli`). Either way, `git -C ../loom rev-parse HEAD` must
   equal `loom-ref`. If it does not, or `/opt/loom` is missing, **stop before §4**, keep the blog, and say
   that the environment's setup script has to rebuild (any edit to it does). Do not run `pnpm install`
   yourself in a cloud session.
3. **Gemini.** The Gemini scripts read `GEMINI_API_KEY`, which the routine's cloud environment sets as an
   environment variable. Check it with `test -n "$GEMINI_API_KEY"`, never by printing it; never echo,
   log or write the key anywhere. (Where the key is instead a cloud **network secret** on
   `generativelanguage.googleapis.com`, header `x-goog-api-key`, prefix the commands below with
   `GEMINI_KEY_FROM_PROXY=1` and the session never sees the key.)
4. **Logs.** Write every `--logdir` outside the repo (e.g. `../monthly-logs`).

No `npm install` is needed in this repo: the gates, the planner and the content scripts use Node only.

## 2. What is due

`node scripts/monthly-run.mjs status` (add `--json` to parse it). It lists, in run order, the blog weeks
that have ended, the Loom cycles whose month has ended, and the internal weeks up to the data end. If all
three lists are empty, stop: say so in the final message and open nothing.

## 3. Blog — each due week, oldest first

For each week, load the **morecheese-weekly-blog** skill and generate the week of that Monday, with the
same instructions the backfill used (`scripts/content-backfill-week.sh`): US spelling; read every post
title within four weeks first and repeat no theme or hero; a hero only after their `JoinDate` in
`generated/member-profiles`, and at most one Member Spotlight per hero across the corpus; edit no other
week; finish with the skill's §8 checklist. Then `node scripts/validate-content.mjs --week <Monday>` and
fix until it shows no FAIL and no ⚠.

In the cloud, WebFetch reaches only the environment's allowlist, and some sites on it (Cheese Reporter,
USDA, Dairy Herd) answer every automated fetch with 403. That is the site, not the run: fetch another
result instead, and never cite a page you could not read.

If a week cannot pass, remove that week's new files (`rm content/blog/<year>/<file>.md`), **stop the blog
there** and skip §4: a later week or plan would leave a hole that `status` never asks for again (it
measures from the newest post).

## 4. Plan — each due cycle, oldest first

```sh
node scripts/plan-month-gemini.mjs --month <YYYY-MM> --loom ../loom --logdir ../monthly-logs
```

It takes a few minutes per attempt: run it in the background and wait for it. On PASS it has appended
the cycle to `generated/` and written `data/plans/<YYYY-MM>.plan.json` and `.decisions.json`; on FAIL it
has restored `generated/` and kept nothing — stop planning, keep the blog, and report the problems from
its output. Never hand-edit `generated/` or a plan.

Right after each cycle passes, before the next one, plan that month's new votes:

```sh
node scripts/build-spaces-plan.mjs
node scripts/plan-votes-gemini.mjs --month <YYYY-MM>
```

The second appends one or two polls or committee e-votes to `data/elections/polls.json` and
`evotes.json`, one of them still open on the month's last day, so the demo always has a vote in
progress. It needs the data to end on that day, which is why it runs inside the loop. If it fails it
writes nothing: report it and go on (that month just has no new vote); do not write votes by hand.

## 4b. The elections plan

After the last cycle: `node scripts/build-elections-plan.mjs`. It finishes the votes that were open,
adds the new ones, and prints a `since the last plan:` line for the PR body. A standards ballot that
gained comments needs their words before it can be loaded, so then run
`node scripts/build-election-comments-gemini.mjs` (it writes only the comments still without words) and
`node scripts/build-elections-plan.mjs` again; if the comments fail, report it like a failed gate. It **refuses** a plan that
would change an election the last plan had, finished or open (the demo database holds them): that
means the new data rewrote the past. Then stop, keep everything else, and put its list of problems at
the top of the PR; never pass `--rewrite-history`.

## 4c. The community plan

When `status` lists a community cycle due: `npm run community:plan`. It extends
`data/community/community.plan.json` append-only through the new data end, with no Gemini, and
`node scripts/build-community-plan.mjs --check` (also one of the gate specs) must then pass. If it refuses
or fails, report it like a failed gate.

## 4d. The unified inbox ticks

When `status` lists an inbox cycle due (if §4 did not already append it):

```sh
npm run inbox:append -- --cycle <YYYY-MM>
```

It appends a deterministic cycle chunk file (`data/inbox/<mailbox>.chunks/loom-cycle-<YYYY-MM>.json`)
without mutating base fixtures or user read/triage/snooze state, and replaying the same `--cycle` is
strictly idempotent. Verify with `npm run inbox:validate`.

## 5. Internal — each due week, one at a time

Ask `status` again (planning moved the data end), then for each internal week, oldest first:

```sh
node scripts/content-backfill-internal-gemini.mjs --par 1 --logdir ../monthly-logs/internal <Monday>
```

One week per command, so a week that fails stops the sequence (same hole as §3). A failed week leaves
nothing in `vault/internal/`; report it and stop.

## 6. Verify

All of these, from the repo root; every one must pass:

```sh
npm run test:gates
node scripts/build-spaces-plan.mjs --check
node scripts/build-elections-plan.mjs --check
node scripts/check-metadata-closure.mjs
npm run validate:loom
npm run test:loom-mutations
npm run inbox:validate
npm run check:ownership
npm run check:claude-md
git add generated/ data/plans/ && npm run generate && git diff --exit-code generated/
git diff --check
```

The `generate` line is CI's determinism check: with the plan's output staged, a second `generate` must
change nothing. Also run `node scripts/validate-content.mjs --week <Monday>` for every blog week and
`--internal-week <Monday>` for every internal week added.

## 7. Commit and open the pull request

1. Stage only what the run wrote: `content/blog/`, `vault/internal/`, `generated/`, `data/plans/`,
   `data/elections/`, `data/community/`, `data/inbox/`, `data/spaces/spaces.plan.json`, `config/users/.space-users.json` and
   `config/user-roles/.space-user-roles.json`. Check `git status --short` shows nothing else changed; if
   something did, leave it unstaged and say so.
2. Commit: `content+data: monthly run <date> (<cycles>)`, with a body listing the blog weeks, cycles and
   internal weeks, and the attribution trailer this session's instructions give.
3. `git push -u origin <branch>`.
4. Open the PR with the REST API (cloud sessions cannot use `gh pr create`; GraphQL is blocked):
   `gh api repos/MemberJunction/more-cheese/pulls -f title='<title>' -f head='<branch>' -f base=next -F body=@<file>`.
   No reviewer: the user reviews and merges More Cheese PRs.

The PR body: what was due and what was done; each cycle's summary from its `.decisions.json` (joins,
lapses, renewals, registrations); the new votes and the plan's `since the last plan:` line; Gemini
token counts from the script output; every §6 result; and, at the top, anything that failed or was
skipped and why. End it with what to do after merging, since the demo database is not reachable from
here: "Load the demo database from the merged plans: `node scripts/load-spaces.mjs --mj <MJ dir>`, then
`node scripts/load-elections.mjs --mj <MJ dir> --presenter <your email>` (a vote loaded open, closed or
counted last month is replaced in full), then `node scripts/load-community.mjs --mj <MJ dir> --presenter
<your email>`, then `INBOX_HMAC_SECRET=<secret> node scripts/load-inbox.mjs --mj <MJ dir> --presenter <your email> --sync`, then restart MJAPI with `MJ_MOCK_COMM_DIR=<more-cheese>/data/inbox` and the same `INBOX_HMAC_SECRET`."

## 8. Final message

The PR link, then the same summary in a few lines. If nothing was due or nothing passed, say exactly
what happened instead.
