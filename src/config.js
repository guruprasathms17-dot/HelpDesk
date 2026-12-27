'use strict';

const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const DB_PATH = process.env.DB_PATH || path.join(ROOT_DIR, 'data', 'helpdesk.db');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT_DIR, 'uploads');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

const SESSION_COOKIE_NAME = 'helpdesk_sid';
const SESSION_TTL_HOURS = 24 * 7; // 7 days

const ROLES = Object.freeze({
  REQUESTER: 'requester',
  AGENT: 'agent',
  TEAM_LEAD: 'team_lead',
  ADMIN: 'admin',
});

const ROLE_LIST = Object.values(ROLES);
const STAFF_ROLES = new Set([ROLES.AGENT, ROLES.TEAM_LEAD, ROLES.ADMIN]);
const LEAD_ROLES = new Set([ROLES.TEAM_LEAD, ROLES.ADMIN]);

const ROLE_LABELS = Object.freeze({
  requester: 'Requester',
  agent: 'Support Agent',
  team_lead: 'Team Lead',
  admin: 'System Admin',
});

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

// SLA target resolution hours by priority
const SLA_HOURS = Object.freeze({
  Low: 72,
  Medium: 24,
  High: 8,
  Urgent: 4,
});

const STATUSES = [
  'Open',
  'Assigned',
  'In Progress',
  'Waiting for Requester',
  'Resolved',
  'Closed',
];

const PENDING_STATUSES = ['Open', 'Assigned', 'In Progress', 'Waiting for Requester'];

/**
 * Allowed status transitions and the roles permitted to execute each transition.
 * Strict state machine prevents invalid jumps (e.g. Open -> Resolved directly).
 */
const STATUS_TRANSITIONS = Object.freeze({
  Open: {
    Assigned: ['agent', 'team_lead', 'admin'],
    'In Progress': ['agent', 'team_lead', 'admin'],
    Closed: ['team_lead', 'admin'],
  },
  Assigned: {
    Open: ['team_lead', 'admin'],
    'In Progress': ['agent', 'team_lead', 'admin'],
    'Waiting for Requester': ['agent', 'team_lead', 'admin'],
    Resolved: ['agent', 'team_lead', 'admin'],
    Closed: ['team_lead', 'admin'],
  },
  'In Progress': {
    Assigned: ['agent', 'team_lead', 'admin'],
    'Waiting for Requester': ['agent', 'team_lead', 'admin'],
    Resolved: ['agent', 'team_lead', 'admin'],
    Closed: ['team_lead', 'admin'],
  },
  'Waiting for Requester': {
    'In Progress': ['requester', 'agent', 'team_lead', 'admin'],
    Resolved: ['agent', 'team_lead', 'admin'],
    Closed: ['team_lead', 'admin'],
  },
  Resolved: {
    'In Progress': ['requester', 'agent', 'team_lead', 'admin'],
    Assigned: ['team_lead', 'admin'],
    Closed: ['requester', 'team_lead', 'admin'],
  },
  Closed: {
    'In Progress': ['team_lead', 'admin'],
  },
});

const MESSAGE_TYPES = ['comment', 'status_note', 'resolution_note'];

const MAX_JSON_BODY_BYTES = 1024 * 1024; // 1 MB
const MAX_UPLOAD_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
const MAX_UPLOAD_FILES_PER_REQUEST = 5;
const MAX_MULTIPART_BYTES = MAX_UPLOAD_FILE_BYTES * MAX_UPLOAD_FILES_PER_REQUEST + 512 * 1024;

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.zip',
]);

const ALLOWED_MIME_BY_EXT = Object.freeze({
  '.pdf': ['application/pdf'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.gif': ['image/gif'],
  '.webp': ['image/webp'],
  '.txt': ['text/plain', 'application/octet-stream'],
  '.csv': ['text/csv', 'application/vnd.ms-excel', 'text/plain', 'application/octet-stream'],
  '.doc': ['application/msword', 'application/octet-stream'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
  '.xls': ['application/vnd.ms-excel', 'application/octet-stream'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip', 'application/octet-stream'],
  '.zip': ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'],
});

const CANONICAL_MIME_BY_EXT = Object.freeze({
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.zip': 'application/zip',
});

module.exports = {
  ROOT_DIR,
  PORT,
  HOST,
  DB_PATH,
  UPLOAD_DIR,
  PUBLIC_DIR,
  SESSION_COOKIE_NAME,
  SESSION_TTL_HOURS,
  ROLES,
  ROLE_LIST,
  STAFF_ROLES,
  LEAD_ROLES,
  ROLE_LABELS,
  PRIORITIES,
  SLA_HOURS,
  STATUSES,
  PENDING_STATUSES,
  STATUS_TRANSITIONS,
  MESSAGE_TYPES,
  MAX_JSON_BODY_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_FILES_PER_REQUEST,
  MAX_MULTIPART_BYTES,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_BY_EXT,
  CANONICAL_MIME_BY_EXT,
};
