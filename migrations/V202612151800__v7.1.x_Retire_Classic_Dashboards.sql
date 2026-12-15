-- =============================================================================
-- MoreCheese: Retire the four classic Home dashboards (v7.1.x)
--
-- V202609182029__v1.2.x__Metadata_Sync_Part5of5.sql seeded four classic
-- dashboards for the demo template (demo.user@morecheese.org) in the
-- "More Cheese" dashboard category:
--   5A7C9E21-4D6B-4F83-B2E7-9C1D3F5A7B60  Membership Analytics
--   9F177261-C909-52F2-8ACF-475613ABFB49  Revenue and Finance
--   82858464-5FFD-5DF7-A79E-E6DADD0652CA  Events and Learning
--   74420F91-79C0-59FF-8E4B-C4A4AFDC4C83  Member Engagement
--
-- The six role dashboards replace them as the presenter Home showcase, so the
-- config seed no longer carries them. Removing rows from config does not remove
-- them from a host, so this migration retires the seeded originals by ID.
--
-- Scope:
--   * Only these four seeded IDs. Personal copies cloned to presenters have
--     their own IDs and are preserved, with their pins and Home selection.
--   * The "More Cheese" category (8D2F4A61-3B7C-4E9D-A5F1-2C6B8E0D4A93) stays:
--     the six role dashboard links live in it.
--   * The local MoreCheese/analytics components stay: seeded conversation
--     artifacts still open them.
--
-- Every foreign key to Dashboard is NOT NULL (category links, permissions,
-- user preferences and user state), so those children go first. Resource
-- permissions reference dashboards by record ID without a foreign key and are
-- removed too, so no share points at a missing dashboard.
-- =============================================================================

DECLARE @RetiredDashboards TABLE (ID UNIQUEIDENTIFIER PRIMARY KEY);
INSERT INTO @RetiredDashboards (ID) VALUES
    ('5A7C9E21-4D6B-4F83-B2E7-9C1D3F5A7B60'),
    ('9F177261-C909-52F2-8ACF-475613ABFB49'),
    ('82858464-5FFD-5DF7-A79E-E6DADD0652CA'),
    ('74420F91-79C0-59FF-8E4B-C4A4AFDC4C83');

IF OBJECT_ID('${mjSchema}.DashboardUserState', 'U') IS NOT NULL
    DELETE FROM [${mjSchema}].[DashboardUserState]
    WHERE [DashboardID] IN (SELECT [ID] FROM @RetiredDashboards);

IF OBJECT_ID('${mjSchema}.DashboardUserPreference', 'U') IS NOT NULL
    DELETE FROM [${mjSchema}].[DashboardUserPreference]
    WHERE [DashboardID] IN (SELECT [ID] FROM @RetiredDashboards);

IF OBJECT_ID('${mjSchema}.DashboardPermission', 'U') IS NOT NULL
    DELETE FROM [${mjSchema}].[DashboardPermission]
    WHERE [DashboardID] IN (SELECT [ID] FROM @RetiredDashboards);

IF OBJECT_ID('${mjSchema}.DashboardCategoryLink', 'U') IS NOT NULL
    DELETE FROM [${mjSchema}].[DashboardCategoryLink]
    WHERE [DashboardID] IN (SELECT [ID] FROM @RetiredDashboards);

IF OBJECT_ID('${mjSchema}.ResourcePermission', 'U') IS NOT NULL
    DELETE rp
    FROM [${mjSchema}].[ResourcePermission] rp
    INNER JOIN [${mjSchema}].[ResourceType] rt ON rt.[ID] = rp.[ResourceTypeID]
    WHERE rt.[Name] = 'Dashboards'
      AND TRY_CONVERT(UNIQUEIDENTIFIER, rp.[ResourceRecordID]) IN (SELECT [ID] FROM @RetiredDashboards);

DELETE FROM [${mjSchema}].[Dashboard]
WHERE [ID] IN (SELECT [ID] FROM @RetiredDashboards);
GO
