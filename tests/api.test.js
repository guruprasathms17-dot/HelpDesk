'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Use isolated temporary database & uploads directory for tests
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'helpdesk-test-'));
const testDbPath = path.join(tmpDir, 'test.db');
const testUploadDir = path.join(tmpDir, 'uploads');
process.env.DB_PATH = testDbPath;
process.env.UPLOAD_DIR = testUploadDir;

const { createServer } = require('../server');
const { closeDatabase } = require('../src/db');

let server;
let baseUrl;

function extractCookie(res) {
  const setCookie = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (setCookie.length) return setCookie[0].split(';')[0];
  const raw = res.headers.get('set-cookie');
  return raw ? raw.split(';')[0] : '';
}

async function apiFetch(pathname, { method = 'GET', body, cookie = '', headers = {} } = {}) {
  const reqHeaders = { 'X-Requested-With': 'HelpDeskPro', ...headers };
  if (cookie) reqHeaders.Cookie = cookie;

  let finalBody = body;
  if (body && !(body instanceof FormData) && typeof body === 'object') {
    reqHeaders['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: reqHeaders,
    body: finalBody,
  });

  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json() : await res.text();
  return { res, status: res.status, data, cookie: extractCookie(res) };
}

async function login(email, password) {
  const r = await apiFetch('/api/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.data)}`);
  assert.ok(r.cookie.startsWith('helpdesk_sid='), 'Expected HttpOnly session cookie');
  return { cookie: r.cookie, user: r.data.user };
}

test.before(async () => {
  server = createServer(testDbPath);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('health check and unauthenticated API returns 401', async () => {
  const health = await apiFetch('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.database, 'connected');

  const unauth = await apiFetch('/api/tickets');
  assert.equal(unauth.status, 401);
});

test('auth: invalid login, registration, duplicate email, logout', async () => {
  const bad = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'maya@helpdeskpro.local', password: 'WrongPassword1' },
  });
  assert.equal(bad.status, 401);

  const reg = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: { fullName: 'Test Student', email: 'student@test.local', password: 'Password123', department: 'Physics' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, 'requester');

  const dup = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: { fullName: 'Test Student', email: 'student@test.local', password: 'Password123' },
  });
  assert.equal(dup.status, 409);

  const out = await apiFetch('/api/auth/logout', { method: 'POST', cookie: reg.cookie });
  assert.equal(out.status, 200);

  const afterOut = await apiFetch('/api/auth/me', { cookie: reg.cookie });
  assert.equal(afterOut.status, 401);
});

test('ticket creation generates unique sequential reference numbers and respects RBAC', async () => {
  const maya = await login('maya@helpdeskpro.local', 'User@123');
  const rohan = await login('rohan@helpdeskpro.local', 'User@123');
  const meta = await apiFetch('/api/meta', { cookie: maya.cookie });
  assert.equal(meta.status, 200);
  const catId = meta.data.categories[0].id;

  const t1 = await apiFetch('/api/tickets', {
    method: 'POST',
    cookie: maya.cookie,
    body: { categoryId: catId, priority: 'High', subject: 'First test issue subject', description: 'Detailed description for first test ticket.' },
  });
  const t2 = await apiFetch('/api/tickets', {
    method: 'POST',
    cookie: maya.cookie,
    body: { categoryId: catId, priority: 'Low', subject: 'Second test issue subject', description: 'Detailed description for second test ticket.' },
  });

  assert.equal(t1.status, 201);
  assert.equal(t2.status, 201);
  assert.match(t1.data.ticket.referenceNumber, /^HD-\d{4}-\d{4}$/);
  assert.notEqual(t1.data.ticket.referenceNumber, t2.data.ticket.referenceNumber);

  // Rohan (another requester) cannot view Maya's ticket
  const denied = await apiFetch(`/api/tickets/${t1.data.ticket.referenceNumber}`, { cookie: rohan.cookie });
  assert.equal(denied.status, 403);

  // Maya cannot access admin user list or global audit logs
  const noUsers = await apiFetch('/api/users', { cookie: maya.cookie });
  assert.equal(noUsers.status, 403);
  const noAudit = await apiFetch('/api/audit-logs', { cookie: maya.cookie });
  assert.equal(noAudit.status, 403);
});

test('status transition state machine blocks invalid jumps and enforces roles', async () => {
  const maya = await login('maya@helpdeskpro.local', 'User@123');
  const priya = await login('priya@helpdeskpro.local', 'Agent@123');
  const lead = await login('lead@helpdeskpro.local', 'Lead@123');
  const meta = await apiFetch('/api/meta', { cookie: maya.cookie });
  const catId = meta.data.categories[0].id;

  const created = await apiFetch('/api/tickets', {
    method: 'POST',
    cookie: maya.cookie,
    body: { categoryId: catId, priority: 'Medium', subject: 'Workflow transition test', description: 'Testing valid and invalid transitions.' },
  });
  const ref = created.data.ticket.referenceNumber;

  // Invalid jump: Open -> Resolved directly must fail with 400
  const invalidJump = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: priya.cookie,
    body: { status: 'Resolved', reason: 'Trying to skip steps' },
  });
  assert.equal(invalidJump.status, 400);

  // Requester cannot transition Open -> In Progress (403)
  const reqForbidden = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: maya.cookie,
    body: { status: 'In Progress' },
  });
  assert.equal(reqForbidden.status, 403);

  // Requester cannot assign ticket (403)
  const reqAssign = await apiFetch(`/api/tickets/${ref}/assign`, {
    method: 'PATCH',
    cookie: maya.cookie,
    body: { assignedTo: priya.user.id },
  });
  assert.equal(reqAssign.status, 403);

  // Lead assigns ticket to Priya -> automatically becomes Assigned
  const assigned = await apiFetch(`/api/tickets/${ref}/assign`, {
    method: 'PATCH',
    cookie: lead.cookie,
    body: { assignedTo: priya.user.id, note: 'Please handle promptly' },
  });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.data.ticket.status, 'Assigned');

  // Priya moves Assigned -> In Progress -> Waiting for Requester
  const inProg = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: priya.cookie,
    body: { status: 'In Progress', reason: 'Investigating issue' },
  });
  assert.equal(inProg.status, 200);

  const waitReq = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: priya.cookie,
    body: { status: 'Waiting for Requester', reason: 'Need screenshot', addAsMessage: true },
  });
  assert.equal(waitReq.status, 200);

  // Priya posts INTERNAL note; Maya must NOT see it!
  const internalNote = await apiFetch(`/api/tickets/${ref}/messages`, {
    method: 'POST',
    cookie: priya.cookie,
    body: { body: 'SECRET internal engineering diagnosis', isInternal: true },
  });
  assert.equal(internalNote.status, 201);

  const mayaView = await apiFetch(`/api/tickets/${ref}`, { cookie: maya.cookie });
  assert.equal(mayaView.status, 200);
  assert.ok(!mayaView.data.messages.some((m) => m.body.includes('SECRET internal')), 'Internal note leaked to requester!');

  // Maya replies while Waiting for Requester -> automatically resumes In Progress!
  const reqReply = await apiFetch(`/api/tickets/${ref}/messages`, {
    method: 'POST',
    cookie: maya.cookie,
    body: { body: 'Here is the extra info requested.' },
  });
  assert.equal(reqReply.status, 201);
  assert.equal(reqReply.data.status, 'In Progress');

  // Resolving without a resolution note fails with 400
  const noNoteResolve = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: priya.cookie,
    body: { status: 'Resolved', reason: '' },
  });
  assert.equal(noNoteResolve.status, 400);

  // Resolving with a proper note succeeds
  const resolved = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: priya.cookie,
    body: { status: 'Resolved', reason: 'Reset configuration and verified functionality.' },
  });
  assert.equal(resolved.status, 200);
  assert.ok(resolved.data.ticket.resolvedAt);

  // Requester closes resolved ticket
  const closed = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: maya.cookie,
    body: { status: 'Closed', reason: 'Confirmed working' },
  });
  assert.equal(closed.status, 200);

  // Invalid transition from Closed -> Waiting for Requester blocked (400)
  const closedInvalid = await apiFetch(`/api/tickets/${ref}/status`, {
    method: 'PATCH',
    cookie: lead.cookie,
    body: { status: 'Waiting for Requester' },
  });
  assert.equal(closedInvalid.status, 400);

  // Audit log captures lifecycle + blocked attempts
  const audits = await apiFetch(`/api/audit-logs?q=${encodeURIComponent(ref)}`, { cookie: lead.cookie });
  assert.equal(audits.status, 200);
  assert.ok(audits.data.logs.some((l) => l.action === 'ticket.invalid_transition_blocked'));
  assert.ok(audits.data.logs.some((l) => l.action === 'ticket.assigned'));
  assert.ok(audits.data.logs.some((l) => l.action === 'ticket.status_changed'));
});

test('attachment validation rejects dangerous/spoofed files and enforces download auth', async () => {
  const maya = await login('maya@helpdeskpro.local', 'User@123');
  const rohan = await login('rohan@helpdeskpro.local', 'User@123');
  const meta = await apiFetch('/api/meta', { cookie: maya.cookie });
  const catId = meta.data.categories[0].id;

  // 1. Disallowed executable extension (.exe)
  const fdExe = new FormData();
  fdExe.append('categoryId', String(catId));
  fdExe.append('subject', 'Bad exe upload test');
  fdExe.append('description', 'Should be rejected by extension filter.');
  fdExe.append('attachments', new Blob(['MZfake'], { type: 'application/octet-stream' }), 'malware.exe');
  const exeRes = await apiFetch('/api/tickets', { method: 'POST', cookie: maya.cookie, body: fdExe });
  assert.equal(exeRes.status, 400);

  // 2. Spoofed PNG (wrong magic bytes)
  const fdSpoof = new FormData();
  fdSpoof.append('categoryId', String(catId));
  fdSpoof.append('subject', 'Spoofed png upload test');
  fdSpoof.append('description', 'Should fail magic byte signature check.');
  fdSpoof.append('attachments', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'evil.png');
  const spoofRes = await apiFetch('/api/tickets', { method: 'POST', cookie: maya.cookie, body: fdSpoof });
  assert.equal(spoofRes.status, 400);

  // 3. Valid PNG + TXT upload succeeds
  const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  const fdValid = new FormData();
  fdValid.append('categoryId', String(catId));
  fdValid.append('subject', 'Valid attachment upload test');
  fdValid.append('description', 'Includes a valid text log and PNG signature.');
  fdValid.append('attachments', new Blob(['diagnostic line 1\n'], { type: 'text/plain' }), 'diag.txt');
  fdValid.append('attachments', new Blob([validPng], { type: 'image/png' }), 'screen.png');
  const okRes = await apiFetch('/api/tickets', { method: 'POST', cookie: maya.cookie, body: fdValid });
  assert.equal(okRes.status, 201);
  assert.equal(okRes.data.attachments.length, 2);

  const attId = okRes.data.attachments[0].id;

  // Owner can download with nosniff + attachment disposition
  const dl = await fetch(`${baseUrl}/api/attachments/${attId}/download`, {
    headers: { Cookie: maya.cookie },
  });
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get('x-content-type-options'), 'nosniff');
  assert.match(dl.headers.get('content-disposition') || '', /^attachment;/);
  assert.equal(await dl.text(), 'diagnostic line 1\n');

  // Another requester cannot download
  const dlDenied = await apiFetch(`/api/attachments/${attId}/download`, { cookie: rohan.cookie });
  assert.equal(dlDenied.status, 403);
});

test('search, filters, dashboard workload, CSV export and admin CRUD work properly', async () => {
  const admin = await login('admin@helpdeskpro.local', 'Admin@123');
  const agent = await login('priya@helpdeskpro.local', 'Agent@123');

  // Search by keyword
  const search = await apiFetch('/api/tickets?q=Wi-Fi', { cookie: admin.cookie });
  assert.equal(search.status, 200);
  assert.ok(search.data.tickets.length >= 1);
  assert.ok(search.data.tickets.every((t) => `${t.subject} ${t.description}`.toLowerCase().includes('wi-fi')));

  // Filter overdue only
  const overdue = await apiFetch('/api/tickets?overdue=true', { cookie: admin.cookie });
  assert.equal(overdue.status, 200);
  assert.ok(overdue.data.tickets.length >= 1);
  assert.ok(overdue.data.tickets.every((t) => t.isOverdue === true));

  // Filter by status & priority
  const urgent = await apiFetch('/api/tickets?priority=Urgent&status=In%20Progress', { cookie: admin.cookie });
  assert.equal(urgent.status, 200);
  assert.ok(urgent.data.tickets.every((t) => t.priority === 'Urgent' && t.status === 'In Progress'));

  // Dashboard metrics & agent workload
  const dash = await apiFetch('/api/dashboard', { cookie: admin.cookie });
  assert.equal(dash.status, 200);
  assert.ok(dash.data.summary.pendingTickets >= 1);
  assert.ok(dash.data.summary.overdueTickets >= 1);
  assert.ok(dash.data.agentWorkload.length >= 3);

  // CSV export
  const csv = await apiFetch('/api/tickets/export.csv', { cookie: admin.cookie });
  assert.equal(csv.status, 200);
  assert.match(csv.data, /Reference Number/);

  // Agent cannot create users or categories
  const agentUser = await apiFetch('/api/users', {
    method: 'POST',
    cookie: agent.cookie,
    body: { fullName: 'Blocked', email: 'blocked@test.local', password: 'Password123', role: 'agent' },
  });
  assert.equal(agentUser.status, 403);

  // Admin can create category & user
  const newCat = await apiFetch('/api/categories', {
    method: 'POST',
    cookie: admin.cookie,
    body: { name: 'Security Incidents', description: 'Phishing & data leaks', defaultPriority: 'Urgent' },
  });
  assert.equal(newCat.status, 201);

  const newUser = await apiFetch('/api/users', {
    method: 'POST',
    cookie: admin.cookie,
    body: { fullName: 'New Agent', email: 'newagent@test.local', password: 'Password123', role: 'agent', department: 'SOC' },
  });
  assert.equal(newUser.status, 201);
});
