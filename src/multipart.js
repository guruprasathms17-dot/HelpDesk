'use strict';

const { MAX_MULTIPART_BYTES, MAX_UPLOAD_FILES_PER_REQUEST } = require('./config');

/**
 * Lightweight, zero-dependency RFC 7578 multipart/form-data parser with hard byte & file limits.
 * Reads raw request body into Buffer safely and extracts fields + uploaded files.
 */
function readRawBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        const err = new Error(`Request payload exceeds the maximum limit of ${(maxBytes / (1024 * 1024)).toFixed(1)} MB.`);
        err.statusCode = 413;
        reject(err);
        req.resume();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks));
      }
    });

    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function extractBoundary(contentType) {
  if (!contentType) return null;
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  return match ? (match[1] || match[2]) : null;
}

function parseHeaders(headerText) {
  const headers = {};
  const lines = headerText.split('\r\n');
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
  }
  return headers;
}

async function parseMultipart(req) {
  const boundary = extractBoundary(req.headers['content-type']);
  if (!boundary) {
    const err = new Error('Missing multipart boundary in Content-Type header.');
    err.statusCode = 400;
    throw err;
  }

  const raw = await readRawBody(req, MAX_MULTIPART_BYTES);
  const boundaryBuf = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from('\r\n\r\n');

  const fields = {};
  const files = [];

  let cursor = raw.indexOf(boundaryBuf);
  if (cursor === -1) {
    const err = new Error('Malformed multipart request body.');
    err.statusCode = 400;
    throw err;
  }

  while (cursor !== -1) {
    cursor += boundaryBuf.length;
    // Check closing "--"
    if (raw[cursor] === 0x2d && raw[cursor + 1] === 0x2d) break;
    // Skip CRLF after boundary
    if (raw[cursor] === 0x0d && raw[cursor + 1] === 0x0a) cursor += 2;

    const nextBoundary = raw.indexOf(boundaryBuf, cursor);
    if (nextBoundary === -1) break;

    let partEnd = nextBoundary;
    // Trim trailing CRLF before next boundary
    if (raw[partEnd - 2] === 0x0d && raw[partEnd - 1] === 0x0a) partEnd -= 2;

    const headerEnd = raw.indexOf(headerSep, cursor);
    if (headerEnd === -1 || headerEnd > partEnd) {
      cursor = nextBoundary;
      continue;
    }

    const headerText = raw.subarray(cursor, headerEnd).toString('utf8');
    const bodyBuf = raw.subarray(headerEnd + 4, partEnd);
    const headers = parseHeaders(headerText);
    const disposition = headers['content-disposition'] || '';

    const nameMatch = disposition.match(/name="([^"]+)"/i);
    const filenameMatch = disposition.match(/filename="([^"]*)"/i);

    if (nameMatch) {
      const fieldName = nameMatch[1];
      if (filenameMatch) {
        const filename = filenameMatch[1];
        if (filename) {
          if (files.length >= MAX_UPLOAD_FILES_PER_REQUEST) {
            const err = new Error(`Maximum of ${MAX_UPLOAD_FILES_PER_REQUEST} attachments allowed per request.`);
            err.statusCode = 400;
            throw err;
          }
          files.push({
            fieldName,
            filename,
            mimeType: headers['content-type'] || 'application/octet-stream',
            buffer: Buffer.from(bodyBuf),
          });
        }
      } else {
        fields[fieldName] = bodyBuf.toString('utf8');
      }
    }

    cursor = nextBoundary;
  }

  return { fields, files };
}

async function parseJson(req, maxBytes) {
  const raw = await readRawBody(req, maxBytes);
  if (raw.length === 0) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    const err = new Error('Invalid JSON request body.');
    err.statusCode = 400;
    throw err;
  }
}

module.exports = {
  readRawBody,
  parseMultipart,
  parseJson,
};
