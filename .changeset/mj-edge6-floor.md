---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

More Cheese now requires MemberJunction v6.3.0-edge.6 (`mjVersionRange` `>=6.3.0-edge.6 <7.0.0`, the `@memberjunction/*` peers at `^6.3.0-edge.6`, and the 6.3 line in `release-lines.json`). The v7.1.x seed's Web Studio records (`MJ: Pages`, `MJ: Brands`, `MJ: Split Tests` and their versions, variants and goals) need the tables MJ adds in `V202612142201__v6.3.x__Marketing_Core_Primitives_And_Pages`, first released in edge.6.

`config/` drops 14 explicit `null`s that a later folder sets on the same record (`CurrentPublishedVersionID` on the brand kit and six pages, `DefaultPageID` on the ICF page domain, and `OwnerEntityID` and `OwnerRecordID` on the three split tests). MJ edge.6's `mj sync push` refuses that pair as conflicting values, and leaving the field out of the first folder is equivalent: the column stays null until `brand-kits-publish`, `pages-publish`, `page-domains-default` and `split-tests-owner` set it.
