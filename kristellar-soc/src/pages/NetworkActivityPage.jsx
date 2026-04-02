import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import '../css/NetworkActivityPage.css'; // Verify this path!

export default function NetworkActivityPage() {
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());

  // Live clock effect
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Mock data for the network table
  const networkLogs = [
    { id: 'NET-01', time: '11:58:22', source: '192.168.1.45', destination: '10.0.0.5', port: '443', protocol: 'TCP', status: 'Allowed', data: '4.2 KB' },
    { id: 'NET-02', time: '11:55:10', source: '192.168.1.102', destination: '172.16.254.1', port: '22', protocol: 'SSH', status: 'Blocked', data: '0 KB' },
    { id: 'NET-03', time: '11:50:05', source: '192.168.1.50', destination: '8.8.8.8', port: '53', protocol: 'UDP', status: 'Allowed', data: '1.1 KB' },
    { id: 'NET-04', time: '11:45:30', source: 'External', destination: '192.168.1.10', port: '3389', protocol: 'RDP', status: 'Suspicious', data: '8.5 KB' },
    { id: 'NET-05', time: '11:42:12', source: '192.168.1.20', destination: '10.0.0.15', port: '80', protocol: 'HTTP', status: 'Allowed', data: '2.0 KB' },
  ];

  return (
    <div className="network-wrapper">
      {/* NAVIGATION */}
      <nav className="nav-bar">
        <div style={{ display: 'flex', alignItems: 'center', height: '100%' }}>
          <div className="nav-brand">
            <div className="logo-icon"></div>
            Kristellar SOC
          </div>
          <div className="nav-tabs">
            <div className="nav-tab" onClick={() => navigate('/')}>Dashboard</div>
            <div className="nav-tab" onClick={() => navigate('/alerts')}>Alerts</div>
            <div className="nav-tab" onClick={() => navigate('/events')}>Events</div>
            <div className="nav-tab" onClick={() => navigate('/endpoints')}>Endpoints</div>
            <div className="nav-tab active" onClick={() => navigate('/network')}>Network</div>
            <div className="nav-tab" onClick={() => navigate('/reports')}>Reports</div>
          </div>
        </div>
        
        <div className="nav-controls">
          <div className="clock">{currentTime.toLocaleTimeString()}</div>
          <div className="search-container">
            <div className="search-icon"></div>
            <input type="text" className="search-bar" placeholder="Search IPs..." />
          </div>
        </div>
      </nav>

      {/* MAIN CONTENT */}
      <div className="network-container">
        
        {/* HEADER WITH COLORFUL BUTTONS */}
        <div className="network-header">
          <h1>Network Activity</h1>
          <div className="header-actions">
            <button className="btn-refresh">↻ Refresh</button>
            <button className="btn-analyze">⌕ Analyze Network</button>
          </div>
        </div>

        {/* COLORFUL STAT CARDS */}
        <div className="network-stats">
          <div className="stat-card card-blue">
            <span className="stat-label">Total Connections</span>
            <span className="stat-value">6</span>
          </div>
          <div className="stat-card card-red">
            <span className="stat-label">Blocked Connections</span>
            <span className="stat-value">1</span>
          </div>
          <div className="stat-card card-orange">
            <span className="stat-label">Suspicious Activity</span>
            <span className="stat-value">1</span>
          </div>
          <div className="stat-card card-green">
            <span className="stat-label">Total Data</span>
            <span className="stat-value">15.8 KB</span>
          </div>
        </div>

        {/* NETWORK LOGS TABLE */}
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Log ID</th>
                <th>Time</th>
                <th>Source IP</th>
                <th>Destination IP</th>
                <th>Port / Protocol</th>
                <th>Status</th>
                <th>Data Transferred</th>
              </tr>
            </thead>
            <tbody>
              {networkLogs.map((log) => (
                <tr key={log.id}>
                  <td style={{ fontWeight: '600' }}>{log.id}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{log.time}</td>
                  <td>{log.source}</td>
                  <td>{log.destination}</td>
                  <td><span className="code-badge">{log.port} / {log.protocol}</span></td>
                  <td>
                    <span className={`status-badge ${log.status.toLowerCase()}`}>
                      {log.status}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{log.data}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

      </div>
    </div>
  );
}