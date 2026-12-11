-- Reusable committee roster building block joining Memberships -> Terms -> Committees
-- and resolving CanonicalPersonID via Canonical Person Map.
SELECT
    cm.ID AS CommitteeMembershipID,
    c.ID AS CommitteeID,
    c.Name AS CommitteeName,
    c.Status AS CommitteeStatus,
    tm.ID AS TermID,
    tm.Name AS TermName,
    tm.StartDate AS TermStartDate,
    tm.EndDate AS TermEndDate,
    tm.Status AS TermStatus,
    cm.PersonID AS RawPersonID,
    COALESCE(cpm.CanonicalPersonID, cm.PersonID) AS CanonicalPersonID,
    cr.Name AS RoleName,
    cm.Status AS MembershipStatus,
    cm.StartDate AS AssignmentStartDate,
    cm.EndDate AS AssignmentEndDate
FROM [__mj_BizAppsCommittees].[vwMemberships] cm
INNER JOIN [__mj_BizAppsCommittees].[vwTerms] tm
    ON tm.ID = cm.TermID
INNER JOIN [__mj_BizAppsCommittees].[vwCommittees] c
    ON c.ID = tm.CommitteeID
LEFT JOIN [__mj_BizAppsCommittees].[vwRoles] cr
    ON cr.ID = cm.RoleID
LEFT JOIN {{query:"Golden-Queries/Membership/Canonical Person Map"}} cpm
    ON cpm.PersonID = cm.PersonID
