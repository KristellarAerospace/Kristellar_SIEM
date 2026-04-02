import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import '../css/ThreatDetectionPage.css';

export default function ThreatDetectionPage() {
  const navigate = useNavigate();

  const threatData = [
    { day: 'Mon', malware: 12, bruteforce: 8, phishing: 5, ransomware: 2 },
    { day: 'Tue', malware: 15, bruteforce: 10, phishing: 7, ransomware: 3 },
    { day: 'Wed', malware: 10, bruteforce: 6, phishing: 4, ransomware: 1 },
    { day: 'Thu', malware: 18, bruteforce: 12, phishing: 8, ransomware: 4 },
    { day: 'Fri', malware: 14, bruteforce: 9, phishing: 6, ransomware: 2 },
    { day: 'Sat', malware: 7, bruteforce: 4, phishing: 3, ransomware: 1 },
    { day: 'Sun', malware: 5, bruteforce: 2, phishing: 2, ransomware: 0 },
  ];

  const threats = [
    { id: 'T001', name: 'Malware.Gen.2024', severity: 'Critical', count: 24, status: 'Detected', action: 'Block' },
    { id: 'T002', name: 'Trojan.Win32.DarkBot', severity: 'Critical', count: 12, status: 'Quarantined', action: 'Remove' },
    { id: 'T003', name: 'PUA.Potentially.Unwanted', severity: 'High', count: 45, status: 'Detected', action: 'Alert' },
    { id: 'T004', name: 'Exploit.CVE.2024.1234', severity: 'High', count: 18, status: 'Patched', action: 'Monitor' },
    { id: 'T005', name: 'Suspicious.Behavior.Pattern', severity: 'Medium', count: 56, status: 'Investigating', action: 'Investigate' },
  ];

  return (
    <div className="threat-wrapper">
      {/* NAVIGATION */}
      <nav className="nav-bar">
        <div className="nav-brand">
          <div className="logo-icon"></div>
          Kristellar SOC
        </div>
        
        <div className="nav-tabs">
          <span className="tab" onClick={() => navigate('/')}>+ Dashboard</span>
          <span className="tab" onClick={() => navigate('/alerts')}>Alerts</span>
          <span className="tab" onClick={() => navigate('/events')}>Events</span>
          <span className="tab" onClick={() => navigate('/endpoints')}>Endpoints</span>
          <span className="tab" onClick={() => navigate('/network')}>Network</span>
          <span className="tab" onClick={() => navigate('/reports')}>Reports</span>
          <span className="tab" onClick={() => navigate('/threat')}>Threat Detection</span>
        </div>

        <div className="nav-controls">
          <input type="text" placeholder="Search..." className="search-bar" />
          <div className="icon-btn notification">🔔<span className="badge-dot"></span></div>
        </div>
      </nav>

      <div className="threat-container">
        <div className="threat-header">
          <h1>Threat Detection</h1>
          <div className="threat-controls">
            <button className="btn-action">🔍 Scan Now</button>
            <button className="btn-action">📊 Generate Report</button>
          </div>
        </div>

        <div className="threat-stats">
          <div className="threat-stat critical">
            <span className="stat-label">Critical Threats</span>
            <span className="stat-value">2</span>
          </div>
          <div className="threat-stat high">
            <span className="stat-label">High Severity</span>
            <span className="stat-value">2</span>
          </div>
          <div className="threat-stat medium">
            <span className="stat-label">Medium Severity</span>
            <span className="stat-value">1</span>
          </div>
          <div className="threat-stat info">
            <span className="stat-label">Total Threats Detected</span>
            <span className="stat-value">{threats.length}</span>
          </div>
        </div>

        <div className="threat-charts">
          <div className="chart-card">
            <h3>Weekly Threat Trend</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={threatData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" vertical={false} />
                <XAxis dataKey="day" stroke="#666666" />
                <YAxis stroke="#666666" />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e0e0e0', color: '#1a1a1a' }} />
                <Legend />
                <Line type="monotone" dataKey="malware" stroke="#ef4444" strokeWidth={2} />
                <Line type="monotone" dataKey="bruteforce" stroke="#f59e0b" strokeWidth={2} />
                <Line type="monotone" dataKey="phishing" stroke="#3b82f6" strokeWidth={2} />
                <Line type="monotone" dataKey="ransomware" stroke="#8b5cf6" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-card">
            <h3>Threat Distribution</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={threatData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" vertical={false} />
                <XAxis dataKey="day" stroke="#666666" />
                <YAxis stroke="#666666" />
                <Tooltip contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e0e0e0', color: '#1a1a1a' }} />
                <Legend />
                <Bar dataKey="malware" fill="#ef4444" />
                <Bar dataKey="bruteforce" fill="#f59e0b" />
                <Bar dataKey="phishing" fill="#3b82f6" />
                <Bar dataKey="ransomware" fill="#8b5cf6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="threats-table-wrapper">
          <h3>Detected Threats</h3>
          <table className="threats-table">
            <thead>
              <tr>
                <th>Threat ID</th>
                <th>Threat Name</th>
                <th>Severity</th>
                <th>Detected Count</th>
                <th>Status</th>
                <th>Action</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {threats.map((threat) => (
                <tr key={threat.id} className={`severity-${threat.severity.toLowerCase()}`}>
                  <td>{threat.id}</td>
                  <td>{threat.name}</td>
                  <td><span className={`severity-badge ${threat.severity.toLowerCase()}`}>{threat.severity}</span></td>
                  <td>{threat.count}</td>
                  <td><span className={`status-badge status-${threat.status.toLowerCase().replace(/\s/g, '-')}`}>{threat.status}</span></td>
                  <td>{threat.action}</td>
                  <td>
                    <button className="btn-small">Analyze</button>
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
