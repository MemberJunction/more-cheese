// FinanceAnalytics - Standalone embedded financial analytics dashboard widget
function FinanceAnalytics({
  utilities,
  callbacks,
  metric = 'category',
  pageSize = 5000,
  className,
  style,
  onItemSelect
}) {

  const {useState,useRef,useMemo,useCallback,useEffect} = React;
  const { AnalyticsHeader, CategoryVisualizer, MonthlyTrendVisualizer, AnnualComparisonVisualizer, CohortLifetimeVisualizer, AnalyticsStateView } = React.useMemo(() => {
    // AnalyticsHeader - Header bar rendering widget title, active metric badge, and prominent aggregated KPI figure
    function AnalyticsHeader({
      title,
      mode,
      totalRevenue,
      totalLabel
    }) {
      // Helper to format currency numbers to standard USD string
      const formatCurrency = (val) => {
        if (val === null || val === undefined || isNaN(val)) return '$0.00';
        return '$' + Number(val).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
      };

      return (
        <div>
          {/* Top primary banner with deep navy background matching PRD mockup */}
          <div
            style={{
              background: '#1e3a8a',
              padding: '10px 14px',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}
          >
            <span
              style={{
                fontWeight: 600,
                fontSize: '14px',
                letterSpacing: '0.3px'
              }}
            >
              {title || 'Finance Analytics'}
            </span>
            <span
              style={{
                background: '#3b82f6',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '12px',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}
            >
              {mode || 'Category'}
            </span>
          </div>

          {/* Prominent summary KPI section */}
          {totalRevenue !== null && totalRevenue !== undefined && (
            <div
              style={{
                padding: '12px 14px 6px 14px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0'
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#64748b',
                  textTransform: 'uppercase',
                  marginBottom: '2px'
                }}
              >
                {totalLabel || 'Total Net Revenue'}
              </div>
              <div
                style={{
                  fontSize: '22px',
                  fontWeight: 700,
                  color: '#0f172a',
                  letterSpacing: '-0.3px'
                }}
              >
                {formatCurrency(totalRevenue)}
              </div>
            </div>
          )}
        </div>
      );
    }
    // CategoryVisualizer - Descending horizontal ratio bars with revenue labels and share percentages
    function CategoryVisualizer({
      items = [],
      selectedKey,
      onSelect
    }) {
      // Helper to format currency
      const formatCurrency = (val) => {
        return '$' + Number(val || 0).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
      };

      // Palette of subtle, accessible blues matching the mockup
      const colorPalette = [
        '#2563eb', // Rich Blue
        '#3b82f6', // Medium Blue
        '#60a5fa', // Light Blue
        '#93c5fd', // Soft Blue
        '#818cf8', // Indigo Tint
        '#a5b4fc', // Light Indigo
        '#cbd5e1'  // Slate Slate
      ];

      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
          role="region"
          aria-label="Category revenue breakdown chart"
        >
          {items.map((item, index) => {
            const isSelected = selectedKey === item.key;
            const barColor = colorPalette[index % colorPalette.length];
            const pctClamped = Math.min(100, Math.max(0, item.percentage || 0));

            return (
              <div
                key={item.key}
                onClick={() => onSelect?.(item)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(item); } }}
                style={{
                  cursor: 'pointer',
                  padding: '6px 8px',
                  borderRadius: '6px',
                  backgroundColor: isSelected ? '#eff6ff' : 'transparent',
                  border: isSelected ? '1px solid #3b82f6' : '1px solid transparent',
                  transition: 'background-color 0.15s ease, border-color 0.15s ease'
                }}
                tabIndex={0}
                role="button"
                aria-pressed={isSelected}
                aria-label={`${item.label}: ${formatCurrency(item.amount)} (${pctClamped.toFixed(1)} percent)`}
              >
                {/* Row Label and Value Header */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '12px',
                    marginBottom: '4px'
                  }}
                >
                  <span
                    style={{
                      fontWeight: 500,
                      color: '#334155',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      paddingRight: '8px'
                    }}
                    title={item.label}
                  >
                    {item.label}
                  </span>
                  <span
                    style={{
                      fontWeight: 600,
                      color: '#0f172a',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {formatCurrency(item.amount)}{' '}
                    <span style={{ color: '#64748b', fontWeight: 500 }}>
                      ({pctClamped.toFixed(1)}%)
                    </span>
                  </span>
                </div>

                {/* Horizontal Bar Track */}
                <div
                  style={{
                    background: '#e2e8f0',
                    borderRadius: '4px',
                    height: '10px',
                    width: '100%',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      background: isSelected ? '#1d4ed8' : barColor,
                      width: `${pctClamped}%`,
                      height: '100%',
                      borderRadius: '4px',
                      transition: 'width 0.4s ease-in-out'
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    // MonthlyTrendVisualizer - Chronological bar and volume trend visualizations for monthly and duesTrend modes
    function MonthlyTrendVisualizer({
      data = [],
      isDuesTrend = false,
      selectedKey,
      onSelect
    }) {
      // Helper to format currency
      const formatCurrency = (val) => {
        return '$' + Number(val || 0).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
      };

      // Find max value to normalize bar heights
      const maxRevenue = Math.max(...data.map(d => Number(d.revenue || 0)), 1);

      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
          role="region"
          aria-label="Monthly financial trends"
        >
          {/* Scrollable horizontal bar chart container */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: '8px',
              minHeight: '140px',
              padding: '10px 4px 6px 4px',
              borderBottom: '1px solid #cbd5e1',
              overflowX: 'auto',
              boxSizing: 'border-box'
            }}
          >
            {data.map((item) => {
              const isSelected = selectedKey === item.period;
              const rev = Number(item.revenue || 0);
              const heightPct = Math.max(1, Math.min(100, Math.round((rev / maxRevenue) * 100)));

              return (
                <div
                  key={item.period}
                  onClick={() => onSelect?.(item)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(item); } }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    flex: '0 0 46px',
                    cursor: 'pointer',
                    outline: 'none'
                  }}
                  tabIndex={0}
                  role="button"
                  aria-pressed={isSelected}
                  aria-label={`${item.period}: ${formatCurrency(rev)}${!isDuesTrend && item.orderCount !== undefined ? ` in ${item.orderCount} orders` : ''}`}
                >
                  {/* Order Count / Value badge */}
                  <div
                    style={{
                      fontSize: '9px',
                      fontWeight: 600,
                      color: isSelected ? '#1d4ed8' : '#64748b',
                      marginBottom: '4px',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {!isDuesTrend && item.orderCount !== undefined ? `${item.orderCount} ord` : `$${Math.round(rev / 1000)}k`}
                  </div>

                  {/* Bar element */}
                  <div
                    style={{
                      width: '28px',
                      height: `${heightPct}px`,
                      backgroundColor: isSelected ? '#1e3a8a' : '#3b82f6',
                      borderRadius: '4px 4px 0 0',
                      transition: 'height 0.3s ease, background-color 0.2s ease',
                      border: isSelected ? '2px solid #1e3a8a' : 'none'
                    }}
                  />

                  {/* Period X-axis label */}
                  <div
                    style={{
                      fontSize: '10px',
                      fontWeight: isSelected ? 700 : 500,
                      color: isSelected ? '#0f172a' : '#475569',
                      marginTop: '6px',
                      whiteSpace: 'nowrap',

                      transformOrigin: 'top left'
                    }}
                  >
                    {item.period}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Detail row list for crisp mobile/narrow readability */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '14px' }}>
            {data.map((item) => {
              const isSelected = selectedKey === item.period;
              return (
                <div
                  key={item.period}
                  role="button" tabIndex={0} aria-pressed={isSelected}
                  onClick={() => onSelect?.(item)}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(item); } }}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '6px 8px',
                    borderRadius: '6px',
                    backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                    border: isSelected ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  <span style={{ fontWeight: 600, color: '#1e293b' }}>{item.period}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {!isDuesTrend && item.orderCount !== undefined && (
                      <span
                        style={{
                          backgroundColor: '#e2e8f0',
                          color: '#475569',
                          fontSize: '10px',
                          fontWeight: 600,
                          padding: '1px 6px',
                          borderRadius: '8px'
                        }}
                      >
                        {item.orderCount} {item.orderCount === 1 ? 'order' : 'orders'}
                      </span>
                    )}
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>
                      {formatCurrency(item.revenue)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    // AnnualComparisonVisualizer - Paired Year-over-Year comparison bars with positive/negative percentage badges
    function AnnualComparisonVisualizer({
      comparisons = [],
      selectedKey,
      onSelect
    }) {
      // Currency formatter
      const formatCurrency = (val) => {
        return '$' + Number(val || 0).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
      };

      // Find max single revenue figure to scale progress bars proportionately
      const maxBarValue = Math.max(
        ...comparisons.map(c => Math.max(Number(c.currentRevenue || 0), Number(c.priorRevenue || 0))),
        1
      );

      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
          role="region"
          aria-label="Year over Year Monthly Revenue Comparisons"
        >
          {/* Legend Indicator */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              alignItems: 'center',
              gap: '14px',
              fontSize: '11px',
              color: '#64748b',
              marginBottom: '2px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#2563eb' }} />
              <span>Current</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '2px', backgroundColor: '#94a3b8' }} />
              <span>Prior Year</span>
            </div>
          </div>

          {comparisons.map((c) => {
            const isSelected = selectedKey === c.period;
            const curPct = Math.min(100, Math.round((Number(c.currentRevenue || 0) / maxBarValue) * 100));
            const priPct = Math.min(100, Math.round((Number(c.priorRevenue || 0) / maxBarValue) * 100));
            const isPositive = c.percentDelta !== null && c.percentDelta >= 0;

            return (
              <div
                key={c.period}
                onClick={() => onSelect?.(c)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(c); } }}
                style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                  border: isSelected ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease'
                }}
                tabIndex={0}
                role="button"
                aria-pressed={isSelected}
                aria-label={`${c.period}: Current ${formatCurrency(c.currentRevenue)}, Prior ${c.priorRevenue == null ? 'Unavailable' : formatCurrency(c.priorRevenue)}, Delta ${c.percentDelta !== null ? c.percentDelta.toFixed(1) : "unavailable"} percent`}
              >
                {/* Period Header and YoY Badge */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '6px'
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b' }}>
                    {c.period}
                  </span>
                  {c.percentDelta !== null ? (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: isPositive ? '#dcfce7' : '#fee2e2',
                        color: isPositive ? '#166534' : '#991b1b'
                      }}
                    >
                      {isPositive ? '+' : ''}
                      {c.percentDelta.toFixed(1)}%
                    </span>
                  ) : (
                    <span style={{ fontSize: '11px', color: '#94a3b8', fontStyle: 'italic' }}>
                      No prior baseline
                    </span>
                  )}
                </div>

                {/* Current Month Progress Bar */}
                <div style={{ marginBottom: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#334155' }}>
                    <span style={{ fontWeight: 500 }}>Current:</span>
                    <span style={{ fontWeight: 600 }}>{formatCurrency(c.currentRevenue)}</span>
                  </div>
                  <div style={{ background: '#f1f5f9', borderRadius: '3px', height: '6px', width: '100%', overflow: 'hidden', marginTop: '2px' }}>
                    <div style={{ background: '#2563eb', width: `${curPct}%`, height: '100%', borderRadius: '3px' }} />
                  </div>
                </div>

                {/* Prior Year Progress Bar */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b' }}>
                    <span>Prior Year:</span>
                    <span>{c.priorRevenue == null ? 'Unavailable' : formatCurrency(c.priorRevenue)}</span>
                  </div>
                  <div style={{ background: '#f1f5f9', borderRadius: '3px', height: '6px', width: '100%', overflow: 'hidden', marginTop: '2px' }}>
                    <div style={{ background: '#94a3b8', width: `${priPct}%`, height: '100%', borderRadius: '3px' }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    // CohortLifetimeVisualizer - Member Lifetime Value (LTV) cohort cards and metric bars grouped by UTC registration year
    function CohortLifetimeVisualizer({
      cohorts = [],
      selectedKey,
      onSelect
    }) {
      // Currency formatter
      const formatCurrency = (val) => {
        return '$' + Number(val || 0).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
      };

      // Find max average LTV to scale comparison bars
      const maxLtv = Math.max(...cohorts.map(c => Number(c.averageLtv || 0)), 1);

      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px'
          }}
          role="region"
          aria-label="Member Cohort Lifetime Value (LTV)"
        >
          {cohorts.map((c) => {
            const isSelected = selectedKey === c.cohortYear;
            const ltvBarPct = Math.min(100, Math.max(6, Math.round((Number(c.averageLtv || 0) / maxLtv) * 100)));

            return (
              <div
                key={c.cohortYear}
                onClick={() => onSelect?.(c)}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(c); } }}
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                  border: isSelected ? '1px solid #3b82f6' : '1px solid #e2e8f0',
                  cursor: 'pointer',
                  boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
                  transition: 'background-color 0.15s ease'
                }}
                tabIndex={0}
                role="button"
                aria-pressed={isSelected}
                aria-label={`Cohort ${c.cohortYear}: ${c.memberCount} members, Average LTV ${formatCurrency(c.averageLtv)}, Total spend ${formatCurrency(c.totalSpend)}`}
              >
                {/* Top row: Join Year & Average LTV */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    marginBottom: '4px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
                      {c.cohortYear} Cohort
                    </span>
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        backgroundColor: '#e0f2fe',
                        color: '#0369a1',
                        padding: '1px 6px',
                        borderRadius: '10px'
                      }}
                    >
                      {c.memberCount} {c.memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                      {formatCurrency(c.averageLtv)}
                    </span>
                    <span style={{ fontSize: '10px', color: '#64748b', display: 'block' }}>
                      Avg LTV / Member
                    </span>
                  </div>
                </div>

                {/* Relative LTV Visual Ratio Bar */}
                <div
                  style={{
                    background: '#e2e8f0',
                    borderRadius: '3px',
                    height: '8px',
                    width: '100%',
                    overflow: 'hidden',
                    margin: '6px 0'
                  }}
                >
                  <div
                    style={{
                      background: isSelected ? '#1d4ed8' : '#2563eb',
                      width: `${ltvBarPct}%`,
                      height: '100%',
                      borderRadius: '3px'
                    }}
                  />
                </div>

                {/* Total Cohort Cumulative Spend Footnote */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '11px',
                    color: '#64748b'
                  }}
                >
                  <span>Total Cohort Spend:</span>
                  <span style={{ fontWeight: 600, color: '#334155' }}>{formatCurrency(c.totalSpend)}</span>
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    // AnalyticsStateView - Renders loading spinner, descriptive error alert with retry button, or empty state notice
    function AnalyticsStateView({
      status,
      errorMessage,
      emptyMessage,
      onRetry
    }) {

      if (status === 'loading') {
        return (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '36px 12px',
              gap: '12px',
              color: '#64748b'
            }}
            role="status"
            aria-live="polite"
          >
            <progress aria-label="Loading" />
            <span style={{ fontSize: '12px', fontWeight: 500 }}>
              Loading financial data...
            </span>
          </div>
        );
      }

      if (status === 'error') {
        return (
          <div
            style={{
              padding: '16px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '6px',
              color: '#991b1b',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
            role="alert"
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontWeight: 700, fontSize: '13px' }}>Failed to Load Data</span>
            </div>
            <div style={{ fontSize: '11px', lineHeight: '1.4', color: '#7f1d1d' }}>
              {errorMessage || 'Unable to retrieve financial metrics at this time.'}
            </div>
            {onRetry && (
              <div style={{ marginTop: '4px' }}>
                <button type="button"
                  onClick={onRetry}
                  style={{ fontSize: '11px', height: '26px' }}
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        );
      }

      if (status === 'empty') {
        return (
          <div
            style={{
              padding: '30px 14px',
              textAlign: 'center',
              color: '#64748b',
              backgroundColor: '#ffffff',
              borderRadius: '6px',
              border: '1px dashed #cbd5e1',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px'
            }}
            role="status"
          >
            <div style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>
              {emptyMessage || 'No financial records available.'}
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>
              Transactions will appear here once orders are confirmed or posted.
            </div>
            {onRetry && (
              <button type="button"
                onClick={onRetry}
                style={{ marginTop: '8px', fontSize: '11px' }}
              >
                Refresh
              </button>
            )}
          </div>
        );
      }

      return null;
    }
     return { AnalyticsHeader, CategoryVisualizer, MonthlyTrendVisualizer, AnnualComparisonVisualizer, CohortLifetimeVisualizer, AnalyticsStateView };
  }, []);

  const [attempt, retry] = useState(0);
  const [report, setReport] = useState(null);
  const [selectedItemKey, setSelectedItemKey] = useState(null);
  const loadData = () => retry(n => n + 1);
  const currentMetric = metric;
  const errorMessage = report?.error;
  const displayData = report?.metric === metric && report.data ? report.data : [];
  const status = report?.metric !== metric ? 'loading' : errorMessage ? 'error' : 'ready';

  const batchSize = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 5000;

  // Keep each standalone component self-contained. Consume a page before fetching the next.
  async function readPages(cancelled, entity, columns, filter, consume) {
    let start = 0;
    let total = 0;
    const boundaries = new Set();
    do {
      if (cancelled()) return;
      const result = await utilities.rv.RunView({
        EntityName: entity, Fields: ['ID', ...columns], ExtraFilter: filter,
        OrderBy: 'ID', StartRow: start, MaxRows: batchSize, ResultType: 'simple'
      });
      if (cancelled()) return;
      if (!result?.Success) throw new Error(result?.ErrorMessage || 'Unable to load ' + entity);
      const rows = result.Results || [];
      if (!total && result.TotalRowCount > 0) total = result.TotalRowCount;
      if (!rows.length) {
        if (start < total) throw new Error('Results ended early for ' + entity);
        return;
      }
      const first = rows[0].ID;
      if (!first || boundaries.has(first)) throw new Error('Pagination did not advance for ' + entity);
      boundaries.add(first);
      rows.forEach(consume);
      start += rows.length;
      if (!total && rows.length < batchSize) return;
    } while (!total || start < total);
  }

  const key = id => String(id || '').toLowerCase();

  async function loadFinance(cancelled) {
    const orders = 'MJ_BizApps_Orders: ';
    const eligible = "Status IN ('Confirmed','Posted','Fulfilled') AND OrderType = 'Sale'";
    const month = value => {
      const date = value && new Date(value);
      return date && Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 7) : null;
    };
    const buckets = new Map();
    const add = (map, id, amount) => map.set(id, (map.get(id) || 0) + Number(amount || 0));
    const when = (a, b) => a.period.localeCompare(b.period);

    if (currentMetric === 'monthly' || currentMetric === 'annual') {
      await readPages(cancelled, orders + 'Order Headers', ['OrderDate', 'TotalGross'], eligible, order => {
        const period = month(order.OrderDate);
        if (!period) return;
        const entry = buckets.get(period) || { period, revenue: 0, orderCount: 0 };
        entry.revenue += Number(order.TotalGross || 0);
        entry.orderCount++;
        buckets.set(period, entry);
      });
      if (cancelled()) return;
      const months = Array.from(buckets.values()).sort(when);
      if (currentMetric === 'monthly') return months;
      return months.reverse().map(({ period, revenue }) => {
        const prior = buckets.get((Number(period.slice(0, 4)) - 1) + period.slice(4));
        const dollarDelta = prior ? revenue - prior.revenue : null;
        return { period, currentRevenue: revenue, priorRevenue: prior?.revenue ?? null, dollarDelta,
          percentDelta: prior?.revenue ? dollarDelta * 100 / prior.revenue : null };
      });
    }

    if (currentMetric === 'lifetime') {
      const spend = new Map();
      await readPages(cancelled, orders + 'Order Headers', ['BillToPersonID', 'TotalGross'], eligible, order => {
        if (order.BillToPersonID) add(spend, key(order.BillToPersonID), order.TotalGross);
      });
      await readPages(cancelled, 'MoreCheese: Member Profiles', ['PersonID', 'JoinDate'], '', profile => {
        const cohortYear = month(profile.JoinDate)?.slice(0, 4);
        if (!cohortYear) return;
        const entry = buckets.get(cohortYear) || { cohortYear, totalSpend: 0, memberCount: 0 };
        entry.memberCount++;
        entry.totalSpend += spend.get(key(profile.PersonID)) || 0;
        buckets.set(cohortYear, entry);
      });
      if (cancelled()) return;
      return Array.from(buckets.values(), entry => ({ ...entry, averageLtv: entry.totalSpend / entry.memberCount }))
        .sort((a, b) => a.cohortYear.localeCompare(b.cohortYear));
    }

    const trend = currentMetric === 'duesTrend';
    const headers = new Map();
    await readPages(cancelled, orders + 'Order Headers', trend ? ['OrderDate'] : [], eligible, order => {
      headers.set(key(order.ID), trend ? month(order.OrderDate) : true);
    });
    if (cancelled()) return;
    if (!headers.size) return [];
    const products = new Map();
    const fields = currentMetric === 'dues' ? ['ProductCategory', 'Name'] : ['ProductCategory'];
    await readPages(cancelled, orders + 'Products', fields, '', product => {
      if (currentMetric !== 'category' && !/membership/i.test(product.ProductCategory)) return;
      const label = currentMetric === 'dues' ? product.Name : product.ProductCategory;
      products.set(key(product.ID), label || 'Unclassified');
    });
    await readPages(cancelled, orders + 'Order Lines', ['OrderHeaderID', 'ProductID', 'LineTotalNet'],
      'IsRollupParent = 0', line => {
        const header = headers.get(key(line.OrderHeaderID));
        const product = products.get(key(line.ProductID));
        if (!header || (!product && currentMetric !== 'category')) return;
        add(buckets, trend ? header : product || 'Unclassified', line.LineTotalNet);
      });
    if (cancelled()) return;
    if (trend) return Array.from(buckets, ([period, revenue]) => ({ period, revenue })).sort(when);
    const total = Array.from(buckets.values()).reduce((sum, value) => sum + value, 0);
    return Array.from(buckets, ([label, amount]) => ({
      key: label, label, amount, percentage: total > 0 ? amount * 100 / total : 0
    })).sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));
  }

  useEffect(() => {
    let cancelled = false;
    setSelectedItemKey(null);
    setReport(null);
    loadFinance(() => cancelled).then(data => {
      if (!cancelled) setReport({ metric, data });
    }, err => {
      if (!cancelled) setReport({ metric, error: err?.message || 'Unable to load financial data.' });
    });
    return () => { cancelled = true; };
  }, [metric, batchSize, utilities.rv, attempt]);

  // Derived aggregate KPI headline metric
  const { totalKpiValue, totalKpiLabel } = useMemo(() => {
    if (!displayData || displayData.length === 0) {
      return { totalKpiValue: null, totalKpiLabel: null };
    }

    if (metric === 'category') {
      const sum = displayData.reduce((acc, it) => acc + (it.amount || 0), 0);
      return { totalKpiValue: sum, totalKpiLabel: 'Total Net Revenue' };
    }
    if (metric === 'dues') {
      const sum = displayData.reduce((acc, it) => acc + (it.amount || 0), 0);
      return { totalKpiValue: sum, totalKpiLabel: 'Net Membership Revenue' };
    }
    if (metric === 'monthly') {
      const sum = displayData.reduce((acc, it) => acc + (it.revenue || 0), 0);
      return { totalKpiValue: sum, totalKpiLabel: 'Total Gross Sales' };
    }
    if (metric === 'annual') {
      const sum = displayData.reduce((acc, it) => acc + (it.currentRevenue || 0), 0);
      return { totalKpiValue: sum, totalKpiLabel: 'Total gross sales' };
    }
    if (metric === 'duesTrend') {
      const sum = displayData.reduce((acc, it) => acc + (it.revenue || 0), 0);
      return { totalKpiValue: sum, totalKpiLabel: 'Net Membership Revenue' };
    }
    if (metric === 'lifetime') {
      const totalSpend = displayData.reduce((acc, it) => acc + (it.totalSpend || 0), 0);
      const totalMembers = displayData.reduce((acc, it) => acc + (it.memberCount || 0), 0);
      const avg = totalMembers > 0 ? totalSpend / totalMembers : 0;
      return { totalKpiValue: avg, totalKpiLabel: 'Gross sales per member' };
    }

    return { totalKpiValue: null, totalKpiLabel: null };
  }, [metric, displayData]);

  // Handle item selection and notify host listeners
  const handleItemSelect = (itemKey, itemPayload) => {
    const nextKey = selectedItemKey === itemKey ? null : itemKey;
    setSelectedItemKey(nextKey);
    if (onItemSelect) {
      onItemSelect(nextKey ? itemPayload : null);
    }
  };

  // Human-readable titles mapped to mode prop
  const modeDisplayMap = {
    category: 'Category',
    monthly: 'Monthly',
    annual: 'Year over year',
    dues: 'Memberships',
    duesTrend: 'Dues Trend',
    lifetime: 'Member LTV'
  };

  const activeModeTitle = modeDisplayMap[metric] || 'Category';

  React.useEffect(() => {
    callbacks?.RegisterMethod?.('getCurrentDataState', () => { if (status === 'loading' || !displayData || displayData.length === 0) return undefined; const sortDef = (metric === 'category' || metric === 'dues') ? [{ field: 'amount', direction: 'desc' }] : metric === 'annual' ? [{ field: 'period', direction: 'desc' }] : metric === 'lifetime' ? [{ field: 'cohortYear', direction: 'asc' }] : [{ field: 'period', direction: 'asc' }]; const selectedIdx = selectedItemKey ? displayData.findIndex(r => (r.key || r.period || r.cohortYear) === selectedItemKey) : -1; return { tables: [{ name: 'finance_metrics', columns: Object.keys(displayData[0] || {}).map(f => ({ field: f })), rows: displayData, sorting: sortDef, selectedRows: selectedItemKey ? [{ rowIndex: selectedIdx, rowKey: selectedItemKey }] : [], metadata: { rowCount: displayData.length, totalAvailableRowCount: displayData.length, filters: { metric: metric, statusFilter: 'Confirmed, Posted, Fulfilled', orderType: 'Sale' } } }], activeTab: metric, title: 'Finance Analytics - ' + activeModeTitle, computations: totalKpiValue !== null ? [{ name: totalKpiLabel || 'KPI Total', value: totalKpiValue }] : [] }; });
    callbacks?.RegisterMethod?.('setDataState', (snap) => { const t = snap?.tables?.find(tbl => tbl.name === 'finance_metrics') || snap?.tables?.[0]; if (!t) return false; if (t.selectedRows?.[0]?.rowKey !== undefined) { setSelectedItemKey(t.selectedRows[0].rowKey); } else { setSelectedItemKey(null); } return true; });
    return () => {
      callbacks?.UnregisterMethod?.('getCurrentDataState');
      callbacks?.UnregisterMethod?.('setDataState');
    };
  }, [callbacks, status, displayData, metric, selectedItemKey, activeModeTitle, totalKpiValue, totalKpiLabel, setSelectedItemKey]);

  return (
    <div
      className={className}
      style={{
        fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        width: '100%',
        maxWidth:'100%',
        minWidth: 0, maxHeight: '100%', overflow:'auto',
        border: '1px solid var(--mj-border-subtle, #cbd5e1)',
        borderRadius: '8px',
        backgroundColor: '#ffffff',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
        boxSizing: 'border-box',
        ...style
      }}
    >
      {/* Header bar with title, mode pill, and summary total revenue */}
      <AnalyticsHeader
        title="Finance Analytics"
        mode={activeModeTitle}
        totalRevenue={totalKpiValue}
        totalLabel={totalKpiLabel}
      />

      {/* Main body: renders loading, error, empty, or the active visualizer */}
      <div style={{ padding: '12px', backgroundColor: '#f8fafc' }}>
        {status === 'loading' && (
          <AnalyticsStateView
            status="loading"
          />
        )}

        {status === 'error' && (
          <AnalyticsStateView
            status="error"
            errorMessage={errorMessage}
            onRetry={loadData}
          />
        )}

        {status === 'ready' && displayData.length === 0 && (
          <AnalyticsStateView
            status="empty"
            emptyMessage="No financial data available for this view."
            onRetry={loadData}
          />
        )}

        {status === 'ready' && displayData.length > 0 && (
          <>
            {(metric === 'category' || metric === 'dues') && (
              <CategoryVisualizer
                items={displayData}
                selectedKey={selectedItemKey}
                onSelect={(item) => handleItemSelect(item.key, item)}
              />
            )}

            {(metric === 'monthly' || metric === 'duesTrend') && (
              <MonthlyTrendVisualizer
                data={displayData}
                isDuesTrend={metric === 'duesTrend'}
                selectedKey={selectedItemKey}
                onSelect={(item) => handleItemSelect(item.period, item)}
              />
            )}

            {metric === 'annual' && (
              <AnnualComparisonVisualizer
                comparisons={displayData}
                selectedKey={selectedItemKey}
                onSelect={(item) => handleItemSelect(item.period, item)}
              />
            )}

            {metric === 'lifetime' && (
              <CohortLifetimeVisualizer
                cohorts={displayData}
                selectedKey={selectedItemKey}
                onSelect={(item) => handleItemSelect(item.cohortYear, item)}
              />
            )}
          </>
        )}

      </div>
    </div>
  );
}
