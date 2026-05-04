export const RoleName = {
  ADMIN: 'ADMIN',
  ANALYST: 'ANALYST',
  OPERATOR: 'OPERATOR',
  VIEWER: 'VIEWER',
} as const;
export type RoleName = (typeof RoleName)[keyof typeof RoleName];

export const PermissionCode = {
  UPLOAD_CREATE: 'upload:create',
  ANALYSIS_WRITE: 'analysis:write',
  DICTIONARY_WRITE: 'dictionary:write',
  DASHBOARD_VIEW: 'dashboard:view',
  AI_RUN: 'ai:run',
  ADMIN_USERS: 'admin:users',
  ADMIN_SETTINGS: 'admin:settings',
  ALERTS_MANAGE: 'alerts:manage',
} as const;
export type PermissionCode = (typeof PermissionCode)[keyof typeof PermissionCode];

export const DataSourceKind = {
  METABASE: 'METABASE',
  GATEWAY: 'GATEWAY',
  SETTLEMENT: 'SETTLEMENT',
  TRANSACTION: 'TRANSACTION',
  CUSTOM: 'CUSTOM',
} as const;
export type DataSourceKind = (typeof DataSourceKind)[keyof typeof DataSourceKind];

export const UploadStatus = {
  PENDING: 'PENDING',
  PARSING: 'PARSING',
  PARSED: 'PARSED',
  FAILED: 'FAILED',
} as const;
export type UploadStatus = (typeof UploadStatus)[keyof typeof UploadStatus];

export const JobStatus = {
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  RETRYING: 'RETRYING',
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const MetricUnit = {
  PERCENT: 'PERCENT',
  COUNT: 'COUNT',
  CURRENCY: 'CURRENCY',
  RATIO: 'RATIO',
  CUSTOM: 'CUSTOM',
} as const;
export type MetricUnit = (typeof MetricUnit)[keyof typeof MetricUnit];

export const AlertSeverity = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;
export type AlertSeverity = (typeof AlertSeverity)[keyof typeof AlertSeverity];

export const AlertState = {
  OPEN: 'OPEN',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  RESOLVED: 'RESOLVED',
} as const;
export type AlertState = (typeof AlertState)[keyof typeof AlertState];
