---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Adds the International Cheese Federation (ICF) Web Studio showcase under `config/` and `scripts/seed-web-studio-icf.mjs`. Includes the `International Cheese Federation` brand, `ICF Artisan Heritage Brand Kit` (WCAG 2.1 AA verified `#17304A` / `#C27D1A` / `#FAF6EE` palette, Georgia & Avenir Next typography, `NeverInvent` guardrails, and two custom SVG logos), `icf.worldcheese-demo.example` domain, seven ICF landing pages (`World Cheese Congress 2027`, `ICF Certified Cheese Master Program`, `2027 ICF Guild Membership Renewal`, `World Cheese Awards 2027`, `Global Artisan Producers Directory`, `Alpine Cave Aging Masterclass Series`, and `2027 Dairy Trade & Sustainability Summit`), two Thompson Sampling split tests with primary & guardrail goals, and an idempotent seed script for ~2,942 visitors, ~2,912 assignments, ~8,281 28-day engagement events, and Beta-Binomial snapshots. Requires MemberJunction core >=6.3 schema (`Brand`, `BrandKitVersion`, `PageDomain`, `Page`, `PageVersion`, `SplitTest`, `Visitor`, `EngagementEvent`).
