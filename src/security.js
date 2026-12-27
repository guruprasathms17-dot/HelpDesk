'use strict';

const crypto = require('node:crypto');
const path = require('node:path');
const {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_BY_EXT,
  CANONICAL_MIME_BY_EXT,
  MAX_UPLOAD_FILE_BYTES,
  SESSION_COOKIE_NAME,
} = require('./config');

const SCRYPT_KEYLEN = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const original = Buffer.from(originalHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, original.length, SCRYPT_OPTIONS);
  return crypto.timingSafeEqual(original, derived);
}

function generateSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const rawVal = pair.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

function buildSessionCookie(token, maxAgeSeconds) {
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  return attrs.join('; ');
}

function buildClearSessionCookie() {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

/**
 * Simple in-memory rate limiter for auth endpoints to deter brute force.
 */
const loginAttempts = new Map();
function checkRateLimit(key, maxAttempts = 25, windowMs = 5 * 60 * 1000) {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now - entry.windowStart > windowMs) {
    loginAttempts.set(key, { count: 1, windowStart: now });
    return { allowed: true };
  }
  entry.count += 1;
  if (entry.count > maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((windowMs - (now - entry.windowStart)) / 1000),
    };
  }
  return { allowed: true };
}

function clearRateLimit(key) {
  loginAttempts.delete(key);
}

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'attachment')).replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, '_').trim();
  const collapsed = base.replace(/\s+/g, '_').slice(0, 140);
  return collapsed || 'attachment';
}

function checkMagicBytes(ext, buffer) {
  if (!buffer || buffer.length === 0) return false;

  switch (ext) {
    case '.pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    case '.png':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case '.jpg':
    case '.jpeg':
      return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case '.gif': {
      const sig = buffer.subarray(0, 6).toString('ascii');
      return sig === 'GIF87a' || sig === 'GIF89a';
    }
    case '.webp':
      return (
        buffer.length >= 12 &&
        buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buffer.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    case '.zip':
    case '.docx':
    case '.xlsx':
      return (
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
        (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
      );
    case '.doc':
    case '.xls':
      return (
        buffer.length >= 8 &&
        buffer[0] === 0xd0 &&
        buffer[1] === 0xcf &&
        buffer[2] === 0x11 &&
        buffer[3] === 0xe0
      );
    case '.txt':
    case '.csv': {
      // Reject binary executables disguised as text (check for null bytes and MZ/ELF headers)
      if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) return false;
      if (buffer.length >= 4 && buffer[0] === 0x7f && buffer.subarray(1, 4).toString('ascii') === 'ELF') return false;
      const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
      for (let i = 0; i < sample.length; i += 1) {
        if (sample[i] === 0x00) return false;
      }
      return true;
    }
    default:
      return false;
  }
}

/**
 * Validates an uploaded file strictly by extension, size, declared MIME, and magic bytes.
 */
function validateAttachmentFile(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    return { valid: false, error: 'Invalid uploaded file payload.' };
  }
  const safeName = sanitizeFilename(file.filename);
  const ext = path.extname(safeName).toLowerCase();

  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `File type "${ext || 'unknown'}" is not allowed. Permitted types: ${[...ALLOWED_EXTENSIONS].join(', ')}.`,
    };
  }
  if (file.buffer.length === 0) {
    return { valid: false, error: `File "${safeName}" is empty.` };
  }
  if (file.buffer.length > MAX_UPLOAD_FILE_BYTES) {
    const maxMb = (MAX_UPLOAD_FILE_BYTES / (1024 * 1024)).toFixed(0);
    return { valid: false, error: `File "${safeName}" exceeds the ${maxMb} MB size limit.` };
  }

  const declaredMime = String(file.mimeType || '').split(';')[0].trim().toLowerCase();
  const allowedMimes = ALLOWED_MIME_BY_EXT[ext] || [];
  if (declaredMime && !allowedMimes.includes(declaredMime)) {
    return {
      valid: false,
      error: `File "${safeName}" has a disallowed MIME type (${declaredMime}) for extension ${ext}.`,
    };
  }

  if (!checkMagicBytes(ext, file.buffer)) {
    return {
      valid: false,
      error: `File "${safeName}" failed content signature verification (content does not match ${ext}).`,
    };
  }

  return {
    valid: true,
    originalName: safeName,
    ext,
    storedName: `${crypto.randomUUID()}${ext}`,
    mimeType: CANONICAL_MIME_BY_EXT[ext] || 'application/octet-stream',
    sizeBytes: file.buffer.length,
  };
}

/**
 * Prevents CSV formula injection when exporting tickets for Excel / Sheets.
 */
function csvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function isStrongPassword(password) {
  const s = String(password || '');
  return s.length >= 8 && /[a-z]/.test(s) && /[A-Z]/.test(s) && /\d/.test(s);
}

function isValidEmail(email) {
  const s = String(email || '').trim().toLowerCase();
  return s.length >= 5 && s.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

module.exports = {
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
  parseCookies,
  buildSessionCookie,
  buildClearSessionCookie,
  getClientIp,
  checkRateLimit,
  clearRateLimit,
  sanitizeFilename,
  validateAttachmentFile,
  csvCell,
  isStrongPassword,
  isValidEmail,
};
