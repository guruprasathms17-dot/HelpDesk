'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { PORT, HOST, PUBLIC_DIR } = require('./src/config');
const { initDatabase, closeDatabase } = require('./src/db');
const { seedDatabase } = require('./src/seed');
const { handleApiRequest, sendError } = require('./src/routes');

const STATIC_MIME = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
});

function applySecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
  );
}

function serveStaticFile(req, res, pathname) {
  const safeRel = pathname === '/' ? '/index.html' : pathname;
  let decoded;
  try {
    decoded = decodeURIComponent(safeRel);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const publicRoot = path.resolve(PUBLIC_DIR);
  const candidate = path.resolve(publicRoot, `.${decoded}`);

  if (!candidate.startsWith(publicRoot)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  let target = candidate;
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    // SPA fallback for extension-less routes
    if (!path.extname(decoded)) {
      target = path.join(publicRoot, 'index.html');
    } else {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }
  }

  const ext = path.extname(target).toLowerCase();
  const mime = STATIC_MIME[ext] || 'application/octet-stream';
  const data = fs.readFileSync(target);
  const isImmutable = decoded.startsWith('/vendor/');

  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': data.length,
    'Cache-Control': isImmutable ? 'public, max-age=604800' : 'no-cache',
  });
  res.end(data);
}

function createServer(dbPath) {
  const db = initDatabase(dbPath);
  seedDatabase(db);

  const server = http.createServer(async (req, res) => {
    applySecurityHeaders(res);
    let url;
    try {
      url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      return sendError(res, 400, 'Invalid request URL.');
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        await handleApiRequest(db, req, res, url);
      } catch (err) {
        const status = err && err.statusCode ? err.statusCode : 500;
        if (status >= 500) {
          console.error('[API Error]', req.method, url.pathname, err);
        }
        if (!res.headersSent) {
          sendError(res, status, status >= 500 ? 'Internal server error.' : err.message);
        } else {
          res.end();
        }
      }
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      res.end('Method Not Allowed');
      return;
    }

    serveStaticFile(req, res, url.pathname);
  });

  return server;
}

if (require.main === module) {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`\n  HelpDesk Pro is running at http://${HOST}:${PORT}`);
    console.log('  Database: SQLite (node:sqlite) with WAL + Foreign Keys');
    console.log('  Demo accounts:');
    console.log('    Admin      -> admin@helpdeskpro.local / Admin@123');
    console.log('    Team Lead  -> lead@helpdeskpro.local  / Lead@123');
    console.log('    Agent      -> priya@helpdeskpro.local / Agent@123');
    console.log('    Requester  -> maya@helpdeskpro.local  / User@123\n');
  });

  const shutdown = () => {
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = { createServer };
