import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { normalizeLog } from '../../utils/logTransforms';
import '../css/EventsPage.css';

const AUTO_REFRESH_INTERVAL_MS = 2000;
const EVENTS_CACHE_KEY = 'kristellar_events_logs';
const getImportedCount = (result = {}) => Object.values(result).reduce((sum, count) => sum + Number(count || 0), 0);

const readCachedEvents = () => {
  try {
    const cached = window.sessionStorage.getItem(EVENTS_CACHE_KEY);
    return cached ? JSON.parse(cached) : [];
  } catch {
    return [];
  }
};

const writeCachedEvents = (items) => {
  try {
    window.sessionStorage.setItem(EVENTS_CACHE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

export default function EventsPage() {
  const navigate = useNavigate();
  const [logFilter, setLogFilter] = useState('All');
  const [timeRange, setTimeRange] = useState('all');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [searchTerm, setSearchTerm] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [events, setEvents] = useState(() => readCachedEvents());
  const [loading, setLoading] = useState(() => readCachedEvents().length === 0);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadEvents = async ({ importFresh = false, silent = false } = {}) => {
    try {
      if (!silent) {
        setError('');
        setStatusMessage('');
      }

      let logs = [];
      if (importFresh) {
        const refreshResult = await apiClient.refreshLogs();
        logs = refreshResult.logs;
        if (!silent) {
          const importedCount = getImportedCount(refreshResult.imported);
          setStatusMessage(importedCount > 0 ? `Imported ${importedCount} new log(s) from backend.` : 'Refresh completed. No new logs were imported.');
        }
      } else {
        logs = await apiClient.getAllLogs();
        if (!silent && logs.length === 0) {
          const imported = await apiClient.importLogs();
          logs = await apiClient.getAllLogs();
          const importedCount = getImportedCount(imported);
          if (importedCount > 0) {
            setStatusMessage(`Imported ${importedCount} log(s) from backend.`);
          }
        }
      }

      const normalized = logs.map(normalizeLog);
      setEvents(normalized);
      writeCachedEvents(normalized);
    } catch (loadError) {
      console.error('Failed to load logs:', loadError);
      if (!silent) {
        setError('Unable to load logs from backend. Make sure the backend is running on port 8000.');
        if (events.length === 0) {
          setEvents([]);
        }
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      loadEvents({ silent: true });
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, []);

  const filteredEvents = useMemo(() => {
    return events.filter((event) => {
      const matchesLog = logFilter === 'All' || event.source_label === logFilter;
      const eventDate = new Date(event.time_created);
      const now = new Date();
      const diffInHours = (now - eventDate) / (1000 * 60 * 60);

      let matchesTime = true;
      if (!Number.isNaN(eventDate.getTime())) {
        if (timeRange === '1h') matchesTime = diffInHours <= 1;
        else if (timeRange === '24h') matchesTime = diffInHours <= 24;
        else if (timeRange === '7d') matchesTime = diffInHours <= 24 * 7;
        else if (timeRange === '30d') matchesTime = diffInHours <= 24 * 30;
      }

      const searchable = [
        event.id,
        event.event_id_label,
        event.ip_address_label,
        event.message_label,
        event.source_label,
        event.time_created_label,
      ].join(' ').toLowerCase();

      const matchesSearch = searchable.includes(searchTerm.toLowerCase());

      return matchesLog && matchesTime && matchesSearch;
    });
  }, [events, logFilter, searchTerm, timeRange]);

  const warningCount = useMemo(() => filteredEvents.filter((event) => event.level === 'Warning').length, [filteredEvents]);
  const errorCount = useMemo(() => filteredEvents.filter((event) => event.level === 'Error').length, [filteredEvents]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadEvents({ silent: false });
    setIsRefreshing(false);
  };

  const handleExportClick = async (format) => {
    try {
      const exportResult = await apiClient.exportLogs(events.length || 100);
      const exportedCount = getImportedCount(exportResult);
      setStatusMessage(exportedCount > 0 ? `Exported ${exportedCount} log(s) through backend as ${format}.` : `Backend export finished for ${format}.`);
    } catch (exportError) {
      console.error('Export failed:', exportError);
      setError('Failed to export logs from backend.');
    } finally {
      setIsExportMenuOpen(false);
    }
  };

  return (
    <div className="events-wrapper">
      <nav className="nav-bar">
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <div className="nav-brand">Kristellar SOC</div>
          <div className="nav-tabs">
            <div className="nav-tab" onClick={() => navigate('/')}>Dashboard</div>
            <div className="nav-tab" onClick={() => navigate('/alerts')}>Alerts</div>
            <div className="nav-tab active" onClick={() => navigate('/events')}>Events</div>
            <div className="nav-tab" onClick={() => navigate('/endpoints')}>Endpoints</div>
            <div className="nav-tab" onClick={() => navigate('/network')}>Network</div>
            <div className="nav-tab" onClick={() => navigate('/reports')}>Reports</div>
          </div>
        </div>

        <div className="nav-controls">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginRight: '15px' }}>
            <div className="clock">{currentTime.toLocaleTimeString()}</div>
            <select className="time-filter-select" value={timeRange} onChange={(e) => setTimeRange(e.target.value)}>
              <option value="1h">Last 1 Hour</option>
              <option value="24h">Last 24 Hours</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
              <option value="all">All Time</option>
            </select>
          </div>
          <div className="search-container">
            <div className="search-icon"></div>
            <input
              type="text"
              className="search-bar"
              placeholder="Search by event id, IP address, or message..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>
      </nav>

      <div className="events-container">
        <div className="events-header">
          <h1>Events</h1>
          <div className="events-controls">
            <select value={logFilter} onChange={(e) => setLogFilter(e.target.value)} className="event-filter">
              <option value="All">All Logs</option>
              <option value="Application Logs">Application Logs</option>
              <option value="System Logs">System Logs</option>
              <option value="Defender Logs">Defender Logs</option>
            </select>

            <button className="btn-action" onClick={handleRefresh} disabled={isRefreshing || loading}>
              {isRefreshing ? <span className="spinner-inline">Refreshing...</span> : 'Refresh'}
            </button>

            <div className="dropdown-container">
              <button className="btn-action" onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}>Export</button>
              {isExportMenuOpen && (
                <div className="dropdown-menu">
                  <div className="dropdown-header">Export Data As</div>
                  <button className="dropdown-item" onClick={() => handleExportClick('PDF')}>Export as PDF</button>
                  <button className="dropdown-item" onClick={() => handleExportClick('CSV')}>Export as CSV</button>
                  <button className="dropdown-item" onClick={() => handleExportClick('JSON')}>Export as JSON</button>
                  <button className="dropdown-item" onClick={() => handleExportClick('Excel')}>Export as Excel</button>
                </div>
              )}
            </div>
          </div>
        </div>

        {statusMessage && <div style={{ marginBottom: '16px', color: 'var(--blue)', fontWeight: 600 }}>{statusMessage}</div>}
        {error && <div style={{ marginBottom: '16px', color: 'var(--red)', fontWeight: 600 }}>{error}</div>}

        <div className="events-stats">
          <div className="event-stat event-stat-total">
            <span className="stat-chip">Live Overview</span>
            <span className="stat-label">Total Events</span>
            <span className="stat-value">{filteredEvents.length}</span>
            <span className="stat-caption">All matching telemetry in the selected view.</span>
          </div>
          <div className="event-stat event-stat-warning">
            <span className="stat-chip">Needs Review</span>
            <span className="stat-label">Warnings</span>
            <span className="stat-value">{warningCount}</span>
            <span className="stat-caption">Suspicious or degraded activity worth analyst attention.</span>
          </div>
          <div className="event-stat event-stat-error">
            <span className="stat-chip">High Priority</span>
            <span className="stat-label">Errors</span>
            <span className="stat-value">{errorCount}</span>
            <span className="stat-caption">Failed operations and critical issues from incoming logs.</span>
          </div>
        </div>

        <div className="events-table-wrapper">
          <table className="events-table summary-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Event ID</th>
                <th>IP Address</th>
                <th>Message</th>
                <th>Time Created</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody style={{ opacity: isRefreshing ? 0.5 : 1, transition: 'opacity 0.2s' }}>
              {loading ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Loading events...</td></tr>
              ) : filteredEvents.length === 0 ? (
                <tr><td colSpan="6" style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>No events found.</td></tr>
              ) : (
                filteredEvents.map((event) => (
                  <tr key={`${event.log_type}-${event.id}`} className={event.level === 'Warning' ? 'row-warning' : event.level === 'Error' ? 'row-danger' : ''}>
                    <td style={{ fontWeight: '600' }}>{event.id}</td>
                    <td style={{ fontWeight: '600' }}>{event.event_id_label}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{event.ip_address_label}</td>
                    <td className="message-cell">{event.message_label}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{event.time_created_label}</td>
                    <td>
                      <button className="btn-small btn-view" onClick={() => navigate(`/events/${event.id}/readable?logType=${event.log_type}`)}>
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
