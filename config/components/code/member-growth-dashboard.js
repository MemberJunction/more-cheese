// MemberGrowthDashboard - Main container orchestrating paginated data loading, aggregation, and presentation
function MemberGrowthDashboard({
  utilities,
  callbacks,
  title = "Member Growth by Join Year",
  subtitle = "",
  pageSize = 1000,
  onDataLoaded,
  onError
}) {
  const { useRef, useState, useEffect } = React;
  // GrowthSummaryCards - Renders high-level KPI cards for baseline prior joins, 5-year additions, and cumulative profiles
  function GrowthSummaryCards({
    baselineCount,
    fiveYearAdditions,
    totalMembers
  }) {
    const cardContainerStyle = {
      display: 'grid',
      gridTemplateColumns: 'repeat(3,minmax(0,1fr))',
      gap: '6px',
      marginBottom: '10px'
    };

    const cardBaseStyle = {
      background: 'var(--mj-bg-surface-sunken, #f8fafc)',
      border: '1px solid var(--mj-border-default, #e2e8f0)',
      borderRadius: '6px',
      padding: '6px',
      boxSizing: 'border-box'
    };

    const labelStyle = {
      fontSize: '11px',
      textTransform: 'uppercase',
      color: 'var(--mj-text-secondary, #475569)',
      fontWeight: 600,
      letterSpacing: '0.04em'
    };


    return (
      <div style={cardContainerStyle}>
        {/* Card 1: Prior to 5-Yr Baseline */}
        <div style={cardBaseStyle}>
          <div style={labelStyle}>Baseline</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--mj-text-primary, CanvasText)', marginTop: '4px' }}>
            {Number(baselineCount || 0).toLocaleString()}
          </div>
        </div>

        {/* Card 2: New joins */}
        <div style={cardBaseStyle}>
          <div style={labelStyle}>New joins</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--mj-brand-primary, #0369a1)', marginTop: '4px' }}>
            +{Number(fiveYearAdditions || 0).toLocaleString()}
          </div>
        </div>

        {/* Card 3: Total Cumulative Members */}
        <div style={cardBaseStyle}>
          <div style={labelStyle}>Total</div>
          <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--mj-text-primary, CanvasText)', marginTop: '4px' }}>
            {Number(totalMembers || 0).toLocaleString()}
          </div>
        </div>
      </div>
    );
  }
  // GrowthBarList - Renders responsive horizontal cumulative growth bars for observed years with dual-tone segment fills
  function GrowthBarList({
    yearlyData = [],
    maxCumulativeTotal = 1,
    baselineCount = 0,
    earliestYear
  }) {
    const safeMax = maxCumulativeTotal > 0 ? maxCumulativeTotal : 1;

    return (
      <div>
        {/* Table-like column header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '8px',
            fontSize: '12px',
            color: 'var(--mj-text-secondary, #475569)',
            fontWeight: 600,
            padding: '0 2px'
          }}
        >
          <span>Join Year</span>
          <span>Total (+ joined)</span>
        </div>

        {/* Year Rows Stack */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {yearlyData.map((item, index) => {
            const isLatest = index === yearlyData.length - 1;

            // Proportional width units along 1000-unit SVG viewBox
            const priorWidth = Math.max(0, Math.min(1000, (item.priorCumulative / safeMax) * 1000));
            const additionWidth = Math.max(0, Math.min(1000 - priorWidth, (item.annualJoined / safeMax) * 1000));

            return (
              <div key={item.year}>
                {/* Year Metric Labels */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    fontSize: '13px',
                    fontWeight: 600,
                    marginBottom: '5px'
                  }}
                >
                  <span style={{ color: 'var(--mj-text-primary, CanvasText)' }}>{item.year}</span>
                  <span style={{ color: 'var(--mj-text-primary, CanvasText)' }}>
                    {item.cumulativeTotal.toLocaleString()} profiles{' '}
                    <span style={{ color: 'var(--mj-text-secondary, #475569)', fontWeight: 400 }}>
                      (+{item.annualJoined.toLocaleString()} joined)
                    </span>
                  </span>
                </div>

                {/* Accessible Dual-Tone Horizontal SVG Progress Bar */}
                <div
                  aria-hidden="true"
                  style={{
                    width: '100%',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    backgroundColor: 'var(--mj-bg-surface-sunken, #f1f5f9)',
                    lineHeight: 0
                  }}
                >
                  <svg
                    width="100%"
                    height="13"
                    viewBox="0 0 1000 22"
                    preserveAspectRatio="none"
                    style={{ display: 'block' }}
                  >
                    {/* Prior cumulative members fill segment */}
                    {priorWidth > 0 && (
                      <rect
                        x="0"
                        y="0"
                        width={priorWidth}
                        height="22"
                        fill="color-mix(in srgb, var(--mj-brand-primary, #2563eb) 35%, transparent)"
                      />
                    )}

                    {/* Additions joined during this calendar year segment */}
                    {additionWidth > 0 && (
                      <rect
                        x={priorWidth}
                        y="0"
                        width={additionWidth}
                        height="22"
                        fill={isLatest ? '#2563eb' : 'var(--mj-brand-primary, #2563eb)'}
                      />
                    )}
                  </svg>
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend and Baseline Footnote */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid var(--mj-border-default, #e2e8f0)',
            paddingTop: '14px',
            marginTop: '18px',
            fontSize: '12px',
            color: 'var(--mj-text-secondary, #475569)',
            flexWrap: 'wrap',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  width: '12px',
                  height: '12px',
                  backgroundColor: 'color-mix(in srgb, var(--mj-brand-primary, #2563eb) 35%, transparent)',
                  borderRadius: '2px',
                  display: 'inline-block'
                }}
              />
              Previous joins
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span
                style={{
                  width: '12px',
                  height: '12px',
                  backgroundColor: 'var(--mj-brand-primary, #2563eb)',
                  borderRadius: '2px',
                  display: 'inline-block'
                }}
              />
              New joins
            </span>
          </div>

          <div style={{ fontStyle: 'italic', fontSize: '11px', color: 'var(--mj-text-secondary, #475569)' }}>
            Includes all {Number(baselineCount || 0).toLocaleString()} joins prior to {earliestYear || 'window'}
          </div>
        </div>
      </div>
    );
  }

  const [attempt, retry] = useState(0);
  const [state, setState] = useState({ isLoading: true });
  const { isLoading, loadedCount = 0, totalRecordCount, errorMessage,
    yearlyGrowthData = [], summaryMetrics } = state;
  const events = useRef({});
  events.current = { onDataLoaded, onError };
  const batchSize = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 1000;

  // Fold each page immediately. Only year counts and page boundaries outlive the page.
  async function loadGrowth(cancelled, progress) {
    const counts = new Map();
    const boundaries = new Set();
    let loaded = 0;
    let total = 0;
    do {
      const result = await utilities.rv.RunView({
        EntityName: 'MoreCheese: Member Profiles', Fields: ['ID', 'JoinDate'],
        OrderBy: 'ID', ResultType: 'simple', MaxRows: batchSize, StartRow: loaded
      });
      if (cancelled()) return;
      if (!result?.Success) throw new Error(result?.ErrorMessage || 'Unable to retrieve member profiles.');
      const batch = result.Results || [];
      if (!total && result.TotalRowCount > 0) total = result.TotalRowCount;
      if (!batch.length) {
        if (loaded < total) throw new Error('Member profile results ended early.');
        break;
      }
      const first = batch[0].ID;
      if (!first || boundaries.has(first)) throw new Error('Member profile pagination did not advance.');
      boundaries.add(first);
      for (const { JoinDate } of batch) {
        if (!JoinDate) continue;
        const year = new Date(JoinDate).getUTCFullYear();
        if (Number.isFinite(year)) counts.set(year, (counts.get(year) || 0) + 1);
      }
      loaded += batch.length;
      progress({ isLoading: true, loadedCount: loaded, totalRecordCount: total });
      if (!total && batch.length < batchSize) break;
    } while (!total || loaded < total);

    const years = Array.from(counts.keys()).sort((a, b) => a - b);
    const historicalBaseline = years.slice(0, -5).reduce((sum, year) => sum + counts.get(year), 0);
    let currentTotal = historicalBaseline;
    const rows = years.slice(-5).map(year => {
      const annualJoined = counts.get(year);
      const priorCumulative = currentTotal;
      currentTotal += annualJoined;
      return { year, annualJoined, priorCumulative, cumulativeTotal: currentTotal };
    });
    return {
      isLoading: false, yearlyGrowthData: rows,
      summaryMetrics: { historicalBaseline, currentTotal, fiveYearAdditions: currentTotal - historicalBaseline,
        earliestObservedYear: rows[0]?.year, latestObservedYear: years[years.length - 1] }
    };
  }

  useEffect(() => {
    let cancelled = false;
    setState({ isLoading: true });
    loadGrowth(() => cancelled, setState).then(data => {
      if (cancelled) return;
      setState(data);
      events.current.onDataLoaded?.({ ...data.summaryMetrics, yearsCount: data.yearlyGrowthData.length });
    }, error => {
      if (cancelled) return;
      const message = error?.message || 'Unable to retrieve member profiles.';
      setState({ isLoading: false, errorMessage: message });
      events.current.onError?.(message);
    });
    return () => { cancelled = true; };
  }, [batchSize, attempt, utilities.rv]);

  useEffect(() => {
    if (!callbacks?.RegisterMethod) return;
    callbacks.RegisterMethod('getCurrentDataState', () => {
      if (!summaryMetrics || !yearlyGrowthData.length) return undefined;
      const summary = [
        { Metric: 'Historical baseline', Value: summaryMetrics.historicalBaseline },
        { Metric: 'New joins', Value: summaryMetrics.fiveYearAdditions },
        { Metric: 'Total profiles', Value: summaryMetrics.currentTotal }
      ];
      const table = (name, rows) => ({
        name, rows, columns: Object.keys(rows[0]).map(field => ({ field })),
        selectedRows: [], metadata: { rowCount: rows.length }
      });
      return { title, tables: [table('member_growth_yearly', yearlyGrowthData),
        table('member_growth_summary', summary)] };
    });
    callbacks.RegisterMethod('setDataState', () => false);
    return () => {
      callbacks.UnregisterMethod?.('getCurrentDataState');
      callbacks.UnregisterMethod?.('setDataState');
    };
  }, [callbacks, state, title]);

  // Primary container card styles with neutral borders and responsive padding
  const containerStyle = {
    fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    maxWidth: '820px', maxHeight:'100%', color:'var(--mj-text-primary, CanvasText)', overflow:'auto',
    margin: '0 auto',
    backgroundColor: 'var(--mj-bg-surface, Canvas)',
    border: '1px solid var(--mj-border-default, #e2e8f0)',
    borderRadius: '8px',
    padding: '10px',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
    boxSizing: 'border-box'
  };
  return (
    <section aria-label={title} style={containerStyle}>
      <header style={{ marginBottom: 10 }}><strong>{title}</strong>{subtitle && <div>{subtitle}</div>}</header>
      {/* Loading State with Progress Indicator */}
      {isLoading && (
        <div style={{ padding: '30px 12px', textAlign: 'center' }}>
          <progress aria-label="Loaded profiles" max={totalRecordCount || undefined} value={totalRecordCount ? loadedCount : undefined} />
          <div style={{ marginTop: '16px', fontSize: '14px', fontWeight: 600, color: 'var(--mj-text-primary, CanvasText)' }}>
            Loading member profiles…
          </div>
          <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--mj-text-secondary, #475569)' }}>
            {totalRecordCount > 0
              ? `Retrieved ${loadedCount.toLocaleString()} of ${totalRecordCount.toLocaleString()} records`
              : `Fetched ${loadedCount.toLocaleString()} records...`}
          </div>
        </div>
      )}

      {/* Error State with Retry Button */}
      {!isLoading && errorMessage && (
        <div style={{ marginBottom: '20px' }}>
          <div role="alert">{errorMessage} <button type="button" onClick={() => retry(n => n + 1)}>Retry</button></div>
        </div>
      )}

      {/* Empty State Fallback */}
      {!isLoading && !errorMessage && yearlyGrowthData.length === 0 && (
        <div style={{ padding: '36px 16px', textAlign: 'center' }}>
          <p role="status">No member profiles with valid join dates.</p>
        </div>
      )}

      {/* Loaded Dashboard Content */}
      {!isLoading && !errorMessage && summaryMetrics && yearlyGrowthData.length > 0 && (
        <div>
          {/* KPI Summary Cards */}
          <GrowthSummaryCards
            baselineCount={summaryMetrics.historicalBaseline}
            fiveYearAdditions={summaryMetrics.fiveYearAdditions}
            totalMembers={summaryMetrics.currentTotal}
          />

          {/* Proportional Growth Bar List */}
          <GrowthBarList
            yearlyData={yearlyGrowthData}
            maxCumulativeTotal={summaryMetrics.currentTotal}
            baselineCount={summaryMetrics.historicalBaseline}
            earliestYear={summaryMetrics.earliestObservedYear}
          />
        </div>
      )}
    </section>
  );
}
