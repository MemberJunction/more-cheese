---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Add the International Cheese Federation (ICF) multi-month, multi-source Unified Inbox demo dataset (`data/inbox/`) covering Email, Calendar, Slack, and Teams for `demo.user@morecheese.org` and the shared `members@morecheese.org` Member Inbox, plus native `MJCollaboration` wiring for More Cheese's 5 canonical `bizapps-collaboration` Spaces (`Awards & Competition Committee`, `Food Safety Committee`, `Education Committee`, `France Chapter`, and `New England Chapter`).

Add canonical records in `generated/` for `Fromagerie Saint-Clair`, its active relationship to `Henri Dubois` alongside `Fromagerie Saint-Rémille`, `ORDER-44821`, and corporate membership renewal `R-904` (backed by `data/plans/2026-12-inbox-demo.plan.json`), and ship static `inbox-fixtures/` inside `@mj-biz-apps/more-cheese-server`.

Export `GetMoreCheeseInboxFixtureDir`, `PrepareWritableMoreCheeseInboxDir`, `GetMoreCheeseDemoInboxSeedConfig`, `MORE_CHEESE_COLLABORATION_SPACES`, `MORE_CHEESE_DEFAULT_INBOX_CATEGORIES`, `MORE_CHEESE_DEFAULT_INBOX_RULES`, `MORE_CHEESE_ENTITY_RESOLVER_TARGETS`, `ResolveNextMoreCheeseLoomInboxTick`, `GenerateMoreCheeseLoomInboxTickBundle`, and `AppendMoreCheeseLoomInboxTick` from `@mj-biz-apps/more-cheese-server`.

Add the idempotent `scripts/load-inbox.mjs` demo DB seeder (wired into `scripts/build-demo-db.sh`), wire the single-source `scripts/loom-append-inbox.mjs` continuous-append CLI into the Loom monthly-run pipeline (`scripts/monthly-run.mjs` and `scripts/plan-month-gemini.mjs`), and add canonical referential-integrity validation in `scripts/validate-inbox-demo.mjs` and `tests/unified-inbox-demo-dataset.test.mjs` wired into CI.
