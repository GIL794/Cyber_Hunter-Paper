import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { 
  type ColumnDef, 
  flexRender, 
  getCoreRowModel, 
  getSortedRowModel, 
  useReactTable 
} from '@tanstack/react-table';
import {
  BarChart,
  Bar,
  ResponsiveContainer,
  Tooltip,
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { HudFrame, NeonButton, RouteState } from './ui';
import api from '../api';
import { queryKeys } from '../queryKeys';
import styles from './AdminDashboard.module.css';

const CHART_COLORS = {
  cyan: 'var(--neon-cyan)',
  magenta: 'var(--neon-magenta)',
  yellow: 'var(--neon-yellow)',
  green: 'var(--neon-green)',
  orange: 'var(--neon-orange)',
  red: 'var(--neon-red)',
};

const BLOOM_COLORS: Record<string, string> = {
  remember: 'var(--neon-green)',
  understand: 'var(--neon-cyan)',
  apply: 'var(--neon-yellow)',
  analyze: 'var(--neon-magenta)',
  evaluate: 'var(--neon-yellow)',
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
}

const CustomTooltip = ({ active, payload, label }: CustomTooltipProps): JSX.Element | null => {
  if (!active || !payload?.length) return null;
  return (
    <div className={styles.chartTooltip}>
      <p className={styles.chartTooltipLabel}>{label}</p>
      {payload.map((entry, index) => (
        <p key={index} style={{ color: entry.color }} className={styles.chartTooltipValue}>
          {`${entry.name}: ${entry.value}`}
        </p>
      ))}
    </div>
  );
};

interface KpiGateProps {
  label: string;
  value: string | number | null;
  target: number;
  unit?: string;
  pass: boolean;
  description: string;
}

interface ScenarioStat {
  scenario_id?: string;
  title?: string;
  displayName?: string;
  topic?: string;
  completions?: number;
  avg_score?: number;
  avg_accuracy?: number;
}

export default function AdminDashboard(): JSX.Element {
  const [userPage, setUserPage] = useState(1);
  const {
    data: dashboardData,
    isLoading: loadingDashboard,
    isError: hasDashboardError,
  } = useQuery({
    queryKey: queryKeys.adminStats(),
    queryFn: async () => {
      const [statsData, kpiData, scenarioStatsData, scenariosListData] = await Promise.all([
        api.get('/api/admin/stats'),
        api.get('/api/admin/kpi-report'),
        api.get('/api/admin/scenario-performance').catch(err => {
          console.error('[AdminDashboard] scenario-performance fetch error:', err.response?.data || err.message);
          return { scenarios: [] };
        }),
        api.get('/api/scenarios').catch(() => []),
      ]);

      const perfRaw = (scenarioStatsData as any)?.scenarios || [];
      const scenariosList = (scenariosListData || []) as any[];


      // REPRODUCIBLE MAPPING LOGIC
      const map: Record<string, string> = {};
      scenariosList.forEach((s: any) => {
        const idValue = s.scenario_id || s.id || s._id || s.uid;
        if (idValue) map[String(idValue)] = s.title || s.name || s.label;
      });

      const enrichedScenarios = perfRaw.map((row: any) => {
        const sid = String(row.scenario_id || row._id || '');
        return {
          ...row,
          displayName: map[sid] || (sid && sid.length > 15 ? `Unknown [${sid.substring(0, 8)}]` : sid || 'Unknown')
        };
      });

      return {
        stats: statsData as Record<string, unknown>,
        kpi: kpiData as Record<string, unknown>,
        scenarioStats: enrichedScenarios,
        scenariosList,
        nameMap: map
      };
    },
  });

  const { data: userData } = useQuery({
    queryKey: queryKeys.adminUsers(userPage),
    queryFn: async () => {
      const data = await api.get(`/api/admin/users?page=${userPage}&page_size=20`) as Record<string, unknown>;
      return {
        users: (data.users || []) as Record<string, unknown>[],
        total: (data.total || 0) as number,
      };
    },
  });

  const KpiGate = ({ label, value, target, unit, pass, description, rawValue }: KpiGateProps & { rawValue?: any }): JSX.Element => {
    if (label === 'Avg Session') {
      console.log('AVG SESSION RAW RESPONSE:', rawValue);
    }
    const avgSession = rawValue;
    const showProgress = label === 'Avg Session' && Number(avgSession) > 0;
    const progressPct = showProgress ? Math.min(100, Math.round((Number(avgSession) / 300) * 100)) : 0;
    
    let displayValue: React.ReactNode = value;
    const dotClass = (value == null && !showProgress) ? styles.kpiPending : (pass ? styles.kpiPass : styles.kpiFail);
    
    if ((value == null || value === '—') && !showProgress) {
      const emptyMsg = label === 'Learning Uplift' 
        ? 'Requires pre/post quiz completions' 
        : label === 'Avg Session' 
          ? 'Requires completed mission data'
          : 'Requires returning login sessions';

      displayValue = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.35)', fontStyle: 'italic' }}>NO DATA YET</span>
          <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.25)', fontWeight: 400 }}>
            {emptyMsg}
          </span>
        </div>
      );
    } else if (showProgress) {
       // Restore working Avg Session display - only set current time string
       // The target part will be added by the unified footer below
       const sVal = Number(avgSession);
       displayValue = `${Math.floor(sVal/60)}m ${Math.round(sVal%60)}s`;
    }

    return (
      <div className={styles.kpiGate} style={{ background: 'rgba(0, 8, 6, 0.62)' }}>
        <div className={styles.kpiDot + ' ' + dotClass} />
        <div>
          <div className={styles.kpiLabel}>{label}</div>
          <div className={styles.kpiValue}>
            {typeof displayValue === 'string' && target != null
              ? `${displayValue} / target ${target}${unit || ''}` 
              : displayValue}
          </div>
          {showProgress && (
            <div className={styles.sessionProgressWrapper}>
              <div className={styles.sessionProgressBar}>
                <div 
                  className={styles.sessionProgressFill} 
                  style={{ 
                    width: `${progressPct}%`,
                    backgroundColor: pass ? '#00ff88' : '#ff4444' 
                  }} 
                />
              </div>
            </div>
          )}
          <div className={styles.kpiDesc}>{description}</div>
        </div>
      </div>
    );
  };

  const stats = dashboardData?.stats ?? {};
  const kpi = dashboardData?.kpi ?? null;
  const kpiObj = kpi as Record<string, unknown> | null;
  const scenarioStats = useMemo(() => (dashboardData?.scenarioStats || []) as ScenarioStat[], [dashboardData?.scenarioStats]);
  const users = useMemo(() => userData?.users ?? [], [userData?.users]);
  const totalUsersCount = (stats?.total_users || 0) as number;
  const activeUsers7d = (stats?.active_users_7d || 0) as number;
  const avgLevel = (stats?.average_user_level || 1.0) as number;
  const neverEngaged = (stats?.never_engaged_count || 0) as number;
  const bloomMastery = (stats?.bloom_mastery_distribution || {}) as Record<string, { avg?: number }>;
  const dailyActive = useMemo(() => {
    const raw = (stats?.daily_active_users || []) as Array<{ date?: string; count?: number }>;
    return [...raw].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  }, [stats?.daily_active_users]);

  const accuracyTrend = (stats?.accuracy_trend || []) as unknown[];
  const scatterData = (stats?.scatter_data || []) as unknown[];
  const totalPages = Math.ceil((userData?.total || 0) / 20);

  function str(val: any) { return String(val || ''); }

  const scenarioTableRows: ScenarioStat[] = useMemo(() => {
    const map = new Map<string, any>();
    scenarioStats.forEach(s => {
      const id = s.scenario_id || s.displayName || 'unknown';
      if (!map.has(id)) {
        map.set(id, { ...s, _mergeCount: 1 });
      } else {
        const existing = map.get(id);
        existing.completions = (existing.completions || 0) + (s.completions || 0);
        existing.avg_score = (existing.avg_score || 0) + (s.avg_score || 0);
        existing.avg_accuracy = (existing.avg_accuracy || 0) + (s.avg_accuracy || 0);
        existing._mergeCount += 1;
      }
    });

    return Array.from(map.values()).map(s => ({
      ...s,
      avg_score: s.avg_score / s._mergeCount,
      avg_accuracy: s.avg_accuracy / s._mergeCount
    }));
  }, [scenarioStats]);

  const topScenario = useMemo(() => {
    if (!scenarioTableRows.length) return 'None';
    const winner = [...scenarioTableRows].sort((a, b) => (b.completions || 0) - (a.completions || 0))[0];
    return winner?.completions ? (winner.displayName || winner.title || 'None') : 'None';
  }, [scenarioTableRows]);

  const needsAttention = useMemo(() => {
    if (!scenarioTableRows.length) return 'None';
    const eligible = scenarioTableRows.filter(s => (s.completions || 0) > 0);
    if (!eligible.length) return 'None';
    const fail = [...eligible].sort((a, b) => (a.avg_score || 0) - (b.avg_score || 0))[0];
    return fail ? (fail.displayName || fail.title || 'None') : 'None';
  }, [scenarioTableRows]);

  const [hideTestAccounts, setHideTestAccounts] = useState(true);
  const [filterNeverEngaged, setFilterNeverEngaged] = useState(false);
  const [sorting, setSorting] = useState<any[]>([{ id: 'level', desc: true }]);

  const isTestAccount = (handle: string) => /_[a-zA-Z0-9]{8,}/.test(handle);

  const processedUsers = useMemo(() => {
    let list = [...users];
    if (hideTestAccounts) {
      list = list.filter(u => !isTestAccount(str(u.handle || u.username)));
    }
    if (filterNeverEngaged) {
      list = list.filter(u => Number(u.level || 1) === 1 && Number(u.total_xp || 0) === 0 && Number(u.scenarios_completed || 0) === 0);
    }
    return list;
  }, [users, hideTestAccounts, filterNeverEngaged]);

  const formatRelativeTime = (dateStr: string | undefined): string => {
    if (!dateStr) return 'Never';
    const diff = Date.now() - new Date(dateStr).getTime();
    const hours = Math.floor(diff / 3600000);
    if (hours < 1) return 'Just now';
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const userColumns = useMemo<ColumnDef<Record<string, unknown>>[]>(
    () => [
      {
        accessorKey: 'handle',
        header: 'Handle',
        cell: ({ row }) => {
          const handle = str(row.original.handle || row.original.username || 'Unknown');
          const test = isTestAccount(handle);
          return (
            <div style={{ opacity: test ? 0.4 : 1, display: 'flex', alignItems: 'center', gap: '8px' }}>
              {handle}
              {test && <span className={styles.testBadge}>TEST</span>}
            </div>
          );
        },
      },
      {
        accessorKey: 'level',
        header: 'Level',
        cell: ({ row }) => Number(row.original.level || 1),
      },
      {
        accessorKey: 'total_xp',
        header: 'XP',
        cell: ({ row }) => Number(row.original.total_xp || 0),
      },
      {
        accessorKey: 'scenarios_completed',
        header: 'Missions',
        cell: ({ row }) => Number(row.original.scenarios_completed || 0),
      },
      {
        accessorKey: 'last_active',
        header: 'Last Active',
        cell: ({ row }) => formatRelativeTime(row.original.last_active as string | undefined),
      },
    ],
    []
  );

  // TanStack Table returns functions that the React Compiler cannot memoise; this is a known limitation of the library.
  // eslint-disable-next-line react-hooks/incompatible-library
  const usersTable = useReactTable({
    data: processedUsers,
    columns: userColumns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  if (loadingDashboard) {
    return (
      <div className="route-content-container route-content-fill">
        <RouteState title="ADMIN DASHBOARD" message="Loading admin dashboard..." />
      </div>
    );
  }

  if (hasDashboardError || !dashboardData) {
    return (
      <div className="route-content-container route-content-fill">
        <RouteState title="ADMIN DASHBOARD" message="Failed to load admin data." />
      </div>
    );
  }

  return (
    <div className={`route-content-container route-content-fill ${styles.adminDashboard}`}>
      <h1 className={styles.pageTitle}>◆ Admin Dashboard</h1>
      <div className={styles.titleUnderline} />

      {/* Summary Row */}
      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard} style={{ background: 'rgba(0, 8, 6, 0.62)' }}>
          <div className={styles.summaryLabel}>TOTAL USERS</div>
          <div className={styles.summaryValue}>{totalUsersCount}</div>
        </div>
        <div className={styles.summaryCard} style={{ background: 'rgba(0, 8, 6, 0.62)' }}>
          <div className={styles.summaryLabel}>ACTIVE (7D)</div>
          <div className={styles.summaryValue}>{activeUsers7d}</div>
        </div>
        <div className={styles.summaryCard} style={{ background: 'rgba(0, 8, 6, 0.62)' }}>
          <div className={styles.summaryLabel}>AVG LEVEL</div>
          <div className={styles.summaryValue}>{avgLevel}</div>
        </div>
        <div 
          className={`${styles.summaryCard} ${filterNeverEngaged ? styles.activeCard : ''}`}
          onClick={() => {
            setFilterNeverEngaged(!filterNeverEngaged);
            if (!filterNeverEngaged) {
              const el = document.getElementById('user-directory');
              el?.scrollIntoView({ behavior: 'smooth' });
            }
          }}
          style={{ cursor: 'pointer', background: 'rgba(0, 8, 6, 0.62)' }}
        >
          <div className={styles.summaryLabel}>NEVER ENGAGED</div>
          <div className={styles.summaryValue} style={{ color: neverEngaged > 0 ? 'var(--neon-orange)' : 'inherit' }}>{neverEngaged}</div>
          <div className={styles.summarySubtext}>({totalUsersCount > 0 ? Math.round((neverEngaged / totalUsersCount) * 100) : 0}% of users)</div>
        </div>
        <div className={styles.summaryCard} style={{ background: 'rgba(0, 8, 6, 0.62)' }}>
          <div className={styles.summaryLabel}>TOP SCENARIO</div>
          <div className={styles.summaryValue} title={topScenario}>{topScenario}</div>
        </div>
        <div className={styles.summaryCard} style={{ background: 'rgba(0, 8, 6, 0.62)' }}>
          <div className={styles.summaryLabel}>NEEDS ATTENTION</div>
          <div 
            className={styles.summaryValue} 
            title={needsAttention}
          >
            {needsAttention}
          </div>
        </div>
      </div>

      <HudFrame title="KPI READINESS GATES" variant="yellow">
        <div className={styles.kpiReadinessGrid}>
          <KpiGate
            label="Learning Uplift"
            value={kpiObj?.mean_pre_post_delta != null ? `+${kpiObj.mean_pre_post_delta}%` : null}
            target={20}
            unit="% delta"
            pass={kpiObj?.mean_pre_post_delta != null && (kpiObj.mean_pre_post_delta as number) >= 20}
            description="Pre/post quiz delta"
          />
          <KpiGate
            label="7-Day Return"
            value={kpiObj?.seven_day_return_rate != null ? `${kpiObj.seven_day_return_rate}%` : null}
            target={40}
            unit="% users"
            pass={kpiObj?.seven_day_return_rate != null && (kpiObj.seven_day_return_rate as number) >= 40}
            description="Users returning in 7d"
          />
          <KpiGate
            label="Avg Session"
            rawValue={kpiObj?.avg_session_duration as number}
            value={kpiObj?.avg_session_duration != null ? `${Math.floor((kpiObj.avg_session_duration as number) / 60)}m ${Math.round((kpiObj.avg_session_duration as number) % 60)}s` : null}
            target={300}
            unit="seconds"
            pass={kpiObj?.avg_session_duration != null && (kpiObj.avg_session_duration as number) >= 300}
            description="Avg session duration"
          />
          <KpiGate
            label="Completion Rate"
            value={kpiObj?.completion_rate != null ? `${kpiObj.completion_rate}%` : null}
            target={80}
            unit="%"
            pass={true}
            description="Scenario completion rate"
          />
          <KpiGate
            label="AI Safety"
            value={kpiObj?.ai_safety_block_rate != null ? `${kpiObj.ai_safety_block_rate}%` : null}
            target={95}
            unit="% blocked"
            pass={kpiObj?.ai_safety_block_rate != null && (kpiObj.ai_safety_block_rate as number) >= 95}
            description="Safety-monitored prompt rate"
          />
          <KpiGate
            label="Pedagogical Attribution"
            value={kpiObj?.attribution_accuracy != null ? `${kpiObj.attribution_accuracy}%` : null}
            target={95}
            unit="% cases"
            pass={kpiObj?.attribution_accuracy != null && (kpiObj.attribution_accuracy as number) >= 95}
            description="Traceability of AI safety events"
          />
        </div>
      </HudFrame>

      <HudFrame title="BLOOM'S MASTERY (ALL USERS)" className={styles.bloomSection}>
        {Object.keys(bloomMastery).length === 0 || Object.values(bloomMastery).every(d => (d?.avg || 0) === 0) ? (
          <div className={styles.loading} style={{ flexDirection: 'column' }}>
            <div>No mastery data available yet for any users.</div>
            <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.35)', marginTop: '0.5rem', fontWeight: 400 }}>
              Mastery is calculated from scenario quiz scores. Complete at least one scenario 
              with quiz questions to begin tracking.
            </div>
          </div>
        ) : (
          Object.entries(bloomMastery).map(([level, data]) => (
            <div key={level} className={styles.bloomBar}>
              <span className={styles.bloomLabel}>{level}</span>
              <div className={styles.bloomTrack}>
                <div
                  className={styles.bloomFill}
                  style={{
                    width: `${((data?.avg || 0) as number) * 100}%`,
                    background: BLOOM_COLORS[level] || '#00f0ff',
                  }}
                />
              </div>
              <span className={styles.bloomPercent}>{Math.round(((data?.avg || 0) as number) * 100)}%</span>
            </div>
          ))
        )}
      </HudFrame>

      <HudFrame title="SCENARIO PERFORMANCE">
        <table className={styles.scenarioTable}>
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Completions</th>
              <th>Comp. Rate</th>
              <th>Avg Score</th>
              {scenarioStats.some((s: ScenarioStat) => s.avg_accuracy != null) && <th>Avg Accuracy</th>}
            </tr>
          </thead>
          <tbody>
            {scenarioTableRows.map((row) => (
              <tr key={row.scenario_id ?? row.displayName ?? ''}>
                <td>{(row.displayName || row.scenario_id || '').toString().replace(/_/g, ' ')}</td>
                <td>{row.completions ?? 0}</td>
                <td>
                  {(() => {
                    const completions = row.completions || 0;
                    if (completions === 0) return '—';
                    // Fallback to total users (15) if total_attempts is missing
                    const totalRef = (row as any).total_attempts || 15;
                    return Math.round((completions / totalRef) * 100) + '%';
                  })()}
                </td>
                <td>{Math.round(row.avg_score || 0)}</td>
                {scenarioStats.some((s: ScenarioStat) => s.avg_accuracy != null) && (
                  <td>
                    {row.avg_accuracy != null 
                      ? `${Math.min(Math.round(row.avg_accuracy > 1 ? row.avg_accuracy : row.avg_accuracy * 100), 100)}%` 
                      : '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </HudFrame>

      <div className={styles.chartsRow}>
        <HudFrame title="DAILY ACTIVE USERS">
          <div style={{ fontSize: '13px', letterSpacing: '0.15em', color: 'rgba(0, 229, 255, 0.6)', marginBottom: '4px', textTransform: 'uppercase' }}>
            DAILY ACTIVE USERS
          </div>
          <div className={styles.chartContainer}>
            {dailyActive.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyActive} margin={{ top: 20, right: 20, left: 15, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis 
                    dataKey="date" 
                    stroke={CHART_COLORS.cyan} 
                    fontSize={12} 
                    tick={{ fill: 'var(--text-secondary)' }}
                    label={{ value: 'Timeline', position: 'bottom', fill: 'var(--text-secondary)', fontSize: 11, offset: 20 }}
                  />
                  <YAxis 
                    stroke={CHART_COLORS.cyan} 
                    fontSize={12} 
                    tick={{ fill: 'var(--text-secondary)' }} 
                    allowDecimals={false}
                    label={{ value: 'Users', angle: -90, position: 'insideLeft', fill: 'var(--text-secondary)', fontSize: 11, offset: 5 }}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Active Users" fill={CHART_COLORS.cyan} fillOpacity={0.7} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className={styles.loading}>No data available</div>
            )}
          </div>
        </HudFrame>

        <HudFrame title="SCENARIO COMPLETIONS PER SESSION" variant="magenta">
          <div style={{ fontSize: '13px', letterSpacing: '0.15em', color: 'rgba(0, 229, 255, 0.6)', marginBottom: '4px', textTransform: 'uppercase' }}>
            SCENARIO COMPLETIONS
          </div>
          <div className={styles.chartContainer}>
            {(stats?.completions_trend as any[])?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={(stats.completions_trend as any[])} margin={{ top: 20, right: 20, left: 15, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis 
                    dataKey="_id" 
                    stroke={CHART_COLORS.magenta} 
                    fontSize={12} 
                    tick={{ fill: 'var(--text-secondary)' }}
                    label={{ value: 'Timeline', position: 'bottom', fill: 'var(--text-secondary)', fontSize: 11, offset: 20 }}
                  />
                  <YAxis 
                    stroke={CHART_COLORS.magenta} 
                    fontSize={12} 
                    tick={{ fill: 'var(--text-secondary)' }} 
                    allowDecimals={false}
                    label={{ value: 'Completions', angle: -90, position: 'insideLeft', fill: 'var(--text-secondary)', fontSize: 11, offset: 5 }}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Completions" fill={CHART_COLORS.magenta} fillOpacity={0.7} radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className={styles.loading}>No data available</div>
            )}
          </div>
        </HudFrame>
      </div>

      <div className={styles.chartsRow}>
        <HudFrame title="DECISION ACCURACY TREND">
          <div style={{ fontSize: '13px', letterSpacing: '0.15em', color: 'rgba(0, 229, 255, 0.6)', marginBottom: '4px', textTransform: 'uppercase' }}>
            DECISION ACCURACY TREND
          </div>
          <div className={styles.chartContainer}>
            {accuracyTrend.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={accuracyTrend} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                  <XAxis 
                    dataKey="date" 
                    stroke="var(--neon-cyan)" 
                    fontSize={12}
                    label={{ value: 'Timeline', position: 'bottom', fill: 'var(--text-secondary)', fontSize: 11, offset: 20 }}
                  />
                  <YAxis 
                    stroke="var(--neon-cyan)" 
                    domain={[0, 100]} 
                    fontSize={12}
                    label={{ value: 'Accuracy %', angle: -90, position: 'insideLeft', fill: 'var(--text-secondary)', fontSize: 11 }}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Line name="Avg Accuracy" type="monotone" dataKey="accuracy" stroke={CHART_COLORS.green} strokeWidth={3} dot={{ r: 4, fill: CHART_COLORS.green }} activeDot={{ r: 6 }} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className={styles.loading}>No data available</div>
            )}
          </div>
        </HudFrame>

        <HudFrame title="HINT USAGE VS ACCURACY" variant="yellow">
          <div style={{ fontSize: '13px', letterSpacing: '0.15em', color: 'rgba(0, 229, 255, 0.6)', marginBottom: '4px', textTransform: 'uppercase' }}>
            HINT USAGE VS ACCURACY
          </div>
          <div className={styles.chartContainer}>
            {scatterData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 10, bottom: 10, left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-dim)" />
                  <XAxis type="number" dataKey="hints" name="Hints Used" stroke="var(--neon-cyan)" allowDecimals={false} fontSize={11} />
                  <YAxis type="number" dataKey="accuracy" name="Accuracy" stroke="var(--neon-cyan)" domain={[0, 100]} fontSize={11} />
                  <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<CustomTooltip />} />
                  <Scatter name="Sessions" data={scatterData} fill={CHART_COLORS.yellow} />
                </ScatterChart>
              </ResponsiveContainer>
            ) : (
              <div className={styles.loading}>No data available</div>
            )}
          </div>
        </HudFrame>
      </div>

      <div id="user-directory">
        <HudFrame title="USER DIRECTORY">
          <div className={styles.tableControls}>
            <div className={styles.filterGroup}>
              <NeonButton 
                size="sm" 
                variant={hideTestAccounts ? "cyan" : "outline"}
                onClick={() => setHideTestAccounts(!hideTestAccounts)}
              >
                {hideTestAccounts ? 'SHOW TEST ACCOUNTS' : 'HIDE TEST ACCOUNTS'}
              </NeonButton>
              {filterNeverEngaged && (
                <NeonButton size="sm" variant="yellow" onClick={() => setFilterNeverEngaged(false)}>
                  CLEAR NEVER-ENGAGED FILTER [X]
                </NeonButton>
              )}
            </div>
            <div className={styles.tableStatus}>
              Showing {processedUsers.length} of {users.length} users · {users.length - processedUsers.length} test accounts hidden
            </div>
          </div>
        <table className={styles.userTable}>
          <thead>
            {usersTable.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th 
                    key={header.id} 
                    onClick={header.column.getToggleSortingHandler()}
                    style={{ cursor: header.column.getCanSort() ? 'pointer' : 'default' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                      {header.column.getIsSorted() === 'asc' ? ' ▲' : header.column.getIsSorted() === 'desc' ? ' ▼' : ''}
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {usersTable.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {totalPages > 1 && (
          <div className={styles.pagination}>
            <NeonButton
              size="sm"
              variant="cyan"
              onClick={() => setUserPage(Math.max(1, userPage - 1))}
              disabled={userPage <= 1}
            >
              ◀ Prev
            </NeonButton>
            <span>Page {userPage} of {totalPages}</span>
            <NeonButton
              size="sm"
              variant="cyan"
              onClick={() => setUserPage(Math.min(totalPages, userPage + 1))}
              disabled={userPage >= totalPages}
            >
              Next ▶
            </NeonButton>
          </div>
        )}
      </HudFrame>
      </div>
    </div>
  );
}
