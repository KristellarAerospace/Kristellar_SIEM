import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { formatDateTime, normalizeLog } from '../../utils/logTransforms';
import '../css/ReadableEventPage.css';

const parseMaybeJson = (value) => {
  if (typeof value !== 'string') {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
};

const formatLabel = (key) => String(key)
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/^./, (char) => char.toUpperCase());

const formatPrimitive = (value, key = '') => {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return String(value);

  const normalizedKey = String(key).toLowerCase();
  if (typeof value === 'string' && (normalizedKey.includes('time') || normalizedKey.includes('date'))) {
    return formatDateTime(value);
  }

  return String(value);
};

const countItems = (value) => {
  if (Array.isArray(value)) {
    return value.length;
  }

  if (value && typeof value === 'object') {
    return Object.keys(value).length;
  }

  if (value === null || value === undefined || value === '') {
    return 0;
  }

  return 1;
};

function DataBlock({ title, data }) {
  if (data === null || data === undefined || data === '') {
    return null;
  }

  if (Array.isArray(data)) {
    if (data.length === 0) {
      return null;
    }

    const primitiveItems = data.every((item) => item === null || ['string', 'number', 'boolean'].includes(typeof item));
    if (primitiveItems) {
      return (
        <section className="readable-section">
          <div className="section-header">
            <div>
              <p className="section-kicker">Collection</p>
              <h3>{title}</h3>
            </div>
            <span className="section-count">{data.length} items</span>
          </div>
          <div className="chip-list">
            {data.map((item, index) => (
              <span key={`${title}-${index}`} className="value-chip">{formatPrimitive(item)}</span>
            ))}
          </div>
        </section>
      );
    }

    return (
      <section className="readable-section">
        <div className="section-header">
          <div>
            <p className="section-kicker">Collection</p>
            <h3>{title}</h3>
          </div>
          <span className="section-count">{data.length} items</span>
        </div>
        <div className="stacked-blocks">
          {data.map((item, index) => (
            <DataBlock key={`${title}-${index}`} title={`${title} ${index + 1}`} data={item} />
          ))}
        </div>
      </section>
    );
  }

  if (typeof data !== 'object') {
    return (
      <section className="readable-section">
        <div className="section-header">
          <div>
            <p className="section-kicker">Value</p>
            <h3>{title}</h3>
          </div>
        </div>
        <div className="single-value">{formatPrimitive(data, title)}</div>
      </section>
    );
  }

  const entries = Object.entries(data).filter(([, value]) => value !== null && value !== undefined && value !== '');
  const primitiveEntries = entries.filter(([, value]) => value === null || ['string', 'number', 'boolean'].includes(typeof value));
  const complexEntries = entries.filter(([, value]) => value && typeof value === 'object');

  return (
    <section className="readable-section">
      <div className="section-header">
        <div>
          <p className="section-kicker">Structured Data</p>
          <h3>{title}</h3>
        </div>
        <span className="section-count">{entries.length} fields</span>
      </div>

      {primitiveEntries.length > 0 && (
        <div className="field-grid">
          {primitiveEntries.map(([key, value]) => (
            <div key={`${title}-${key}`} className="field-card">
              <span className="field-label">{formatLabel(key)}</span>
              <span className="field-value">{formatPrimitive(value, key)}</span>
            </div>
          ))}
        </div>
      )}

      {complexEntries.length > 0 && (
        <div className="nested-sections">
          {complexEntries.map(([key, value]) => (
            <DataBlock key={`${title}-${key}`} title={formatLabel(key)} data={value} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function ReadableEventPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [eventDetails, setEventDetails] = useState(null);
  const [rawLog, setRawLog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadEvent = async () => {
      try {
        setError('');
        const logType = searchParams.get('logType');
        if (!logType) {
          setError('Missing log type for this event.');
          setLoading(false);
          return;
        }

        const log = await apiClient.getLogDetail(logType, eventId);
        if (!log) {
          setError('Event not found.');
          setLoading(false);
          return;
        }

        setRawLog(log);
        setEventDetails(normalizeLog(log));
      } catch (loadError) {
        console.error('Failed to load readable event details:', loadError);
        setError('Unable to load event details from backend.');
      } finally {
        setLoading(false);
      }
    };

    loadEvent();
  }, [eventId, searchParams]);

  const sections = useMemo(() => {
    if (!rawLog || !eventDetails) {
      return [];
    }

    const parsedPayload = parseMaybeJson(rawLog.raw_payload);
    const rawData = parseMaybeJson(rawLog.raw_data);
    const originalPayload = rawData?.original_payload ?? null;

    return [
      {
        title: 'Event Overview',
        data: {
          id: eventDetails.id,
          log_type: eventDetails.log_type,
          category: eventDetails.source_label,
          severity: eventDetails.level_label,
          event_id: eventDetails.event_id_label,
          computer: eventDetails.computer_label,
          ip_address: eventDetails.ip_address_label,
          time_created: eventDetails.time_created,
          created_at: rawLog.created_at,
          message: eventDetails.message_label,
        },
      },
      {
        title: 'Structured Payload',
        data: parsedPayload,
      },
      {
        title: 'Structured Raw Data',
        data: rawData,
      },
      {
        title: 'Original Payload',
        data: originalPayload,
      },
    ].filter((section) => section.data && (typeof section.data !== 'object' || Object.keys(section.data).length > 0));
  }, [eventDetails, rawLog]);

  const metrics = useMemo(() => {
    if (!eventDetails || !rawLog) {
      return [];
    }

    const parsedPayload = parseMaybeJson(rawLog.raw_payload);
    const rawData = parseMaybeJson(rawLog.raw_data);

    return [
      { label: 'Severity', value: eventDetails.level_label, tone: String(eventDetails.level).toLowerCase() },
      { label: 'Source', value: eventDetails.source_label, tone: 'neutral' },
      { label: 'Host', value: eventDetails.computer_label, tone: 'neutral' },
      { label: 'Structured Fields', value: String(countItems(rawData) + countItems(parsedPayload)), tone: 'accent' },
    ];
  }, [eventDetails, rawLog]);

  const logType = searchParams.get('logType');
  const rawRoute = `/events/${eventId}?logType=${encodeURIComponent(logType ?? '')}`;

  return (
    <div className="readable-event-page">
      <nav className="nav-bar glass-nav">
        <div className="nav-brand">Kristellar SOC</div>
        <div className="readable-actions">
          <button className="btn-back" onClick={() => navigate('/events')}>Back to Events</button>
          <button className="btn-back btn-primary-outline" onClick={() => navigate(rawRoute)} disabled={!logType}>
            Raw JSON View
          </button>
        </div>
      </nav>

      <main className="readable-event-container">
        {loading ? (
          <p>Loading event details...</p>
        ) : error || !eventDetails ? (
          <p>{error || 'Event not found.'}</p>
        ) : (
          <>
            <header className="readable-hero">
              <div className="hero-copy">
                <p className="eyebrow">SOC Analyst Event Console</p>
                <p>{eventDetails.message_label}</p>
                <p className="hero-subtitle">All backend fields remain visible, but the payload is reorganized into analyst-friendly sections so you can read it quickly like a real SOC event workspace.</p>
              </div>
              <div className="hero-meta">
                <span className={`result-badge ${String(eventDetails.level).toLowerCase()}`}>{eventDetails.level_label}</span>
                <span className="meta-pill">{eventDetails.source_label}</span>
                <span className="meta-pill">Event #{eventDetails.event_id_label}</span>
                <span className="meta-pill">{eventDetails.time_created_label}</span>
              </div>
            </header>

            <section className="metric-strip">
              {metrics.map((metric) => (
                <article key={metric.label} className={`metric-card tone-${metric.tone}`}>
                  <span className="metric-label">{metric.label}</span>
                  <strong className="metric-value">{metric.value}</strong>
                </article>
              ))}
            </section>

            <div className="intel-grid">
              <aside className="intel-sidebar">
                <section className="sidebar-card">
                  <p className="sidebar-title">Quick Facts</p>
                  <div className="sidebar-list">
                    <div>
                      <span>Event ID</span>
                      <strong>{eventDetails.event_id_label}</strong>
                    </div>
                    <div>
                      <span>Log ID</span>
                      <strong>{eventDetails.id}</strong>
                    </div>
                    <div>
                      <span>Host</span>
                      <strong>{eventDetails.computer_label}</strong>
                    </div>
                    <div>
                      <span>IP Address</span>
                      <strong>{eventDetails.ip_address_label}</strong>
                    </div>
                  </div>
                </section>

                <section className="sidebar-card">
                  <p className="sidebar-title">Event Timeline</p>
                  <div className="timeline-item">
                    <span className="timeline-label">Time Created</span>
                    <strong>{eventDetails.time_created_label}</strong>
                  </div>
                  <div className="timeline-item">
                    <span className="timeline-label">Stored In Backend</span>
                    <strong>{formatDateTime(rawLog.created_at)}</strong>
                  </div>
                </section>

                <section className="sidebar-card accent-card">
                  <p className="sidebar-title">Analyst Note</p>
                  <p className="sidebar-copy">This layout preserves the original event content, but separates overview, payload, and raw structures into cards so the same data is easier to scan during triage.</p>
                </section>
              </aside>

              <section className="intel-main">
                <div className="readable-layout">
                  {sections.map((section) => (
                    <DataBlock key={section.title} title={section.title} data={section.data} />
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
