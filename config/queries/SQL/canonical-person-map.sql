-- Maps every Person record to its surviving CanonicalPersonID via active 'Duplicate Of'
-- relationships and flags whether the canonical person has any qualifying annual membership
-- purchase history in __mj_BizAppsOrders.
SELECT
    p.ID AS PersonID,
    COALESCE(dm.CanonicalPersonID, p.ID) AS CanonicalPersonID,
    CASE WHEN dm.DuplicatePersonID IS NOT NULL THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS IsDuplicateRecord,
    CASE WHEN mwh.CanonicalPersonID IS NOT NULL THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS HasMembershipHistory
FROM [__mj_BizAppsCommon].[vwPeople] p
LEFT JOIN (
    SELECT
        r.FromPersonID AS DuplicatePersonID,
        r.ToPersonID AS CanonicalPersonID
    FROM [__mj_BizAppsCommon].[vwRelationships] r
    WHERE r.RelationshipType = 'Duplicate Of'
      AND r.Status = 'Active'
      AND r.FromPersonID IS NOT NULL
      AND r.ToPersonID IS NOT NULL
) dm
    ON dm.DuplicatePersonID = p.ID
LEFT JOIN (
    SELECT DISTINCT
        COALESCE(dm2.CanonicalPersonID, oh.BillToPersonID) AS CanonicalPersonID
    FROM [__mj_BizAppsOrders].[vwOrderHeaders] oh
    INNER JOIN [__mj_BizAppsOrders].[vwOrderLines] ol
        ON ol.OrderHeaderID = oh.ID
       AND ol.ReversesOrderLineID IS NULL
    INNER JOIN [__mj_BizAppsOrders].[vwProducts] pr
        ON pr.ID = ol.ProductID
       AND pr.Name LIKE '% Membership (annual)'
    LEFT JOIN (
        SELECT
            r2.FromPersonID AS DuplicatePersonID,
            r2.ToPersonID AS CanonicalPersonID
        FROM [__mj_BizAppsCommon].[vwRelationships] r2
        WHERE r2.RelationshipType = 'Duplicate Of'
          AND r2.Status = 'Active'
          AND r2.FromPersonID IS NOT NULL
          AND r2.ToPersonID IS NOT NULL
    ) dm2
        ON dm2.DuplicatePersonID = oh.BillToPersonID
    WHERE oh.Status = 'Confirmed'
      AND oh.ReversesOrderHeaderID IS NULL
      AND oh.BillToPersonID IS NOT NULL
      AND NOT EXISTS (
          SELECT 1
          FROM [__mj_BizAppsOrders].[vwOrderHeaders] rev
          WHERE rev.ReversesOrderHeaderID = oh.ID
            AND rev.Status = 'Confirmed'
      )
) mwh
    ON mwh.CanonicalPersonID = COALESCE(dm.CanonicalPersonID, p.ID)
