---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Ship **Workflows Dogfood Phase 2** for the International Cheese Federation (More Cheese) showcase: six first-class, Studio-inspectable MJ Flow workflows (`MC-1`–`MC-6`), one specialist retention sub-agent (`ICF: Member Retention Specialist`), seven Nunjucks-validated prompt templates, four ICF agent categories, two `WorkflowSpecSync`-reconciled scheduled jobs, and a packaged 100% ICF Safe Preview fixture bundle (`data/workflows/icf-preview-fixtures.json`).

### Highlights
- **6 Flagship ICF Flow Workflows (`metadata/agents/`):**
  - `MC-1` **ICF: Platinum Sponsor Renewal & Pavilion Lifecycle** (`Sales → AI Prompt → Decision → CEO Human Approval → Orders → Collaboration`)
  - `MC-2` **ICF: Monthly 2x OpEx Reserve Sweep & Board Pack** (`Accounting → FP&A Monte Carlo & Cash Variance → AI Commentary → Decision → CFO/CEO Human Approval or Reverse Stress Test → Board Pack Artifact`, scheduled monthly `0 0 6 1 * *` UTC)
  - `MC-3` **ICF: Artisan Member Accreditation & Onboarding** (`Forms → Common → AI Chapter/Committee Match → MoreCheese Member Profile → 72h Wait → Orders Payment-Gated Access → Welcome Kit / Follow-Up Task`)
  - `MC-4` **ICF: Sponsor SOW Legal Redline & e-Signature** (`Contracts → AI Redline Review → Decision → Legal Counsel Human Gate → MJ eSignature → Durable External Counter-Sign Wait → Signed PDF Download → Sales Contract/Order Relink`)
  - `MC-5` **ICF: Executive Inbox Triage & VIP Escalation** (`Unified Inbox → 3-Lane Decision → CEO VIP Reply Draft & Inbox Draft Save → CEO Human Sign-Off / Member Services Tagging / Trade Newsletter Archival`)
  - `MC-6` **ICF: At-Risk Member Renewal Rescue Loop** (`MoreCheese ML Renewal Risk → Common Party Signals → Bounded ForEach Prompt Loop → ICF: Member Retention Specialist Sub-Agent → VP Membership Human Approval → 7d Wait → Orders Spawn Renewals`, scheduled weekly `0 0 13 * * 1` UTC)
- **Server Exports & Packaged Preview Fixtures (`@mj-biz-apps/more-cheese-server`):** Exports `ICF_WORKFLOW_CATALOG`, `GetMoreCheeseWorkflowFixturePath`, `LoadMoreCheeseWorkflowFixtures`, and `FindMoreCheeseWorkflowFixture`, packaging `data/workflows/icf-preview-fixtures.json` into `workflow-fixtures/`.
- **Zero-Dependency CI Gate (`npm run workflows:validate` & `npm run test:workflows`):** Validates Flow DAG integrity, Decision condition field contracts, canvas geometry, edge label lengths, Nunjucks template compilation, scheduled job bindings, canonical ICF fixture cross-references, and strict ICF public-cleanliness hygiene.
- **Documentation & Showcase Gallery:** Added `docs/WORKFLOWS_SHOWCASE_GUIDE.md` and updated `README.md` and `docs/SHOWCASE_GUIDE.md` with live Workflows Studio screenshots of the shipped ICF workflows.
