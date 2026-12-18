---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Ship the v7.1.x consolidated metadata seed, `V202612180543__v7.1.x__Metadata_Sync.sql`, generated on MemberJunction v6.3.0-edge.6 from `next` at b5b55c5 (including #167, #168, #169 and the ICF Web Studio showcase, #173 and #174) in the release capture order: the user tree with the demo template user, query categories and the Canonical Person Map, `generated/`, `config/` and `metadata/`, on a database where `V202612151800` has already retired the four classic dashboards. Every host gets the six role dashboards (CEO included) under the demo template, the ICF Web Studio brand, brand kit, pages and split tests, the rebuilt Committees meetings, and the new Planning, Sales, Marketplace, Referrals, Contracts and Voting data. The seed replaces the legacy committee meeting attendees and agenda items translated into the v1.2.x seed with the ones in `generated/`. Orders and payments placed since the last release are not in it yet: Loom's orders don't fit how bizapps-orders books them (no `ConfirmedAt`, discounts without an approved concession, and `ReversedByOrderHeaderID`, which Orders does not have). `data/dependency-entity-ids.json` records the 16 Open App entity ids the seed references, each shipped by its own app.
