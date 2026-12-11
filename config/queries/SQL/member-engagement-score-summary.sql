-- Person-grain Sonar engagement score summary scoped to 'MoreCheese Engagement Bands',
-- resolving CanonicalPersonID via Canonical Person Map without ScoreHistory fan-out.
WITH RankedFactors AS (
    SELECT
        sfc.ScoreID,
        f.Name AS FactorName,
        sfc.NormalizedValue,
        ROW_NUMBER() OVER (
            PARTITION BY sfc.ScoreID
            ORDER BY sfc.NormalizedValue ASC, f.Name ASC
        ) AS WeakestRank,
        ROW_NUMBER() OVER (
            PARTITION BY sfc.ScoreID
            ORDER BY sfc.NormalizedValue DESC, f.Name ASC
        ) AS StrongestRank
    FROM [__mj_BizAppsSonar].[vwScoreFactorContributions] sfc
    INNER JOIN [__mj_BizAppsSonar].[vwFactors] f
        ON f.ID = sfc.FactorID
)
SELECT
    TRY_CONVERT(UNIQUEIDENTIFIER, s.AnchorRecordID) AS PersonID,
    COALESCE(cpm.CanonicalPersonID, TRY_CONVERT(UNIQUEIDENTIFIER, s.AnchorRecordID)) AS CanonicalPersonID,
    s.ID AS ScoreID,
    s.NormalizedScore,
    s.PreviousNormalizedScore,
    s.Delta AS ScoreDelta,
    s.TrendDirection,
    s.TrendSlope,
    sb.Label AS EngagementBand,
    sb.Severity AS BandSeverity,
    sbs.Name AS BandSetName,
    s.ComputedAt,
    wf.FactorName AS LowestFactorName,
    wf.NormalizedValue AS LowestFactorNormalizedScore,
    sf.FactorName AS HighestFactorName,
    sf.NormalizedValue AS HighestFactorNormalizedScore
FROM [__mj_BizAppsSonar].[vwScores] s
INNER JOIN [__mj_BizAppsSonar].[vwScoreBands] sb
    ON sb.ID = s.BandID
INNER JOIN [__mj_BizAppsSonar].[vwScoreBandSets] sbs
    ON sbs.ID = sb.BandSetID
LEFT JOIN {{query:"Golden-Queries/Membership/Canonical Person Map"}} cpm
    ON cpm.PersonID = TRY_CONVERT(UNIQUEIDENTIFIER, s.AnchorRecordID)
LEFT JOIN RankedFactors wf
    ON wf.ScoreID = s.ID
   AND wf.WeakestRank = 1
LEFT JOIN RankedFactors sf
    ON sf.ScoreID = s.ID
   AND sf.StrongestRank = 1
WHERE sbs.Name = 'MoreCheese Engagement Bands'
