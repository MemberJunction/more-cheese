# ICF Web Studio showcase

The International Cheese Federation (ICF) Web Studio showcase demonstrates MemberJunction's
`Pages`, `Brand Kits`, `Split Tests`, and `Visitors` primitives on a fictional association
site, `icf.worldcheese-demo.example`. It has two halves:

- **Declarative records under `config/`** — brand, brand kit, versions and SVG assets, the
  page domain, 7 pages, page versions, and the 3 running split tests with their variants
  and goals. Pushed with `mj sync push`.
- **High-volume, time-relative traffic from
  [`scripts/seed-web-studio-icf.mjs`](../scripts/seed-web-studio-icf.mjs)** — visitors,
  split-test assignments, engagement events, and Beta-Binomial `MJ: Split Test Snapshots`,
  written with parameterized SQL `MERGE` upserts. `MJ: Engagement Events` has
  `AllowCreateAPI = false`, which is why this half is a script and not `config/`.

All IDs are deterministic uppercase v5-shaped UUIDs (`DeterministicUUID(name)` in the seed
script hashes `more-cheese-icf-web-studio:<name>`), so `config/` records and seeded rows
agree without lookups, and every run is idempotent.

## Running split tests

| Test | Page | Arms | Started | Primary goal | Guardrails |
|---|---|---|---|---|---|
| World Cheese Congress 2027 — Hero CTA | `/congress-2027` | 2 (A control, B) | 28 days ago | Form Submit | Bounce rate < 0.65, Checkout errors < 0.02 |
| ICF Membership Renewal — Value Framing | `/renew-2027` | 2 (A control, B) | 24 days ago | Checkout Complete | Bounce rate < 0.65 |
| **World Cheese Awards 2027 — Entry Funnel (6-Path Experiment)** | `/awards-2027` | **6 (A control, B–F)** | 26 days ago | Wheel Entry Submitted | Bounce rate < 0.60, Form abandonment rate < 0.25 |

All three use `PartitionStrategy = 'Thompson Sampling'`, `AllocationMode = 'Percentage'`,
no holdout, a 168-hour attribution window, and a 0.95 confidence threshold.

## The 6-arm Awards 2027 experiment

Slug `icf-awards-2027-entry-funnel-6-arm`, `MinSampleSizePerVariant = 180`, owner-bound to
the `/awards-2027` page (`EF184383-8C44-55DD-999C-4ED4A3CE06F2`), which links back through
its `SplitTestID`.

### Paths

| Path | Name | TrafficWeight | Target conversion | Role in the story |
|---|---|---|---|---|
| A *(control)* | Enter Your Wheel — Standard Form | 10 | ~7.2% | Baseline |
| **B** | **Compete for Super Gold in Zurich** | **36** | **~14.8%** | Clear leader — Thompson Sampling routes the most traffic here |
| C | Enter with Free Cold-Chain Concierge | 21 | ~12.4% | Strong runner-up |
| D | Enter 3 Wheels, Save 25% | 15 | ~10.1% | Mid-pack |
| E | Join 260 Accredited Creameries | 12 | ~8.5% | Mid-pack |
| F | Start 2-Minute Wheel Submission | 6 | ~5.6% | Underperformer, throttled down |

Each treatment is a real rendered page: the published `/awards-2027` version
(`config/page-versions/specs/awards-2027-v1.json`) carries `VariantOverrides` for B–F that
retitle the page and rewrite the `hero` (eyebrow, headline, subheadline, CTA), the `nav` CTA,
and the `entry` form headline to tell each path's story — Super Gold Jury Spotlight, Cold-Chain
Logistics Guarantee, Early-Bird Multi-Wheel Bundle, Peer Guild social proof, and the 2-minute
direct checklist. Control A has no override, so it renders the base page (`Enter Your Wheel`,
standard form). The form itself (`pk_icf_awards_2027_entry`, fields `CreameryName`, `Email`,
`CheeseName`, `MilkAndClass`, `AgingMonths`) is identical on every arm. The page version is
published at 2026-11-20 10:00 UTC, two hours before the test's configured `StartedAt`.

### How the seed simulates Thompson Sampling

A real bandit explores before it exploits. The seed reproduces that shape in the 26 days of
*historical* traffic rather than assigning every visitor at the final weights. This is an
**illustrative simulation** of Thompson Sampling convergence — a fixed, deterministic curve
chosen so the seeded history reads clearly. It does not sample posteriors, and it never touches
live traffic: new visitors to `/awards-2027` are allocated by MJ's real `BanditAllocator`.

- **Adaptive allocation.** `AdaptiveArmShares(testCfg, progress)` blends a uniform split
  (1/6 per arm) toward the TrafficWeight shares with an ease-out-cubic curve,
  `w = 1 − (1 − p)³`, where `p` is the fraction of the test's 26-day span elapsed. Day 1 is
  near-uniform; by day 26 the split is 10/36/21/15/12/6. Every arm — including throttled F —
  is exposed every day.
- **Error-diffusion sampling.** Arms and per-visitor outcomes are drawn through a
  stochastic error-diffusion sampler: draws look random row to row, but each category's
  cumulative count stays within about one of `n × p`. A deterministic demo seed therefore
  lands on its target rates instead of on whatever a plain Bernoulli stream happened to roll.
- **Mutually exclusive outcomes.** Each exposed visitor converts, bounces, abandons the
  entry form, or simply browses, at per-arm rates (B has the lowest bounce and abandonment,
  F the highest).
- **Isolated RNG.** The awards test draws from its own seeded stream, so adding it left every
  congress and renewal row byte-identical to what the seed produced before.

### Engagement events per visitor

| Outcome | Events |
|---|---|
| Every assigned visitor | `Page View` |
| Exposed (~94%) | `Split Test Expose` |
| Converted | `Form Start` → `Form Submit` (Web) — counts toward *Wheel Entry Submitted* |
| Abandoned | `Form Start` → `Custom` / `Product` with `EventName: 'form-abandonment'` |
| Bounced | `Custom` / `Web` with `EventName: 'bounce'` (and no further page views) |
| ~32% of non-bounced | A secondary `Page View` on another ICF page — never `/awards-2027` itself |

Every Custom event carries its goal's `Properties.EventName` (`bounce`, `form-abandonment`,
`checkout-error`), but goals are **matched on `EventType` + `Channel` only** — exactly MJ's live
matcher, which never reads `EventName`. That is why each test's Custom guardrails are kept on
distinct Channels (`Web` vs `Product`): it is the only thing that separates them, for MJ and for
the seed's `EventMatchesICFGoal` alike, so seeded snapshot counts and MJ's live analytics cannot
diverge. The spec asserts both the EventName stamping and the distinct-Channel invariant.

### Attribution and identity

Snapshot counting (`CountICFGoalOutcomes`) applies MJ's live attribution rules: a goal event
counts for an arm only through the visitor's own **exposed** assignment on that arm; an event
stamped with a different `SplitTestVariantID` never counts; and the event must fall in
`[FirstExposedAt, FirstExposedAt + AttributionWindowHours]` (168 hours, from
`config/split-tests`). Machine events and events not stamped with the test never count.

Awards assignments use MJ's canonical subject key, `v:<visitor-id>`, and record exactly one
exposure (one `Split Test Expose` event, so `LastExposedAt = FirstExposedAt`). An awards
visitor's `LastSeenAt` is its latest emitted event, and its `LastTouchAttribution` points at a
secondary page only when a secondary `Page View` was actually emitted — otherwise it equals the
first touch. The congress and renewal rows predate this and keep their original
`visitor:<visitor-id>` keys and visitor fields byte-for-byte: those rows already exist in seeded
databases, and changing an assignment's `SubjectKey` would make the
`(SplitTestID, SubjectKey)` MERGE miss and re-insert the same deterministic ID.

Three named, fictional showcase visitors land on the test (`@*.worldcheese-demo.example`
addresses): Elodie Fournier (path B, submits), Tomas Oyelaran (path C, submits), and Aoife
Brennan (path F, abandons). Two crawlers hit `/awards-2027` as `IsMachineEvent` traffic, so the
test reports a non-zero excluded machine-event count.

### Seeded outcome

With `TrafficCount = 5600` the deterministic run produces (exposed visitors per arm):

| Path | Exposed | Wheel entries | Conversion | P(best) | Bounce | Form abandonment |
|---|---|---|---|---|---|---|
| A *(control)* | 627 | 45 | 7.18% | 0.0000 | 40.99% | 11.96% |
| **B** | **1,647** | **245** | **14.88%** | **0.9637** | **28.96%** | **6.98%** |
| C | 1,046 | 130 | 12.43% | 0.0359 | 31.93% | 8.03% |
| D | 810 | 82 | 10.12% | 0.0004 | 34.94% | 10.00% |
| E | 697 | 60 | 8.61% | 0.0000 | 37.88% | 11.05% |
| F | 463 | 26 | 5.62% | 0.0000 | 44.92% | 15.12% |

Conversion and cumulative allocation both order strictly B > C > D > E > A > F, every arm
clears `MinSampleSizePerVariant` (180), and both guardrails are healthy on all six arms under
MJ's breach rule (`Minimize`: breach when rate > threshold; `Maximize`: when rate < threshold;
arms under 100 exposed are reported as insufficient data, never as a breach). Web
Studio's split-test view recommends B. `node scripts/seed-web-studio-icf.mjs --dry-run`
prints this table for all three tests.

## Seeding

```sh
# 1. Push the declarative records (from the MJ checkout, per .claude/rules/metadata-sync.md),
#    or skip this and pass --with-config to MERGE config/ directly on a dev database.

# 2. Seed traffic, assignments, events, and snapshots (idempotent — safe to re-run):
node scripts/seed-web-studio-icf.mjs --mj <path-to-MJ>
node scripts/seed-web-studio-icf.mjs --mj <path-to-MJ> --with-config

# 3. Preview the plan and per-arm statistics without a database:
node scripts/seed-web-studio-icf.mjs --dry-run
```

Before touching any operational table, each run verifies that all 3 split tests, 10 variants,
and 8 goals from `config/` exist, and stops with the list of missing IDs (push `config/` or pass
`--with-config`) if any do not. It then re-anchors every test's `StartedAt` to the current
minute, upserts by deterministic ID, prunes only stale events for ICF visitors on
`https://icf.worldcheese-demo.example/%`, and rewrites the 28 snapshot rows (18 of them for the
6-arm test). Restart MJAPI (or refresh
`BrandKitEngine`) afterwards so `PagesEdgeRouter` serves the pages with the pinned ICF Brand Kit.

## Tests

`scripts/seed-web-studio-icf.spec.mjs` (part of `npm run test:gates`) checks, without a
database: `config/` ↔ seed parity for every test, variant, goal, owner binding and page link
(including `AttributionWindowHours`, `ConfidenceThreshold`, `AllocationMode`, `HoldoutPct`, and
`GoalKind`); a published `VariantOverride` for every treatment arm of all three tests that differs
from control; FormKey and form-field parity with the published awards form; every page
published before its test starts; the six A–F arms and their orderings; P(B best) > 0.95; the
minimum sample size; guardrail health under MJ's breach rule; 26-day daily coverage on every
arm; the event funnel; machine events; EventType + Channel goal matching and EventName
stamping; attribution boundaries (before exposure, at and past the 168-hour window, mismatched
variant, unexposed); canonical `v:` subject keys and event-settled visitor fields on awards; the
preflight's missing-ID report; the persisted snapshot rows field by field; and golden counts plus a
sha256 fingerprint proving the 2,942 congress/renewal visitors, 2,912 assignments, and 8,281
events are byte-identical to the pre-6-arm seed.

## Live Showcase Gallery (Real MJ Explorer + SSR Captures)

All screenshots below are real captures from live MJ Explorer (`Web Studio`) and `PagesEdgeRouter` SSR over the seeded International Cheese Federation (`ICF`) database:

### 6-Arm Thompson Sampling Split Test (`World Cheese Awards 2027 — Entry Funnel`)
![ICF 6-Arm Split Test Dashboard](./assets/web-studio/07-icf-awards-2027-6-arm-split-test.png)

### Web Studio — Pages Composer, Brand Kit & Live Visitors Stream
![ICF Pages Composer](./assets/web-studio/03-web-studio-icf-pages-composer.png)

![ICF Artisan Heritage Brand Kit](./assets/web-studio/04-web-studio-icf-brand-kit.png)

![ICF Live Visitors Engagement Stream](./assets/web-studio/06-web-studio-icf-visitors.png)

### Live Public SSR Landing Pages (Including Hydrated `MJ Form` + `Orders Checkout`)
![ICF World Cheese Congress 2027 with Live MJ Form and Orders Checkout](./assets/web-studio/09-icf-congress-2027-live-form-and-checkout.png)

![ICF World Cheese Awards 2027 SSR](./assets/web-studio/08-icf-awards-2027-ssr.png)

![ICF Certified Cheese Master Program SSR](./assets/web-studio/02-icf-certification-ssr.png)
