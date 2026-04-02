import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import { normalizeLog } from '../../utils/logTransforms';
import '../css/EventDetailsPage.css';

export default function EventDetailsPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [eventDetails, setEventDetails] = useState(null);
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

        setEventDetails(normalizeLog(log));
      } catch (loadError) {
        console.error('Failed to load event details:', loadError);
        setError('Unable to load event details from backend.');
      } finally {
        setLoading(false);
      }
    };

    loadEvent();
  }, [eventId, searchParams]);

  const logType = searchParams.get('logType');
  const readableRoute = `/events/${eventId}/readable?logType=${encodeURIComponent(logType ?? '')}`;

  return (
    <div className="event-details-wrapper">
      <nav className="nav-bar">
        <div className="nav-brand">Kristellar SOC</div>
        <div className="event-actions">
          <button className="btn-back" onClick={() => navigate('/events')}>Back to Events</button>
          <button className="btn-back btn-primary-outline" onClick={() => navigate(readableRoute)} disabled={!logType}>
            Readable View
          </button>
        </div>
      </nav>

      <div className="event-details-container">
        {loading ? (
          <p>Loading event details...</p>
        ) : error || !eventDetails ? (
          <p>{error || 'Event not found.'}</p>
        ) : (
          <>
            <div className="details-header">
              <div>
                <h1>Raw Event Details</h1>
                <span className="timestamp">Logged on {eventDetails.time_created_label}</span>
              </div>
              <span className={`result-badge ${String(eventDetails.level).toLowerCase()}`}>
                {eventDetails.level_label}
              </span>
            </div>

            <div className="details-grid">
              <div className="details-card">
                <h3>Basic Details</h3>
                <ul className="info-list">
                  <li><strong>ID:</strong> {eventDetails.id}</li>
                  <li><strong>Event ID:</strong> {eventDetails.event_id_label}</li>
                  <li><strong>IP Address:</strong> {eventDetails.ip_address_label}</li>
                  <li><strong>Message:</strong> {eventDetails.message_label}</li>
                </ul>
              </div>

              <div className="details-card">
                <h3>Additional Details</h3>
                <ul className="info-list">
                  <li><strong>Category:</strong> {eventDetails.source_label}</li>
                  <li><strong>Computer:</strong> {eventDetails.computer_label}</li>
                  <li><strong>Time Created:</strong> <span className="code-font">{eventDetails.time_created_label}</span></li>
                  <li><strong>Created At:</strong> <span className="code-font">{eventDetails.created_at_label}</span></li>
                </ul>
              </div>

              <div className="details-card full-width">
                <h3>Raw JSON Parameters</h3>
                <div className="raw-payload-box">
                  <pre>{eventDetails.raw_payload_label}</pre>
                </div>
              </div>

              <div className="details-card full-width">
                <h3>Parsed Raw Data</h3>
                <div className="raw-payload-box secondary-panel">
                  <pre>{eventDetails.raw_data_label}</pre>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
