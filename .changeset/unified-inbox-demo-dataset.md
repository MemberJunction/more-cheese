---
"@mj-biz-apps/more-cheese-entities": patch
"@mj-biz-apps/more-cheese-server": patch
"@mj-biz-apps/more-cheese-ng": patch
---

Add the International Cheese Federation (ICF) multi-month, multi-source Unified Inbox demo dataset (`data/inbox/`) covering Email, Calendar, Slack, and Teams for `demo.user@morecheese.org` and the shared `members@morecheese.org` Member Inbox, plus native `MJCollaboration` wiring for More Cheese's 5 canonical `bizapps-collaboration` Spaces (`Awards & Competition Committee`, `Food Safety Committee`, `Education Committee`, `France Chapter`, and `New England Chapter`).

Export `GetMoreCheeseInboxFixtureDir`, `GetMoreCheeseDemoInboxSeedConfig`, `MORE_CHEESE_COLLABORATION_SPACES`, `MORE_CHEESE_DEFAULT_INBOX_RULES`, `GenerateMoreCheeseLoomInboxTickBundle`, and `AppendMoreCheeseLoomInboxTick` from `@mj-biz-apps/more-cheese-server`, together with the idempotent `scripts/loom-append-inbox.mjs` continuous-append CLI and `scripts/validate-inbox-demo.mjs` validation gate.
