import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { getAlertSeverity, getRemediationSteps, getRiskScore, normalizeLog } from '../../utils/logTransforms';
import '../css/AlertsDetailsPage.css';

const AUTO_REFRESH_INTERVAL_MS = 2000;
const alertCacheKey = (id, logType) => `kristellar_alert_${logType}_${id}`;

const readCached = (key) => {
  try {
    const cached = window.sessionStorage.getItem(key);
    return cached ? JSON.parse(cached) : null;
  } catch {
    return null;
  }
};

const writeCached = (key, value) => {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors and continue with in-memory state.
  }
};

export default function AlertDetailsPage() {
  const { alertId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const logType = searchParams.get('logType') || 'unknown';
  const cacheKey = alertCacheKey(alertId, logType);
  const [alertDetails, setAlertDetails] = useState(() => readCached(cacheKey));
  const [loading, setLoading] = useState(() => !readCached(cacheKey));

  useEffect(() => {
    let isMounted = true;

    const loadAlert = async () => {
      const currentLogType = searchParams.get('logType');
      if (!currentLogType) {
        if (isMounted) {
          setLoading(false);
        }
        return;
      }

      const log = await apiClient.getLogDetail(currentLogType, alertId);
      if (!log) {
        if (isMounted) {
          setLoading(false);
        }
        return;
      }

      const normalized = normalizeLog(log);
      const severity = getAlertSeverity(normalized);
      const details = {
        ...normalized,
        severity,
        riskScore: getRiskScore(severity),
        remediationSteps: getRemediationSteps(normalized, severity),
      };

      if (isMounted) {
        setAlertDetails(details);
        writeCached(alertCacheKey(alertId, currentLogType), details);
        setLoading(false);
      }
    };

    loadAlert();
    const intervalId = setInterval(loadAlert, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [alertId, searchParams]);

  if (loading) {
    return <div className="details-wrapper"><div className="details-container"><p>Loading alert details...</p></div></div>;
  }

  if (!alertDetails) {
    return <div className="details-wrapper"><div className="details-container"><p>Alert not found.</p></div></div>;
  }

  return (
    <div className="details-wrapper">
      <nav className="nav-bar">
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <div className="nav-brand">Kristellar SOC</div>
        </div>
        <button className="btn-back" onClick={() => navigate('/alerts')}>Back to Alerts</button>
      </nav>

      <div className="details-container">
        <div className="details-header">
          <div>
            <h1>Incident Details: ALT-{alertDetails.log_type?.toUpperCase()}-{alertDetails.id}</h1>
            <span style={{ color: 'var(--text-muted)' }}>Detected on: {alertDetails.time_created_label}</span>
          </div>
          <div className="header-actions">
            <button className="btn-primary">Acknowledge</button>
            <button className="btn-secondary">Isolate Host</button>
            <button className="btn-danger">Close Alert</button>
          </div>
        </div>

        <div className="details-grid">
          <div className="details-card risk-card">
            <h3>Risk Rating</h3>
            <div className="risk-score-container">
              <div className={`risk-circle ${alertDetails.riskScore > 80 ? 'critical' : 'high'}`}>
                <span className="risk-number">{alertDetails.riskScore}</span>
                <span className="risk-total">/100</span>
              </div>
            </div>
            <div className="status-info">
              <p><strong>Status:</strong> Open</p>
              <p><strong>Severity:</strong> <span className={`severity-badge ${alertDetails.severity.toLowerCase()}`}>{alertDetails.severity}</span></p>
              <p><strong>Event Type:</strong> {alertDetails.source_label}</p>
            </div>
          </div>

          <div className="details-card">
            <h3>Affected Host Information</h3>
            <ul className="info-list">
              <li><strong>Hostname:</strong> {alertDetails.computer_label}</li>
              <li><strong>Provider:</strong> {alertDetails.source ?? '-'}</li>
              <li><strong>Level:</strong> {alertDetails.level_label}</li>
              <li><strong>Created At:</strong> {alertDetails.created_at_label}</li>
            </ul>
          </div>

          <div className="details-card full-width">
            <h3>Threat Details / Indicators of Compromise (IoCs)</h3>
            <ul className="info-list ioc-list">
              <li><strong>Message:</strong> {alertDetails.message_label}</li>
              <li><strong>Raw Payload:</strong> <span className="code-font">{alertDetails.raw_payload_label}</span></li>
              <li><strong>Raw Data:</strong> <span className="code-font">{alertDetails.raw_data_label}</span></li>
            </ul>
          </div>

          <div className="details-card full-width remediation-card">
            <h3>Recommended Remediation Playbook</h3>
            <ol className="remediation-list">
              {alertDetails.remediationSteps.map((step, index) => (
                <li key={index}>
                  <label>
                    <input type="checkbox" className="remedy-checkbox" />
                    <span>{step}</span>
                  </label>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
