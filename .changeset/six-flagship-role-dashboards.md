---
"@mj-biz-apps/more-cheese-entities": minor
"@mj-biz-apps/more-cheese-server": minor
"@mj-biz-apps/more-cheese-ng": minor
---

Make the six role dashboards the presenter Home showcase. `V202612151800__v7.1.x_Retire_Classic_Dashboards.sql` deletes the four classic dashboards seeded by `V202609182029__v1.2.x__Metadata_Sync_Part5of5.sql` (Membership Analytics, Revenue and Finance, Events and Learning, Member Engagement) by ID, after their category links, dashboard permissions, user preferences, user state and dashboard resource permissions. Presenters' personal copies, the "More Cheese" category and the five `MoreCheese/analytics` components used by seeded conversations are preserved.

The next configuration seed pins Conversations and the six role dashboards, numbered 0 to 6 in persona order with JPEG thumbnails, and numbers the role category links 1 to 6. It also polishes the dashboards. The CEO revenue chart drops the empty "None Dues" bar. The VP Membership growth badge compares the in-progress year with the same window of the prior year. The CFO workbench opens on All Time with quarterly bars for long ranges. The Operations Cockpit's top cards are 96px taller. The Analyst's cohort year reads as `2013` instead of `2,013.00`, and Top Courses leads with the course name.
