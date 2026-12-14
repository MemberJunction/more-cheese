// MemberSignals - Root container orchestrating parallel data retrieval, in-memory join, and mode dispatch
function MemberSignals({ utilities, callbacks, savedUserSettings, onSaveUserSettings, metric = 'regions', pageSize = 5000, onMemberSelect, onRegionSelect }) {

  const {useState,useRef,useMemo,useCallback,useEffect} = React;
  const { RegionalSummaryView, EngagementMatrixView, TierParticipationView, LeaderboardRankingView, MemberCardList } = React.useMemo(() => {
    // RegionalSummaryView - Regional cards with proportional bars and drill-down list
    function RegionalSummaryView({
      mode,
      regionalStats = [],
      selectedRegion = null,
      drilldownMembers = [],
      onRegionSelect,
      onMemberClick
    }) {

      const [visibleCount,setVisibleCount] = React.useState(30);
      React.useEffect(()=>setVisibleCount(30),[selectedRegion]);
      // Maximum value for proportional SVG bar calculation
      const maxVal = React.useMemo(() => {
        if (!regionalStats.length) return 1;
        if (mode === 'regions') {
          return Math.max(...regionalStats.map(r => r.avgActivity), 0.1);
        }
        return Math.max(...regionalStats.map(r => r.memberCount), 1);
      }, [regionalStats, mode]);

      const regionFullNames = {
        NA: 'North America',
        EU: 'Europe',
        RoW: 'Rest of World'
      };

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{
            fontSize: '11px',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: '#64748b',
            fontWeight: 700
          }}>
            {mode === 'regions'
              ? 'Avg Activity Per Member (Events + Courses)'
              : 'Member Profiles by Geographic Region'}
          </div>

          {/* Regional Comparison Cards */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {regionalStats.map(stat => {
              const isSelected = selectedRegion === stat.region;
              const displayVal = mode === 'regions' ? `${stat.avgActivity} avg` : `${stat.memberCount} members`;
              const barPct = mode === 'regions'
                ? Math.min(100, Math.round((stat.avgActivity / maxVal) * 100))
                : Math.min(100, Math.round((stat.memberCount / maxVal) * 100));

              const fullName = regionFullNames[stat.region] || stat.region;

              return (
                <div
                  key={stat.region}
                  role="button"
                  tabIndex={0}
                  onClick={() => onRegionSelect && onRegionSelect(stat.region)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onRegionSelect && onRegionSelect(stat.region);
                    }
                  }}
                  style={{
                    backgroundColor: isSelected ? '#eff6ff' : '#f8fafc',
                    border: isSelected ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                    borderRadius: '6px',
                    padding: '8px 10px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '5px'
                  }}>
                    <span style={{
                      fontWeight: 600,
                      fontSize: '12px',
                      color: isSelected ? '#1e40af' : '#1e293b'
                    }}>
                      {stat.region} <span style={{ fontWeight: 400, color: '#64748b' }}>({fullName})</span>
                    </span>
                    <span style={{
                      fontWeight: 700,
                      fontSize: '12px',
                      color: isSelected ? '#1e3a8a' : '#0f172a'
                    }}>
                      {displayVal}
                    </span>
                  </div>

                  {/* Proportional comparison bar */}
                  <div style={{
                    width: '100%',
                    height: '8px',
                    borderRadius: '4px',
                    backgroundColor: isSelected ? '#dbeafe' : '#e2e8f0',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      width: `${barPct}%`,
                      height: '100%',
                      backgroundColor: isSelected ? '#2563eb' : '#64748b',
                      borderRadius: '4px',
                      transition: 'width 0.3s ease'
                    }} />
                  </div>

                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '11px',
                    color: '#64748b',
                    marginTop: '5px'
                  }}>
                    <span>{stat.memberCount.toLocaleString()} members ({stat.percentage.toFixed(1)}%)</span>
                    <span style={{
                      color: isSelected ? '#2563eb' : '#94a3b8',
                      fontWeight: isSelected ? 600 : 400
                    }}>
                      {isSelected ? 'Selected ▲' : 'Click to drill down'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Drill-down Member List */}
          {selectedRegion && (
            <div style={{
              marginTop: '6px',
              paddingTop: '10px',
              borderTop: '1px solid #e2e8f0'
            }}>
              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '8px'
              }}>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  color: '#334155'
                }}>
                  Members in {selectedRegion} ({drilldownMembers.length.toLocaleString()})
                </span>
                <span style={{ fontSize: '10px', color: '#64748b' }}>
                  Ranked by Activity
                </span>
              </div>

              <div style={{ maxHeight: '280px', overflowY: 'auto', paddingRight: '2px' }}>
                {MemberCardList && (
                  <MemberCardList
                    members={drilldownMembers.slice(0, visibleCount)}
                    badgeType="detailed"
                    onMemberClick={onMemberClick}
                  />
                )}
                {drilldownMembers.length > visibleCount && (
                  <div style={{
                    textAlign: 'center',
                    fontSize: '11px',
                    color: '#64748b',
                    padding: '6px 0',
                    fontStyle: 'italic'
                  }}>
                    <button type="button" onClick={()=>setVisibleCount(n=>n+30)}>Show more members</button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      );
    }
    // EngagementMatrixView - Heat matrix grouped by Region showing Events, Courses, and Combined totals
    function EngagementMatrixView({
      matrixData = []
    }) {
      // Compute max combined value for shading scale
      const maxCombined = React.useMemo(() => {
        if (!matrixData.length) return 1;
        return Math.max(...matrixData.map(m => m.combinedTotal), 1);
      }, [matrixData]);

      // Overall totals
      const totals = React.useMemo(() => {
        return matrixData.reduce(
          (acc, row) => ({
            events: acc.events + row.eventsTotal,
            courses: acc.courses + row.coursesTotal,
            combined: acc.combined + row.combinedTotal
          }),
          { events: 0, courses: 0, combined: 0 }
        );
      }, [matrixData]);

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{
            fontSize: '11px',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: '#64748b',
            fontWeight: 700
          }}>
            Regional Engagement Matrix
          </div>

          <div style={{
            border: '1px solid #e2e8f0',
            borderRadius: '6px',
            overflow: 'hidden',
            backgroundColor: '#ffffff'
          }}>
            {/* Table Header */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1.2fr 1fr 1fr 1.1fr',
              backgroundColor: '#f1f5f9',
              padding: '6px 8px',
              borderBottom: '1px solid #cbd5e1',
              fontSize: '10px',
              fontWeight: 700,
              color: '#475569',
              textTransform: 'uppercase'
            }}>
              <div>Region</div>
              <div style={{ textAlign: 'right' }}>Events</div>
              <div style={{ textAlign: 'right' }}>Courses</div>
              <div style={{ textAlign: 'right' }}>Total</div>
            </div>

            {/* Matrix Rows */}
            {matrixData.map(row => {
              const intensity = Math.min(1, row.combinedTotal / maxCombined);
              const bgOpacity = 0.05 + intensity * 0.15;

              return (
                <div
                  key={row.region}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.2fr 1fr 1fr 1.1fr',
                    padding: '8px',
                    borderBottom: '1px solid #f1f5f9',
                    alignItems: 'center',
                    backgroundColor: `rgba(37, 99, 235, ${bgOpacity})`
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 700, fontSize: '12px', color: '#1e293b' }}>
                      {row.region}
                    </span>
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '11px', color: '#334155' }}>
                    {row.eventsTotal.toLocaleString()}
                  </div>
                  <div style={{ textAlign: 'right', fontSize: '11px', color: '#334155' }}>
                    {row.coursesTotal.toLocaleString()}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{
                      backgroundColor: '#1e3a8a',
                      color: '#ffffff',
                      fontSize: '10px',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: '4px',
                      display: 'inline-block'
                    }}>
                      {row.combinedTotal.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}

            {/* Aggregate Footer */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1.2fr 1fr 1fr 1.1fr',
              padding: '8px',
              backgroundColor: '#f8fafc',
              fontWeight: 700,
              fontSize: '11px',
              color: '#0f172a',
              borderTop: '1px solid #cbd5e1'
            }}>
              <div>Total</div>
              <div style={{ textAlign: 'right' }}>{totals.events.toLocaleString()}</div>
              <div style={{ textAlign: 'right' }}>{totals.courses.toLocaleString()}</div>
              <div style={{ textAlign: 'right' }}>{totals.combined.toLocaleString()}</div>
            </div>
          </div>
        </div>
      );
    }
    // TierParticipationView - Visualizes tier distributions and participation quadrants
    function TierParticipationView({
      mode,
      tierStats = []
    }) {
      const maxCount = React.useMemo(() => {
        if (!tierStats.length) return 1;
        return Math.max(...tierStats.map(t => t.totalCount), 1);
      }, [tierStats]);

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{
            fontSize: '11px',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            color: '#64748b',
            fontWeight: 700
          }}>
            {mode === 'journey'
              ? 'Participation Quadrants by Membership Tier'
              : 'Member Profiles by Membership Tier'}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {tierStats.map(item => {
              const barPct = Math.min(100, Math.round((item.totalCount / maxCount) * 100));

              return (
                <div
                  key={item.tier}
                  style={{
                    border: '1px solid #e2e8f0',
                    borderRadius: '6px',
                    padding: '8px 10px',
                    backgroundColor: '#f8fafc'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '4px'
                  }}>
                    <span style={{ fontWeight: 700, fontSize: '12px', color: '#1e293b' }}>
                      {item.tier}
                    </span>
                    <span style={{ fontWeight: 700, fontSize: '11px', color: '#0f172a' }}>
                      {item.totalCount.toLocaleString()} <span style={{ fontWeight: 400, color: '#64748b' }}>({item.percentage.toFixed(1)}%)</span>
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div style={{
                    width: '100%',
                    height: '6px',
                    borderRadius: '3px',
                    backgroundColor: '#e2e8f0',
                    overflow: 'hidden',
                    marginBottom: mode === 'journey' ? '8px' : '2px'
                  }}>
                    <div style={{
                      width: `${barPct}%`,
                      height: '100%',
                      backgroundColor: '#3b82f6',
                      borderRadius: '3px'
                    }} />
                  </div>

                  {/* Quadrant segmentation for 'journey' mode */}
                  {mode === 'journey' && (
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, 1fr)',
                      gap: '4px',
                      marginTop: '6px'
                    }}>
                      <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        padding: '4px 6px',
                        fontSize: '10px',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ color: '#475569' }}>Both (Evt & Crs):</span>
                        <strong style={{ color: '#16a34a' }}>{item.both}</strong>
                      </div>
                      <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        padding: '4px 6px',
                        fontSize: '10px',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ color: '#475569' }}>Events Only:</span>
                        <strong style={{ color: '#2563eb' }}>{item.eventsOnly}</strong>
                      </div>
                      <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        padding: '4px 6px',
                        fontSize: '10px',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ color: '#475569' }}>Learning Only:</span>
                        <strong style={{ color: '#9333ea' }}>{item.learningOnly}</strong>
                      </div>
                      <div style={{
                        backgroundColor: '#ffffff',
                        border: '1px solid #e2e8f0',
                        borderRadius: '4px',
                        padding: '4px 6px',
                        fontSize: '10px',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}>
                        <span style={{ color: '#475569' }}>Neither:</span>
                        <strong style={{ color: '#64748b' }}>{item.neither}</strong>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    // LeaderboardRankingView - Searchable descending rankings for ranking, top, orgs, and eventsOnly
    function LeaderboardRankingView({
      mode,
      items = [],
      searchText = '',
      showSearch = true,
      onSearchChange,
      onItemClick
    }) {
      const [page,setPage] = React.useState(0);
      const pageSize=20;
      React.useEffect(()=>setPage(0),[mode,searchText]);
      const getRankBadgeColor = (rank) => {
        if (rank === 1) return { bg: '#fef3c7', text: '#b45309', border: '#fde68a' };
        if (rank === 2) return { bg: '#f1f5f9', text: '#475569', border: '#cbd5e1' };
        if (rank === 3) return { bg: '#ffedd5', text: '#c2410c', border: '#fed7aa' };
        return { bg: '#f8fafc', text: '#64748b', border: '#e2e8f0' };
      };

      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {items.length > pageSize && <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>Previous</button>
            <span>{page+1} / {Math.ceil(items.length/pageSize)}</span>
            <button type="button" disabled={(page+1)*pageSize>=items.length} onClick={()=>setPage(page+1)}>Next</button>
          </div>}
          {/* Inline Search Bar */}
          {showSearch && (
            <div style={{ marginBottom: '2px' }}>
              <input
                type="search" aria-label={mode === 'organizations' ? 'Search organizations' : 'Search members'}
                value={searchText}
                placeholder={mode === 'organizations' ? 'Filter organizations...' : 'Search members or organizations'}
                onChange={(e) => onSearchChange && onSearchChange(e.target.value)}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '6px 10px',
                  fontSize: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  outlineOffset: '2px'
                }}
              />
            </div>
          )}

          {/* Item Count & Context */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '10px',
            color: '#64748b',
            fontWeight: 600,
            textTransform: 'uppercase'
          }}>
            <span>{items.length} {mode === 'organizations' ? 'Organizations' : 'Members'} Listed</span>
            <span>Ranked by Score</span>
          </div>

          {/* Empty State */}
          {items.length === 0 && (
            <div style={{
              padding: '20px',
              textAlign: 'center',
              color: '#64748b',
              fontSize: '12px',
              backgroundColor: '#f8fafc',
              borderRadius: '6px',
              border: '1px dashed #cbd5e1'
            }}>
              No matching records found.
            </div>
          )}

          {/* Leaderboard List */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            maxHeight: mode === 'top' ? 'none' : '360px',
            overflowY: mode === 'top' ? 'visible' : 'auto',
            paddingRight: '2px'
          }}>
            {items.slice(page*pageSize,(page+1)*pageSize).map(item => {
              const badge = getRankBadgeColor(item.rank);
              const barPct = item.maxScore > 0 ? Math.min(100, Math.round((item.score / item.maxScore) * 100)) : 0;
              const isClickable = Boolean(onItemClick);

              return (
                <div
                  key={item.id}
                  role={isClickable ? 'button' : undefined}
                  tabIndex={isClickable ? 0 : undefined}
                  onClick={() => isClickable && onItemClick(item.id)}
                  onKeyDown={(e) => {
                    if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
                      onItemClick(item.id);
                    }
                  }}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    padding: '8px 10px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '6px',
                    cursor: isClickable ? 'pointer' : 'default',
                    transition: 'border-color 0.15s ease'
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      {/* Rank badge */}
                      <div style={{
                        width: '20px',
                        height: '20px',
                        borderRadius: '4px',
                        backgroundColor: badge.bg,
                        border: `1px solid ${badge.border}`,
                        color: badge.text,
                        fontSize: '10px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}>
                        {item.rank}
                      </div>

                      {/* Title & Subtitle */}
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        <div style={{
                          fontSize: '12px',
                          fontWeight: 600,
                          color: '#0f172a',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {item.title}
                        </div>
                        {item.subtitle && (
                          <div style={{
                            fontSize: '10px',
                            color: '#64748b',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {item.subtitle}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Score Pill */}
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span style={{
                        backgroundColor: '#eff6ff',
                        color: '#1d4ed8',
                        border: '1px solid #bfdbfe',
                        borderRadius: '4px',
                        padding: '2px 6px',
                        fontSize: '11px',
                        fontWeight: 700
                      }}>
                        {item.score.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Normalized comparison bar */}
                  <div style={{
                    width: '100%',
                    height: '4px',
                    borderRadius: '2px',
                    backgroundColor: '#f1f5f9',
                    overflow: 'hidden'
                  }}>
                    <div style={{
                      width: `${barPct}%`,
                      height: '100%',
                      backgroundColor: '#2563eb',
                      borderRadius: '2px'
                    }} />
                  </div>

                  {/* Sub-breakdown details */}
                  {item.subBreakdown && (
                    <div style={{
                      fontSize: '9px',
                      color: '#64748b',
                      textAlign: 'right'
                    }}>
                      {item.subBreakdown}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      );
    }
    // MemberCardList - Compact vertical member card list with activity breakdown badges
    function MemberCardList({
      members = [],
      badgeType = 'activity',
      onMemberClick
    }) {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {members.map(member => {
            const totalActs = (member.EventsAttendedCount || 0) + (member.CoursesCompletedCount || 0);

            return (
              <div
                key={member.ID}
                role="button"
                tabIndex={0}
                onClick={() => onMemberClick && onMemberClick(member.ID)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onMemberClick && onMemberClick(member.ID);
                  }
                }}
                style={{
                  padding: '8px',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease'
                }}
              >
                {/* Member Identity */}
                <div style={{ minWidth: 0, paddingRight: '8px' }}>
                  <div style={{
                    fontWeight: 600,
                    fontSize: '12px',
                    color: '#0f172a',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    {member.Person}
                  </div>
                  <div style={{
                    fontSize: '10px',
                    color: '#64748b',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}>
                    {member.Organization || 'Individual Monger'}
                  </div>
                </div>

                {/* Score & Sub-counts Badge */}
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <span style={{
                    backgroundColor: totalActs > 0 ? '#dcfce7' : '#f1f5f9',
                    color: totalActs > 0 ? '#166534' : '#475569',
                    fontWeight: 700,
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '10px'
                  }}>
                    {totalActs} {totalActs === 1 ? 'Act' : 'Acts'}
                  </span>
                  <div style={{ fontSize: '9px', color: '#64748b', marginTop: '2px' }}>
                    {member.EventsAttendedCount} Evt • {member.CoursesCompletedCount} Crs
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }
     return { RegionalSummaryView, EngagementMatrixView, TierParticipationView, LeaderboardRankingView, MemberCardList };
  }, []);

  const [attempt, retry] = useState(0);
  const [report, setReport] = useState(null);
  const currentMetric = metric;
  const isLoading = report?.metric !== metric;
  const loadError = report?.error;
  const unifiedMembers = !isLoading && report?.members || [];
  const [selectedRegion, setSelectedRegion] = useState(savedUserSettings?.selectedRegion || null);
  const [searchText, setSearchText] = useState(savedUserSettings?.searchText || '');
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  function groupRows(rows, keyOf) {
    const groups = Object.create(null);
    for (const row of rows) (groups[keyOf(row)] ??= []).push(row);
    return groups;
  }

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

  async function loadSignals(cancelled) {
    const profileFields = ['PersonID'];
    const signalFields = ['PersonID'];
    const rankings = ['ranking', 'top', 'organizations', 'eventsOnly'].includes(currentMetric);
    const regions = ['regions', 'regionalMembers'].includes(currentMetric);
    if (regions || currentMetric === 'matrix') profileFields.push('Region');
    if (rankings || regions) {
      if (currentMetric !== 'organizations') profileFields.push('Person');
      profileFields.push('Organization');
    }
    if (currentMetric === 'journey' || currentMetric === 'tiers') signalFields.push('MembershipTier');
    if (currentMetric !== 'tiers') signalFields.push('EventsAttendedCount', 'CoursesCompletedCount');
    if (rankings && currentMetric !== 'eventsOnly') signalFields.push('OrdersCount');
    if (currentMetric === 'eventsOnly') signalFields.push('CoursesEnrolledCount');

    const signals = new Map();
    await readPages(cancelled, 'MoreCheese: Member Renewal Signals', signalFields, '', row => {
      if (row.PersonID) signals.set(key(row.PersonID), row);
    });
    const members = [];
    await readPages(cancelled, 'MoreCheese: Member Profiles', profileFields, '', profile => {
      const signal = signals.get(key(profile.PersonID));
      const events = Number(signal?.EventsAttendedCount || 0);
      const completed = Number(signal?.CoursesCompletedCount || 0);
      const enrolled = Number(signal?.CoursesEnrolledCount || 0);
      const orders = Number(signal?.OrdersCount || 0);
      if (currentMetric === 'eventsOnly' && !(events > 0 && enrolled === 0 && completed === 0)) return;
      members.push({
        ID: profile.ID, PersonID: profile.PersonID,
        Person: profile.Person || 'Unnamed Member', Organization: profile.Organization?.trim() || '',
        Region: profile.Region?.trim() || '(Unspecified)',
        MembershipTier: signal?.MembershipTier?.trim() || '(Unspecified)',
        EventsAttendedCount: events, CoursesCompletedCount: completed, CoursesEnrolledCount: enrolled,
        OrdersCount: orders, TotalActivityScore: orders + events + completed
      });
    });
    if (!cancelled()) return members;
  }

  useEffect(() => {
    let cancelled = false;
    setReport(null);
    loadSignals(() => cancelled).then(members => {
      if (!cancelled) setReport({ metric, members });
    }, err => {
      if (!cancelled) setReport({ metric, error: err?.message || 'Unable to load member activity.' });
    });
    return () => { cancelled = true; };
  }, [metric, batchSize, utilities.rv, attempt]);

  // Derived: Regional stats for Mode 1 ('regions') and Mode 7 ('regionalMembers')
  const regionalStats = React.useMemo(() => {
    if (!['regions', 'regionalMembers'].includes(metric) || !unifiedMembers.length) return [];
    const totalMembers = unifiedMembers.length;

    const groups = groupRows(unifiedMembers, m => m.Region);

    const result = Object.entries(groups).map(([region, members]) => {
      const count = members.length;
      const totalActivity = members.reduce((n,m)=>n+m.EventsAttendedCount+m.CoursesCompletedCount,0);
      return {
        region,
        memberCount: count,
        percentage: totalMembers > 0 ? (count / totalMembers) * 100 : 0,
        totalActivity,
        avgActivity: count > 0 ? Number((totalActivity / count).toFixed(2)) : 0
      };
    });

    return result.sort((a, b) => metric === 'regionalMembers'
      ? b.memberCount - a.memberCount : b.avgActivity - a.avgActivity);
  }, [unifiedMembers, metric]);

  // Derived: Drill-down members for selected region
  const drilldownMembers = React.useMemo(() => {
    if (!selectedRegion || !regionalStats.length) return [];
    const matched = unifiedMembers.filter(m => m.Region === selectedRegion);
    return matched.sort((a,b)=>b.EventsAttendedCount+b.CoursesCompletedCount-a.EventsAttendedCount-a.CoursesCompletedCount);
  }, [unifiedMembers, selectedRegion, regionalStats]);

  // Derived: Engagement Matrix totals for Mode 2 ('matrix')
  const matrixData = React.useMemo(() => {
    if (!unifiedMembers.length) return [];
    if (metric !== 'matrix') return [];
    const grouped = groupRows(unifiedMembers, m => m.Region);
    const regionBuckets = Object.keys(grouped).sort();

    return regionBuckets.map(r => {
      const members = grouped[r] || [];
      const eventsTotal = members.reduce((total,m)=>total+m.EventsAttendedCount,0);
      const coursesTotal = members.reduce((total,m)=>total+m.CoursesCompletedCount,0);
      return {
        region: r,
        eventsTotal,
        coursesTotal,
        combinedTotal: eventsTotal + coursesTotal
      };
    });
  }, [unifiedMembers, metric]);

  // Derived: Tier statistics for Mode 3 ('journey') and Mode 9 ('tiers')
  const tierStats = React.useMemo(() => {
    if (!unifiedMembers.length) return [];
    const totalMembers = unifiedMembers.length;
    if (!['journey', 'tiers'].includes(metric)) return [];
    const grouped = groupRows(unifiedMembers, m => m.MembershipTier || '(Unspecified)');

    const stats = Object.entries(grouped).map(([tier, members]) => {
      const totalCount = members.length;
      let eventsOnly = 0;
      let learningOnly = 0;
      let both = 0;
      let neither = 0;

      members.forEach(m => {
        const hasEvents = m.EventsAttendedCount > 0;
        const hasCourses = m.CoursesCompletedCount > 0;
        if (hasEvents && !hasCourses) eventsOnly += 1;
        else if (!hasEvents && hasCourses) learningOnly += 1;
        else if (hasEvents && hasCourses) both += 1;
        else neither += 1;
      });

      return {
        tier,
        totalCount,
        percentage: totalMembers > 0 ? (totalCount / totalMembers) * 100 : 0,
        eventsOnly,
        learningOnly,
        both,
        neither
      };
    });

    return [...stats].sort((a,b)=>b.totalCount-a.totalCount);
  }, [unifiedMembers, metric]);

  // Derived: Leaderboard list items based on active metric
  const leaderboardItems = React.useMemo(() => {
    if (!unifiedMembers.length) return [];
    const searchNeedle = searchText.trim().toLowerCase();

    if (metric === 'ranking') {
      let list = unifiedMembers;
      if (searchNeedle) {
        list = list.filter(m =>
          (m.Person && m.Person.toLowerCase().includes(searchNeedle)) ||
          (m.Organization && m.Organization.toLowerCase().includes(searchNeedle))
        );
      }
      list = [...list].sort((a,b)=>b.TotalActivityScore-a.TotalActivityScore);

      const maxItem = list[0];
      const maxScore = maxItem && maxItem.TotalActivityScore > 0 ? maxItem.TotalActivityScore : 1;

      return list.map((m, index) => ({
        id: m.ID,
        rank: index + 1,
        title: m.Person,
        subtitle: m.Organization || 'Independent Member',
        score: m.TotalActivityScore,
        maxScore: maxScore,
        subBreakdown: `${m.OrdersCount} Ord • ${m.EventsAttendedCount} Evt • ${m.CoursesCompletedCount} Crs`
      }));
    }

    if (metric === 'top') {
      const sorted = [...unifiedMembers].sort((a,b)=>b.TotalActivityScore-a.TotalActivityScore).slice(0, 10);
      const maxScore = sorted.length > 0 && sorted[0].TotalActivityScore > 0 ? sorted[0].TotalActivityScore : 1;

      return sorted.map((m, index) => ({
        id: m.ID,
        rank: index + 1,
        title: m.Person,
        subtitle: m.Organization || 'Independent Member',
        score: m.TotalActivityScore,
        maxScore: maxScore,
        subBreakdown: `${m.OrdersCount} Orders • ${m.EventsAttendedCount} Events • ${m.CoursesCompletedCount} Courses`
      }));
    }

    if (metric === 'organizations') {
      const orgMembers = unifiedMembers.filter(m => (m.Organization || '').trim());
      const orgGroups = groupRows(orgMembers, m => m.Organization.trim());

      let orgList = Object.entries(orgGroups).map(([orgName, members]) => {
        const totalScore = members.reduce((total,m)=>total+m.TotalActivityScore,0);
        return {
          name: orgName,
          totalScore,
          memberCount: members.length
        };
      });

      if (searchNeedle) {
        orgList = orgList.filter(o => o.name.toLowerCase().includes(searchNeedle));
      }
      orgList = [...orgList].sort((a,b)=>b.totalScore-a.totalScore);

      const maxOrg = orgList.length > 0 ? orgList[0].totalScore : 1;

      return orgList.map((o, index) => ({
        id: o.name,
        rank: index + 1,
        title: o.name,
        subtitle: `${o.memberCount} ${o.memberCount === 1 ? 'member' : 'members'}`,
        score: o.totalScore,
        maxScore: maxOrg > 0 ? maxOrg : 1,
        subBreakdown: `Avg: ${(o.totalScore / o.memberCount).toFixed(1)} / member`
      }));
    }

    if (metric === 'eventsOnly') {
      let list = unifiedMembers;

      if (searchNeedle) {
        list = list.filter(m =>
          (m.Person && m.Person.toLowerCase().includes(searchNeedle)) ||
          (m.Organization && m.Organization.toLowerCase().includes(searchNeedle))
        );
      }

      list = [...list].sort((a,b)=>b.EventsAttendedCount-a.EventsAttendedCount);
      const maxItem = list[0];
      const maxScore = maxItem && maxItem.EventsAttendedCount > 0 ? maxItem.EventsAttendedCount : 1;

      return list.map((m, index) => ({
        id: m.ID,
        rank: index + 1,
        title: m.Person,
        subtitle: m.Organization || 'Independent Member',
        score: m.EventsAttendedCount,
        maxScore: maxScore,
        subBreakdown: `${m.EventsAttendedCount} ${m.EventsAttendedCount === 1 ? 'Event' : 'Events'} • 0 Courses`
      }));
    }

    return [];
  }, [unifiedMembers, metric, searchText]);

  // Member profile navigation handler
  const handleMemberClick = React.useCallback((memberId) => {
    if (!memberId) return;
    onMemberSelect?.(memberId);
    if (callbacksRef.current?.OpenEntityRecord) {
      callbacksRef.current.OpenEntityRecord('MoreCheese: Member Profiles', [
        { FieldName: 'ID', Value: memberId }
      ]);
    }
  }, [onMemberSelect]);

  // Regional selection handler (toggles region filter)
  const handleRegionSelect = React.useCallback((region) => {
    onRegionSelect?.(region === selectedRegion ? null : region);
    setSelectedRegion(prev => (prev === region ? null : region));
    if (onSaveUserSettings) {
      onSaveUserSettings({
        ...savedUserSettings,
        selectedRegion: selectedRegion === region ? null : region
      });
    }
  }, [selectedRegion, savedUserSettings, onSaveUserSettings, onRegionSelect]);

  // Search input handler
  const handleSearchChange = React.useCallback((text) => {
    setSearchText(text);
  }, []);

  // Mode title label mapping
  const modeLabels = {
    regions: 'Regional Engagement Drill-Down',
    matrix: 'Regional Engagement Matrix',
    journey: 'Participation by Membership Tier',
    ranking: 'Engagement Score Leaderboard',
    top: 'Top 10 Most Engaged Members',
    organizations: 'Organization Activity Ranking',
    regionalMembers: 'Membership by Region',
    eventsOnly: 'Members Attending Events Without Course Activity',
    tiers: 'Member Profiles by Tier'
  };

  const currentTitle = modeLabels[metric] || 'Member Signals';

  useEffect(() => {
    if (!callbacks?.RegisterMethod) return;
    callbacks.RegisterMethod('getCurrentDataState', () => {
      if (isLoading || loadError) return undefined;
      const rows = regionalStats.length ? regionalStats : metric === 'matrix' ? matrixData :
        ['tiers', 'journey'].includes(metric) ? tierStats : leaderboardItems;
      const table = (name, data) => ({
        name, rows: data, columns: Object.keys(data[0] || {}).map(field => ({ field })),
        metadata: { rowCount: data.length, filters: { metric, selectedRegion, searchText } }
      });
      const tables = [table('memberSignals', rows)];
      if (drilldownMembers.length) tables.push(table('regionalDrilldown', drilldownMembers));
      return { tables, title: currentTitle, activeTab: metric, searchText, selectedRegion };
    });
    callbacks.RegisterMethod('setDataState', snapshot => {
      if (!snapshot) return false;
      setSearchText(snapshot.searchText || '');
      setSelectedRegion(snapshot.selectedRegion || null);
      return true;
    });
    return () => {
      callbacks.UnregisterMethod?.('getCurrentDataState');
      callbacks.UnregisterMethod?.('setDataState');
    };
  }, [callbacks, report, metric, selectedRegion, searchText, drilldownMembers, leaderboardItems]);

  // Render loading state
  if (isLoading) {
    return (
      <div style={{
        maxWidth:'100%', maxHeight:'100%',overflow:'auto',
        margin: '0 auto',
        padding: '24px 16px',
        backgroundColor: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        textAlign: 'center'
      }}>
        <progress aria-label="Loading member signals" />
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>Loading Member Signals...</div>
        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>Joining profiles & renewal metrics</div>
      </div>
    );
  }

  if (!loadError && unifiedMembers.length === 0) return <p role="status">No matching member profiles available.</p>;
  // Render error state
  if (loadError) {
    return (
      <div style={{
        maxWidth:'100%', maxHeight:'100%',overflow:'auto',
        margin: '0 auto',
        padding: '16px',
        backgroundColor: '#fef2f2',
        border: '1px solid #fecaca',
        borderRadius: '8px',
        fontFamily: 'system-ui, -apple-system, sans-serif'
      }}>
        <div style={{ fontSize: '13px', fontWeight: 700, color: '#991b1b', marginBottom: '4px' }}>Unable to load signals</div>
        <div role="alert" style={{ fontSize: '12px', color: '#b91c1c', marginBottom: '12px' }}>{loadError}</div>
        <button
          type="button" onClick={() => retry(n => n + 1)}
          style={{
            padding: '6px 12px',
            backgroundColor: '#ef4444',
            color: '#ffffff',
            border: 'none',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  // Standard container layout (strictly natural flow without overflow:hidden or height:100%)
  return (
    <div style={{
      maxWidth:'100%', maxHeight:'100%',overflow:'auto',
      margin: '0 auto',
      backgroundColor: '#ffffff',
      border: '1px solid #cbd5e1',
      borderRadius: '8px',
      boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      color: '#0f172a'
    }}>
      {/* Header bar matching PRD mockup */}
      <div style={{
        backgroundColor: '#0f172a',
        color: '#ffffff',
        padding: '10px 14px',
        borderTopLeftRadius: '7px',
        borderTopRightRadius: '7px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor: '#10b981',
            display: 'inline-block'
          }} />
          <strong style={{ fontSize: '12px', fontWeight: 600, letterSpacing: '-0.01em' }}>
            {currentTitle}
          </strong>
        </div>

      </div>

      {/* Main Single-Mode Body */}
      <div style={{ padding: '12px' }}>
        {(metric === 'regions' || metric === 'regionalMembers') && RegionalSummaryView && (
          <RegionalSummaryView
            mode={metric}
            regionalStats={regionalStats}
            selectedRegion={selectedRegion}
            drilldownMembers={drilldownMembers}
            onRegionSelect={handleRegionSelect}
            onMemberClick={handleMemberClick}
          />
        )}

        {metric === 'matrix' && EngagementMatrixView && (
          <EngagementMatrixView
            matrixData={matrixData}
          />
        )}

        {(metric === 'journey' || metric === 'tiers') && TierParticipationView && (
          <TierParticipationView
            mode={metric}
            tierStats={tierStats}
          />
        )}

        {(metric === 'ranking' || metric === 'top' || metric === 'organizations' || metric === 'eventsOnly') && LeaderboardRankingView && (
          <LeaderboardRankingView
            mode={metric}
            items={leaderboardItems}
            searchText={searchText}
            showSearch={metric !== 'top'}
            onSearchChange={handleSearchChange}
            onItemClick={metric === 'organizations' ? undefined : handleMemberClick}
          />
        )}
      </div>

    </div>
  );
}
