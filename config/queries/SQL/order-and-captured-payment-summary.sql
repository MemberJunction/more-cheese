-- Order-grain financial summary collapsing 1:N OrderLines and 1:N PaymentLines/PaymentHeaders
-- per OrderHeaderID in __mj_BizAppsOrders and mapping BillToPersonID through Canonical Person Map.
WITH OrderLineSummary AS (
    SELECT
        ol.OrderHeaderID,
        MIN(ol.ProductID) AS PrimaryProductID,
        SUM(ol.Quantity) AS TotalQuantity,
        SUM(ol.LineTotalNet) AS OrderLinesNet,
        SUM(ol.LineTotalGross) AS OrderLinesGross
    FROM [__mj_BizAppsOrders].[vwOrderLines] ol
    WHERE ol.ReversesOrderLineID IS NULL
    GROUP BY ol.OrderHeaderID
),
RankedCapturedPayments AS (
    SELECT
        pl.OrderHeaderID,
        ph.PaymentType,
        ph.PaymentDate,
        ROW_NUMBER() OVER (
            PARTITION BY pl.OrderHeaderID
            ORDER BY ph.PaymentDate DESC, ph.ID DESC
        ) AS rn
    FROM [__mj_BizAppsOrders].[vwPaymentLines] pl
    INNER JOIN [__mj_BizAppsOrders].[vwPaymentHeaders] ph
        ON ph.ID = pl.PaymentHeaderID
    WHERE ph.Status = 'Captured'
),
PaymentSummary AS (
    SELECT
        pl.OrderHeaderID,
        SUM(CASE WHEN ph.Status = 'Captured' THEN pl.Amount ELSE 0 END) AS CapturedCashAmount,
        SUM(CASE WHEN ph.Status = 'InProgress' THEN pl.Amount ELSE 0 END) AS InProgressAmount,
        SUM(CASE WHEN ph.Status IN ('Failed', 'Denied') THEN pl.Amount ELSE 0 END) AS FailedOrDeniedAttemptAmount,
        SUM(CASE WHEN ph.Status = 'Captured' THEN 1 ELSE 0 END) AS CapturedCount,
        SUM(CASE WHEN ph.Status = 'Failed' THEN 1 ELSE 0 END) AS FailedAttemptCount,
        SUM(CASE WHEN ph.Status = 'Denied' THEN 1 ELSE 0 END) AS DeniedAttemptCount,
        SUM(CASE WHEN ph.Status = 'InProgress' THEN 1 ELSE 0 END) AS InProgressCount
    FROM [__mj_BizAppsOrders].[vwPaymentLines] pl
    INNER JOIN [__mj_BizAppsOrders].[vwPaymentHeaders] ph
        ON ph.ID = pl.PaymentHeaderID
    GROUP BY pl.OrderHeaderID
)
SELECT
    oh.ID AS OrderHeaderID,
    oh.OrderNumber,
    oh.BillToPersonID AS RawOrderPersonID,
    COALESCE(cpm.CanonicalPersonID, oh.BillToPersonID) AS CanonicalPersonID,
    oh.OrderType,
    oh.Status AS OrderStatus,
    oh.FulfillmentStatus,
    oh.OrderDate,
    YEAR(oh.OrderDate) AS OrderYear,
    oh.DueDate,
    prod.ID AS ProductID,
    prod.Name AS ProductName,
    prod.ProductType,
    oh.TotalGross AS BilledAmount,
    COALESCE(ps.CapturedCashAmount, CAST(0.00 AS DECIMAL(18, 2))) AS CapturedCashAmount,
    COALESCE(ps.InProgressAmount, CAST(0.00 AS DECIMAL(18, 2))) AS InProgressAmount,
    COALESCE(ps.FailedOrDeniedAttemptAmount, CAST(0.00 AS DECIMAL(18, 2))) AS FailedOrDeniedAttemptAmount,
    oh.Balance AS UncollectedBalance,
    COALESCE(ps.CapturedCount, 0) AS CapturedCount,
    COALESCE(ps.FailedAttemptCount, 0) AS FailedAttemptCount,
    COALESCE(ps.DeniedAttemptCount, 0) AS DeniedAttemptCount,
    COALESCE(ps.InProgressCount, 0) AS InProgressCount,
    rcp.PaymentType AS CapturedPaymentType,
    rcp.PaymentDate AS CapturedPaymentDate
FROM [__mj_BizAppsOrders].[vwOrderHeaders] oh
LEFT JOIN {{query:"Golden-Queries/Membership/Canonical Person Map"}} cpm
    ON cpm.PersonID = oh.BillToPersonID
LEFT JOIN OrderLineSummary ols
    ON ols.OrderHeaderID = oh.ID
LEFT JOIN [__mj_BizAppsOrders].[vwProducts] prod
    ON prod.ID = ols.PrimaryProductID
LEFT JOIN PaymentSummary ps
    ON ps.OrderHeaderID = oh.ID
LEFT JOIN RankedCapturedPayments rcp
    ON rcp.OrderHeaderID = oh.ID
   AND rcp.rn = 1
WHERE oh.ReversesOrderHeaderID IS NULL
