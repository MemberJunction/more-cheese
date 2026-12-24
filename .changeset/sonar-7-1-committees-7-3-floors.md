---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Require Sonar `>=7.1.0` and Committees `>=7.3.0` in `mj-app.json`, so `mj app install` pulls in the releases the v7.1.x seed depends on:

- **Sonar 7.1.0:** a score model's `RelationshipPath` can name the anchor foreign key, which the seeded person score models use.
- **Committees 7.3.0:** committee remote operations, role-based access and committees on spaces, which the rebuilt Committees seed data uses.
