---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Rebuild International Cheese Federation (ICF) Committees on `bizapps-committees` v6.3 C4 architecture and expand More Cheese's Loom-governed dataset across five additional BizApps (`voting`, `planning`, `sales` + `contracts`, `marketplace`, `referrals`) aligned with `MJ@next` (`>=6.3.0-edge.1 <7.0.0`) and sibling BizApps' `next` branches.

### Cross-App Dependency Floors
- Updated `mj-app.json` floors for C4 Committees: `mj-committees >=6.3.0-edge.1 <7.0.0`, `mj-bizapps-tasks >=6.3.0-edge.1 <7.0.0`, `mj-bizapps-collaboration >=6.3.0-edge.1 <7.0.0`.
- Added dependencies: `mj-bizapps-voting >=6.3.0-edge.1 <7.0.0`, `mj-bizapps-planning >=6.3.0-edge.1 <7.0.0`, `mj-bizapps-contracts >=6.3.0-edge.1 <7.0.0`, `mj-bizapps-sales >=6.32.0 <7.0.0`, `mj-bizapps-marketplace >=6.3.0-edge.1 <7.0.0`, `mj-bizapps-referrals >=6.3.0-edge.1 <7.0.0`.
- Updated `.github/workflows/build.yml` to forward `app-client-id` / `app-private-key` to `ci-install` for internal sibling repos (`bizapps-planning`, `bizapps-marketplace`), bumped Loom ref in `.github/workflows/changes.yml` to `bec84d65a9583863913dc4c5dd939b4355961357`, and updated `scripts/build-demo-db.sh` install ordering (`forms` before `community`, all 17 composed BizApps).

### Committees v6.3 C4 Rebuild
- Retired obsolete v1.3 `generated/committee-meetings/` (`3,769` PKs recorded in `data/pk-removals.json`; `95` historical motion ballots archived to `data/elections/committee-motion-ballots.json`).
- Rebuilt `generated/committees` (9 committees: 6 root preserving PKs + 3 nested subcommittees via `ParentID` as IsA `Collaboration: Spaces`), `generated/committee-terms` (38 child Space terms with chronological open/close bootstrap passes `committee-terms-2015`..`committee-terms-2023-close`), `generated/committee-memberships` (309), `generated/meetings-open` + `generated/meetings` (306 `MJ_BizApps_Tasks: Meetings` preserving all 294 historical Meeting UUIDs), `generated/meeting-agenda-items` (1,239), `generated/meeting-attendees` (1,991 non-organizer rows alongside auto-created organizer rows), `generated/meeting-links` (306), `generated/meeting-notes` (306), `generated/committee-meeting-governances` (306), `generated/committee-minute-artifacts` (75 `MJ: Artifacts` + 75 `MJ: Artifact Versions`), `generated/committee-minutes` (75), `generated/committee-space-items` (75 dual-band), and `generated/committee-motions` (101 linked to `MJ_BizApps_Voting: Elections`).
- Updated all 5 committee SQL queries in `config/queries/` (`t.ParentID`), updated `config/sonar-factors/` and `config/sonar-model-related-entities/` to `MJ_BizApps_Tasks: Meeting Attendees` and `MJ_BizApps_Voting: Participations`, repointed 179 `generated/task-links/` rows to `MJ_BizApps_Tasks: Meetings`, and updated `scripts/generate.mjs`, `scripts/build-spaces-plan.mjs`, `scripts/build-elections-plan.mjs`, `scripts/load-elections.mjs`, and `scripts/vault-facts.mjs`.

### Five New Loom-Governed BizApps Domains
- **Voting (`mj-bizapps-voting`)**: 20 elections (committee motion e-ballots, officer elections, ICF Board Annual Election, Protected Appellation Bylaw Referendum, World Cheese Championship Host-City & Best-in-Show ballots, Sustainability Charter), 24 contests, 64 options, 389 eligible voters, 27 election anchors.
- **Planning (`mj-bizapps-planning`)**: 10 periods, 2 strategic plans, 12 foundation items, 12 SWOT items, 8 org seats & assignments, 10 critical numbers with 30 targets & 60 scorecard entries, 10 IsA priority tasks & key results, 3 huddles with 16 participants, 12 sessions & 4 stucks.
- **Sales & Contracts (`mj-bizapps-sales`, `mj-bizapps-contracts`)**: 1 ICF sponsorship/pavilion pipeline + company link + 6 stages, 12 IsA accounts, 12 IsA contacts, 7 Statement of Work contracts + contract-order links, 18 deals with contact roles, 26 payment schedules, 18 stage events, and 4 forecast snapshots.
- **Marketplace (`mj-bizapps-marketplace`)**: 4 artisan cheesemaking listing types + pricing/contact modes, 12 categories, 10 organization-level trusted sellers, 24 verified listings, 12 open buyer-seller inquiries, 24 messages, and 19 watches.
- **Referrals (`mj-bizapps-referrals`)**: 6 practice areas, 8 jurisdictions, 3 tiers, 18 specialist profiles (with practice areas, jurisdictions, credentials & reciprocity snapshots), 12 referral requests & assignments, 8 outcomes, and 6 feedbacks.

### Verification
- Verified live on fresh SQL Server database (`MJ@07820f9a` + all 17 sibling BizApps `next` migrations + `more-cheese` schema migrations) via `mj sync push` with all 18 BizApps server packages loaded (`0` sync errors across all rebuilt & new `generated/` directories, `sonar-*`, and `queries/`, and all 5 updated committee queries returning live rows).
- All local gates passing: `check-metadata-closure.mjs` (230,540 FKs, 0 orphans), `validate:loom` (392/392 non-waived gates), `test:loom-mutations` (12/12), `test:gates`, `lint:peer-ranges`, `lint:migrations`, `lint:distribution`, `check:ownership`, `check:claude-md`, `build-spaces-plan.mjs --check`, `build-elections-plan.mjs --check`, `npm run generate`, and all 3 package builds (`Entities`, `Server`, `Angular`).
