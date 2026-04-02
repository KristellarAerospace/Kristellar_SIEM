import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { normalizeLog } from '../../utils/logTransforms';
import '../css/EndpointDetailsPage.css';

const AUTO_REFRESH_INTERVAL_MS = 5000;
const ENDPOINT_LOG_LIMIT = 150;
const BROWSER_HISTORY_LIMIT = 50;
const endpointCacheKey = (id) => `kristellar_endpoint_${id}`;
const endpointLogsCacheKey = (id) => `kristellar_endpoint_logs_${id}`;
const endpointBrowserHistoryCacheKey = (id) => `kristellar_endpoint_browser_history_${id}`;

const readCached = (key, fallback) => {
  try {
    const cached = window.sessionStorage.getItem(key);
    return cached ? JSON.parse(cached) : fallback;
  } catch {
    return fallback;
  }
};

const writeCached = (key, value) => {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

const formatField = (value, fallback = '-') => {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  return value;
};

const formatDateTime = (value) => {
  if (!value) {
    return '-';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  return parsed.toLocaleString();
};

const statusClassName = (status) => String(status || '').trim().toLowerCase().replace(/\s+/g, '-');

const normalizeEndpoint = (endpoint) => ({
  id: formatField(endpoint?.id),
  name: formatField(endpoint?.name, 'Windows Endpoint'),
  ip: formatField(endpoint?.ip_address),
  group: formatField(endpoint?.group, 'default'),
  os: formatField(endpoint?.operating_system, 'Windows'),
  osVersion: formatField(endpoint?.os_version || endpoint?.version),
  node: formatField(endpoint?.cluster_node || endpoint?.name),
  version: formatField(endpoint?.version),
  status: formatField(endpoint?.status, 'disconnected').toLowerCase(),
  lastConnected: formatDateTime(endpoint?.last_connected),
  firstSeen: formatDateTime(endpoint?.first_seen),
  agentVersion: formatField(endpoint?.agent_version),
  serialNumber: formatField(endpoint?.serial_number),
  network: endpoint?.status === 'active' ? 'Stable' : (endpoint?.status === 'disconnected' ? 'Offline' : 'Unknown'),
  rawEndpoint: endpoint ?? {},
});

const normalizeBrowserHistoryItem = (item) => ({
  ...item,
  browser: formatField(item?.browser, 'Unknown'),
  profile: formatField(item?.profile, 'Default'),
  title: formatField(item?.title, 'Untitled page'),
  url: formatField(item?.url),
  visitTime: item?.visit_time ?? null,
  visitTimeLabel: formatDateTime(item?.visit_time),
});

const matchesEndpoint = (log, endpoint) => {
  const candidates = [
    endpoint.id,
    endpoint.name,
    endpoint.ip,
    endpoint.node,
  ]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());

  if (candidates.length === 0) {
    return false;
  }

  const logValues = [
    log.computer,
    log.computer_label,
    log.ip_address,
    log.ip_address_label,
    log.message,
  ]
    .filter(Boolean)
    .map((value) => String(value).toLowerCase());

  return candidates.some((candidate) => logValues.some((value) => value.includes(candidate)));
};

const getHostnameFromUrl = (value) => {
  try {
    return new URL(value).hostname;
  } catch {
    return '-';
  }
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

export default function EndpointDetailsPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const endpointFetchRef = useRef(false);
  const logsFetchRef = useRef(false);
  const historyFetchRef = useRef(false);
  const [endpointLogs, setEndpointLogs] = useState(() => readCached(endpointLogsCacheKey(id), []));
  const [browserHistory, setBrowserHistory] = useState(() => readCached(endpointBrowserHistoryCacheKey(id), []));
  const [endpoint, setEndpoint] = useState(() => readCached(endpointCacheKey(id), null));
  const [loading, setLoading] = useState(() => !readCached(endpointCacheKey(id), null));
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;

    const fetchEndpoint = async () => {
      if (endpointFetchRef.current) {
        return;
      }

      endpointFetchRef.current = true;
      try {
        setError('');
        const endpointData = await apiClient.getEndpoint(id);

        if (!isMounted) {
          return;
        }

        if (endpointData) {
          const normalizedEndpoint = normalizeEndpoint(endpointData);
          setEndpoint(normalizedEndpoint);
          writeCached(endpointCacheKey(id), normalizedEndpoint);
        } else {
          setEndpoint(null);
          setError('No endpoint details were returned for this agent.');
        }
      } catch (fetchError) {
        console.error('Failed to fetch endpoint data:', fetchError);
        if (isMounted) {
          setError('Unable to load endpoint details from backend.');
        }
      } finally {
        endpointFetchRef.current = false;
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    fetchEndpoint();
    const intervalId = setInterval(fetchEndpoint, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [id]);

  useEffect(() => {
    if (!endpoint) {
      return undefined;
    }

    let isMounted = true;

    const fetchEndpointLogs = async () => {
      if (logsFetchRef.current) {
        return;
      }

      logsFetchRef.current = true;
      try {
        const allLogs = await apiClient.getAllLogs(ENDPOINT_LOG_LIMIT);
        if (!isMounted) {
          return;
        }

        const relatedLogs = allLogs
          .map(normalizeLog)
          .filter((log) => matchesEndpoint(log, endpoint))
          .slice(0, 25);

        setEndpointLogs(relatedLogs);
        writeCached(endpointLogsCacheKey(id), relatedLogs);
      } finally {
        logsFetchRef.current = false;
      }
    };

    fetchEndpointLogs();
    const intervalId = setInterval(fetchEndpointLogs, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [endpoint, id]);

  useEffect(() => {
    if (!endpoint) {
      return undefined;
    }

    let isMounted = true;

    const fetchBrowserHistory = async () => {
      if (historyFetchRef.current) {
        return;
      }

      historyFetchRef.current = true;
      try {
        const items = await apiClient.getBrowserHistory(BROWSER_HISTORY_LIMIT, endpoint.id);
        if (!isMounted) {
          return;
        }

        const normalizedItems = items.map(normalizeBrowserHistoryItem);
        setBrowserHistory(normalizedItems);
        writeCached(endpointBrowserHistoryCacheKey(id), normalizedItems);
      } finally {
        historyFetchRef.current = false;
      }
    };

    fetchBrowserHistory();
    const intervalId = setInterval(fetchBrowserHistory, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [endpoint, id]);

  const recentActivities = endpointLogs.slice(0, 10).map((log) => ({
    id: `${log.log_type}-${log.id}`,
    timestamp: log.time_created_label,
    activity: log.source_label,
    details: log.message_label,
    severity: log.level_label,
  }));

  const recentSearches = browserHistory
    .map((item) => ({
      ...item,
      domain: getHostnameFromUrl(item.url),
      query: getSearchQuery(item.url),
    }))
    .filter((item) => item.query)
    .slice(0, 10);

  const lastVisitedSite = browserHistory[0]?.url ? getHostnameFromUrl(browserHistory[0].url) : '-';

  if (!endpoint && !loading) {
    return <div className="endpoint-details-wrapper"><div className="endpoint-details-container"><p>Endpoint not found.</p></div></div>;
  }

  return (
    <div className="endpoint-details-wrapper">
      <nav className="nav-bar">
        <div className="nav-brand">
          <div className="logo-icon"></div>
          Kristellar SOC
        </div>

        <div className="nav-tabs">
          <span className="tab" onClick={() => navigate('/')}>+ Dashboard</span>
          <span className="tab" onClick={() => navigate('/alerts')}>Alerts</span>
          <span className="tab" onClick={() => navigate('/events')}>Events</span>
          <span className="tab active" onClick={() => navigate('/endpoints')}>Endpoints</span>
          <span className="tab" onClick={() => navigate('/network')}>Network</span>
          <span className="tab" onClick={() => navigate('/reports')}>Reports</span>
        </div>

        <div className="nav-controls">
          <input type="text" placeholder="Search..." className="search-bar" />
          <div className="icon-btn notification">!<span className="badge-dot"></span></div>
        </div>
      </nav>

      <div className="endpoint-details-container">
        {loading ? (
          <p>Loading endpoint details...</p>
        ) : endpoint ? (
          <>
            <div className="breadcrumb">
              <span onClick={() => navigate('/endpoints')} className="breadcrumb-link">Endpoints</span>
              <span className="breadcrumb-sep">&gt;</span>
              <span>{endpoint.name}</span>
            </div>

            <div className="endpoint-hero">
              <div className="endpoint-hero-main">
                <div className="endpoint-hero-kicker">Endpoint Profile</div>
                <div className="endpoint-title">
                  <h1>{endpoint.name}</h1>
                  <span className={`status-badge status-${statusClassName(endpoint.status)}`}>{endpoint.status}</span>
                </div>
                <p className="endpoint-hero-subtitle">
                  Endpoint telemetry, identity, browser activity, and related system events collected for {endpoint.name}.
                </p>
                <div className="endpoint-meta-chips">
                  <span className="meta-chip">{endpoint.os}</span>
                  <span className="meta-chip">{endpoint.ip}</span>
                  <span className="meta-chip">{endpoint.group}</span>
                  <span className="meta-chip">Node {endpoint.node}</span>
                </div>
              </div>
            </div>

            {error && <p className="endpoint-error">{error}</p>}

            <div className="endpoint-stats-grid">
              <div className="stat-card">
                <span className="stat-label">Related Logs</span>
                <span className="stat-value">{endpointLogs.length}</span>
                <span className="stat-footnote">Matched across collected backend logs</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Browser Visits</span>
                <span className="stat-value">{browserHistory.length}</span>
                <span className="stat-footnote">Recent browser history items for this endpoint</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Last Connected</span>
                <span className="stat-value stat-value-compact">{endpoint.lastConnected}</span>
                <span className="stat-footnote">Latest heartbeat known to the registry</span>
              </div>
              <div className="stat-card">
                <span className="stat-label">Last Visited Site</span>
                <span className="stat-value stat-value-compact">{lastVisitedSite}</span>
                <span className="stat-footnote">Most recent domain observed in browser history</span>
              </div>
            </div>

            <div className="details-grid">
              <div className="detail-card primary">
                <h3>System Information</h3>
                <div className="detail-row"><span className="label">Endpoint ID:</span><span className="value">{endpoint.id}</span></div>
                <div className="detail-row"><span className="label">IP Address:</span><span className="value">{endpoint.ip}</span></div>
                <div className="detail-row"><span className="label">Operating System:</span><span className="value">{endpoint.os}</span></div>
                <div className="detail-row"><span className="label">OS Version:</span><span className="value">{endpoint.osVersion}</span></div>
                <div className="detail-row"><span className="label">Cluster Node:</span><span className="value">{endpoint.node}</span></div>
                <div className="detail-row"><span className="label">Version:</span><span className="value">{endpoint.version}</span></div>
              </div>

              <div className="detail-card">
                <h3>Connection Status</h3>
                <div className="detail-row"><span className="label">Current Status:</span><span className={`status-badge status-${statusClassName(endpoint.status)}`}>{endpoint.status}</span></div>
                <div className="detail-row"><span className="label">Last Connected:</span><span className="value">{endpoint.lastConnected}</span></div>
                <div className="detail-row"><span className="label">First Seen:</span><span className="value">{endpoint.firstSeen}</span></div>
                <div className="detail-row"><span className="label">Group:</span><span className="value">{endpoint.group}</span></div>
                <div className="detail-row"><span className="label">Agent Version:</span><span className="value">{endpoint.agentVersion}</span></div>
              </div>

              <div className="detail-card warning">
                <h3>Endpoint Summary</h3>
                <div className="detail-row"><span className="label">Network:</span><span className="value">{endpoint.network}</span></div>
                <div className="detail-row"><span className="label">Related Logs:</span><span className="value">{endpointLogs.length}</span></div>
                <div className="detail-row"><span className="label">Browser Visits:</span><span className="value">{browserHistory.length}</span></div>
                <div className="detail-row"><span className="label">Recent Searches:</span><span className="value">{recentSearches.length}</span></div>
              </div>

              <div className="detail-card">
                <h3>Identity</h3>
                <div className="detail-row"><span className="label">Name:</span><span className="value">{endpoint.name}</span></div>
                <div className="detail-row"><span className="label">Group:</span><span className="value">{endpoint.group}</span></div>
                <div className="detail-row"><span className="label">Node:</span><span className="value">{endpoint.node}</span></div>
                <div className="detail-row"><span className="label">Serial Number:</span><span className="value">{endpoint.serialNumber}</span></div>
              </div>
            </div>

            <div className="recent-activities browser-history-card">
              <div className="section-header">
                <div>
                  <h3>Recent Browser Activity</h3>
                  <p>Browsing history collected from this endpoint and available to other devices through the shared backend.</p>
                </div>
              </div>
              <table className="activities-table">
                <thead>
                  <tr>
                    <th>Visited At</th>
                    <th>Browser</th>
                    <th>Profile</th>
                    <th>Page Title</th>
                    <th>Domain</th>
                    <th>Search Query</th>
                  </tr>
                </thead>
                <tbody>
                  {browserHistory.length === 0 ? (
                    <tr>
                      <td colSpan="6">No browser history has been collected for this endpoint yet.</td>
                    </tr>
                  ) : browserHistory.map((item) => (
                    <tr key={item.id}>
                      <td>{item.visitTimeLabel}</td>
                      <td>{item.browser}</td>
                      <td>{item.profile}</td>
                      <td className="browser-title-cell">
                        <div className="browser-title">{item.title}</div>
                        <div className="browser-url">{item.url}</div>
                      </td>
                      <td>{getHostnameFromUrl(item.url)}</td>
                      <td>{getSearchQuery(item.url) || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="recent-activities">
              <div className="section-header">
                <div>
                  <h3>Recent Activities</h3>
                  <p>Latest log activity associated with this endpoint.</p>
                </div>
              </div>
              <table className="activities-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Activity Type</th>
                    <th>Details</th>
                    <th>Severity</th>
                  </tr>
                </thead>
                <tbody>
                  {recentActivities.length === 0 ? (
                    <tr>
                      <td colSpan="4">No related logs were found for this endpoint yet.</td>
                    </tr>
                  ) : recentActivities.map((activity) => (
                    <tr key={activity.id}>
                      <td>{activity.timestamp}</td>
                      <td>{activity.activity}</td>
                      <td>{activity.details}</td>
                      <td><span className={`severity-badge ${String(activity.severity).toLowerCase()}`}>{activity.severity}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p>{error || 'Endpoint not found.'}</p>
        )}
      </div>
    </div>
  );
}
