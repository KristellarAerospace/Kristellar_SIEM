import React, { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { normalizeLog } from '../../utils/logTransforms';
import '../css/DashboardPage.css';

const AUTO_REFRESH_INTERVAL_MS = 3000;
const DASHBOARD_CACHE_KEY = 'kristellar_dashboard_logs';
const DASHBOARD_BROWSER_HISTORY_CACHE_KEY = 'kristellar_dashboard_browser_history';
const DASHBOARD_LOGS_PER_AGENT = 100;
const DASHBOARD_BROWSER_HISTORY_LIMIT = 100;
const ENDPOINTS_CACHE_KEY = 'kristellar_endpoints';

const DUMMY_STATUS = {
  cpu: { percent: 41 },
  memory: { total_gb: 16, used_gb: 9.4, free_gb: 6.6, percent: 58.8 },
  disks: [{ drive: 'C:', total_gb: 512, used_gb: 317.8, free_gb: 194.2, percent: 62.1 }],
};

const THREAT_COLORS = {
  critical: '#ef4444',
  high: '#f97316',
  warning: '#f59e0b',
  informational: '#0284c7',
};

const readCachedLogs = () => {
  try {
    const cached = window.sessionStorage.getItem(DASHBOARD_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
};

const writeCachedLogs = (items) => {
  try {
    window.sessionStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

const readCachedBrowserHistory = () => {
  try {
    const cached = window.sessionStorage.getItem(DASHBOARD_BROWSER_HISTORY_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
};

const writeCachedBrowserHistory = (items) => {
  try {
    window.sessionStorage.setItem(DASHBOARD_BROWSER_HISTORY_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

const readCachedEndpoints = () => {
  try {
    const cached = window.sessionStorage.getItem(ENDPOINTS_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
};

const writeCachedEndpoints = (items) => {
  try {
    window.sessionStorage.setItem(ENDPOINTS_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

const normalizeAgent = (endpoint, index) => ({
  id: endpoint.id || `${index + 1}`,
  name: endpoint.name || endpoint.computer || 'Unknown Agent',
  ip: endpoint.ip_address || endpoint.ip || '-',
  node: endpoint.cluster_node || endpoint.node || '',
});

const isSameLocalDay = (value, targetDate) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return date.getFullYear() === targetDate.getFullYear()
    && date.getMonth() === targetDate.getMonth()
    && date.getDate() === targetDate.getDate();
};

const formatPercent = (value) => `${Number(value ?? 0).toFixed(1)}%`;
const formatGb = (value) => `${Number(value ?? 0).toFixed(1)} GB`;

const normalizeFilterValue = (value) => String(value ?? '').trim().toLowerCase();

const logMatchesAgent = (log, agent) => {
  if (!agent) {
    return true;
  }

  const logValues = [
    log.computer,
    log.computer_label,
    log.ip_address,
    log.ip_address_label,
  ].map(normalizeFilterValue).filter(Boolean);

  const agentValues = [
    agent.id,
    agent.name,
    agent.ip,
    agent.node,
  ].map(normalizeFilterValue).filter(Boolean);

  return agentValues.some((value) => logValues.includes(value));
};

const browserHistoryMatchesAgent = (item, agent) => {
  if (!agent) {
    return true;
  }

  const itemValues = [
    item.endpoint_id,
    item.endpoint_name,
    item.ip_address,
    item.raw_data?.endpoint_id,
    item.raw_data?.endpoint_name,
    item.raw_data?.endpoint_ip,
  ].map(normalizeFilterValue).filter(Boolean);

  const agentValues = [
    agent.id,
    agent.name,
    agent.ip,
    agent.node,
  ].map(normalizeFilterValue).filter(Boolean);

  return agentValues.some((value) => itemValues.includes(value));
};

const formatDateTime = (value) => {
  if (!value) {
    return '-';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString();
};

const getSearchQuery = (value) => {
  try {
    const parsed = new URL(value);
    const hostname = parsed.hostname.toLowerCase();
    if (hostname.includes('google.')) {
      return parsed.searchParams.get('q') || '';
    }
    if (hostname.includes('bing.com')) {
      return parsed.searchParams.get('q') || '';
    }
    if (hostname.includes('duckduckgo.com')) {
      return parsed.searchParams.get('q') || '';
    }
    if (hostname.includes('search.yahoo.com')) {
      return parsed.searchParams.get('p') || '';
    }
    return '';
  } catch {
    return '';
  }
};

const getHostFromUrl = (value) => {
  try {
    return new URL(value).hostname;
  } catch {
    return '-';
  }
};

const normalizeBrowserHistoryItem = (item) => ({
  ...item,
  browser: item?.browser || 'Unknown',
  profile: item?.profile || 'Default',
  title: item?.title || 'Untitled page',
  url: item?.url || '-',
  endpoint_name: item?.endpoint_name || item?.raw_data?.endpoint_name || 'Unknown Endpoint',
  visit_time_label: formatDateTime(item?.visit_time),
  search_query: getSearchQuery(item?.url),
  domain: getHostFromUrl(item?.url),
});

export default function DashboardPage() {
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [logs, setLogs] = useState(() => readCachedLogs());
  const [browserHistory, setBrowserHistory] = useState(() => readCachedBrowserHistory());
  const [agents, setAgents] = useState(() => readCachedEndpoints().map(normalizeAgent));
  const [selectedAgentId, setSelectedAgentId] = useState('all');
  const [systemStatus, setSystemStatus] = useState(null);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;
    let isFetching = false;

    const loadLogs = async () => {
      if (isFetching) {
        return;
      }

      isFetching = true;
      try {
        const refreshResult = await apiClient.refreshLogs(null, DASHBOARD_LOGS_PER_AGENT);
        if (!isMounted) {
          return;
        }

        const normalized = (refreshResult.logs ?? []).map(normalizeLog);
        setLogs(normalized);
        writeCachedLogs(normalized);
      } catch (error) {
        console.error('Failed to refresh dashboard logs:', error);
      } finally {
        isFetching = false;
      }
    };

    loadLogs();
    const intervalId = setInterval(loadLogs, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    let isFetching = false;

    const loadBrowserHistory = async () => {
      if (isFetching) {
        return;
      }

      isFetching = true;
      try {
        const items = await apiClient.getBrowserHistory(DASHBOARD_BROWSER_HISTORY_LIMIT);
        if (!isMounted) {
          return;
        }

        const normalized = items.map(normalizeBrowserHistoryItem);
        setBrowserHistory(normalized);
        writeCachedBrowserHistory(normalized);
      } catch (error) {
        console.error('Failed to fetch browser history:', error);
      } finally {
        isFetching = false;
      }
    };

    loadBrowserHistory();
    const intervalId = setInterval(loadBrowserHistory, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    let isFetching = false;

    const loadAgents = async () => {
      if (isFetching) {
        return;
      }

      isFetching = true;
      const data = await apiClient.getEndpoints();
      if (!isMounted) {
        isFetching = false;
        return;
      }

      const normalized = data.map(normalizeAgent);
      if (normalized.length > 0) {
        setAgents(normalized);
        writeCachedEndpoints(normalized);
      }
      isFetching = false;
    };

    loadAgents();
    const intervalId = setInterval(loadAgents, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    let isFetching = false;

    const loadSystemStatus = async () => {
      if (isFetching) {
        return;
      }

      isFetching = true;
      const data = await apiClient.getSystemStatus();
      if (!isMounted) {
        isFetching = false;
        return;
      }

      setSystemStatus(data);
      isFetching = false;
    };

    loadSystemStatus();
    const intervalId = setInterval(loadSystemStatus, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  const displayLogs = logs;
  const displayStatus = systemStatus ?? DUMMY_STATUS;
  const usingDummyStatus = systemStatus == null;

  const agentOptions = useMemo(() => {
    if (agents.length > 0) {
      return agents;
    }

    return Array.from(
      new Map(
        displayLogs
          .filter((log) => normalizeFilterValue(log.computer))
          .map((log, index) => [
            normalizeFilterValue(log.computer),
            {
              id: `log-agent-${index + 1}`,
              name: log.computer,
              ip: log.ip_address,
              node: '',
            },
          ])
      ).values()
    );
  }, [agents, displayLogs]);

  const selectedAgent = useMemo(
    () => agentOptions.find((agent) => agent.id === selectedAgentId) ?? null,
    [agentOptions, selectedAgentId]
  );

  useEffect(() => {
    if (selectedAgentId !== 'all' && selectedAgent == null) {
      setSelectedAgentId('all');
    }
  }, [selectedAgent, selectedAgentId]);

  const filteredLogs = useMemo(() => (
    selectedAgent ? displayLogs.filter((log) => logMatchesAgent(log, selectedAgent)) : displayLogs
  ), [displayLogs, selectedAgent]);

  const filteredBrowserHistory = useMemo(() => (
    selectedAgent ? browserHistory.filter((item) => browserHistoryMatchesAgent(item, selectedAgent)) : browserHistory
  ), [browserHistory, selectedAgent]);

  const recentBrowserActivity = useMemo(() => filteredBrowserHistory.slice(0, 5), [filteredBrowserHistory]);

  const todayEventsCount = useMemo(() => {
    const today = new Date();
    return filteredLogs.filter((log) => isSameLocalDay(log.time_created, today)).length;
  }, [filteredLogs]);

  const currentAlertsCount = useMemo(() => filteredLogs.filter((log) => ['Warning', 'Error'].includes(log.level)).length, [filteredLogs]);
  const recentEvents = useMemo(() => filteredLogs.slice(0, 4), [filteredLogs]);
  const uniqueHosts = useMemo(() => new Set(filteredLogs.map((log) => log.computer).filter(Boolean)).size, [filteredLogs]);
  const criticalThreats = useMemo(() => filteredLogs.filter((log) => log.log_type === 'defender' && log.level === 'Error').length, [filteredLogs]);

  const threatBreakdown = useMemo(() => {
    const critical = filteredLogs.filter((log) => log.log_type === 'defender' && log.level === 'Error').length;
    const high = filteredLogs.filter((log) => log.log_type !== 'defender' && log.level === 'Error').length;
    const warning = filteredLogs.filter((log) => log.level === 'Warning').length;
    const informational = filteredLogs.filter((log) => !['Warning', 'Error'].includes(log.level)).length;

    return [
      { key: 'critical', name: 'Critical', value: critical, description: 'Immediate analyst action required.' },
      { key: 'high', name: 'High Risk', value: high, description: 'Serious failures or blocked activity.' },
      { key: 'warning', name: 'Warning', value: warning, description: 'Suspicious signals worth review.' },
      { key: 'informational', name: 'Informational', value: informational, description: 'Normal telemetry and heartbeat traffic.' },
    ].filter((item) => item.value > 0);
  }, [filteredLogs]);

  const totalThreatSignals = useMemo(() => threatBreakdown.reduce((sum, item) => sum + item.value, 0), [threatBreakdown]);

  const mostUtilizedDisk = useMemo(() => {
    const disks = Array.isArray(displayStatus.disks) ? displayStatus.disks : [];
    if (disks.length === 0) {
      return null;
    }

    return disks.reduce((highest, disk) => (disk.percent > highest.percent ? disk : highest), disks[0]);
  }, [displayStatus]);

  const endpointHealthCards = useMemo(() => ([
    {
      key: 'cpu',
      title: 'CPU Usage',
      percent: Number(displayStatus.cpu?.percent ?? 0),
      accentClass: 'cpu',
      valueLabel: formatPercent(displayStatus.cpu?.percent),
      detailLabel: 'Processor load',
      footerLabel: usingDummyStatus ? 'Demo status data' : 'Live system status',
    },
    {
      key: 'memory',
      title: 'Memory Usage',
      percent: Number(displayStatus.memory?.percent ?? 0),
      accentClass: 'memory',
      valueLabel: formatPercent(displayStatus.memory?.percent),
      detailLabel: `${formatGb(displayStatus.memory?.used_gb)} / ${formatGb(displayStatus.memory?.total_gb)}`,
      footerLabel: `${formatGb(displayStatus.memory?.free_gb)} free`,
    },
    {
      key: 'disk',
      title: 'Disk Usage',
      percent: Number(mostUtilizedDisk?.percent ?? 0),
      accentClass: 'disk',
      valueLabel: formatPercent(mostUtilizedDisk?.percent),
      detailLabel: mostUtilizedDisk ? `${mostUtilizedDisk.drive}  ${formatGb(mostUtilizedDisk.used_gb)} / ${formatGb(mostUtilizedDisk.total_gb)}` : 'No disk data',
      footerLabel: mostUtilizedDisk ? `${formatGb(mostUtilizedDisk.free_gb)} free` : (usingDummyStatus ? 'Demo status data' : 'Waiting for backend'),
    },
  ]), [displayStatus, mostUtilizedDisk, usingDummyStatus]);

  return (
    <div className="siem-dashboard">
      <nav className="nav-bar">
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <div className="nav-brand">
            <div className="logo-icon"></div>
            Kristellar SOC
          </div>
          <div className="nav-tabs">
            <div className="nav-tab active" onClick={() => navigate('/')}>Dashboard</div>
            <div className="nav-tab" onClick={() => navigate('/alerts')}>Alerts</div>
            <div className="nav-tab" onClick={() => navigate('/events')}>Events</div>
            <div className="nav-tab" onClick={() => navigate('/endpoints')}>Endpoints</div>
            <div className="nav-tab" onClick={() => navigate('/network')}>Network</div>
            <div className="nav-tab" onClick={() => navigate('/reports')}>Reports</div>
          </div>
        </div>

        <div className="nav-controls">
          <div className="clock">{currentTime.toLocaleTimeString()}</div>
          <div className="search-container">
            <div className="search-icon"></div>
            <input type="text" className="search-bar" placeholder="Search..." />
          </div>
        </div>
      </nav>

      <main className="dashboard-container">
        <div className="card dashboard-filter-card">
          <div className="dashboard-filter-copy">
            <div className="dashboard-filter-label">Agent</div>
            <div className="dashboard-filter-subtitle">
              {selectedAgent
                ? `Showing dashboard data for ${selectedAgent.name}${selectedAgent.ip && selectedAgent.ip !== '-' ? ` (${selectedAgent.ip})` : ''}.`
                : 'Showing dashboard data for all agents.'}
            </div>
          </div>

          <div className="dashboard-filter-controls">
            <select
              className="dashboard-agent-select"
              value={selectedAgentId}
              onChange={(event) => setSelectedAgentId(event.target.value)}
            >
              <option value="all">All agents</option>
              {agentOptions.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name}{agent.ip && agent.ip !== '-' ? ` - ${agent.ip}` : ''}
                </option>
              ))}
            </select>

            <div className="dashboard-filter-stat">
              {filteredLogs.length} log{filteredLogs.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="kpi-row">
          <div className="card kpi-card">
            <div className="kpi-label">Total Events Today</div>
            <div className="kpi-value">{todayEventsCount}</div>
          </div>
          <div className="card kpi-card">
            <div className="kpi-label">Active Hosts</div>
            <div className="kpi-value text-blue">{uniqueHosts}</div>
          </div>
          <div className="card kpi-card">
            <div className="kpi-label">Current Alerts</div>
            <div className="kpi-value text-orange">{currentAlertsCount}</div>
          </div>
          <div className="card kpi-card">
            <div className="kpi-label">Critical Threats</div>
            <div className="kpi-value text-red">{criticalThreats}</div>
          </div>
        </div>

        <div className="grid-row-2">
          <div className="card">
            <div className="card-header">
            </div>
            {recentBrowserActivity.length > 0 ? (
              <div className="browsing-history-list">
                {recentBrowserActivity.map((item) => (
                  <div key={item.id} className="browsing-history-item">
                    <div className="browsing-history-topline">
                      <strong>{item.search_query || item.title}</strong>
                      <span>{item.visit_time_label}</span>
                    </div>
                    <div className="browsing-history-url">{item.url}</div>
                    <div className="browsing-history-meta">
                      {item.endpoint_name} | {item.browser} | {item.profile} | {item.domain}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="empty-panel-copy">No browser history is available for the current agent selection yet.</p>
            )}
          </div>

          <div className="card threat-card">
            <div className="card-header">
              <span>Threat Detection</span>
              <span className="dots">...</span>
            </div>
            <div className="threat-content">
              <div className="threat-chart-panel">
                <div className="pie-wrapper">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={threatBreakdown} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62} paddingAngle={3} strokeWidth={0}>
                        {threatBreakdown.map((entry) => (
                          <Cell key={entry.key} fill={THREAT_COLORS[entry.key]} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pie-center-label">
                    <strong>{totalThreatSignals}</strong>
                    <span>Signals</span>
                  </div>
                </div>
              </div>

              <div className="threat-legend-panel">
                <div className="list-header">Threat Breakdown</div>
                {threatBreakdown.length > 0 ? (
                  threatBreakdown.map((item) => (
                    <div key={item.key} className="threat-legend-item">
                      <span className="threat-color-dot" style={{ backgroundColor: THREAT_COLORS[item.key] }}></span>
                      <div className="threat-legend-copy">
                        <div className="threat-legend-topline">
                          <strong>{item.name}</strong>
                          <span>{item.value}</span>
                        </div>
                        <p>{item.description}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="empty-panel-copy">Waiting for live threat telemetry.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid-row-2">
          <div className="card">
            <div className="card-header">
              <span>Endpoint Health</span>
              <span className="dots">...</span>
            </div>
            <div className="endpoint-charts">
              {endpointHealthCards.map((item) => (
                <div key={item.key} className={`endpoint-card endpoint-card-${item.accentClass}`}>
                  <div className="mini-title">{item.title}</div>
                  <div className="endpoint-usage-value">{item.valueLabel}</div>
                  <div className="endpoint-usage-detail">{item.detailLabel}</div>
                  <div className="endpoint-progress-track">
                    <div className="endpoint-progress-fill" style={{ width: `${Math.max(0, Math.min(item.percent, 100))}%` }}></div>
                  </div>
                  <div className="endpoint-usage-footer">{item.footerLabel}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <span>Network Activity</span>
              <span className="dots">...</span>
            </div>
            <div className="network-content">
              <div className="network-col">
                <div className="list-header">Top Log Categories</div>
                <div className="net-row"><span>Application Logs</span><span style={{ fontWeight: 'bold' }}>{filteredLogs.filter((log) => log.log_type === 'application').length}</span></div>
                <div className="net-row"><span>System Logs</span><span style={{ fontWeight: 'bold' }}>{filteredLogs.filter((log) => log.log_type === 'system').length}</span></div>
                <div className="net-row"><span>Defender Logs</span><span style={{ fontWeight: 'bold' }}>{filteredLogs.filter((log) => log.log_type === 'defender').length}</span></div>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span>Recent Security Events</span>
            <span className="dots">...</span>
          </div>
          <table className="events-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Host</th>
                <th>Event</th>
                <th>Severity</th>
              </tr>
            </thead>
            <tbody>
              {recentEvents.length > 0 ? (
                recentEvents.map((event) => (
                  <tr key={`${event.log_type}-${event.id}`} onClick={() => navigate(`/events/${event.id}?logType=${event.log_type}`)} style={{ cursor: 'pointer' }}>
                    <td style={{ color: 'var(--text-muted)' }}>{event.time_created_label}</td>
                    <td style={{ fontWeight: '500' }}>{event.computer_label}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{event.message_label}</td>
                    <td><span className={`badge ${event.level_label}`}>{event.level_label}</span></td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="4" className="empty-table-cell">Waiting for live logs from the backend.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}
