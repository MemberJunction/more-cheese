---
"@mj-biz-apps/more-cheese-entities": patch
"@mj-biz-apps/more-cheese-server": patch
"@mj-biz-apps/more-cheese-ng": patch
---

People and Organizations records get a **Sonar Scores** tab: every live Sonar model's score for that member or member company, each with its "Why this score" breakdown. More Cheese adds it as two form-panel contributions (`PersonSonarScoresPanel`, `OrganizationSonarScoresPanel`) that wrap Sonar's entity-agnostic `<sonar-record-scores>`, so neither Common's forms nor Sonar learn about each other. Depends on bizapps-sonar >=7.1.0, the first release with `<sonar-record-scores>`; `mj-app.json` and the `@mj-biz-apps/sonar-ng` peer range now require it. No migration or metadata change.
