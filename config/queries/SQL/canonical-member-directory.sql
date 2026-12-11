-- Deduplicated member directory composing Canonical Person Map.
-- Consolidates annual membership purchases in __mj_BizAppsOrders and active 'Employee'
-- Relationships across both canonical and duplicate PersonIDs, excluding contacts with no
-- membership purchase history.
WITH PersonMap AS (
    SELECT
        cpm.PersonID,
        cpm.CanonicalPersonID,
        cpm.IsDuplicateRecord,
        cpm.HasMembershipHistory
    FROM {{query:"Golden-Queries/Membership/Canonical Person Map"}} cpm
),
ConsolidatedPurchases AS (
    SELECT
        pm.CanonicalPersonID,
        oh.ID AS OrderHeaderID,
        oh.OrderNumber,
        LEFT(pr.Name, LEN(pr.Name) - LEN(' Membership (annual)')) AS MembershipTier,
        ol.LineTotalGross AS DuesAmount,
        oh.OrderDate AS PurchaseDate,
        DATEADD(month, 12, oh.OrderDate) AS ExpiresOn,
        CASE
            WHEN oh.OrderDate >= DATEADD(month, -12, CAST(GETDATE() AS date)) THEN 'Current'
            ELSE 'Lapsed'
        END AS MembershipStatus,
        ROW_NUMBER() OVER (
            PARTITION BY pm.CanonicalPersonID
            ORDER BY oh.OrderDate DESC, oh.ID DESC
        ) AS PurchaseRank,
        COUNT(*) OVER (
            PARTITION BY pm.CanonicalPersonID
        ) AS TotalPurchases,
        MIN(oh.OrderDate) OVER (
            PARTITION BY pm.CanonicalPersonID
        ) AS FirstPurchaseDate
    FROM [__mj_BizAppsOrders].[vwOrderHeaders] oh
    INNER JOIN [__mj_BizAppsOrders].[vwOrderLines] ol
        ON ol.OrderHeaderID = oh.ID
       AND ol.ReversesOrderLineID IS NULL
    INNER JOIN [__mj_BizAppsOrders].[vwProducts] pr
        ON pr.ID = ol.ProductID
       AND pr.Name LIKE '% Membership (annual)'
    INNER JOIN PersonMap pm
        ON pm.PersonID = oh.BillToPersonID
    WHERE oh.Status = 'Confirmed'
      AND oh.ReversesOrderHeaderID IS NULL
      AND NOT EXISTS (
          SELECT 1
          FROM [__mj_BizAppsOrders].[vwOrderHeaders] rev
          WHERE rev.ReversesOrderHeaderID = oh.ID
            AND rev.Status = 'Confirmed'
      )
),
ActiveEmployer AS (
    SELECT
        pm.CanonicalPersonID,
        r.ToOrganizationID AS CurrentOrganizationID,
        r.StartDate AS EmploymentStartDate,
        ROW_NUMBER() OVER (
            PARTITION BY pm.CanonicalPersonID
            ORDER BY CASE WHEN pm.IsDuplicateRecord = 0 THEN 0 ELSE 1 END ASC, r.StartDate DESC, r.ID DESC
        ) AS EmpRank
    FROM [__mj_BizAppsCommon].[vwRelationships] r
    INNER JOIN [__mj_BizAppsCommon].[vwRelationshipTypes] rt
        ON rt.ID = r.RelationshipTypeID
    INNER JOIN PersonMap pm
        ON pm.PersonID = r.FromPersonID
    WHERE rt.Name = 'Employee'
      AND r.Status = 'Active'
      AND r.EndDate IS NULL
      AND r.FromPersonID IS NOT NULL
      AND r.ToOrganizationID IS NOT NULL
)
SELECT
    p.ID AS PersonID,
    prof.ID AS MemberProfileID,
    prof.MemberNumber,
    p.FirstName,
    p.LastName,
    p.Email,
    prof.Segment,
    prof.Region,
    prof.JoinDate,
    cp.FirstPurchaseDate,
    cp.MembershipStatus AS CurrentMembershipStatus,
    cp.MembershipTier AS CurrentMembershipTier,
    cp.DuesAmount AS CurrentDuesAmount,
    cp.PurchaseDate AS LatestPurchaseDate,
    cp.ExpiresOn AS LatestExpiresOn,
    cp.OrderNumber AS LatestMembershipOrderNumber,
    cp.TotalPurchases,
    COALESCE(ae.CurrentOrganizationID, prof.OrganizationID) AS AuthoritativeOrganizationID,
    org.Name AS AuthoritativeOrganizationName,
    org_prof.Type AS AuthoritativeOrganizationType,
    prof.OrganizationID AS ProfileOrganizationID
FROM ConsolidatedPurchases cp
INNER JOIN [__mj_BizAppsCommon].[vwPeople] p
    ON p.ID = cp.CanonicalPersonID
INNER JOIN [morecheese_members].[vwMemberProfiles] prof
    ON prof.PersonID = p.ID
LEFT JOIN ActiveEmployer ae
    ON ae.CanonicalPersonID = p.ID
   AND ae.EmpRank = 1
LEFT JOIN [__mj_BizAppsCommon].[vwOrganizations] org
    ON org.ID = COALESCE(ae.CurrentOrganizationID, prof.OrganizationID)
LEFT JOIN [morecheese_members].[vwOrganizationProfiles] org_prof
    ON org_prof.OrganizationID = org.ID
WHERE cp.PurchaseRank = 1
