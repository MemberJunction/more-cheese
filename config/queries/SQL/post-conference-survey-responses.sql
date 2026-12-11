-- Pivots EAV FormResponseAnswers for 'Post-Conference Attendee Survey' to one row per response,
-- linking each response to the preceding Annual Conference derived from __mj_BizAppsOrders
-- Event Order Lines (...-EVT-YYYY-CONF) and resolving CanonicalPersonID.
WITH SurveyPivoted AS (
    SELECT
        fr.ID AS ResponseID,
        fr.RespondentPersonID,
        fr.Status AS ResponseStatus,
        fr.StartedAt,
        fr.SubmittedAt,
        CAST(COALESCE(fr.SubmittedAt, fr.StartedAt) AS DATE) AS ActivityDate,
        MAX(CASE WHEN fq.DisplayOrder = 0 THEN fra.NumericValue END) AS NPSScore,
        MAX(CASE WHEN fq.DisplayOrder = 1 THEN fra.NumericValue END) AS OverallExperienceRating,
        MAX(CASE WHEN fq.DisplayOrder = 2 THEN CAST(fra.BooleanValue AS INT) END) AS PlansToAttendNextYearFlag
    FROM [__mj_BizAppsForms].[vwForms] f
    INNER JOIN [__mj_BizAppsForms].[vwFormResponses] fr
        ON fr.FormID = f.ID
    INNER JOIN [__mj_BizAppsForms].[vwFormQuestions] fq
        ON fq.FormID = f.ID
    LEFT JOIN [__mj_BizAppsForms].[vwFormResponseAnswers] fra
        ON fra.ResponseID = fr.ID
       AND fra.QuestionID = fq.ID
    WHERE f.Name = 'Post-Conference Attendee Survey'
    GROUP BY
        fr.ID,
        fr.RespondentPersonID,
        fr.Status,
        fr.StartedAt,
        fr.SubmittedAt
),
AnnualConferences AS (
    SELECT DISTINCT
        TRY_CAST(SUBSTRING(oh.OrderNumber, PATINDEX('%-EVT-[0-9][0-9][0-9][0-9]-%', oh.OrderNumber) + 5, 4) AS int) AS ConferenceYear,
        DATEFROMPARTS(
            TRY_CAST(SUBSTRING(oh.OrderNumber, PATINDEX('%-EVT-[0-9][0-9][0-9][0-9]-%', oh.OrderNumber) + 5, 4) AS int),
            MONTH(ep.EventStartsAt),
            DAY(ep.EventStartsAt)
        ) AS ConferenceDate
    FROM [__mj_BizAppsOrders].[vwEventOrderLines] eol
    INNER JOIN [__mj_BizAppsOrders].[vwOrderLines] ol
        ON ol.ID = eol.ID
       AND ol.ReversesOrderLineID IS NULL
    INNER JOIN [__mj_BizAppsOrders].[vwOrderHeaders] oh
        ON oh.ID = ol.OrderHeaderID
       AND oh.Status = 'Confirmed'
       AND oh.ReversesOrderHeaderID IS NULL
    INNER JOIN [__mj_BizAppsOrders].[vwEventProducts] ep
        ON ep.ID = ol.ProductID
    WHERE RIGHT(oh.OrderNumber, CHARINDEX('-', REVERSE(oh.OrderNumber)) - 1) = 'CONF'
),
MatchedConference AS (
    SELECT
        sp.ResponseID,
        ac.ConferenceYear,
        ac.ConferenceDate,
        ROW_NUMBER() OVER (
            PARTITION BY sp.ResponseID
            ORDER BY ac.ConferenceDate DESC
        ) AS ConfRank
    FROM SurveyPivoted sp
    INNER JOIN AnnualConferences ac
        ON ac.ConferenceDate <= sp.ActivityDate
)
SELECT
    sp.ResponseID,
    sp.RespondentPersonID,
    COALESCE(cpm.CanonicalPersonID, sp.RespondentPersonID) AS CanonicalPersonID,
    sp.ResponseStatus,
    sp.StartedAt,
    sp.SubmittedAt,
    mc.ConferenceYear,
    mc.ConferenceDate,
    sp.NPSScore,
    sp.OverallExperienceRating,
    sp.PlansToAttendNextYearFlag
FROM SurveyPivoted sp
LEFT JOIN MatchedConference mc
    ON mc.ResponseID = sp.ResponseID
   AND mc.ConfRank = 1
LEFT JOIN {{query:"Golden-Queries/Membership/Canonical Person Map"}} cpm
    ON cpm.PersonID = sp.RespondentPersonID
