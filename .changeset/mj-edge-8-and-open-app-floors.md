---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Require MemberJunction `>=6.3.0-edge.8` and the newest Open App releases in `mj-app.json`, so `mj app install` composes the versions the v7.1.x seed was built and checked against:

- **MemberJunction 6.3.0-edge.8:** the saved queries from #182 set `Query.ViewTypeID` and `DisplayState`, which edge.8 adds. The packages' `@memberjunction/*` peer ranges, the root devDependencies and the lockfile move to `^6.3.0-edge.8` with it.
- **Sonar 7.2.0 (7.1.0 carries #137):** a score model's `RelationshipPath` can name the anchor foreign key, which the seeded person score models use. The seed also ships three ML Prediction Units (Member Renewal Risk, Event No-Show Propensity, Course Completion Risk), each with its Evaluation Protocol, migrated from the retired v1 models.
- **Committees 7.3.0:** committee remote operations, role-based access and committees on spaces (#121), which the rebuilt Committees seed data uses. A committee's organization now comes from its space.
- **Collaboration 7.2.0:** the spaces Committees 7.3.0 builds on.
- **FP&A 7.4.1:** the MC-2 reserve sweep and board pack workflow calls FP&A's cash variance, Monte Carlo, reverse stress test and board pack actions.
- **The other Open Apps** move to their newest releases: Common 7.1.0, Tasks 7.1.0, Accounting 7.2.0, Orders 7.2.0, Forms 7.1.0, Issues 7.1.0, Secure Messaging 7.1.0, Voting 7.1.0, Planning 7.1.0, Sales 7.3.0 and Marketplace 7.1.0. Contracts, Community and Referrals stay at 7.0.0, their newest.
