-- Event-grain registration and attendance rollup built from confirmed, non-reversed
-- Event Order Lines in __mj_BizAppsOrders, deriving event year and code from OrderNumber
-- (...-EVT-YYYY-<code) and separating Attended, No Show, Cancelled, Upcoming, and Not Recorded.
WITH EventRegistrations AS (
    SELECT
        pr.ID AS EventProductID,
        pr.Name AS EventProductName,
        TRY_CAST(SUBSTRING(oh.OrderNumber, PATINDEX('%-EVT-[0-9][0-9][0-9][0-9]-%', oh.OrderNumber) + 5, 4) AS int) AS EventYear,
        RIGHT(oh.OrderNumber, CHARINDEX('-', REVERSE(oh.OrderNumber)) - 1) AS EventCode,
        ep.EventFormat,
        ep.VenueName,
        ep.EventStartsAt,
        eol.ID AS EventRegistrationID,
        eol.AttendanceStatus
    FROM [__mj_BizAppsOrders].[vwEventOrderLines] eol
    INNER JOIN [__mj_BizAppsOrders].[vwOrderLines] ol
        ON ol.ID = eol.ID
       AND ol.ReversesOrderLineID IS NULL
    INNER JOIN [__mj_BizAppsOrders].[vwOrderHeaders] oh
        ON oh.ID = ol.OrderHeaderID
       AND oh.Status = 'Confirmed'
       AND oh.ReversesOrderHeaderID IS NULL
       AND NOT EXISTS (
           SELECT 1
           FROM [__mj_BizAppsOrders].[vwOrderHeaders] rev
           WHERE rev.ReversesOrderHeaderID = oh.ID
             AND rev.Status = 'Confirmed'
       )
    INNER JOIN [__mj_BizAppsOrders].[vwProducts] pr
        ON pr.ID = ol.ProductID
    INNER JOIN [__mj_BizAppsOrders].[vwEventProducts] ep
        ON ep.ID = pr.ID
)
SELECT
    er.EventProductID,
    er.EventProductName,
    er.EventYear,
    er.EventCode,
    CASE
        WHEN er.EventCode = 'CONF'
        THEN 'Annual Conference ' + CAST(er.EventYear AS varchar(10))
        ELSE 'Workshop ' + er.EventCode + ' ' + CAST(er.EventYear AS varchar(10))
    END AS EventName,
    CASE
        WHEN er.EventCode = 'CONF' THEN 'Conference'
        ELSE 'Workshop'
    END AS EventType,
    CASE
        WHEN er.EventCode = 'CONF'
        THEN DATEFROMPARTS(er.EventYear, MONTH(er.EventStartsAt), DAY(er.EventStartsAt))
        ELSE NULL
    END AS EventDate,
    er.EventFormat,
    er.VenueName,
    COUNT(er.EventRegistrationID) AS TotalRegistrations,
    SUM(CASE WHEN er.AttendanceStatus = 'Attended' THEN 1 ELSE 0 END) AS AttendedCount,
    SUM(CASE WHEN er.AttendanceStatus = 'No Show' THEN 1 ELSE 0 END) AS NoShowCount,
    SUM(CASE WHEN er.AttendanceStatus = 'Cancelled' THEN 1 ELSE 0 END) AS CancelledCount,
    SUM(CASE
        WHEN er.AttendanceStatus NOT IN ('Attended', 'No Show', 'Cancelled')
             AND (er.EventYear > YEAR(GETUTCDATE())
                  OR (er.EventYear = YEAR(GETUTCDATE()) AND er.EventStartsAt > GETUTCDATE()))
        THEN 1 ELSE 0
    END) AS UpcomingRegistrationCount
FROM EventRegistrations er
GROUP BY
    er.EventProductID,
    er.EventProductName,
    er.EventYear,
    er.EventCode,
    er.EventFormat,
    er.VenueName,
    er.EventStartsAt
