---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Ship the v7.0.x consolidated metadata seed, `V202612150600__v7.0.x__Metadata_Sync.sql`, generated from `next` at 9144659 (including #167 and #168) in #167's capture order: the user tree with the demo template user, the four classic dashboard layouts, query categories and the Canonical Person Map, `generated/`, `config/` and `metadata/`. Every host gets the ten presenter dashboards (CEO included) under the demo template, the rebuilt Committees meetings, and the new Planning, Sales, Marketplace, Referrals, Contracts and Voting data. The seed replaces the legacy committee meeting attendees and agenda items translated into the v1.2.x seed with the ones in `generated/`. Orders and payments placed since the last release are not in it yet (Loom writes `ReversedByOrderHeaderID`, which Orders does not have). `data/dependency-entity-ids.json` records the 16 Open App entity ids the seed references, each shipped by its own app.
