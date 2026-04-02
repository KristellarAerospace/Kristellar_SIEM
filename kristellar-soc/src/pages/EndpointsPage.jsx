import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useNavigate } from 'react-router-dom';
import { apiClient } from '../../services/api_client';
import '../css/endpoint.css';

const AUTO_REFRESH_INTERVAL_MS = 5000;
const ENDPOINTS_CACHE_KEY = 'kristellar_endpoints';

const endpointNames = [
  'Windows Endpoint',
];

const deploymentTools = [
  'Ansible',
  'Puppet',
  'Chef',
  'SaltStack',
  'Manual'
];

const osTypes = [
  'Windows 11 Pro',
  'Windows 10 Pro',
  'Windows Server 2022',
  'Windows Server 2019'
];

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

const statusClassName = (status) => String(status || '').trim().toLowerCase().replace(/\s+/g, '-');

const CustomLegend = ({ data }) => (
  <div className="ep-legend">
    {data.map((entry, index) => (
      <div key={index} className="ep-legend-item">
        <span className="ep-dot" style={{ backgroundColor: entry.color }}></span>
        <span className="ep-legend-text">{entry.name}</span>
      </div>
    ))}
  </div>
);

const normalizeEndpoint = (endpoint, index) => ({
  id: endpoint.id || `${index + 1}`,
  name: endpoint.name || 'Windows Endpoint',
  ip: endpoint.ip_address || '-',
  group: endpoint.group || 'default',
  os: endpoint.operating_system || 'Windows',
  node: endpoint.cluster_node || endpoint.name || '-',
  version: endpoint.version || '-',
  status: (endpoint.status || 'disconnected').toLowerCase(),
  osVersion: endpoint.os_version || endpoint.version || '-',
  lastConnected: endpoint.last_connected ? new Date(endpoint.last_connected).toLocaleString() : '-',
  firstSeen: endpoint.first_seen ? new Date(endpoint.first_seen).toLocaleString() : '-',
});

const buildEndpointCacheEntry = (agent) => ({
  id: agent.id,
  name: agent.name,
  ip_address: agent.ip,
  group: agent.group,
  operating_system: agent.os,
  cluster_node: agent.node,
  version: agent.version,
  status: agent.status,
  os_version: agent.osVersion,
  last_connected: agent.lastConnected,
  first_seen: agent.firstSeen,
  agent_version: agent.version,
});

export default function EndpointsPage() {
  const navigate = useNavigate();
  const isFetchingRef = useRef(false);
  const [showDeployModal, setShowDeployModal] = useState(false);
  const [agents, setAgents] = useState(() => readCachedEndpoints());
  const [loading, setLoading] = useState(() => readCachedEndpoints().length === 0);
  const [error, setError] = useState('');
  const [deployForm, setDeployForm] = useState({
    endpointName: '',
    ipAddress: '',
    osType: '',
    group: 'default',
    deploymentTool: '',
    node: 'node01',
    version: 'v4.13.0'
  });

  const loadEndpoints = async () => {
    if (isFetchingRef.current) {
      return;
    }

    isFetchingRef.current = true;
    try {
      setError('');
      const endpoints = await apiClient.getEndpoints();
      if (endpoints.length === 0) {
        setLoading(false);
        return;
      }
      const normalized = endpoints.map(normalizeEndpoint);
      setAgents(normalized);
      writeCachedEndpoints(normalized);
    } catch (loadError) {
      console.error('Failed to fetch endpoints:', loadError);
      setError('Unable to load endpoint details from backend.');
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEndpoints();
    const intervalId = setInterval(loadEndpoints, AUTO_REFRESH_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, []);

  const statusData = useMemo(() => {
    const active = agents.filter((agent) => agent.status === 'active').length;
    const disconnected = agents.filter((agent) => agent.status === 'disconnected').length;
    const pending = agents.filter((agent) => agent.status === 'pending').length;
    const neverConnected = agents.filter((agent) => agent.status === 'never connected').length;

    return [
      { name: `Active (${active})`, value: active, color: '#10b981' },
      { name: `Disconnected (${disconnected})`, value: disconnected, color: '#ef4444' },
      { name: `Pending (${pending})`, value: pending, color: '#f59e0b' },
      { name: `Never connected (${neverConnected})`, value: neverConnected, color: '#9ca3af' },
    ];
  }, [agents]);

  const osData = useMemo(() => {
    const counts = new Map();
    agents.forEach((agent) => {
      counts.set(agent.os, (counts.get(agent.os) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value], index) => ({
      name: `${name} (${value})`,
      value,
      color: ['#0284c7', '#10b981', '#f59e0b', '#8b5cf6'][index % 4],
    }));
  }, [agents]);

  const groupsData = useMemo(() => {
    const counts = new Map();
    agents.forEach((agent) => {
      counts.set(agent.group, (counts.get(agent.group) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value], index) => ({
      name: `${name} (${value})`,
      value,
      color: ['#8b5cf6', '#0284c7', '#10b981', '#f59e0b'][index % 4],
    }));
  }, [agents]);

  const handleDeployClick = () => {
    setShowDeployModal(true);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setDeployForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleDeploySubmit = (e) => {
    e.preventDefault();
    console.log('Deploying agent with data:', deployForm);
    setShowDeployModal(false);
  };

  const handleViewDetails = (agent) => {
    try {
      window.sessionStorage.setItem(`kristellar_endpoint_${agent.id}`, JSON.stringify(buildEndpointCacheEntry(agent)));
    } catch {
      // Ignore storage errors and continue navigation.
    }

    navigate(`/endpoints/${encodeURIComponent(agent.id)}`);
  };

  return (
    <div className="endpoints-wrapper">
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
            <div className="nav-tab active" onClick={() => navigate('/endpoints')}>Endpoints</div>
            <div className="nav-tab" onClick={() => navigate('/network')}>Network</div>
            <div className="nav-tab" onClick={() => navigate('/reports')}>Reports</div>
          </div>
        </div>

        <div className="nav-controls">
          <div className="search-container">
            <div className="search-icon"></div>
            <input type="text" className="search-bar" placeholder="Search endpoints..." />
          </div>
        </div>
      </nav>

      <div className="endpoints-container">
        <div className="ep-header">
          <h1>Endpoints Overview</h1>
        </div>

        {error && <div style={{ marginBottom: '16px', color: 'var(--red)', fontWeight: 600 }}>{error}</div>}

        <div className="ep-charts-grid">
          <div className="ep-chart-card">
            <div className="ep-card-title">
              <span>Agents by Status</span>
            </div>
            <div className="ep-chart-body">
              <div className="ep-donut-wrapper">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusData} innerRadius={40} outerRadius={55} dataKey="value" stroke="none">
                      {statusData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <CustomLegend data={statusData} />
            </div>
          </div>

          <div className="ep-chart-card">
            <div className="ep-card-title">
              <span>Top Operating Systems</span>
            </div>
            <div className="ep-chart-body">
              <div className="ep-donut-wrapper">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={osData} innerRadius={40} outerRadius={55} dataKey="value" stroke="none">
                      {osData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <CustomLegend data={osData} />
            </div>
          </div>

          <div className="ep-chart-card">
            <div className="ep-card-title">
              <span>Top Groups</span>
            </div>
            <div className="ep-chart-body">
              <div className="ep-donut-wrapper">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={groupsData} innerRadius={40} outerRadius={55} dataKey="value" stroke="none">
                      {groupsData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <CustomLegend data={groupsData} />
            </div>
          </div>
        </div>

        <div className="ep-table-wrapper">
          <div className="ep-table-header">
            <div className="ep-table-title-group">
              <h2 className="ep-title">Agents ({agents.length})</h2>
              <label className="ep-toggle-label">
                <input type="checkbox" className="ep-toggle-checkbox" />
                <span className="ep-toggle-text">Show only outdated</span>
              </label>
            </div>

            <div className="ep-table-actions">
              <button className="btn-action btn-primary" onClick={handleDeployClick}>Deploy new agent</button>
              <button className="btn-action btn-secondary" onClick={loadEndpoints}>Refresh</button>
              <button className="btn-action btn-secondary">Export</button>
            </div>
          </div>

          <table className="ep-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}><input type="checkbox" /></th>
                <th>ID ?</th>
                <th>Name</th>
                <th>IP Address</th>
                <th>Group(s)</th>
                <th>Operating System</th>
                <th>Cluster Node</th>
                <th>Version</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="10">Loading endpoint details...</td></tr>
              ) : agents.map((agent) => (
                <tr key={agent.id}>
                  <td><input type="checkbox" /></td>
                  <td style={{ fontWeight: '600', color: 'var(--blue)' }}>{agent.id}</td>
                  <td style={{ fontWeight: '500' }}>{agent.name}</td>
                  <td style={{ color: 'var(--text-muted)' }}>{agent.ip}</td>
                  <td><span className="ep-group-badge">{agent.group}</span></td>
                  <td style={{ color: 'var(--text-muted)' }}>{agent.os}</td>
                  <td>{agent.node}</td>
                  <td>{agent.version}</td>
                  <td>
                    <div className="ep-status-cell">
                      <span className={`ep-status-dot ${statusClassName(agent.status)}`}></span>
                      <span style={{ textTransform: 'capitalize' }}>{agent.status}</span>
                    </div>
                  </td>
                  <td>
                    <button className="btn-small btn-view" onClick={() => handleViewDetails(agent)}>View Details</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showDeployModal && (
        <div className="ep-modal-overlay" onClick={() => setShowDeployModal(false)}>
          <div className="ep-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="ep-modal-header">
              <h3>Deploy New Agent</h3>
              <button className="ep-modal-close" onClick={() => setShowDeployModal(false)}>Ã—</button>
            </div>

            <form onSubmit={handleDeploySubmit} className="ep-deploy-form">
              <div className="ep-form-row">
                <div className="ep-form-group">
                  <label htmlFor="endpointName">Endpoint Name *</label>
                  <select id="endpointName" name="endpointName" value={deployForm.endpointName} onChange={handleFormChange} required>
                    <option value="">Select endpoint name...</option>
                    {endpointNames.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </div>

                <div className="ep-form-group">
                  <label htmlFor="ipAddress">IP Address *</label>
                  <input type="text" id="ipAddress" name="ipAddress" value={deployForm.ipAddress} onChange={handleFormChange} placeholder="192.168.1.100" required />
                </div>
              </div>

              <div className="ep-form-row">
                <div className="ep-form-group">
                  <label htmlFor="osType">Operating System *</label>
                  <select id="osType" name="osType" value={deployForm.osType} onChange={handleFormChange} required>
                    <option value="">Select OS type...</option>
                    {osTypes.map((os) => (
                      <option key={os} value={os}>{os}</option>
                    ))}
                  </select>
                </div>

                <div className="ep-form-group">
                  <label htmlFor="group">Group</label>
                  <input type="text" id="group" name="group" value={deployForm.group} onChange={handleFormChange} placeholder="default" />
                </div>
              </div>

              <div className="ep-form-row">
                <div className="ep-form-group">
                  <label htmlFor="deploymentTool">Deployment Tool *</label>
                  <select id="deploymentTool" name="deploymentTool" value={deployForm.deploymentTool} onChange={handleFormChange} required>
                    <option value="">Select deployment tool...</option>
                    {deploymentTools.map((tool) => (
                      <option key={tool} value={tool}>{tool}</option>
                    ))}
                  </select>
                </div>

                <div className="ep-form-group">
                  <label htmlFor="node">Cluster Node</label>
                  <input type="text" id="node" name="node" value={deployForm.node} onChange={handleFormChange} placeholder="node01" />
                </div>
              </div>

              <div className="ep-form-row">
                <div className="ep-form-group">
                  <label htmlFor="version">Agent Version</label>
                  <input type="text" id="version" name="version" value={deployForm.version} onChange={handleFormChange} placeholder="v4.13.0" />
                </div>
              </div>

              <div className="ep-modal-actions">
                <button type="button" className="btn-secondary" onClick={() => setShowDeployModal(false)}>Cancel</button>
                <button type="submit" className="btn-primary">Deploy Agent</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
