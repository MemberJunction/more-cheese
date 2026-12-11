-- Ticket-grain support issue building block resolving the subject PersonID from SourceEntity
-- and SourceRecordID first (People -> SourceRecordID, Order Headers -> OrderHeader.BillToPersonID,
-- Event Order Lines -> EventOrderLine.PersonID, falling back to ReporterPersonID for
-- organization-scoped tickets), then mapping to CanonicalPersonID.
WITH SubjectResolved AS (
    SELECT
        i.ID AS IssueID,
        i.IssueNumber,
        i.Title,
        i.IssueType,
        i.Status AS IssueStatus,
        i.Severity,
        i.Priority,
        i.SourceEntity,
        i.SourceRecordID,
        i.ReporterPersonID,
        CASE
            WHEN i.SourceEntity = 'MJ_BizApps_Common: People'
                THEN TRY_CONVERT(UNIQUEIDENTIFIER, i.SourceRecordID)
            WHEN i.SourceEntity = 'MJ_BizApps_Orders: Order Headers'
                THEN oh.BillToPersonID
            WHEN i.SourceEntity = 'MJ_BizApps_Orders: Event Order Lines'
                THEN eol.PersonID
            ELSE i.ReporterPersonID
        END AS SubjectPersonID,
        i.__mj_CreatedAt AS CreatedAt,
        i.ResolvedAt,
        i.ClosedAt,
        COALESCE(i.ClosedAt, i.ResolvedAt, i.__mj_CreatedAt) AS LatestStatusTimestamp
    FROM [__mj_BizAppsIssues].[vwIssues] i
    LEFT JOIN [__mj_BizAppsOrders].[vwOrderHeaders] oh
        ON i.SourceEntity = 'MJ_BizApps_Orders: Order Headers'
       AND oh.ID = TRY_CONVERT(UNIQUEIDENTIFIER, i.SourceRecordID)
    LEFT JOIN [__mj_BizAppsOrders].[vwEventOrderLines] eol
        ON i.SourceEntity = 'MJ_BizApps_Orders: Event Order Lines'
       AND eol.ID = TRY_CONVERT(UNIQUEIDENTIFIER, i.SourceRecordID)
)
SELECT
    sr.IssueID,
    sr.IssueNumber,
    sr.Title,
    sr.IssueType,
    sr.IssueStatus,
    sr.Severity,
    sr.Priority,
    sr.SourceEntity,
    sr.SourceRecordID,
    sr.ReporterPersonID,
    sr.SubjectPersonID,
    COALESCE(cpm.CanonicalPersonID, sr.SubjectPersonID) AS CanonicalSubjectPersonID,
    sr.CreatedAt,
    sr.ResolvedAt,
    sr.ClosedAt,
    sr.LatestStatusTimestamp
FROM SubjectResolved sr
LEFT JOIN {{query:"Golden-Queries/Membership/Canonical Person Map"}} cpm
    ON cpm.PersonID = sr.SubjectPersonID
