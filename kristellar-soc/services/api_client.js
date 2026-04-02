const normalizeBaseUrl = (value) => String(value ?? '').trim().replace(/\/+$/, '');

const API_BASE_URL = normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);
const API_ROOT = API_BASE_URL ? `${API_BASE_URL}/api/v1` : '/api/v1';

const LOG_API_BASE_URL = `${API_ROOT}/logs`;
const ENDPOINT_API_BASE_URL = `${API_ROOT}/endpoints`;
const STATUS_API_BASE_URL = `${API_ROOT}/status`;

const buildRequestUrl = (url, method = 'GET') => {
  if (String(method).toUpperCase() !== 'GET') {
    return url;
  }

  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}_ts=${Date.now()}`;
};

const parseJsonResponse = async (response) => {
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`);
  }
  return response.json();
};

const requestJson = async (url, options = {}) => {
  const method = options.method ?? 'GET';
  const response = await fetch(buildRequestUrl(url, method), {
    ...options,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      ...(options.headers ?? {}),
    },
  });

  return parseJsonResponse(response);
};

export const apiClient = {
  async getAllLogs(limit = null, perAgentLimit = null) {
    try {
      const params = new URLSearchParams();
      if (limit != null) {
        params.set('limit', String(limit));
      }
      if (perAgentLimit != null) {
        params.set('per_agent_limit', String(perAgentLimit));
      }
      const query = params.toString();
      const data = await requestJson(query ? `${LOG_API_BASE_URL}?${query}` : LOG_API_BASE_URL);
      return data.logs ?? [];
    } catch (error) {
      console.error('Error fetching all logs:', error);
      return [];
    }
  },

  async getLogsByType(logType, limit = null, perAgentLimit = null) {
    try {
      const params = new URLSearchParams();
      if (limit != null) {
        params.set('limit', String(limit));
      }
      if (perAgentLimit != null) {
        params.set('per_agent_limit', String(perAgentLimit));
      }
      const query = params.toString();
      const url = query ? `${LOG_API_BASE_URL}/${logType}?${query}` : `${LOG_API_BASE_URL}/${logType}`;
      const data = await requestJson(url);
      return data.logs ?? [];
    } catch (error) {
      console.error(`Error fetching ${logType} logs:`, error);
      return [];
    }
  },

  async getLogDetail(logType, logId) {
    try {
      const data = await requestJson(`${LOG_API_BASE_URL}/detail/${logType}/${logId}`);
      return data.log ?? null;
    } catch (error) {
      console.error('Error fetching log detail:', error);
      return null;
    }
  },

  async importLogs() {
    try {
      return await requestJson(`${LOG_API_BASE_URL}/import`, {
        method: 'POST',
      });
    } catch (error) {
      console.error('Error importing logs:', error);
      throw error;
    }
  },

  async refreshLogs(limit = null, perAgentLimit = null) {
    const imported = await this.importLogs();
    const logs = await this.getAllLogs(limit, perAgentLimit);
    return { imported, logs };
  },

  async exportLogs(maxEvents = 100) {
    try {
      return await requestJson(`${LOG_API_BASE_URL}/export?max_events=${maxEvents}`, {
        method: 'POST',
      });
    } catch (error) {
      console.error('Error exporting logs:', error);
      throw error;
    }
  },

  async getApplicationLogs(limit = 500) {
    return this.getLogsByType('application', limit);
  },

  async getBrowserHistory(limit = null, endpointId = null) {
    try {
      const params = new URLSearchParams();
      if (limit != null) {
        params.set('limit', String(limit));
      }
      if (endpointId) {
        params.set('endpoint_id', String(endpointId));
      }
      const query = params.toString();
      const url = query ? `${LOG_API_BASE_URL}/browser_history?${query}` : `${LOG_API_BASE_URL}/browser_history`;
      const data = await requestJson(url);
      return data.items ?? [];
    } catch (error) {
      console.error('Error fetching browser history:', error);
      return [];
    }
  },

  async getEndpoints() {
    try {
      const data = await requestJson(ENDPOINT_API_BASE_URL);
      return data.endpoints ?? [];
    } catch (error) {
      console.error('Error fetching endpoints:', error);
      return [];
    }
  },

  async getEndpoint(endpointId) {
    try {
      const data = await requestJson(`${ENDPOINT_API_BASE_URL}/${encodeURIComponent(endpointId)}`);
      return data.endpoint ?? null;
    } catch (error) {
      console.error('Error fetching endpoint detail:', error);
      return null;
    }
  },

  async getSystemStatus() {
    try {
      return await requestJson(STATUS_API_BASE_URL);
    } catch (error) {
      console.error('Error fetching system status:', error);
      return null;
    }
  },
};
