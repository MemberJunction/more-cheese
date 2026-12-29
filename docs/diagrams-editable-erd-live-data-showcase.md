# International Cheese Federation (ICF) — Media, Diagrams, Workflows, Editable ERDs & Live Data-Bound Diagrams Showcase

> **Out-of-the-box Library Diagrams** (`ICF Architecture & Live Diagrams` collection in `metadata/artifacts/.diagrams.json`) demonstrating how MemberJunction's five newest visual & media platform pillars work together across the **International Cheese Federation (ICF)**:
> 1. **MJ Media Studio** (`Image Production`, `Video Production`, `Audio Production` — see [ICF Media Studio Showcase](media-studio-icf-showcase.md))
> 2. **MJ Diagrams (`@memberjunction/diagram-core` v2)** — unified framework-agnostic `L0`/`L1` engine powering Angular (`@memberjunction/ng-diagram-studio`) & React 19 (`@memberjunction/diagram-react`)
> 3. **Workflow-IS-A-Diagram (`MC-1`–`MC-6`)** — six ICF Flow workflows powered by the same `@memberjunction/diagram-core` orthogonal routing, auto-layout, and undo/redo engine (see [Workflows Showcase Guide](WORKFLOWS_SHOWCASE_GUIDE.md))
> 4. **Editable Custom ERDs (Feature A)** — decoupled Library Diagrams captured from Entity Admin / Database Designer / Entity Form ERD with `+ Add from Schema / Entities`, crow's-foot FK auto-wiring, zero-movement incremental placement, and non-blocking Schema Drift banners
> 5. **Live Data-Bound Diagrams (Feature B)** — two-layer live `RunView` / `LiveEntityRecord` diagrams respecting per-viewer RLS + FLS (`FLS Guard Active`) while preserving 100% of authored pins, shaded committee zones, custom badges, sticky notes, and dotted-line informal relationships

---

## Included ICF Library Diagrams (`metadata/artifacts/.diagrams.json`)

| Artifact | Type | Collection | Key Capabilities Demonstrated |
|---|---|---|---|
| **ICF Core Domain Editable ERD** (`C10F0005-1CF0-4D1A-A001-000000000001`) | `Diagram` (`Preset: 'erd'`) | `ICF Architecture & Live Diagrams` | Spans `morecheese_events`, `morecheese_learning`, and `morecheese_members` schemas in shaded zones, crow's-foot FK relationships, governance sticky notes, `+ Add from Schema / Entities`, zero-movement incremental placement, and non-blocking Schema Drift detection + undoable refresh |
| **ICF Leadership & Standards Committee (Live Org Chart)** (`C10F0005-1CF0-4D1A-A002-000000000002`) | `Diagram` (`Live Data-Bound`) | `ICF Architecture & Live Diagrams` | Live `DynamicDataGroup` bound to `MJ_BizApps_Common: People` (`SelfForeignKey: SupervisorPersonID`) + cross-entity `LiveEntityRecord` card for Platinum Sponsor **Fromagerie Saint-Clair**, durable Layer 2 `Raw-Milk Affinage Standards Committee` shaded zone, pinned leadership cards, custom badges (`Standards Chair`, `Madison 2026 Jury`), dotted-line `Jury Rubric Advisor` & dashed `Platinum Pavilion Sponsor` links, and server-side viewer RLS + FLS (`FLS Guard Active`) |

---

## Live `MJExplorer` & React 19 `@2x` Verification Gallery (Light & Dark Mode)

### 1. Editable Custom ERD — `ICF Core Domain Editable ERD` (Library Diagram Studio)

| Light Mode (`MJExplorer`) | Dark Mode (`MJExplorer`) |
| :---: | :---: |
| ![ICF Core Domain Editable ERD in MJExplorer Light Mode showing shaded schema zones, crow-foot FKs, live schema drift banner, and Add from Schema / Entities sidebar](./images/diagrams/01-editable-erd-studio-light.png) | ![ICF Core Domain Editable ERD in MJExplorer Dark Mode with semantic design tokens](./images/diagrams/01-editable-erd-studio-dark.png) |

### 2. One-Click `Save as Editable Diagram` from Entity Admin ERD

| Entity Admin ERD Filtered to `MoreCheese` Entities | Confirmation Modal (**Primary Button Leftmost**) |
| :---: | :---: |
| ![Entity Admin ERD showing 12 MoreCheese entities and Save as Editable Diagram header button](./images/diagrams/02-admin-erd-save-flow-light.png) | ![Save as Editable Diagram modal with leftmost Create Editable Diagram button](./images/diagrams/02b-admin-erd-save-modal-light.png) |

### 3. Live Data-Bound ICF Org Chart & Standards Committee (`FLS Guard Active`)

| Light Mode (`MJExplorer` Live GraphQL + SQL Server FLS) | Dark Mode (`MJExplorer` Live GraphQL + SQL Server FLS) |
| :---: | :---: |
| ![Live Data-Bound ICF Org Chart in Light Mode showing live People.SupervisorPersonID hierarchy, cross-entity sponsor card, Standards Committee zone, dotted Jury Rubric Advisor link, and Phone Restricted FLS masking](./images/diagrams/03-live-org-chart-fls-light.png) | ![Live Data-Bound ICF Org Chart in Dark Mode with FLS Guard Active](./images/diagrams/03-live-org-chart-fls-dark.png) |

### 4. React 19 (`@memberjunction/diagram-react`) Cross-Framework Parity

| React 19 `<MJDiagramStudio />` — Light Mode | React 19 `<MJDiagramStudio />` — Dark Mode |
| :---: | :---: |
| ![React 19 MJDiagramStudio rendering the exact same ICF Core Domain Editable ERD in Light Mode](./images/diagrams/04-react19-parity-light.png) | ![React 19 MJDiagramStudio rendering the exact same ICF Core Domain Editable ERD in Dark Mode](./images/diagrams/04-react19-parity-dark.png) |

---

## How All Five ICF Visual & Media Pillars Fit Together

| Pillar | ICF Showcase Guide | Seeded Metadata |
|---|---|---|
| **MJ Media Studio (Image, Video, Audio)** | [ICF Media Studio Showcase](media-studio-icf-showcase.md) | `metadata/artifacts/.media-productions.json` · `ICF Media Productions` collection |
| **Workflow-IS-A-Diagram (`MC-1`–`MC-6`)** | [ICF Flagship MJ Workflows Guide](WORKFLOWS_SHOWCASE_GUIDE.md) | `metadata/agents/` (`Type = 'Flow'`) powered by `@memberjunction/diagram-core` |
| **Editable Custom ERDs & Live Data-Bound Diagrams** | **This guide** | `metadata/artifacts/.diagrams.json` · `ICF Architecture & Live Diagrams` collection |
| **Docs, Slides, Sheets & Full 18-App Federation** | [Complete Showcase & Architecture Guide](SHOWCASE_GUIDE.md) | `metadata/artifacts/.research-reports.json`, `.presentations.json`, `.workbooks.json` |
