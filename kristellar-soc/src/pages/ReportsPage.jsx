import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../css/ReportsPage.css'; // Verify this path!

export default function ReportsPage() {
  const navigate = useNavigate();
  const [reportTypeFilter, setReportTypeFilter] = useState('All');
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  
  // NEW STATE: Scheduling Modal
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleData, setScheduleData] = useState({
    type: 'Security',
    frequency: 'Daily',
    time: '00:00',
    isLiveSync: false
  });

  const reports = [
    { id: 'R001', name: 'Daily Security Summary', type: 'Security', generated: '2026-03-06 00:00:00', status: 'Ready', format: 'PDF', size: '2.4 MB' },
    { id: 'R002', name: 'Incident Analysis Report', type: 'Incident', generated: '2026-03-05 15:30:00', status: 'Ready', format: 'PDF', size: '5.1 MB' },
    { id: 'R003', name: 'Compliance Audit Report', type: 'Compliance', generated: '2026-03-05 10:00:00', status: 'Ready', format: 'PDF', size: '3.7 MB' },
    { id: 'R004', name: 'Threat Analysis Q1 2026', type: 'Threat', generated: '2026-03-01 08:00:00', status: 'Ready', format: 'PDF', size: '8.2 MB' },
    { id: 'R005', name: 'Endpoint Health Report', type: 'Endpoint', generated: '2026-03-06 06:00:00', status: 'Generating', format: 'PDF', size: '-- MB' },
    { id: 'R006', name: 'Network Performance Report', type: 'Network', generated: '2026-03-04 12:00:00', status: 'Ready', format: 'PDF', size: '4.5 MB' },
  ];

  const filteredReports = reportTypeFilter === 'All' ? reports : reports.filter(r => r.type === reportTypeFilter);

  // --- HANDLERS ---
  const handleExportClick = (format) => {
    alert(`Initiating download for ${format} report...`);
    setIsExportMenuOpen(false); 
  };

  const handleDownload = (id) => {
    alert(`Downloading report ${id} to your local drive...`);
  };

  const handlePreview = (id) => {
    alert(`Opening live preview for report ${id}...`);
  };

  const handleScheduleSubmit = (e) => {
    e.preventDefault();
    const mode = scheduleData.isLiveSync ? "Live Sync mode" : `${scheduleData.frequency} at ${scheduleData.time}`;
    alert(`Successfully scheduled ${scheduleData.type} report.\nTimeline: ${mode}`);
    setIsScheduleModalOpen(false);
  };

  return (
    <div className="reports-wrapper">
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
            <div className="nav-tab" onClick={() => navigate('/network')}>Network</div>
            <div className="nav-tab active" onClick={() => navigate('/reports')}>Reports</div>

          </div>
        </div>
        
        <div className="nav-controls">
          <div className="search-container">
            <div className="search-icon"></div>
            <input type="text" className="search-bar" placeholder="Search reports..." />
          </div>
        </div>
      </nav>

      {/* MAIN CONTENT */}
      <div className="reports-container">
        
        {/* HEADER & CONTROLS */}
        <div className="reports-header">
          <h1>Reports Central</h1>
          <div className="reports-controls">
            <select value={reportTypeFilter} onChange={(e) => setReportTypeFilter(e.target.value)} className="report-filter">
              <option value="All">All Report Types</option>
              <option value="Security">Security</option>
              <option value="Incident">Incident</option>
              <option value="Compliance">Compliance</option>
              <option value="Threat">Threat</option>
              <option value="Endpoint">Endpoint</option>
              <option value="Network">Network</option>
            </select>
            
            {/* SCHEDULE BUTTON */}
            <button 
              className="btn-action btn-schedule"
              onClick={() => setIsScheduleModalOpen(true)}
            >
              ⏱ Schedule
            </button>

            {/* GENERATE MENU WITH DROPDOWN */}
            <div className="dropdown-container">
              <button 
                className="btn-action btn-generate"
                onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
              >
                + Generate New Report ▾
              </button>
              
              {isExportMenuOpen && (
                <div className="dropdown-menu">
                  <div className="dropdown-header">Select Export Format</div>
                  <button className="dropdown-item" onClick={() => handleExportClick('PDF')}>
                    <span className="dropdown-icon">📄</span> Export as PDF
                  </button>
                  <button className="dropdown-item" onClick={() => handleExportClick('CSV')}>
                    <span className="dropdown-icon">📊</span> Export as CSV
                  </button>
                  <button className="dropdown-item" onClick={() => handleExportClick('JSON')}>
                    <span className="dropdown-icon">📋</span> Export as JSON
                  </button>
                  <button className="dropdown-item" onClick={() => handleExportClick('Excel')}>
                    <span className="dropdown-icon">📈</span> Export as Excel
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* COLORFUL STAT CARDS */}
        <div className="reports-stats">
          <div className="rep-stat card-blue">
            <span className="stat-label">Total Reports</span>
            <span className="stat-value">{reports.length}</span>
          </div>
          <div className="rep-stat card-green">
            <span className="stat-label">Ready for Download</span>
            <span className="stat-value">{reports.filter(r => r.status === 'Ready').length}</span>
          </div>
          <div className="rep-stat card-orange">
            <span className="stat-label">Currently Generating</span>
            <span className="stat-value">{reports.filter(r => r.status === 'Generating').length}</span>
          </div>
        </div>

        {/* EYE CATCHING REPORTS TABLE */}
        <div className="reports-table-wrapper">
          <table className="reports-table">
            <thead>
              <tr>
                <th>Report ID</th>
                <th>Name</th>
                <th>Type</th>
                <th>Generated Date</th>
                <th>Status</th>
                <th>Format</th>
                <th>Size</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredReports.map((report) => (
                <tr key={report.id}>
                  <td style={{ fontWeight: 'bold', color: 'var(--blue)' }}>{report.id}</td>
                  <td style={{ fontWeight: '500' }}>{report.name}</td>
                  <td>
                    <span className={`type-badge type-${report.type.toLowerCase()}`}>
                      {report.type}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{report.generated}</td>
                  <td>
                    <span className={`status-badge status-${report.status.toLowerCase()}`}>
                      {report.status}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-muted)' }}>{report.format}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{report.size}</td>
                  <td>
                    {report.status === 'Ready' ? (
                      <div className="action-buttons-group">
                        <button className="btn-small btn-download" onClick={() => handleDownload(report.id)}>📥 Download</button>
                        <button className="btn-small btn-preview" onClick={() => handlePreview(report.id)}>👁 Preview</button>
                      </div>
                    ) : (
                      <button className="btn-small btn-disabled" disabled>
                        <span className="spinner">↻</span> Generating...
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SCHEDULE MODAL OVERLAY */}
      {isScheduleModalOpen && (
        <div className="modal-overlay" onClick={() => setIsScheduleModalOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Schedule Report Generation</h2>
              <button className="close-btn" onClick={() => setIsScheduleModalOpen(false)}>✕</button>
            </div>
            
            <form onSubmit={handleScheduleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Report Type</label>
                  <select 
                    value={scheduleData.type} 
                    onChange={(e) => setScheduleData({...scheduleData, type: e.target.value})}
                  >
                    <option value="Security">Security Summary</option>
                    <option value="Incident">Incident Analysis</option>
                    <option value="Compliance">Compliance Audit</option>
                    <option value="Threat">Threat Analysis</option>
                    <option value="Endpoint">Endpoint Health</option>
                  </select>
                </div>

                <div className="form-group live-sync-toggle">
                  <label className="checkbox-label">
                    <input 
                      type="checkbox" 
                      checked={scheduleData.isLiveSync}
                      onChange={(e) => setScheduleData({...scheduleData, isLiveSync: e.target.checked})}
                    />
                    Enable Live Data Sync
                    <span className="live-badge">REAL-TIME</span>
                  </label>
                  <p className="helper-text">If enabled, this report will dynamically update with live telemetry data.</p>
                </div>

                {/* Hide time/frequency if Live Sync is on */}
                {!scheduleData.isLiveSync && (
                  <div className="form-row">
                    <div className="form-group">
                      <label>Frequency</label>
                      <select 
                        value={scheduleData.frequency}
                        onChange={(e) => setScheduleData({...scheduleData, frequency: e.target.value})}
                      >
                        <option value="Daily">Daily</option>
                        <option value="Weekly">Weekly</option>
                        <option value="Monthly">Monthly</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Time</label>
                      <input 
                        type="time" 
                        value={scheduleData.time}
                        onChange={(e) => setScheduleData({...scheduleData, time: e.target.value})}
                      />
                    </div>
                  </div>
                )}
              </div>
              
              <div className="modal-footer">
                <button type="button" className="btn-cancel" onClick={() => setIsScheduleModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn-save">Save Schedule</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}