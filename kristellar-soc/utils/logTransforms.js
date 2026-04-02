export const LOG_LABELS = {
  application: 'Application Logs',
  system: 'System Logs',
  defender: 'Defender Logs',
};

const parseJsonString = (value) => {
  if (typeof value !== 'string') return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const getLegacyPayload = (log) => {
  return log?.raw_data?.original_payload ?? null;
};

const getSerializedPayload = (log) => {
  return parseJsonString(log?.raw_payload) ?? null;
};

const coalesce = (...values) => values.find((value) => value !== undefined && value !== null && value !== '');

export const formatDateTime = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
};

export const stringifyValue = (value) => {
  if (value == null) return '-';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

export const getLogCategoryLabel = (logType, source) => {
  return LOG_LABELS[logType] ?? source ?? 'Unknown';
};

export const normalizeLog = (log) => {
  const legacyPayload = getLegacyPayload(log);
  const serializedPayload = getSerializedPayload(log);

  const normalizedLevel = coalesce(
    log.level,
    serializedPayload?.LevelDisplayName,
    legacyPayload?.level,
    legacyPayload?.result === 'Failed' ? 'Error' : null,
    legacyPayload?.result === 'Blocked' ? 'Warning' : null,
    'Information'
  );

  const normalizedEventId = coalesce(
    log.event_id,
    serializedPayload?.Id,
    legacyPayload?.event_id,
    typeof legacyPayload?.eventId === 'string' ? legacyPayload.eventId.replace(/^E/i, '') : null,
    '-'
  );

  const normalizedComputer = coalesce(
    log.computer,
    serializedPayload?.MachineName,
    legacyPayload?.computer,
    legacyPayload?.host,
    '-'
  );

  const normalizedMessage = coalesce(
    log.message,
    serializedPayload?.Message,
    legacyPayload?.message,
    legacyPayload?.details?.summary,
    'No description available.'
  );

  const normalizedTimeCreated = coalesce(
    log.time_created,
    serializedPayload?.TimeCreated,
    legacyPayload?.time_created,
    legacyPayload?.timestamp,
    null
  );

  const normalizedIpAddress = coalesce(
    log.ip_address,
    log.source_ip,
    log.raw_data?.ip_address,
    log.raw_data?.source_ip,
    log.raw_data?.source?.ip,
    serializedPayload?.IpAddress,
    serializedPayload?.SourceIPAddress,
    legacyPayload?.ip_address,
    legacyPayload?.sourceIP,
    legacyPayload?.source?.ip,
    '-'
  );

  return {
    ...log,
    event_id: normalizedEventId,
    level: normalizedLevel,
    computer: normalizedComputer,
    message: normalizedMessage,
    time_created: normalizedTimeCreated,
    ip_address: normalizedIpAddress,
    source_label: getLogCategoryLabel(log.log_type, log.source),
    event_id_label: normalizedEventId,
    level_label: normalizedLevel,
    computer_label: normalizedComputer,
    message_label: normalizedMessage,
    ip_address_label: normalizedIpAddress,
    time_created_label: formatDateTime(normalizedTimeCreated),
    raw_payload_label: stringifyValue(log.raw_payload),
    raw_data_label: stringifyValue(log.raw_data),
    created_at_label: formatDateTime(log.created_at),
  };
};

export const getAlertSeverity = (log) => {
  const level = String(log.level ?? '').toLowerCase();
  if (log.log_type === 'defender' && level === 'error') return 'Critical';
  if (level === 'error') return 'High';
  if (level === 'warning') return 'Medium';
  return 'Low';
};

export const getRiskScore = (severity) => {
  if (severity === 'Critical') return 95;
  if (severity === 'High') return 82;
  if (severity === 'Medium') return 64;
  return 28;
};

export const getRemediationSteps = (log, severity) => {
  const baseSteps = [
    `Review the ${getLogCategoryLabel(log.log_type, log.source)} record on ${log.computer ?? 'the endpoint'}.`,
    'Validate the raw payload and raw data before taking action.',
    'Confirm whether the activity is expected or requires containment.',
  ];

  if (severity === 'Critical' || severity === 'High') {
    return [
      `Isolate ${log.computer ?? 'the affected host'} if malicious activity is confirmed.`,
      'Collect forensic artifacts and preserve the event evidence.',
      'Reset credentials or block the related indicator if compromise is suspected.',
      ...baseSteps,
    ];
  }

  return baseSteps;
};

export const createAlertFromLog = (log) => {
  const severity = getAlertSeverity(log);
  return {
    id: `ALT-${log.log_type?.toUpperCase() ?? 'LOG'}-${log.id}`,
    logId: log.id,
    logType: log.log_type,
    severity,
    type: getLogCategoryLabel(log.log_type, log.source),
    host: log.computer_label ?? '-',
    timestamp: log.time_created_label ?? formatDateTime(log.time_created),
    description: log.message_label ?? 'No description available.',
    status: severity === 'Low' ? 'Observed' : 'Open',
    riskScore: getRiskScore(severity),
  };
};
