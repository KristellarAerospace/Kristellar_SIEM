import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { createAlertFromLog, normalizeLog } from '../../utils/logTransforms';
import '../css/AlertsPage.css';

const AUTO_REFRESH_INTERVAL_MS = 5000;
const ALERTS_CACHE_KEY = 'kristellar_alerts_logs';
const ALERTS_LOG_LIMIT = 120;

const readCachedLogs = () => {
  try {
    const cached = window.sessionStorage.getItem(ALERTS_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
};

const writeCachedLogs = (items) => {
  try {
    window.sessionStorage.setItem(ALERTS_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

export default function AlertsPage() {
  const navigate = useNavigate();
  const [severityFilter, setSeverityFilter] = useState('All');
  const [logs, setLogs] = useState(() => readCachedLogs());
  const [loading, setLoading] = useState(() => readCachedLogs().length === 0);

  useEffect(() => {
    let isMounted = true;
    let isFetching = false;

    const loadAlerts = async () => {
      if (isFetching) {
        return;
      }

      isFetching = true;
      const data = await apiClient.getAllLogs(ALERTS_LOG_LIMIT);
      if (!isMounted) {
        isFetching = false;
        return;
      }

      if (data.length > 0) {
        const normalized = data.map(normalizeLog);
        setLogs(normalized);
        writeCachedLogs(normalized);
      }

      setLoading(false);
      isFetching = false;
    };

    loadAlerts();
    const intervalId = setInterval(loadAlerts, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  const alerts = useMemo(() => logs.filter((log) => ['Warning', 'Error'].includes(log.level)).map(createAlertFromLog), [logs]);
  const filteredAlerts = severityFilter === 'All' ? alerts : alerts.filter((alert) => alert.severity === severityFilter);

  return (
    <div className="alerts-wrapper">
      <nav className="nav-bar">
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <div className="nav-brand">
            <div className="logo-icon"></div>
            Kristellar SOC
          </div>
          <div className="nav-tabs">
            <div className="nav-tab" onClick={() => navigate('/')}>Dashboard</div>
            <div className="nav-tab active" onClick={() => navigate('/alerts')}>Alerts</div>
            <div className="nav-tab" onClick={() => navigate('/events')}>Events</div>
            <div className="nav-tab" onClick={() => navigate('/endpoints')}>Endpoints</div>
            <div className="nav-tab" onClick={() => navigate('/network')}>Network</div>
            <div className="nav-tab" onClick={() => navigate('/reports')}>Reports</div>
          </div>
        </div>

        <div className="nav-controls">
          <div className="search-container">
            <div className="search-icon"></div>
            <input type="text" className="search-bar" placeholder="Search..." />
          </div>
        </div>
      </nav>

      <div className="alerts-container">
        <div className="alerts-header">
          <h1>Alerts</h1>
          <div className="alerts-controls">
            <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)} className="severity-filter">
              <option value="All">All Severities</option>
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
            <button className="btn-action" onClick={() => setLogs(readCachedLogs())}>Refresh</button>
            <button className="btn-action">Mark as Read</button>
          </div>
        </div>

        <div className="alerts-table-wrapper">
          <table className="alerts-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}><input type="checkbox" /></th>
                <th>Alert ID</th>
                <th>Severity</th>
                <th>Type</th>
                <th>Host</th>
                <th>Timestamp</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="8">Loading alerts...</td></tr>
              ) : filteredAlerts.map((alert) => (
                <tr key={alert.id}>
                  <td><input type="checkbox" /></td>
                  <td style={{ fontWeight: '600' }}>{alert.id}</td>
                  <td><span className={`severity-badge ${alert.severity.toLowerCase()}`}>{alert.severity}</span></td>
                  <td>{alert.type}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{alert.host}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{alert.timestamp}</td>
                  <td>{alert.description}</td>
                  <td className="alerts-actions">
                    <button className="btn-small btn-view" onClick={() => navigate(`/alerts/${alert.logId}?logType=${alert.logType}`)}>View</button>
                    <button className="btn-small btn-resolve">Resolve</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
