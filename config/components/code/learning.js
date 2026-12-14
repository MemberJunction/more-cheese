// EventsLearning - Prop-driven multi-panel analytics widget for learning and event operations
function EventsLearning({
  utilities,
  callbacks,
  metric = 'events',
  pageSize = 1000,
  className,
  style,
  onMetricLoaded,
  onItemClick
}) {
  const { useState, useEffect, useRef } = React;
  const { EventScheduleList, QuarterlyAttendanceChart, CompletionTrendsChart, TopCoursesChart, CourseDurationChart } = React.useMemo(() => {
    function interaction(onItemClick, selection) {
      if (!onItemClick) return {};
      return {
        role: 'button', tabIndex: 0,
        onClick: () => onItemClick(selection),
        onKeyDown(event) {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          onItemClick(selection);
        }
      };
    }

    // EventScheduleList - Renders chronological event schedule with capacity pills and temporal fallback banner (DISPLAY.1)
    function EventScheduleList({
      events = [],
      isPastFallback = false,
      onItemClick
    }) {
      // Empty state handling
      if (!events || events.length === 0) {
        return (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--mj-text-secondary, #64748b)',
              fontSize: '13px',
              border: '1px dashed var(--mj-border-subtle, #e2e8f0)',
              borderRadius: '6px'
            }}
          >
            No scheduled events found in the event catalog.
          </div>
        );
      }

      // Format date and time for localized display
      const formatEventDateTime = (isoString) => {
        if (!isoString) return 'Date TBD';
        try {
          const d = new Date(isoString);
          if (isNaN(d.getTime())) return isoString;
          return d.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
          });
        } catch (e) {
          return isoString;
        }
      };

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {/* Fallback banner displayed if zero upcoming events were scheduled */}
          {isPastFallback && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                color: '#b45309',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <span style={{ fontWeight: 600 }}>Past Events (No Upcoming Scheduled)</span>
            </div>
          )}

          {/* Events Listing */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {events.map((event) => {
              const isPast = new Date(event.eventStartsAt).getTime() < Date.now();
              return (
                <div
                  key={event.id}
                  {...interaction(onItemClick, { id: event.id, label: event.name, name: event.name })}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '12px 14px',
                    borderRadius: '6px',
                    border: '1px solid var(--mj-border-subtle, #e2e8f0)',
                    backgroundColor: 'var(--mj-bg-surface, #ffffff)',
                    cursor: onItemClick ? 'pointer' : 'default',
                    transition: 'border-color 0.15s ease, transform 0.15s ease',
                    gap: '12px'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#93c5fd';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--mj-border-subtle, #e2e8f0)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: '14px',
                        fontWeight: 600,
                        color: 'var(--mj-text-primary, #1e293b)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                      title={event.name}
                    >
                      {event.name}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--mj-text-secondary, #64748b)' }}>
                      {formatEventDateTime(event.eventStartsAt)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {/* Status indicator */}
                    <span
                      style={{
                        fontSize: '11px',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: isPast ? '#f1f5f9' : '#dcfce7',
                        color: isPast ? '#64748b' : '#15803d',
                        fontWeight: 500
                      }}
                    >
                      {isPast ? 'Past' : 'Upcoming'}
                    </span>

                    {/* Capacity badge */}
                    <span
                      style={{
                        fontSize: '11px',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        backgroundColor: event.capacity != null ? '#eff6ff' : '#f8fafc',
                        color: event.capacity != null ? '#1d4ed8' : '#475569',
                        border: '1px solid #dbeafe',
                        fontWeight: 600
                      }}
                    >
                      {event.capacity != null ? `${event.capacity.toLocaleString()} spots` : 'Uncapped'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    // QuarterlyAttendanceChart - Vertical column chart for quarterly event check-ins (DISPLAY.2)
    function QuarterlyAttendanceChart({
      data = [],
      onItemClick
    }) {
      const [hoveredIndex, setHoveredIndex] = useState(null);

      if (!data || data.length === 0) {
        return (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--mj-text-secondary, #64748b)',
              fontSize: '13px',
              border: '1px dashed var(--mj-border-subtle, #e2e8f0)',
              borderRadius: '6px'
            }}
          >
            No quarterly attendance check-in records found.
          </div>
        );
      }

      // Calculate maximum attendance for proportional scaling
      const maxVal = Math.max(...data.map(d => d.attendeeCount || 0), 1);
      const chartHeight = 160;

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '12px', color: 'var(--mj-text-secondary, #64748b)', textAlign: 'right' }}>
            Total Quarters: {data.length}
          </div>

          {/* SVG Column Chart */}
          <div style={{ width: '100%', overflowX: 'auto', paddingBottom: '8px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: '12px',
                minHeight: `${chartHeight + 50}px`,
                paddingTop: '20px',
                borderBottom: '2px solid var(--mj-border-subtle, #cbd5e1)'
              }}
            >
              {data.map((item, idx) => {
                const barHeight = Math.max(8, (item.attendeeCount / maxVal) * chartHeight);
                const isHovered = hoveredIndex === idx;

                return (
                  <div
                    key={item.quarter}
                    {...interaction(onItemClick, { quarter: item.quarter, label: item.quarter, value: item.attendeeCount })}
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    style={{
                      flex: 1,
                      minWidth: '50px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      cursor: onItemClick ? 'pointer' : 'default',
                      position: 'relative'
                    }}
                  >
                    {/* Count label above bar */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: isHovered ? '#1d4ed8' : 'var(--mj-text-primary, #1e293b)',
                        marginBottom: '4px'
                      }}
                    >
                      {item.attendeeCount.toLocaleString()}
                    </span>

                    {/* Vertical column */}
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '42px',
                        height: `${barHeight}px`,
                        backgroundColor: isHovered ? '#2563eb' : '#3b82f6',
                        borderRadius: '4px 4px 0 0',
                        transition: 'all 0.2s ease',
                        boxShadow: isHovered ? '0 4px 10px rgba(37, 99, 235, 0.3)' : 'none'
                      }}
                    />

                    {/* Quarter Label */}
                    <span
                      style={{
                        fontSize: '11px',
                        color: isHovered ? '#1d4ed8' : 'var(--mj-text-secondary, #64748b)',
                        marginTop: '8px',
                        fontWeight: isHovered ? 600 : 400,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {item.quarter}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }
    // CompletionTrendsChart - Responsive trend line and area visualization for monthly course completions (DISPLAY.3)
    function CompletionTrendsChart({
      data = [],
      onItemClick
    }) {
      const gradientID = React.useId();
      const containerRef = useRef(null);
      const [dimensions, setDimensions] = useState({ width: 500, height: 180 });
      const [hoveredPoint, setHoveredPoint] = useState(null);

      // ResizeObserver to ensure SVG responsiveness
      useEffect(() => {
        if (!containerRef.current || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver((entries) => {
          if (entries[0]) {
            const { width } = entries[0].contentRect;
            if (width > 0) {
              setDimensions(prev => ({ ...prev, width }));
            }
          }
        });
        observer.observe(containerRef.current);
        return () => observer.disconnect();
      }, []);

      if (!data || data.length === 0) {
        return (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--mj-text-secondary, #64748b)',
              fontSize: '13px',
              border: '1px dashed var(--mj-border-subtle, #e2e8f0)',
              borderRadius: '6px'
            }}
          >
            No completed course records available for trend analysis.
          </div>
        );
      }

      const { width, height } = dimensions;
      const margin = { top: 20, right: 32, bottom: 34, left: 36 };
      const innerWidth = Math.max(100, width - margin.left - margin.right);
      const innerHeight = Math.max(80, height - margin.top - margin.bottom);

      const maxVal = Math.max(...data.map(d => d.completionCount || 0), 1);
      const positions = new Map(data.map((d,i) => [d.month, data.length === 1 ? innerWidth/2 : i * innerWidth / (data.length - 1)]));
      const xScale = month => positions.get(month);
      const yScale = value => innerHeight * (1 - value / (maxVal * 1.15));
      const linePath = data.map((d, i) => (i ? 'L' : 'M') + xScale(d.month) + ',' + yScale(d.completionCount)).join(' ');
      const areaPath = linePath + ' L' + innerWidth + ',' + innerHeight + ' L0,' + innerHeight + ' Z';

      // Determine tick interval for X-axis labels to prevent overlap
      const tickStep = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerWidth / 62))));

      return (
        <div ref={containerRef} style={{ width: '100%', position: 'relative' }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            Latest month · {data[data.length - 1].month} · {data[data.length - 1].completionCount.toLocaleString()} completions
          </div>
          <svg
            width={width}
            height={height}
            style={{ overflow: 'visible', display: 'block' }}
          >
            <defs>
              <linearGradient id={gradientID} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.02" />
              </linearGradient>
            </defs>

            <g transform={`translate(${margin.left},${margin.top})`}>
              {/* Horizontal grid guide lines */}
              {[0, 0.5, 1].map((pct) => {
                const yPos = innerHeight * pct;
                return (
                  <line
                    key={pct}
                    x1={0}
                    y1={yPos}
                    x2={innerWidth}
                    y2={yPos}
                    stroke="#f1f5f9"
                    strokeWidth={1}
                  />
                );
              })}

              {/* Shaded Area */}
              <path d={areaPath} fill={'url(#' + gradientID + ')'} />

              {/* Stroke Trend Line */}
              <path
                d={linePath}
                fill="none"
                stroke="#2563eb"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Data Points */}
              {data.map((d) => {
                const cx = xScale(d.month);
                const cy = yScale(d.completionCount);
                const isHovered = hoveredPoint?.month === d.month;

                return (
                  <g key={d.month}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHovered ? 6 : 4}
                      fill={isHovered ? '#1d4ed8' : '#3b82f6'}
                      stroke="#ffffff"
                      strokeWidth={2}
                      style={{ cursor: onItemClick ? 'pointer' : 'default', transition: 'all 0.15s ease' }}
                      {...interaction(onItemClick, { month: d.month, label: d.month, value: d.completionCount })}
                      tabIndex={0}
                      aria-label={d.month + ': ' + d.completionCount + ' completions'}
                      onFocus={() => setHoveredPoint(d)}
                      onBlur={() => setHoveredPoint(null)}
                      onMouseEnter={() => setHoveredPoint(d)}
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                  </g>
                );
              })}

              {/* X Axis Labels */}
              {data.map((d, index) => {
                if (index !== data.length - 1 && (index % tickStep !== 0 || (data.length - 1 - index) * innerWidth / (data.length - 1) < 50)) return null;
                const x = xScale(d.month);
                return (
                  <text
                    key={d.month}
                    x={x}
                    y={innerHeight + 18}
                    fontSize={10}
                    fill="#64748b"
                    textAnchor="middle"
                  >
                    {d.month}
                  </text>
                );
              })}
            </g>
          </svg>

          {/* Floating Tooltip */}
          {hoveredPoint && (
            <div
              style={{
                position: 'absolute',
                top: '8px',
                right: '12px',
                backgroundColor: '#1e293b',
                color: '#ffffff',
                padding: '4px 10px',
                borderRadius: '4px',
                fontSize: '11px',
                fontWeight: 600,
                pointerEvents: 'none',
                boxShadow: '0 2px 6px rgba(0,0,0,0.15)'
              }}
            >
              {hoveredPoint.month}: {hoveredPoint.completionCount.toLocaleString()} completions
            </div>
          )}
        </div>
      );
    }
    // TopCoursesChart - Descending horizontal ranking bars for course popularity and enrollments (DISPLAY.4)
    function TopCoursesChart({
      data = [],
      onItemClick
    }) {
      const [hoveredCourse, setHoveredCourse] = useState(null);

      if (!data || data.length === 0) {
        return (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--mj-text-secondary, #64748b)',
              fontSize: '13px',
              border: '1px dashed var(--mj-border-subtle, #e2e8f0)',
              borderRadius: '6px'
            }}
          >
            No course enrollment data found.
          </div>
        );
      }

      // Calculate highest enrollment for bar width normalization
      const maxEnrollment = Math.max(...data.map(d => d.totalEnrolled || 0), 1);

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '12px', color: 'var(--mj-text-secondary, #64748b)' }}>
            Ranked by Total Student Registrations (Top {data.length})
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {data.map((course) => {
              const widthPct = Math.max(4, (course.totalEnrolled / maxEnrollment) * 100);
              const isHovered = hoveredCourse === course.courseTitle;

              return (
                <div
                  key={course.courseTitle}
                  {...interaction(onItemClick, { courseTitle: course.courseTitle, label: course.courseTitle, value: course.totalEnrolled })}
                  onMouseEnter={() => setHoveredCourse(course.courseTitle)}
                  onMouseLeave={() => setHoveredCourse(null)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    backgroundColor: isHovered ? '#f8fafc' : 'transparent',
                    cursor: onItemClick ? 'pointer' : 'default',
                    transition: 'background-color 0.15s ease'
                  }}
                >
                  {/* Course Title and Count Badge */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: isHovered ? '#1d4ed8' : 'var(--mj-text-primary, #1e293b)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                      title={course.courseTitle}
                    >
                      {course.courseTitle}
                    </span>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 700,
                        color: isHovered ? '#1d4ed8' : '#475569',
                        flexShrink: 0
                      }}
                    >
                      {course.totalEnrolled.toLocaleString()}
                    </span>
                  </div>

                  {/* Horizontal Bar Track */}
                  <div
                    style={{
                      width: '100%',
                      height: '8px',
                      backgroundColor: '#e2e8f0',
                      borderRadius: '4px',
                      overflow: 'hidden'
                    }}
                  >
                    <div
                      style={{
                        width: `${widthPct}%`,
                        height: '100%',
                        backgroundColor: isHovered ? '#2563eb' : '#3b82f6',
                        borderRadius: '4px',
                        transition: 'width 0.3s ease, background-color 0.15s ease'
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    // CourseDurationChart - Ascending bar chart grouped by curriculum duration in weeks (DISPLAY.5)
    function CourseDurationChart({
      data = [],
      onItemClick
    }) {
      const [hoveredWeeks, setHoveredWeeks] = useState(null);

      if (!data || data.length === 0) {
        return (
          <div
            style={{
              padding: '32px 16px',
              textAlign: 'center',
              color: 'var(--mj-text-secondary, #64748b)',
              fontSize: '13px',
              border: '1px dashed var(--mj-border-subtle, #e2e8f0)',
              borderRadius: '6px'
            }}
          >
            No course duration records found in the catalog.
          </div>
        );
      }

      // Find max offerings count for height scaling
      const maxOfferings = Math.max(...data.map(d => d.offeringsCount || 0), 1);
      const chartHeight = 150;

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ fontSize: '12px', color: 'var(--mj-text-secondary, #64748b)', textAlign: 'right' }}>
            Distinct Durations: {data.length}
          </div>

          {/* Ascending Duration Bars */}
          <div style={{ width: '100%', overflowX: 'auto', paddingBottom: '8px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-end',
                gap: '16px',
                minHeight: `${chartHeight + 45}px`,
                paddingTop: '20px',
                borderBottom: '2px solid var(--mj-border-subtle, #cbd5e1)'
              }}
            >
              {data.map((item) => {
                const barHeight = Math.max(10, (item.offeringsCount / maxOfferings) * chartHeight);
                const isHovered = hoveredWeeks === item.durationWeeks;

                return (
                  <div
                    key={item.durationWeeks}
                    {...interaction(onItemClick, {
                      durationWeeks: item.durationWeeks,
                      label: `${item.durationWeeks} Weeks`,
                      value: item.offeringsCount
                    })}
                    onMouseEnter={() => setHoveredWeeks(item.durationWeeks)}
                    onMouseLeave={() => setHoveredWeeks(null)}
                    style={{
                      flex: 1,
                      minWidth: '55px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      cursor: onItemClick ? 'pointer' : 'default',
                      position: 'relative'
                    }}
                  >
                    {/* Offering Count label above bar */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: isHovered ? '#0f766e' : 'var(--mj-text-primary, #1e293b)',
                        marginBottom: '4px'
                      }}
                    >
                      {item.offeringsCount}
                    </span>

                    {/* Vertical Bar */}
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '44px',
                        height: `${barHeight}px`,
                        backgroundColor: isHovered ? '#0d9488' : '#14b8a6',
                        borderRadius: '4px 4px 0 0',
                        transition: 'all 0.2s ease',
                        boxShadow: isHovered ? '0 4px 10px rgba(13, 148, 136, 0.3)' : 'none'
                      }}
                    />

                    {/* Week Label */}
                    <span
                      style={{
                        fontSize: '11px',
                        color: isHovered ? '#0f766e' : 'var(--mj-text-secondary, #64748b)',
                        marginTop: '8px',
                        fontWeight: isHovered ? 600 : 400,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {item.durationWeeks} {item.durationWeeks === 1 ? 'Week' : 'Weeks'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      );
    }
    return { EventScheduleList, QuarterlyAttendanceChart, CompletionTrendsChart, TopCoursesChart, CourseDurationChart };
  }, []);

  const [currentMetric, setCurrentMetric] = useState(metric);
  const [retryCount, setRetryCount] = useState(0);
  const [report, setReport] = useState(null);
  const isLoading = !report || report.metric !== currentMetric;
  const { rows = [], error, isPastFallback } = report || {};
  const onMetricLoadedRef = useRef(onMetricLoaded);
  onMetricLoadedRef.current = onMetricLoaded;
  useEffect(() => setCurrentMetric(metric), [metric]);

  const batchSize = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 1000;

  // Fold batches into buckets. Only the schedule needs individual records for display.
  async function loadLearning(cancelled) {
    const sources = {
      events: ['MJ_BizApps_Orders: Event Products', ['Name', 'EventStartsAt', 'Capacity']],
      attendance: ['MJ_BizApps_Orders: Event Order Lines', ['CheckInAt'], "AttendanceStatus = 'Attended' AND CheckInAt IS NOT NULL"],
      completions: ['MoreCheese: Course Enrollments', ['CompletedOn'], 'CompletedOn IS NOT NULL'],
      courses: ['MoreCheese: Course Enrollments', ['Course']],
      duration: ['MoreCheese: Courses', ['DurationWeeks']]
    };
    const [entity, fields, filter = ''] = sources[currentMetric] || [];
    if (!entity) throw new Error('Unknown learning metric');
    const counts = new Map();
    const upcoming = [];
    const past = [];
    const now = Date.now();
    function add(row) {
      let key;
      if (currentMetric === 'events') {
        if (!row.EventStartsAt) return;
        const when = new Date(row.EventStartsAt);
        if (!Number.isFinite(when.getTime())) return;
        (when.getTime() >= now ? upcoming : past).push({
          id: row.ID, name: row.Name || 'Untitled Event', eventStartsAt: when.toISOString(),
          capacity: row.Capacity == null ? null : Number(row.Capacity)
        });
        return;
      }
      if (currentMetric === 'courses') {
        key = row.Course?.replace(/\s*\([^()]* cohort\)$/i, '').trim();
        if (!key) return;
      } else if (currentMetric === 'duration') {
        key = Number(row.DurationWeeks);
        if (row.DurationWeeks == null || !Number.isFinite(key)) return;
      } else {
        const raw = currentMetric === 'attendance' ? row.CheckInAt : row.CompletedOn;
        if (!raw) return;
        const date = new Date(raw);
        if (!Number.isFinite(date.getTime())) return;
        key = currentMetric === 'attendance'
          ? date.getUTCFullYear() + '-Q' + (Math.floor(date.getUTCMonth() / 3) + 1)
          : date.toISOString().slice(0, 7);
      }
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    const boundaries = new Set();
    let loaded = 0;
    let total = 0;
    do {
      const result = await utilities.rv.RunView({
        EntityName: entity, Fields: ['ID', ...fields], ExtraFilter: filter, OrderBy: 'ID',
        StartRow: loaded, MaxRows: batchSize, ResultType: 'simple'
      });
      if (cancelled()) return;
      if (!result?.Success) throw new Error(result?.ErrorMessage || 'Unable to load ' + entity);
      const batch = result.Results || [];
      if (!total && result.TotalRowCount > 0) total = result.TotalRowCount;
      if (!batch.length) {
        if (loaded < total) throw new Error('Results ended early for ' + entity);
        break;
      }
      const first = batch[0].ID;
      if (!first || boundaries.has(first)) throw new Error('Pagination did not advance for ' + entity);
      boundaries.add(first);
      batch.forEach(add);
      loaded += batch.length;
      if (!total && batch.length < batchSize) break;
    } while (!total || loaded < total);

    const keys = Array.from(counts.keys());
    const isPastFallback = currentMetric === 'events' && !upcoming.length && past.length > 0;
    let rows;
    switch (currentMetric) {
      case 'events':
        rows = isPastFallback
          ? past.sort((a, b) => b.eventStartsAt.localeCompare(a.eventStartsAt))
          : upcoming.sort((a, b) => a.eventStartsAt.localeCompare(b.eventStartsAt));
        break;
      case 'attendance':
        rows = keys.sort().map(quarter => ({ quarter, attendeeCount: counts.get(quarter) }));
        break;
      case 'completions':
        rows = keys.sort().map(month => ({ month, completionCount: counts.get(month) }));
        break;
      case 'courses':
        rows = keys.sort((a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b))
          .map(courseTitle => ({ courseTitle, totalEnrolled: counts.get(courseTitle) }));
        break;
      case 'duration':
        rows = keys.sort((a, b) => a - b)
          .map(durationWeeks => ({ durationWeeks, offeringsCount: counts.get(durationWeeks) }));
        break;
    }
    return { metric: currentMetric, rows, isPastFallback, totalRecords: loaded };
  }

  useEffect(() => {
    let cancelled = false;
    setReport(null);
    loadLearning(() => cancelled).then(data => {
      if (cancelled) return;
      setReport(data);
      onMetricLoadedRef.current?.({
        metric: currentMetric, totalRecords: data.totalRecords, aggregatedCount: data.rows.length
      });
    }, err => {
      if (!cancelled) setReport({ metric: currentMetric, error: err?.message || 'Failed to load data.' });
    });
    return () => { cancelled = true; };
  }, [currentMetric, retryCount, batchSize, utilities.rv]);

  const handleItemClick = onItemClick ? selection => onItemClick({ metric: currentMetric, ...selection }) : undefined;
  const metricTitles = {
    events: 'Event Schedule',
    attendance: 'Quarterly Event Attendance',
    completions: 'Course Completion Trends',
    courses: 'Top Courses & Enrollment',
    duration: 'Course Offerings by Duration'
  };

  useEffect(() => {
    if (!callbacks?.RegisterMethod) return;
    callbacks.RegisterMethod('getCurrentDataState', () => {
      if (isLoading || !rows.length) return undefined;
      return { title: metricTitles[currentMetric], activeTab: currentMetric, tables: [{
        name: currentMetric, rows, columns: Object.keys(rows[0]).map(field => ({ field })),
        metadata: { rowCount: rows.length, totalAvailableRowCount: report.totalRecords, activeMetric: currentMetric, isPastFallback }
      }] };
    });
    callbacks.RegisterMethod('setDataState', snapshot => {
      const table = snapshot?.tables?.[0];
      const next = table?.metadata?.activeMetric || table?.name || snapshot?.activeTab;
      if (!Object.hasOwn(metricTitles, next)) return false;
      setCurrentMetric(next);
      return true;
    });
    return () => {
      callbacks.UnregisterMethod?.('getCurrentDataState');
      callbacks.UnregisterMethod?.('setDataState');
    };
  }, [callbacks, currentMetric, report]);

  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '16px',
        padding: '16px',
        background: 'var(--mj-bg-surface, #ffffff)',
        color: 'var(--mj-text-primary, #1e293b)',
        borderRadius: '8px',
        border: '1px solid var(--mj-border-subtle, #e2e8f0)',
        boxSizing: 'border-box',
        minWidth: 0, maxHeight:'100%', overflow:'auto',
        ...style
      }}
    >
      {/* Header bar indicating active analytical context */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid var(--mj-border-subtle, #e2e8f0)',
          paddingBottom: '10px'
        }}
      >
        <div>
          <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--mj-text-primary, #1e293b)' }}>
            {metricTitles[currentMetric] || 'Analytics Panel'}
          </div>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 16px', gap: '12px' }}>

          <span role="status" style={{ fontSize: '13px', color: 'var(--mj-text-secondary, #64748b)' }}>
            Loading {metricTitles[currentMetric] || 'metric data'}...
          </span>
        </div>
      )}

      {/* Error / Retry Panel */}
      {!isLoading && error && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px' }}>
          <div role="alert">{error}</div>
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button"
              onClick={() => setRetryCount(prev => prev + 1)}
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Active Sub-View Analytical Panel */}
      {!isLoading && !error && (
        <div>
          {currentMetric === 'events' && (
            <EventScheduleList
              events={rows}
              isPastFallback={isPastFallback}
              onItemClick={handleItemClick}
            />
          )}

          {currentMetric === 'attendance' && (
            <QuarterlyAttendanceChart
              data={rows}
              onItemClick={handleItemClick}
            />
          )}

          {currentMetric === 'completions' && (
            <CompletionTrendsChart
              data={rows}
              onItemClick={handleItemClick}
            />
          )}

          {currentMetric === 'courses' && (
            <TopCoursesChart
              data={rows}
              onItemClick={handleItemClick}
            />
          )}

          {currentMetric === 'duration' && (
            <CourseDurationChart
              data={rows}
              onItemClick={handleItemClick}
            />
          )}
        </div>
      )}
    </div>
  );
}
