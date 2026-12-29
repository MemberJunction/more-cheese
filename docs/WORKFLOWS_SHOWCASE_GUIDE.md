# International Cheese Federation (ICF) Flagship MJ Workflows & Library Diagrams Guide (`MC-1`–`MC-6` + 3 Diagrams)

> **Flagship ICF Workflows & Diagrams** ships six production-structured, Studio-inspectable **MemberJunction Flow Workflows** (`Type = 'Flow'`) in `metadata/agents/` upgraded with vertical top-to-bottom (`TB`) shaded phase overlays (`TypeConfiguration.diagram`), backed by seven Nunjucks-validated prompt templates, one specialist Loop sub-agent, two `WorkflowSpecSync`-reconciled schedules, 100% synthetic ICF Safe Preview fixtures (`data/workflows/icf-preview-fixtures.json`), and **three native SchemaVersion 2 interactive `MJ Diagrams` artifacts** in `metadata/artifacts/.diagrams.json` linked directly into the ICF Library collections.

---

## 1. Architecture: Compiled BizApps Invariants + Visual MJ Flow Orchestration

Every ICF workflow follows MemberJunction's strict architectural boundary established in `MJ_CORE_WORKFLOWS_CATALOG_GUIDE.md`:

- **Compiled TypeScript owns hard invariants:** double-entry GL posting and balance conservation (`bizapps-accounting`), order pricing & payment-gated access math (`bizapps-orders`), Monte Carlo & Reverse Stress Test quant engines (`bizapps-fpna`), e-Signature provider transport (`@memberjunction/esignature`), and Unified Inbox RLS/OAuth custody stay strictly compiled.
- **MJ Flow Workflows own business orchestration & policy:** approval thresholds (`$50K+` Platinum sponsor CEO sign-off, `2x Monthly OpEx` reserve sweep gate, SOW liability/IP deviation routing), multi-step timing (`72h` dues settlement wait, `7d` member outreach wait, durable `External` e-Signature callback), AI drafting & classification, `ForEach` bounded loops, and cross-app handoffs live as editable visual graphs in **Workflows Studio**.
- **Zero-risk Safe Preview (`$0.00`, `0` external sends):** Every workflow ships pinned synthetic ICF fixtures in [`data/workflows/icf-preview-fixtures.json`](../data/workflows/icf-preview-fixtures.json) (also packaged in `@mj-biz-apps/more-cheese-server`), grounded exclusively in canonical ICF records from `generated/` and `data/inbox/`.

```mermaid
flowchart LR
    Inbox["Unified Inbox<br/>(Email · Slack · Teams · Spaces)"] --> MC5["MC-5: Executive Inbox<br/>Triage & VIP Escalation"]
    MC5 --> Sales["bizapps-sales<br/>($512K Sponsor Pipeline)"]
    Sales --> MC1["MC-1: Platinum Sponsor<br/>Renewal & Pavilion"]
    MC1 --> Contracts["bizapps-contracts<br/>(7 Active SOWs)"]
    Contracts --> MC4["MC-4: Sponsor SOW<br/>Redline & e-Signature"]
    MC4 --> Orders["bizapps-orders<br/>($3.19M Orders & Dues)"]
    Orders --> Accounting["bizapps-accounting<br/>(GL Batches)"]
    Accounting --> MC2["MC-2: Monthly 2x OpEx<br/>Sweep & Board Pack"]
    MC2 --> FPNA["bizapps-fpna<br/>(Monte Carlo & Board Deck)"]
    Forms["bizapps-forms<br/>(Membership Application)"] --> MC3["MC-3: Artisan Member<br/>Accreditation & Onboarding"]
    MC3 --> Common["bizapps-common +<br/>MoreCheese Profiles"]
    Common --> MC6["MC-6: At-Risk Member<br/>Renewal Rescue Loop"]
    MC6 --> Orders
```

---

## 2. Flagship ICF Workflows Catalog (`MC-1`–`MC-6`)

All six workflows are organized under the **`International Cheese Federation`** category tree in Workflows Studio (`ICF Sponsorship and Revenue`, `ICF Treasury and Governance`, and `ICF Membership and Operations`). Every workflow carries a `TypeConfiguration.diagram` vertical (`TB`) visual overlay pinned to the **ICF Artisan Heritage Brand Kit**, with **18 shaded phase zone boxes** (3 per workflow using semantic MJ `AccentToken` tints), **decision diamonds** on every branching step, **crisp 2–4 word connector pills**, and **12 non-overlapping sticky/callout governance annotations** (2 per workflow).

| Code | Workflow Name | Category | Trigger / Schedule | Steps | Visual Overlay | Primitives Exercised | Grounded ICF Demo Fixture |
|---|---|---|---|:---:|---|---|---|
| **MC-1** | `ICF: Platinum Sponsor Renewal & Pavilion Lifecycle` | ICF Sponsorship and Revenue | On Demand | 7 | `TB` · 3 Shaded Phases · 2 Notes | `Action`, `Prompt`, `Decision`, `Human (BizAppsTasks)`, `Join (Any)` | *Alpine Vat & Curd Systems* (`ICF-SPN-2026-001`, `$85K`) & *Fromagerie Saint-Clair* (`Henri Dubois`, `$48K`) |
| **MC-2** | `ICF: Monthly 2x OpEx Reserve Sweep & Board Pack` | ICF Treasury and Governance | Scheduled (`0 0 6 1 * *` UTC) | 8 | `TB` · 3 Shaded Phases · 2 Notes | `Cron`, `Action`, `Prompt`, `Decision`, `Human (BizAppsTasks)`, `Join (Any)` | *ICF Nonprofit 2× OpEx Monthly Reserves Policy*, Monte Carlo (`1,000` paths), Board Pack artifact |
| **MC-3** | `ICF: Artisan Member Accreditation & Onboarding` | ICF Membership and Operations | On Demand / Forms | 8 | `TB` · 3 Shaded Phases · 2 Notes | `Action`, `Prompt`, `Wait (72h)`, Conditional Branch | *Membership Application* (`BFB4B471-...`), *Speltmoor Farmstead*, *Raw-Milk Affineur Subcommittee* |
| **MC-4** | `ICF: Sponsor SOW Legal Redline & e-Signature` | ICF Sponsorship and Revenue | On Demand | 9 | `TB` · 3 Shaded Phases · 2 Notes | `Action`, `Prompt`, `Decision`, `Human`, `eSignature`, `External Wait`, `Join (Any)` | *GlacierChain Cold-Freight Logistics* (`CTR-ICF-SPN-2026-003`, `$72K`) |
| **MC-5** | `ICF: Executive Inbox Triage & VIP Escalation` | ICF Membership and Operations | On Demand / Inbox | 7 | `TB` · 3 Shaded Phases · 2 Notes | `Action`, 3-Way `Decision`, `Prompt`, `Human (BizAppsTasks)` | *Fromagerie Saint-Clair* (`thread-saint-clair-pavilion`, `henri.dubois.000107@lakemail.example`) |
| **MC-6** | `ICF: At-Risk Member Renewal Rescue Loop` | ICF Membership and Operations | Scheduled (`0 0 13 * * 1` UTC) | 7 | `TB` · 3 Shaded Phases · 2 Notes | `Cron`, `Action`, `ForEach (Prompt)`, `Sub-Agent`, `Human`, `Wait (7d)` | *MoreCheese ML Renewal Risk* (`< 0.65`), *Mistlebrook Dairy* (`ICF-000103`), *Larkhollow Creamery* (`ICF-000104`) |

---

## 3. Step-by-Step Workflow Blueprints

### MC-1 — `ICF: Platinum Sponsor Renewal & Pavilion Lifecycle`
- **Metadata:** [`metadata/agents/.mc1-platinum-sponsor-lifecycle-workflow.json`](../metadata/agents/.mc1-platinum-sponsor-lifecycle-workflow.json)
- **Flow:** `Load Sponsor Deal Context` (`Get Records`) → `Draft Sponsor ROI and Pavilion Brief` (`Prompt`) → `Classify Sponsorship Tier` (`Decision`)
  - **Platinum ($50K+) · CEO:** `CEO Pavilion Approval` (`Human` via `BizAppsTasks`, assigned to Marguerite Ashdown, `48h` SLA)
  - **Standard tier renewal:** `Log Standard Renewal Activity` (`Common.LogActivity`)
  - Converges (`joinMode: Any`) → `Generate Sponsor Invoice` (`Generate Invoice`) → `Publish WCC Pavilion Brief` (`Collaboration: Publish Shared Space Update`)
- **Live Agent Manager Demo Prompt:** *"Add a Marketing Review step for Ingrid Halloway whenever a sponsorship includes Keynote branding."*

### MC-2 — `ICF: Monthly 2x OpEx Reserve Sweep & Board Pack`
- **Metadata:** [`metadata/agents/.mc2-reserves-sweep-board-pack-workflow.json`](../metadata/agents/.mc2-reserves-sweep-board-pack-workflow.json)
- **Schedule:** Monthly 1st at `06:00 UTC` (`0 0 6 1 * *`, `RunImmediatelyIfNeverRun: false`)
- **Flow:** `Build GL Journal Batches` (`Build Journal Entry Batches`) → `Run Cash Monte Carlo` (`Run Cash Monte Carlo`) → `Explain Cash Variance` (`Explain Cash Variance`) → `Draft 2x OpEx Board Commentary` (`Prompt`) → `Evaluate Reserve Policy Gate` (`Decision`)
  - **Above 2x OpEx floor:** `CFO and CEO Reserve Approval` (`Human`, `72h` SLA)
  - **Liquidity floor risk:** `Run Reverse Stress Test` (`Run Reverse Stress Test`)
  - Converges (`joinMode: Any`) → `Generate Board Pack Artifact` (`Generate Board Pack Artifact`)

### MC-3 — `ICF: Artisan Member Accreditation & Onboarding`
- **Metadata:** [`metadata/agents/.mc3-member-accreditation-onboarding-workflow.json`](../metadata/agents/.mc3-member-accreditation-onboarding-workflow.json)
- **Invocation Payload Contract:** Callers supply `formResponseId` and an applicant-scoped `duesOrderFilter` (SQL predicate targeting the applicant's paid dues order in `MJ_BizApps_Orders: Order Headers`). If `duesOrderFilter` is omitted, the dues branch fails closed to `Create Dues Follow-Up Task` so unpaid applicants never receive the Welcome Kit.
- **Flow:** `Upsert Applicant Person` (`Forms: Upsert Respondent Person`, outputs `applicantPersonId`) → `Analyze Application Responses` (`Forms: Analyze Written Responses`) → `Match Chapter and Committee` (`Prompt`, outputs complete `memberProfileFields` including `PersonID`, `MemberNumber`, `JoinDate`, `Latitude`, `Longitude`, `Segment`, `Region`, `City`, `State`, `Country`) → `Create Member Profile` (`Create Record`) → `Wait for Dues Settlement` (`Wait`, `72h`) → `Verify Dues Payment Status` (applicant-scoped `Get Records` on `MJ_BizApps_Orders: Order Headers` using `payload.duesOrderFilter`)
  - **Dues paid (`payload.duesOrderFilter && payload.paidOrderCount > 0`):** `Send ICF Welcome Kit` (`Forms: Send Confirmation Email`)
  - **Payment due:** `Create Dues Follow-Up Task` (`Forms: Create Followup Task`)

### MC-4 — `ICF: Sponsor SOW Legal Redline & e-Signature`
- **Metadata:** [`metadata/agents/.mc4-sponsor-sow-redline-esign-workflow.json`](../metadata/agents/.mc4-sponsor-sow-redline-esign-workflow.json)
- **Invocation Payload Contract:** Callers supply `contractId`, `contractPrimaryKey`, `contractEntityId`, `envelopeTitle`, `signatureAccountId`, `documents` (base64 PDF), `recipients`, `signerMessage`, and optional `redlineNotes` (see `MC-4.previewInput` in [`data/workflows/icf-preview-fixtures.json`](../data/workflows/icf-preview-fixtures.json)).
- **Flow:** `Load Sponsor SOW Contract` (`Get Record`) → `AI Redline and Clause Review` (`Prompt`) → `Evaluate Legal Deviation Risk` (`Decision`)
  - **Legal redline:** `Legal Counsel Redline Gate` (`Human`, `48h` SLA)
  - **Standard SOW:** `Log Clean SOW Clearance` (`Common.LogActivity`)
  - Converges (`joinMode: Any`) → `Dispatch e-Signature Envelope` (`Send Document for Signature`) → `Await Sponsor Counter-Sign` (`External` signal wait, `168h` SLA) → `Download Executed SOW PDF` (`Download Signed Document`) → `Relink Contract and Order` (`Relink Won Deal Orders To Contracts`)

### MC-5 — `ICF: Executive Inbox Triage & VIP Escalation`
- **Metadata:** [`metadata/agents/.mc5-executive-inbox-vip-triage-workflow.json`](../metadata/agents/.mc5-executive-inbox-vip-triage-workflow.json)
- **Flow:** `Load Inbound Inbox Thread` (`Get Inbox Thread`) → `Classify Sender and Urgency` (`Decision`, 3 lanes)
  - **VIP / Sponsor / Board:** `Draft Executive VIP Reply` (`Prompt`) → `Create Inbox Reply Draft` (`Draft Inbox Reply`) → `CEO VIP Sign-Off` (`Human`, `24h` SLA)
  - **Member Services:** `Tag for Member Services` (`Categorize & Tag Inbox Thread`)
  - **Trade newsletter:** `Archive Trade Newsletter` (`Snooze or Archive Inbox Thread`)

### MC-6 — `ICF: At-Risk Member Renewal Rescue Loop`
- **Metadata:** [`metadata/agents/.mc6-at-risk-member-renewal-rescue-workflow.json`](../metadata/agents/.mc6-at-risk-member-renewal-rescue-workflow.json) + [`metadata/agents/.00-icf-member-retention-specialist-agent.json`](../metadata/agents/.00-icf-member-retention-specialist-agent.json)
- **Schedule:** Weekly Mondays at `13:00 UTC` (`0 0 13 * * 1`, after nightly `03:00` ML scoring and `05:00` Sonar recomputes; `RunImmediatelyIfNeverRun: false`)
- **Flow:** `Query At-Risk Creameries` (`Get Records` on `MoreCheese: Member Profiles` where `RenewalProbability < 0.65`, capped at `10`) → `Load Party Engagement Signals` (`Common.GetPartySignals`) → `Draft Per-Member Rescue Plan` (`ForEach` bounded `maxIterations: 10` executing `Execute AI Prompt` for `ICF Workflow: At-Risk Member Renewal Outreach`, appending every iteration via `ActionOutputMapping: {"Response": "rescuePlans[]"}`) → `Synthesize Retention Cohort Strategy` (`Sub-Agent`: `ICF: Member Retention Specialist`, emitting `retentionBrief` via `LoopAgentResponse`) → `VP Membership Rescue Approval` (`Human`, Desmond Oyelaran, `48h` SLA) → `Wait 7 Days for Member Response` (`Wait`, `604800s`) → `Spawn Pending Renewal Orders` (`Spawn Renewals` in safe dry-run `Preview=true` mode scoped to `payload.approvedSubscriptionId`)

---

## 4. Native ICF Library Diagram Artifacts (`metadata/artifacts/.diagrams.json`)

Alongside the six executable Flow workflows, More Cheese seeds **three standalone, interactive `MJ Diagrams` artifacts** (`TypeID = '@lookup:MJ: Artifact Types.Name=Diagram'`, MIME `application/vnd.mj.diagram+json`, `SchemaVersion: 2`) under [`metadata/artifacts/.diagrams.json`](../metadata/artifacts/.diagrams.json) with externalized JSON documents in `metadata/artifacts/diagrams/`. Each diagram pins the **ICF Artisan Heritage Brand Kit**, uses semantic MJ design tokens exclusively (`var(--mj-...)`), separates elements into main and annotation layers, and is linked directly into the existing ICF Library collections ([`metadata/collections/.icf-library-collections.json`](../metadata/collections/.icf-library-collections.json)):

> [!IMPORTANT]
> **Host Prerequisite — MemberJunction Diagrams Release (`MJ: Artifact Types.Name = 'Diagram'`):**
> `metadata/artifacts/.diagrams.json` resolves `"TypeID": "@lookup:MJ: Artifact Types.Name=Diagram"`. That `Diagram` artifact type ships in the companion **`MemberJunction/MJ` Diagrams release** (`feat/mj-diagrams-pillar-and-workflows`, adding the `Diagram` record to `MJ/metadata/artifact-types/.artifact-types.json` with `DriverClass: "DiagramArtifactViewerPlugin"` and `ContentType: "application/vnd.mj.diagram+json"`). Because `mj-app.json` currently declares `mjVersionRange: ">=6.3.0-edge.4 <7.0.0"`, pushing `metadata/` (including via `scripts/build-demo-db.sh`'s `data` stage) against an older MJ host that does not yet have the `Diagram` artifact type will fail with `MetadataSync` error `Lookup failed: No record found`. **Hold merge/release of this More Cheese change until the companion MJ Diagrams release ships** (and `mj-app.json`'s `mjVersionRange` floor is updated accordingly), or ensure the MJ Diagrams `metadata/artifact-types/` seed has been pushed to your target database before running `mj sync push --dir ./metadata`.

| Library Diagram Title | Source JSON (`metadata/artifacts/diagrams/`) | Collection & Preset | Structural Highlights |
|---|---|---|---|
| **ICF World Cheese Cup 2026 — End-to-End Operations & Judging Flow** | [`icf-world-cheese-cup-2026-operations-judging-flow.json`](../metadata/artifacts/diagrams/icf-world-cheese-cup-2026-operations-judging-flow.json) | `ICF Executive Presentations` · `workflow` (`vertical`) | 4 shaded vertical phase boxes, Cold-Chain & Judge Spread decision diamonds, 100-point 5-dimension rubric (`Flavor 45 · Body 25 · Rind 15 · Typicity 10 · Harmony 5`), medal thresholds (`Super Gold >= 94 · Gold >= 90`), 10 nodes, 10 crisp 2–4 word orthogonal edges, governance sticky note, and 3 live KPI/artifact callout cards (`423` all-years / `94` 2026 `Competition Entries` across 6 styles, Flight Scoring workbook, `ICF-RES-2026-05` lexicon) |
| **ICF Enterprise Architecture & Creamery Data Model** | [`icf-enterprise-architecture-creamery-data-model.json`](../metadata/artifacts/diagrams/icf-enterprise-architecture-creamery-data-model.json) | `ICF Analytics & Data Models` · `dataflow` (`er`) | 6 shaded SQL/domain zones (`__mj_BizAppsCommon`, `morecheese_members`, `morecheese_events`, `morecheese_learning`, `Orders & Accounting`, `Committees, Voting & Sonar`), 13 entity cards with schema-verified ER columns & FKs, 12 cardinality-marked orthogonal connectors, and a live `Member Engagement Score Summary` query callout card |
| **ICF Member & Apprentice Creamery Certification Journey** | [`icf-member-apprentice-creamery-certification-journey.json`](../metadata/artifacts/diagrams/icf-member-apprentice-creamery-certification-journey.json) | `ICF Research Reports` · `lifecycle` (`state`) | 4 horizontal governance swimlanes (Apprentice Creamery, ICF Dairy Academy, Food Safety & Standards Committee, Annual Renewal Oversight), 11 milestone/gate nodes (`123` credential records / `53` awarded), 12 transitions, human-quorum governance callout, `Course Enrollment Summary` KPI card, and `ICF-RES-2026-06` research link |

---

## 5. Live Workflows Studio Showcase

> All screenshots below are captured from a live International Cheese Federation (ICF) MemberJunction Explorer instance signed in as **Marguerite Ashdown** (`m.ashdown@morecheese.example`).

| ICF Workflows Catalog (`International Cheese Federation` Folder) | MC-1 Platinum Sponsor Renewal — Orthogonal Canvas |
|---|---|
| ![ICF Workflows Catalog](images/guide/37-workflows-icf-catalog.png) | ![MC-1 Platinum Sponsor Renewal Canvas](images/guide/31-workflow-studio-orthogonal-canvas.png) |

| MC-2 Monthly 2x OpEx Reserve Sweep & Board Pack | MC-5 Executive Inbox Triage — Safe Preview `Test Run` |
|---|---|
| ![MC-2 Monthly 2x OpEx Reserve Sweep Canvas](images/guide/38-workflow-mc2-reserves-board-pack.png) | ![MC-5 Executive Inbox Triage Safe Preview](images/guide/32-workflow-safe-preview-and-chat-artifact.png) |

---

## 6. Validation, Testing & Safe Preview Fixtures

Run all workflow metadata, vertical overlay, SchemaVersion 2 Library Diagram, Nunjucks template, and fixture checks locally without a database:

```sh
# Validate all 6 Flow DAGs & TB overlays, 3 Library Diagrams, 7 Nunjucks templates, 2 schedules, and canonical ICF refs
npm run workflows:validate

# Run the gate's own negative/positive unit tests
node --test scripts/validate-workflows.spec.mjs

# After building packages/Server, verify server exports and packaged fixtures
npm run test:workflows
```

When building a full More Cheese database via `scripts/build-demo-db.sh` against a MemberJunction host that includes the **MJ Diagrams release** (`MJ: Artifact Types.Name = 'Diagram'` seeded by `MJ/metadata/artifact-types/.artifact-types.json`), the `data` step pushes `metadata/` in `directoryOrder` (`agent-categories` → `prompt-categories` → `prompts` → `agents` → `scheduled-jobs` → `ml-training-pipelines` → `record-processes` → `artifacts` → `collections` → ...), making all six flagship ICF workflows and all three interactive Library Diagrams inspectable in **Workflows Studio** and **Library**. On older MJ `6.3.0-edge.4` hosts without the `Diagram` artifact type, `metadata/artifacts/.diagrams.json` will fail `@lookup:MJ: Artifact Types.Name=Diagram` until the MJ Diagrams host release is applied.
