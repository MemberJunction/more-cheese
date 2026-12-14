// MemberActivity - Standalone, host-configurable embedded activity visualizer
// Evaluates metric prop ('email' | 'timeline'), handles paged data retrieval,
// Set-based cross-entity matching, deduplication, and rendering.
function MemberActivity({
  utilities,
  styles,
  components,
  callbacks,
  savedUserSettings,
  onSaveUserSettings,
  metric = 'timeline'
}) {

  const {useState, useEffect} = React;
  const { EmailOutcomeView, ActivityTimelineView } = React.useMemo(() => {
// EmailOutcomeView - Renders proportional horizontal progress bars showing
// direct email outcome dispositions, record counts, percentages, and data note.
function EmailOutcomeView({
  utilities,
  styles,
  components,
  callbacks,
  savedUserSettings,
  onSaveUserSettings,
  outcomes = [],
  totalCount = 0
}) {
  // Helper mapping outcomes to cohesive semantic palette
  const getOutcomeColor = (outcomeName) => {
    const normalized = (outcomeName || '').toLowerCase().trim();
    if (normalized.includes('connected') || normalized.includes('interested') && !normalized.includes('not')) {
      return '#10b981'; // Emerald green
    }
    if (normalized.includes('voicemail')) {
      return '#3b82f6'; // Sky blue
    }
    if (normalized.includes('bounce') || normalized.includes('failed')) {
      return '#ef4444'; // Coral red
    }
    if (normalized.includes('noanswer') || normalized.includes('noshow') || normalized.includes('notinterested')) {
      return '#f59e0b'; // Amber
    }
    return '#64748b'; // Slate fallback
  };

  return (
    <div
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '6px',
        padding: '10px'
      }}
    >
      <div
        style={{
          fontSize: '12px',
          fontWeight: 600,
          color: '#334155',
          marginBottom: '8px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}
      >
        <span>Email Activity by Outcome</span>
        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 400 }}>
          Total: {totalCount}
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {outcomes.map((item) => {
          const fillColor = getOutcomeColor(item.outcome);
          const barWidthPercent = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0;

          return (
            <div key={item.outcome}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '11px',
                  color: '#475569',
                  marginBottom: '2px'
                }}
              >
                <span style={{ fontWeight: 500 }}>{item.outcome}</span>
                <span style={{ fontWeight: 600 }}>
                  {item.count} ({item.percentage}%)
                </span>
              </div>
              <div
                style={{
                  backgroundColor: '#e2e8f0',
                  borderRadius: '3px',
                  height: '10px',
                  overflow: 'hidden'
                }}
              >
                <div
                  style={{
                    backgroundColor: fillColor,
                    width: `${barWidthPercent}%`,
                    height: '100%',
                    transition: 'width 0.3s ease-in-out'
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          fontSize: '10px',
          color: '#94a3b8',
          fontStyle: 'italic',
          marginTop: '10px',
          borderTop: '1px dashed #e2e8f0',
          paddingTop: '6px'
        }}
      >
        Counts by recorded outcome. Opens and clicks are unavailable.
      </div>
    </div>
  );
}
// ActivityTimelineView - Renders chronological monthly SVG vertical trend columns
// with YYYY-MM period labels and summary metric badges for distinct activities and active members.
function ActivityTimelineView({
  utilities,
  styles,
  components,
  callbacks,
  savedUserSettings,
  onSaveUserSettings,
  timelineData = [],
  totalDistinctActivities = 0,
  activeMembersCount = 0
}) {
  // Determine highest monthly count to scale column heights proportionally
  const maxMonthlyCount = timelineData.reduce((max, bucket) => {
    return bucket.count > max ? bucket.count : max;
  }, 1);

  // SVG dimensions for native responsive rendering
  const svgWidth = Math.max(300, timelineData.length * 58);
  const svgHeight = 90;
  const baselineY = 75;
  const maxBarHeight = 65;

  const bucketCount = timelineData.length;
  // Compute bar positions dynamically based on number of periods
  const barSpacing = bucketCount > 0 ? (svgWidth - 20) / bucketCount : 0;
  const barWidth = Math.max(12, Math.min(28, barSpacing - 8));

  return (
    <div
      style={{
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '6px',
        padding: '10px'
      }}
    >
      <div
        style={{
          fontSize: '12px',
          fontWeight: 600,
          color: '#334155',
          marginBottom: '8px'
        }}
      >
        Member activity by month
      </div>

      {/* SVG Column Chart */}
      <div style={{ width: '100%', height: `${svgHeight}px` }}>
        <svg
          width="100%"
          height={svgHeight}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="none"
          style={{ display: 'block' }}
        >
          {/* Baseline horizontal axis */}
          <line
            x1="10"
            y1={baselineY}
            x2={svgWidth - 10}
            y2={baselineY}
            stroke="#cbd5e1"
            strokeWidth="1"
          />

          {/* Render proportional vertical columns */}
          {timelineData.map((bucket, index) => {
            const calculatedHeight = Math.max(
              4,
              Math.round((bucket.count / maxMonthlyCount) * maxBarHeight)
            );
            const x = 15 + index * barSpacing + (barSpacing - barWidth) / 2;
            const y = baselineY - calculatedHeight;

            return (
              <g key={bucket.period}>
                <title>{`${bucket.period}: ${bucket.count} activities`}</title>
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={calculatedHeight}
                  rx="2"
                  fill="#6366f1"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Period Axis Labels */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '11px',
          color: '#64748b',
          padding: '0 4px',
          marginTop: '2px',
          overflowX: 'hidden'
        }}
      >
        {[0, Math.floor(timelineData.length / 2), timelineData.length - 1].filter((i,k,a)=>a.indexOf(i)===k).map(i => <span key={i}>{timelineData[i]?.period}</span>)}
      </div>

      <details style={{fontSize:12,marginTop:10}}>
        <summary style={{cursor:'pointer'}}>Monthly activity counts</summary>
        {[...timelineData].reverse().map(b => <div key={b.period} style={{display:'flex',justifyContent:'space-between',padding:'4px 0'}}><span>{b.period}</span><strong>{b.count}</strong></div>)}
      </details>
      {/* Footer KPI Badges */}
      <div
        style={{
          fontSize: '10px',
          color: '#64748b',
          marginTop: '10px',
          borderTop: '1px solid #e2e8f0',
          paddingTop: '8px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '4px'
        }}
      >
        <span>
          Total Distinct Activities: <strong style={{ color: '#1e293b' }}>{totalDistinctActivities}</strong>
        </span>
        <span>
          Linked profiles: <strong style={{ color: '#1e293b' }}>{activeMembersCount}</strong>
        </span>
      </div>
    </div>
  );
}
 return { EmailOutcomeView, ActivityTimelineView };
}, []);
  // 1. Internal State definitions as specified in TDD
  const [activeMetric, setActiveMetric] = useState(metric === 'email' ? 'email' : 'timeline');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState(null);
  const [emailOutcomes, setEmailOutcomes] = useState([]);
  const [totalEmailCount, setTotalEmailCount] = useState(0);
  const [timelineBuckets, setTimelineBuckets] = useState([]);
  const [totalDistinctActivities, setTotalDistinctActivities] = useState(0);
  const [activeMembersCount, setActiveMembersCount] = useState(0);

  // Sync internal activeMetric state if the host metric prop updates
  useEffect(() => {
    setActiveMetric(metric === 'email' ? 'email' : 'timeline');
  }, [metric]);

  const [attempt, setAttempt] = useState(0);
  const currentMetric = activeMetric;
  const batchSize = 5000;

  async function loadActivity(cancelled) {
    async function read(entity, fields, filter, consume) {
      let offset = 0;
      let lastID;
      while (!cancelled()) {
        const result = await utilities.rv.RunView({
          EntityName: entity, Fields: ['ID', ...fields], OrderBy: 'ID',
          ExtraFilter: filter, StartRow: offset, MaxRows: batchSize, ResultType: 'simple'
        });
        if (cancelled()) return;
        if (!result?.Success) throw new Error('Failed to load activity data');
        const rows = result.Results || [];
        if (!rows.length) return;
        const finalID = rows[rows.length - 1].ID;
        if (!finalID || lastID === finalID) throw new Error('Activity pagination did not advance');
        lastID = finalID;
        rows.forEach(consume);
        offset += rows.length;
        if (result.TotalRowCount > 0 ? offset >= result.TotalRowCount : rows.length < batchSize) return;
      }
    }

    if (currentMetric === 'email') {
      const groups = new Map();
      let total = 0;
      await read('MJ_BizApps_Common: Activities', ['Outcome'], "ActivityType = 'Email'", row => {
        const label = row.Outcome?.trim() || 'Unspecified';
        groups.set(label, (groups.get(label) || 0) + 1);
        total++;
      });
      if (cancelled()) return;
      const outcomes = Array.from(groups, ([outcome, count]) => ({
        outcome, count, percentage: Math.round(100 * count / total)
      })).sort((a, b) => b.count - a.count || a.outcome.localeCompare(b.outcome));
      return { total, outcomes };
    }

    const members = new Set();
    const dates = new Map();
    await Promise.all([
      read('MoreCheese: Member Profiles', ['PersonID'], '', row => {
        if (row.PersonID) members.add(row.PersonID.toLowerCase());
      }),
      read('MJ_BizApps_Common: Activities', ['StartedAt'], '', row => {
        if (!row.StartedAt) return;
        const date = new Date(row.StartedAt);
        if (Number.isFinite(date.getTime())) dates.set(row.ID.toLowerCase(), date.toISOString().slice(0, 7));
      })
    ]);
    if (cancelled()) return;
    const people = new Set();
    const counts = new Map();
    let total = 0;
    await read('MJ_BizApps_Common: Activity Links', ['ActivityID', 'RecordUUID'],
      "Entity = 'MJ_BizApps_Common: People'", row => {
        const person = row.RecordUUID?.toLowerCase();
        if (!members.has(person)) return;
        people.add(person);
        const id = row.ActivityID?.toLowerCase();
        const period = dates.get(id);
        if (!period) return;
        // One activity can have multiple member links. Count it once.
        dates.delete(id);
        counts.set(period, (counts.get(period) || 0) + 1);
        total++;
      });
    if (cancelled()) return;
    const buckets = Array.from(counts, ([period, count]) => ({ period, count }))
      .sort((a, b) => a.period.localeCompare(b.period));
    return { buckets, total, members: people.size };
  }

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setErrorMessage(null);
    loadActivity(() => cancelled).then(result => {
      if (cancelled || !result) return;
      if (currentMetric === 'email') {
        setEmailOutcomes(result.outcomes);
        setTotalEmailCount(result.total);
      } else {
        setTimelineBuckets(result.buckets);
        setTotalDistinctActivities(result.total);
        setActiveMembersCount(result.members);
      }
    }).catch(() => {
      if (!cancelled) setErrorMessage('Unable to load activity data.');
    }).finally(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => { cancelled = true; };
  }, [currentMetric, attempt]);

  // Determine if active mode has no data to display
  const isEmpty =
    !isLoading &&
    !errorMessage &&
    ((activeMetric === 'email' && emailOutcomes.length === 0) ||
      (activeMetric === 'timeline' && timelineBuckets.length === 0));

  React.useEffect(() => {
    callbacks?.RegisterMethod?.('getCurrentDataState', () => { if (isLoading || errorMessage) return undefined; if (activeMetric === 'email') { if (!emailOutcomes || emailOutcomes.length === 0) return undefined; return { tables: [{ name: 'email_outcomes', columns: Object.keys(emailOutcomes[0] || {}).map(f => ({ field: f })), rows: emailOutcomes, metadata: { rowCount: emailOutcomes.length, filters: { metric: activeMetric }, totalAvailableRowCount: totalEmailCount, summary: { totalEmails: totalEmailCount } } }], title: 'Member Activity - Email Outcome' }; } else { if (!timelineBuckets || timelineBuckets.length === 0) return undefined; return { tables: [{ name: 'timeline_monthly_activities', columns: Object.keys(timelineBuckets[0] || {}).map(f => ({ field: f })), rows: timelineBuckets, metadata: { rowCount: timelineBuckets.length, filters: { metric: activeMetric }, totalAvailableRowCount: totalDistinctActivities, summary: { totalDistinctActivities, activeMembersCount } } }], title: 'Member Activity - Monthly Timeline' }; } });
    callbacks?.RegisterMethod?.('setDataState', (snap) => { const metric = snap?.tables?.[0]?.metadata?.filters?.metric; if (metric === 'email' || metric === 'timeline') { setActiveMetric(metric); } return true; });
  }, [isLoading, errorMessage, activeMetric, emailOutcomes, totalEmailCount, timelineBuckets, totalDistinctActivities, activeMembersCount, setActiveMetric]);

  return (
    <div
      style={{
        fontFamily: 'system-ui, -apple-system, sans-serif',
        maxWidth: '100%',
        minWidth: 0, maxHeight: '100%', overflow:'auto',
        width: '100%',
        boxSizing: 'border-box',
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        padding: '12px'
      }}
    >
      {/* Loading State */}
      {isLoading && (
        <div
          style={{
            padding: '24px 12px',
            textAlign: 'center',
            color: '#64748b',
            fontSize: '12px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <div
            style={{
              width: '20px',
              height: '20px',
              border: '2px solid #e2e8f0',
              borderTopColor: '#3b82f6',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite'
            }}
          />
          <span>Loading activity data...</span>
        </div>
      )}

      {/* Error State with Retry Button */}
      {!isLoading && errorMessage && (
        <div
          style={{
            padding: '12px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: '6px',
            color: '#b91c1c',
            fontSize: '12px',
            marginBottom: '8px'
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: '4px' }}>Unable to load activity data</div>
          <div style={{ fontSize: '11px', color: '#7f1d1d', marginBottom: '8px' }}>
            {errorMessage}
          </div>
          <button
            onClick={() => setAttempt(value => value + 1)}
            style={{
              backgroundColor: '#dc2626',
              color: '#ffffff',
              border: 'none',
              borderRadius: '4px',
              padding: '4px 10px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Empty State */}
      {isEmpty && (
        <div
          style={{
            padding: '24px 12px',
            textAlign: 'center',
            color: '#94a3b8',
            fontSize: '12px',
            backgroundColor: '#f8fafc',
            borderRadius: '6px',
            border: '1px dashed #cbd5e1'
          }}
        >
          No activity records found for this metric.
        </div>
      )}

      {/* Active Mode Presentation */}
      {!isLoading && !errorMessage && !isEmpty && (
        <div>
          {activeMetric === 'email' ? (
            <EmailOutcomeView
              utilities={utilities}
              styles={styles}
              components={components}
              callbacks={callbacks}
              savedUserSettings={savedUserSettings}
              onSaveUserSettings={onSaveUserSettings}
              outcomes={emailOutcomes}
              totalCount={totalEmailCount}
            />
          ) : (
            <ActivityTimelineView
              utilities={utilities}
              styles={styles}
              components={components}
              callbacks={callbacks}
              savedUserSettings={savedUserSettings}
              onSaveUserSettings={onSaveUserSettings}
              timelineData={timelineBuckets}
              totalDistinctActivities={totalDistinctActivities}
              activeMembersCount={activeMembersCount}
            />
          )}
        </div>
      )}
    </div>
  );
}
