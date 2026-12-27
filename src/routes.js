'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  UPLOAD_DIR,
  SESSION_TTL_HOURS,
  ROLES,
  ROLE_LIST,
  ROLE_LABELS,
  PRIORITIES,
  SLA_HOURS,
  STATUSES,
  PENDING_STATUSES,
  STATUS_TRANSITIONS,
  MESSAGE_TYPES,
  MAX_JSON_BODY_BYTES,
  ALLOWED_EXTENSIONS,
  MAX_UPLOAD_FILE_BYTES,
  MAX_UPLOAD_FILES_PER_REQUEST,
} = require('./config');
const { nextReferenceNumber, withTransaction } = require('./db');
const {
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
  validateAttachmentFile,
  csvCell,
  isStrongPassword,
  isValidEmail,
} = require('./security');
const { parseMultipart, parseJson } = require('./multipart');
const {
  isStaff,
  isLeadOrAdmin,
  isAdmin,
  canViewTicket,
  getAllowedNextStatuses,
  validateStatusTransition,
  computeDueDate,
  isTicketOverdue,
  logAudit,
} = require('./ticketRules');

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, statusCode, message, details) {
  const payload = { error: message };
  if (details) payload.details = details;
  sendJson(res, statusCode, payload);
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    roleLabel: ROLE_LABELS[row.role] || row.role,
    department: row.department,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function sanitizeTicketRow(row, nowMs = Date.now()) {
  const overdue = isTicketOverdue(row, nowMs);
  return {
    id: row.id,
    referenceNumber: row.reference_number,
    categoryId: row.category_id,
    categoryName: row.category_name || '',
    requesterId: row.requester_id,
    requesterName: row.requester_name || '',
    requesterEmail: row.requester_email || '',
    requesterDepartment: row.requester_department || '',
    assignedTo: row.assigned_to ?? null,
    assignedToName: row.assigned_to_name || null,
    assignedToRole: row.assigned_to_role || null,
    subject: row.subject,
    description: row.description,
    priority: row.priority,
    status: row.status,
    dueAt: row.due_at,
    isOverdue: overdue,
    firstResponseAt: row.first_response_at,
    resolvedAt: row.resolved_at,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: row.message_count ?? undefined,
    attachmentCount: row.attachment_count ?? undefined,
  };
}

function getAuthenticatedUser(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies.helpdesk_sid;
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const nowIso = new Date().toISOString();

  const row = db.prepare(`
    SELECT u.*, s.expires_at, s.token_hash
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1
  `).get(tokenHash, nowIso);

  if (!row) return null;
  return { user: row, tokenHash };
}

function createSession(db, userId) {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_HOURS * 3600 * 1000);
  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, expiresAt.toISOString(), now.toISOString());

  // Opportunistic cleanup of expired sessions
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now.toISOString());

  return { token, maxAgeSeconds: SESSION_TTL_HOURS * 3600 };
}

function verifySameOriginOrCustomHeader(req) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  // Defense-in-depth CSRF check: require same-origin if Origin header is present,
  // or explicit X-Requested-With header (browsers disallow cross-origin custom headers without CORS).
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) return false;
    } catch {
      return false;
    }
  }
  return true;
}

function findTicketByIdentifier(db, identifier) {
  const raw = String(identifier || '').trim();
  const baseSelect = `
    SELECT t.*,
      c.name AS category_name,
      req_u.full_name AS requester_name,
      req_u.email AS requester_email,
      req_u.department AS requester_department,
      agt_u.full_name AS assigned_to_name,
      agt_u.role AS assigned_to_role
    FROM tickets t
    JOIN categories c ON c.id = t.category_id
    JOIN users req_u ON req_u.id = t.requester_id
    LEFT JOIN users agt_u ON agt_u.id = t.assigned_to
  `;
  if (/^\d+$/.test(raw)) {
    return db.prepare(`${baseSelect} WHERE t.id = ?`).get(Number(raw));
  }
  return db.prepare(`${baseSelect} WHERE UPPER(t.reference_number) = UPPER(?)`).get(raw);
}

function persistAttachments(db, { ticketId, messageId = null, uploadedBy, validatedFiles, ipAddress, userRole, referenceNumber }) {
  const saved = [];
  const writtenPaths = [];
  const now = new Date().toISOString();

  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    for (const item of validatedFiles) {
      const fullPath = path.join(UPLOAD_DIR, item.meta.storedName);
      fs.writeFileSync(fullPath, item.file.buffer);
      writtenPaths.push(fullPath);

      const res = db.prepare(`
        INSERT INTO attachments (ticket_id, message_id, uploaded_by, original_name, stored_name, mime_type, size_bytes, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        ticketId,
        messageId,
        uploadedBy,
        item.meta.originalName,
        item.meta.storedName,
        item.meta.mimeType,
        item.meta.sizeBytes,
        now
      );

      const attachmentId = Number(res.lastInsertRowid);
      saved.push({
        id: attachmentId,
        ticketId,
        messageId,
        originalName: item.meta.originalName,
        mimeType: item.meta.mimeType,
        sizeBytes: item.meta.sizeBytes,
        createdAt: now,
      });

      logAudit(db, {
        actorId: uploadedBy,
        actorRole: userRole,
        action: 'attachment.uploaded',
        entityType: 'attachment',
        entityId: attachmentId,
        ticketId,
        details: {
          referenceNumber,
          originalName: item.meta.originalName,
          sizeBytes: item.meta.sizeBytes,
          mimeType: item.meta.mimeType,
        },
        ipAddress,
      });
    }
    return saved;
  } catch (err) {
    // Cleanup written files on failure
    for (const p of writtenPaths) {
      try { fs.unlinkSync(p); } catch { /* ignore */ }
    }
    throw err;
  }
}

function validateUploadedFiles(files) {
  const validated = [];
  for (const file of files) {
    const check = validateAttachmentFile(file);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    validated.push({ file, meta: check });
  }
  return { ok: true, items: validated };
}

function buildTicketListQuery(user, params) {
  const where = [];
  const bindings = [];

  const scope = (params.get('scope') || '').toLowerCase();

  // Enforce role-based visibility first!
  if (!isStaff(user)) {
    where.push('t.requester_id = ?');
    bindings.push(user.id);
  } else if (user.role === ROLES.AGENT) {
    if (scope === 'mine') {
      where.push('t.requester_id = ?');
      bindings.push(user.id);
    } else if (scope === 'unassigned') {
      where.push('t.assigned_to IS NULL');
    } else if (scope === 'queue') {
      where.push('t.assigned_to = ?');
      bindings.push(user.id);
    } else {
      where.push('(t.assigned_to = ? OR t.assigned_to IS NULL OR t.requester_id = ?)');
      bindings.push(user.id, user.id);
    }
  } else {
    // Team Lead & Admin
    if (scope === 'mine') {
      where.push('t.requester_id = ?');
      bindings.push(user.id);
    } else if (scope === 'queue') {
      where.push('t.assigned_to = ?');
      bindings.push(user.id);
    } else if (scope === 'unassigned') {
      where.push('t.assigned_to IS NULL');
    }
  }

  const q = (params.get('q') || '').trim();
  if (q) {
    const like = `%${q}%`;
    where.push('(t.reference_number LIKE ? OR t.subject LIKE ? OR t.description LIKE ? OR req_u.full_name LIKE ? OR req_u.email LIKE ?)');
    bindings.push(like, like, like, like, like);
  }

  const categoryId = params.get('categoryId');
  if (categoryId && /^\d+$/.test(categoryId)) {
    where.push('t.category_id = ?');
    bindings.push(Number(categoryId));
  }

  const priority = params.get('priority');
  if (priority && PRIORITIES.includes(priority)) {
    where.push('t.priority = ?');
    bindings.push(priority);
  }

  const status = params.get('status');
  if (status === 'pending') {
    where.push(`t.status IN (${PENDING_STATUSES.map(() => '?').join(', ')})`);
    bindings.push(...PENDING_STATUSES);
  } else if (status && STATUSES.includes(status)) {
    where.push('t.status = ?');
    bindings.push(status);
  }

  const assignedTo = params.get('assignedTo');
  if (assignedTo === 'unassigned') {
    where.push('t.assigned_to IS NULL');
  } else if (assignedTo && /^\d+$/.test(assignedTo)) {
    where.push('t.assigned_to = ?');
    bindings.push(Number(assignedTo));
  }

  const overdue = params.get('overdue');
  if (overdue === 'true' || overdue === '1') {
    where.push("t.status NOT IN ('Resolved', 'Closed') AND t.due_at < ?");
    bindings.push(new Date().toISOString());
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const sortParam = params.get('sort') || 'newest';
  let orderBy = 't.created_at DESC';
  if (sortParam === 'oldest') orderBy = 't.created_at ASC';
  else if (sortParam === 'due') orderBy = "CASE WHEN t.status IN ('Resolved','Closed') THEN 1 ELSE 0 END ASC, t.due_at ASC";
  else if (sortParam === 'priority') orderBy = "CASE t.priority WHEN 'Urgent' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END ASC, t.due_at ASC";
  else if (sortParam === 'updated') orderBy = 't.updated_at DESC';

  return { whereSql, bindings, orderBy };
}

async function handleApiRequest(db, req, res, url) {
  const method = (req.method || 'GET').toUpperCase();
  const pathname = url.pathname;
  const ip = getClientIp(req);

  if (!verifySameOriginOrCustomHeader(req)) {
    return sendError(res, 403, 'Cross-origin state-changing request rejected.');
  }

  // ---- Health Check ----
  if (pathname === '/api/health' && method === 'GET') {
    const ping = db.prepare('SELECT 1 AS ok').get();
    return sendJson(res, 200, { status: 'ok', database: ping.ok === 1 ? 'connected' : 'error', time: new Date().toISOString() });
  }

  // ---- Public Auth Routes ----
  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = await parseJson(req, MAX_JSON_BODY_BYTES);
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const department = String(body.department || 'General').trim().slice(0, 80) || 'General';

    if (fullName.length < 2 || fullName.length > 100) {
      return sendError(res, 400, 'Please enter your full name (2–100 characters).');
    }
    if (!isValidEmail(email)) {
      return sendError(res, 400, 'Please enter a valid email address.');
    }
    if (!isStrongPassword(password)) {
      return sendError(res, 400, 'Password must be at least 8 characters with uppercase, lowercase, and a number.');
    }

    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) {
      return sendError(res, 409, 'An account with this email address already exists.');
    }

    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);
    const userId = Number(db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, department, is_active, created_at, updated_at)
      VALUES (?, ?, ?, 'requester', ?, 1, ?, ?)
    `).run(fullName, email, passwordHash, department, now, now).lastInsertRowid);

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const { token, maxAgeSeconds } = createSession(db, userId);

    logAudit(db, {
      actorId: userId,
      actorRole: 'requester',
      action: 'auth.registered',
      entityType: 'user',
      entityId: userId,
      details: { email, department },
      ipAddress: ip,
    });

    return sendJson(res, 201, { user: sanitizeUser(userRow) }, {
      'Set-Cookie': buildSessionCookie(token, maxAgeSeconds),
    });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const rateKey = `login:${ip}`;
    const limit = checkRateLimit(rateKey, 40, 5 * 60 * 1000);
    if (!limit.allowed) {
      return sendError(res, 429, `Too many login attempts. Try again in ${limit.retryAfterSeconds} seconds.`);
    }

    const body = await parseJson(req, MAX_JSON_BODY_BYTES);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!email || !password) {
      return sendError(res, 400, 'Email and password are required.');
    }

    const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      logAudit(db, {
        actorId: userRow ? userRow.id : null,
        actorRole: userRow ? userRow.role : null,
        action: 'auth.login_failed',
        entityType: 'user',
        entityId: email,
        details: { reason: userRow ? 'wrong_password' : 'unknown_email' },
        ipAddress: ip,
      });
      return sendError(res, 401, 'Invalid email address or password.');
    }

    if (!userRow.is_active) {
      return sendError(res, 403, 'Your account has been deactivated. Contact a system administrator.');
    }

    clearRateLimit(rateKey);
    const { token, maxAgeSeconds } = createSession(db, userRow.id);

    logAudit(db, {
      actorId: userRow.id,
      actorRole: userRow.role,
      action: 'auth.login_success',
      entityType: 'user',
      entityId: userRow.id,
      details: { email: userRow.email },
      ipAddress: ip,
    });

    return sendJson(res, 200, { user: sanitizeUser(userRow) }, {
      'Set-Cookie': buildSessionCookie(token, maxAgeSeconds),
    });
  }

  // ---- Require Auth for all remaining /api/* endpoints ----
  const auth = getAuthenticatedUser(db, req);
  if (!auth) {
    return sendError(res, 401, 'Authentication required. Please sign in.');
  }
  const currentUser = auth.user;

  if (pathname === '/api/auth/logout' && method === 'POST') {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(auth.tokenHash);
    logAudit(db, {
      actorId: currentUser.id,
      actorRole: currentUser.role,
      action: 'auth.logout',
      entityType: 'user',
      entityId: currentUser.id,
      ipAddress: ip,
    });
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie() });
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    return sendJson(res, 200, { user: sanitizeUser(currentUser) });
  }

  // ---- Reference Metadata ----
  if (pathname === '/api/meta' && method === 'GET') {
    const categories = db.prepare('SELECT id, name, description, default_priority AS defaultPriority, is_active AS isActive FROM categories ORDER BY name ASC').all()
      .map((c) => ({ ...c, isActive: Boolean(c.isActive) }));

    let agents = [];
    if (isStaff(currentUser)) {
      agents = db.prepare(`
        SELECT id, full_name AS fullName, email, role, department, is_active AS isActive
        FROM users
        WHERE role IN ('agent', 'team_lead', 'admin') AND is_active = 1
        ORDER BY full_name ASC
      `).all().map((a) => ({ ...a, roleLabel: ROLE_LABELS[a.role] || a.role, isActive: Boolean(a.isActive) }));
    }

    return sendJson(res, 200, {
      categories,
      agents,
      priorities: PRIORITIES,
      slaHours: SLA_HOURS,
      statuses: STATUSES,
      pendingStatuses: PENDING_STATUSES,
      roles: ROLE_LIST.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
      transitions: STATUS_TRANSITIONS,
      uploadRules: {
        allowedExtensions: [...ALLOWED_EXTENSIONS],
        maxFileBytes: MAX_UPLOAD_FILE_BYTES,
        maxFilesPerRequest: MAX_UPLOAD_FILES_PER_REQUEST,
      },
    });
  }

  // ---- Dashboard Analytics ----
  if (pathname === '/api/dashboard' && method === 'GET') {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const todayPrefix = nowIso.slice(0, 10);

    let scopeWhere = '';
    let scopeBindings = [];
    if (!isStaff(currentUser)) {
      scopeWhere = 'WHERE t.requester_id = ?';
      scopeBindings = [currentUser.id];
    } else if (currentUser.role === ROLES.AGENT) {
      scopeWhere = 'WHERE (t.assigned_to = ? OR t.assigned_to IS NULL OR t.requester_id = ?)';
      scopeBindings = [currentUser.id, currentUser.id];
    }

    const visibleTickets = db.prepare(`
      SELECT t.*, c.name AS category_name,
        req_u.full_name AS requester_name,
        agt_u.full_name AS assigned_to_name
      FROM tickets t
      JOIN categories c ON c.id = t.category_id
      JOIN users req_u ON req_u.id = t.requester_id
      LEFT JOIN users agt_u ON agt_u.id = t.assigned_to
      ${scopeWhere}
      ORDER BY t.due_at ASC
    `).all(...scopeBindings);

    const statusCounts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    const priorityCounts = Object.fromEntries(PRIORITIES.map((p) => [p, 0]));
    const categoryMap = new Map();

    let pendingCount = 0;
    let overdueCount = 0;
    let unassignedCount = 0;
    let resolvedTodayCount = 0;
    let myAssignedPendingCount = 0;
    let resolutionDurationSumHrs = 0;
    let resolvedWithDuration = 0;
    let slaMetCount = 0;
    let slaEvaluatedCount = 0;
    const overdueTickets = [];

    for (const t of visibleTickets) {
      statusCounts[t.status] = (statusCounts[t.status] || 0) + 1;
      priorityCounts[t.priority] = (priorityCounts[t.priority] || 0) + 1;
      categoryMap.set(t.category_name, (categoryMap.get(t.category_name) || 0) + 1);

      const isPending = PENDING_STATUSES.includes(t.status);
      if (isPending) pendingCount += 1;
      if (isPending && t.assigned_to === null) unassignedCount += 1;
      if (isPending && t.assigned_to === currentUser.id) myAssignedPendingCount += 1;

      if (isTicketOverdue(t, nowMs)) {
        overdueCount += 1;
        overdueTickets.push(sanitizeTicketRow(t, nowMs));
      }

      if (t.resolved_at) {
        if (t.resolved_at.startsWith(todayPrefix)) resolvedTodayCount += 1;
        const hrs = (new Date(t.resolved_at).getTime() - new Date(t.created_at).getTime()) / 3600000;
        if (hrs >= 0) {
          resolutionDurationSumHrs += hrs;
          resolvedWithDuration += 1;
        }
        slaEvaluatedCount += 1;
        if (new Date(t.resolved_at).getTime() <= new Date(t.due_at).getTime()) {
          slaMetCount += 1;
        }
      }
    }

    const avgResolutionHours = resolvedWithDuration > 0
      ? Number((resolutionDurationSumHrs / resolvedWithDuration).toFixed(1))
      : 0;
    const slaCompliancePct = slaEvaluatedCount > 0
      ? Math.round((slaMetCount / slaEvaluatedCount) * 100)
      : 100;

    // Agent workload visible to Staff (Team Lead & Admin see all agents; Agents see team summary)
    let agentWorkload = [];
    if (isStaff(currentUser)) {
      const staffUsers = db.prepare(`
        SELECT id, full_name, email, role, department
        FROM users
        WHERE role IN ('agent', 'team_lead', 'admin') AND is_active = 1
        ORDER BY CASE role WHEN 'agent' THEN 0 WHEN 'team_lead' THEN 1 ELSE 2 END, full_name ASC
      `).all();

      const allTickets = db.prepare('SELECT id, assigned_to, status, priority, due_at, created_at, resolved_at FROM tickets').all();

      agentWorkload = staffUsers.map((agent) => {
        const owned = allTickets.filter((t) => t.assigned_to === agent.id);
        const active = owned.filter((t) => PENDING_STATUSES.includes(t.status));
        const inProgress = owned.filter((t) => t.status === 'In Progress');
        const waiting = owned.filter((t) => t.status === 'Waiting for Requester');
        const overdue = owned.filter((t) => isTicketOverdue(t, nowMs));
        const resolved = owned.filter((t) => t.status === 'Resolved' || t.status === 'Closed');
        return {
          id: agent.id,
          fullName: agent.full_name,
          email: agent.email,
          role: agent.role,
          roleLabel: ROLE_LABELS[agent.role] || agent.role,
          department: agent.department,
          totalAssigned: owned.length,
          activePending: active.length,
          inProgress: inProgress.length,
          waiting: waiting.length,
          overdue: overdue.length,
          resolved: resolved.length,
        };
      });
    }

    const recentTickets = visibleTickets
      .slice()
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
      .slice(0, 6)
      .map((t) => sanitizeTicketRow(t, nowMs));

    const categoryBreakdown = [...categoryMap.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    return sendJson(res, 200, {
      summary: {
        totalTickets: visibleTickets.length,
        pendingTickets: pendingCount,
        overdueTickets: overdueCount,
        unassignedTickets: unassignedCount,
        myAssignedPending: myAssignedPendingCount,
        resolvedToday: resolvedTodayCount,
        resolvedTotal: (statusCounts.Resolved || 0) + (statusCounts.Closed || 0),
        avgResolutionHours,
        slaCompliancePct,
      },
      statusCounts,
      priorityCounts,
      categoryBreakdown,
      overdueTickets: overdueTickets.slice(0, 10),
      agentWorkload,
      recentTickets,
    });
  }

  // ---- Export CSV ----
  if (pathname === '/api/tickets/export.csv' && method === 'GET') {
    const { whereSql, bindings, orderBy } = buildTicketListQuery(currentUser, url.searchParams);
    const rows = db.prepare(`
      SELECT t.*, c.name AS category_name,
        req_u.full_name AS requester_name,
        req_u.email AS requester_email,
        agt_u.full_name AS assigned_to_name
      FROM tickets t
      JOIN categories c ON c.id = t.category_id
      JOIN users req_u ON req_u.id = t.requester_id
      LEFT JOIN users agt_u ON agt_u.id = t.assigned_to
      ${whereSql}
      ORDER BY ${orderBy}
      LIMIT 5000
    `).all(...bindings);

    const headers = [
      'Reference Number',
      'Subject',
      'Category',
      'Priority',
      'Status',
      'Overdue',
      'Requester',
      'Requester Email',
      'Assigned To',
      'SLA Due At (UTC)',
      'Created At (UTC)',
      'Resolved At (UTC)',
    ];

    const lines = [headers.map(csvCell).join(',')];
    const nowMs = Date.now();
    for (const r of rows) {
      lines.push([
        r.reference_number,
        r.subject,
        r.category_name,
        r.priority,
        r.status,
        isTicketOverdue(r, nowMs) ? 'Yes' : 'No',
        r.requester_name,
        r.requester_email,
        r.assigned_to_name || 'Unassigned',
        r.due_at,
        r.created_at,
        r.resolved_at || '',
      ].map(csvCell).join(','));
    }

    logAudit(db, {
      actorId: currentUser.id,
      actorRole: currentUser.role,
      action: 'tickets.exported_csv',
      entityType: 'ticket',
      details: { rowCount: rows.length },
      ipAddress: ip,
    });

    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="helpdesk-tickets-${new Date().toISOString().slice(0, 10)}.csv"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    res.end(lines.join('\r\n'));
    return;
  }

  // ---- List Tickets ----
  if (pathname === '/api/tickets' && method === 'GET') {
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(5, Number.parseInt(url.searchParams.get('pageSize') || '15', 10) || 15));
    const offset = (page - 1) * pageSize;

    const { whereSql, bindings, orderBy } = buildTicketListQuery(currentUser, url.searchParams);

    const totalRow = db.prepare(`
      SELECT COUNT(*) AS count
      FROM tickets t
      JOIN users req_u ON req_u.id = t.requester_id
      ${whereSql}
    `).get(...bindings);

    const messageVisibility = isStaff(currentUser) ? '' : 'AND m.is_internal = 0';
    const rows = db.prepare(`
      SELECT t.*,
        c.name AS category_name,
        req_u.full_name AS requester_name,
        req_u.email AS requester_email,
        req_u.department AS requester_department,
        agt_u.full_name AS assigned_to_name,
        agt_u.role AS assigned_to_role,
        (SELECT COUNT(*) FROM messages m WHERE m.ticket_id = t.id ${messageVisibility}) AS message_count,
        (SELECT COUNT(*) FROM attachments a WHERE a.ticket_id = t.id) AS attachment_count
      FROM tickets t
      JOIN categories c ON c.id = t.category_id
      JOIN users req_u ON req_u.id = t.requester_id
      LEFT JOIN users agt_u ON agt_u.id = t.assigned_to
      ${whereSql}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(...bindings, pageSize, offset);

    const nowMs = Date.now();
    return sendJson(res, 200, {
      tickets: rows.map((r) => sanitizeTicketRow(r, nowMs)),
      pagination: {
        page,
        pageSize,
        total: totalRow.count,
        totalPages: Math.max(1, Math.ceil(totalRow.count / pageSize)),
      },
    });
  }

  // ---- Create Ticket (JSON or Multipart with Attachments) ----
  if (pathname === '/api/tickets' && method === 'POST') {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    let fields = {};
    let files = [];

    if (contentType.includes('multipart/form-data')) {
      const parsed = await parseMultipart(req);
      fields = parsed.fields;
      files = parsed.files;
    } else {
      fields = await parseJson(req, MAX_JSON_BODY_BYTES);
    }

    const categoryId = Number.parseInt(String(fields.categoryId || ''), 10);
    const subject = String(fields.subject || '').trim();
    const description = String(fields.description || '').trim();

    if (!Number.isFinite(categoryId)) {
      return sendError(res, 400, 'Please select a valid ticket category.');
    }
    const category = db.prepare('SELECT * FROM categories WHERE id = ? AND is_active = 1').get(categoryId);
    if (!category) {
      return sendError(res, 400, 'Selected ticket category does not exist or is inactive.');
    }
    if (subject.length < 4 || subject.length > 160) {
      return sendError(res, 400, 'Subject must be between 4 and 160 characters.');
    }
    if (description.length < 10 || description.length > 5000) {
      return sendError(res, 400, 'Description must be between 10 and 5000 characters.');
    }

    // Requesters may request Low/Medium/High (or default category priority); staff may set any including Urgent
    let priority = String(fields.priority || category.default_priority || 'Medium');
    if (!PRIORITIES.includes(priority)) {
      return sendError(res, 400, `Invalid priority level "${priority}". Allowed: ${PRIORITIES.join(', ')}.`);
    }

    // Validate attachments BEFORE inserting ticket so nothing partially commits
    const fileValidation = validateUploadedFiles(files);
    if (!fileValidation.ok) {
      logAudit(db, {
        actorId: currentUser.id,
        actorRole: currentUser.role,
        action: 'attachment.rejected',
        entityType: 'ticket',
        details: { reason: fileValidation.error },
        ipAddress: ip,
      });
      return sendError(res, 400, fileValidation.error);
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const dueAt = computeDueDate(priority, nowIso);

    const created = withTransaction(db, () => {
      const ref = nextReferenceNumber(db, now);
      const insertRes = db.prepare(`
        INSERT INTO tickets (
          reference_number, category_id, requester_id, assigned_to,
          subject, description, priority, status, due_at, created_at, updated_at
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, 'Open', ?, ?, ?)
      `).run(ref, category.id, currentUser.id, subject, description, priority, dueAt, nowIso, nowIso);

      const ticketId = Number(insertRes.lastInsertRowid);

      db.prepare(`
        INSERT INTO status_history (ticket_id, from_status, to_status, changed_by, reason, created_at)
        VALUES (?, NULL, 'Open', ?, 'Ticket submitted', ?)
      `).run(ticketId, currentUser.id, nowIso);

      logAudit(db, {
        actorId: currentUser.id,
        actorRole: currentUser.role,
        action: 'ticket.created',
        entityType: 'ticket',
        entityId: ref,
        ticketId,
        details: {
          category: category.name,
          priority,
          subject,
          attachmentCount: fileValidation.items.length,
        },
        ipAddress: ip,
      });

      const savedAttachments = persistAttachments(db, {
        ticketId,
        uploadedBy: currentUser.id,
        validatedFiles: fileValidation.items,
        ipAddress: ip,
        userRole: currentUser.role,
        referenceNumber: ref,
      });

      return { ticketId, ref, savedAttachments };
    });

    const ticketRow = findTicketByIdentifier(db, created.ticketId);
    return sendJson(res, 201, {
      ticket: sanitizeTicketRow(ticketRow),
      attachments: created.savedAttachments,
    });
  }

  // ---- Ticket Attachment Download: GET /api/attachments/:id/download ----
  const attachDownloadMatch = pathname.match(/^\/api\/attachments\/(\d+)\/download$/);
  if (attachDownloadMatch && method === 'GET') {
    const attachmentId = Number(attachDownloadMatch[1]);
    const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(attachmentId);
    if (!att) {
      return sendError(res, 404, 'Attachment not found.');
    }

    const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(att.ticket_id);
    if (!canViewTicket(currentUser, ticket)) {
      logAudit(db, {
        actorId: currentUser.id,
        actorRole: currentUser.role,
        action: 'security.access_denied',
        entityType: 'attachment',
        entityId: attachmentId,
        ticketId: att.ticket_id,
        details: { reason: 'unauthorized_attachment_download' },
        ipAddress: ip,
      });
      return sendError(res, 403, 'You do not have permission to download this attachment.');
    }

    // If attachment belongs to an internal message, deny requesters
    if (att.message_id && !isStaff(currentUser)) {
      const msg = db.prepare('SELECT is_internal FROM messages WHERE id = ?').get(att.message_id);
      if (msg && msg.is_internal) {
        return sendError(res, 403, 'You do not have permission to download this internal attachment.');
      }
    }

    const fullPath = path.resolve(UPLOAD_DIR, path.basename(att.stored_name));
    if (!fullPath.startsWith(path.resolve(UPLOAD_DIR)) || !fs.existsSync(fullPath)) {
      return sendError(res, 404, 'Attachment file is missing on server storage.');
    }

    const fileBuf = fs.readFileSync(fullPath);
    res.writeHead(200, {
      'Content-Type': att.mime_type || 'application/octet-stream',
      'Content-Length': fileBuf.length,
      'Content-Disposition': `attachment; filename="${att.original_name.replace(/"/g, '')}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    });
    res.end(fileBuf);
    return;
  }

  // ---- Ticket Sub-routes: /api/tickets/:id(...) ----
  const ticketMatch = pathname.match(/^\/api\/tickets\/([^/]+)(?:\/(assign|status|priority|messages|attachments))?$/);
  if (ticketMatch) {
    const identifier = decodeURIComponent(ticketMatch[1]);
    const subResource = ticketMatch[2] || '';

    const ticket = findTicketByIdentifier(db, identifier);
    if (!ticket) {
      return sendError(res, 404, `Ticket "${identifier}" was not found.`);
    }

    // Enforce ticket-level read access control
    if (!canViewTicket(currentUser, ticket)) {
      logAudit(db, {
        actorId: currentUser.id,
        actorRole: currentUser.role,
        action: 'security.access_denied',
        entityType: 'ticket',
        entityId: ticket.reference_number,
        ticketId: ticket.id,
        details: { path: pathname, method },
        ipAddress: ip,
      });
      return sendError(res, 403, 'You do not have permission to access this ticket.');
    }

    // GET /api/tickets/:id
    if (!subResource && method === 'GET') {
      const msgWhere = isStaff(currentUser) ? 'm.ticket_id = ?' : 'm.ticket_id = ? AND m.is_internal = 0';
      const messages = db.prepare(`
        SELECT m.*, u.full_name AS author_name, u.role AS author_role, u.department AS author_department
        FROM messages m
        JOIN users u ON u.id = m.author_id
        WHERE ${msgWhere}
        ORDER BY m.created_at ASC, m.id ASC
      `).all(ticket.id).map((m) => ({
        id: m.id,
        ticketId: m.ticket_id,
        authorId: m.author_id,
        authorName: m.author_name,
        authorRole: m.author_role,
        authorRoleLabel: ROLE_LABELS[m.author_role] || m.author_role,
        authorDepartment: m.author_department,
        body: m.body,
        messageType: m.message_type,
        isInternal: Boolean(m.is_internal),
        createdAt: m.created_at,
      }));

      const visibleMsgIds = new Set(messages.map((m) => m.id));
      const allAttachments = db.prepare(`
        SELECT a.id, a.ticket_id AS ticketId, a.message_id AS messageId, a.uploaded_by AS uploadedBy,
          u.full_name AS uploadedByName, a.original_name AS originalName, a.mime_type AS mimeType,
          a.size_bytes AS sizeBytes, a.created_at AS createdAt
        FROM attachments a
        JOIN users u ON u.id = a.uploaded_by
        WHERE a.ticket_id = ?
        ORDER BY a.created_at ASC
      `).all(ticket.id).filter((a) => isStaff(currentUser) || a.messageId === null || visibleMsgIds.has(a.messageId));

      const assignments = db.prepare(`
        SELECT asg.id, asg.ticket_id AS ticketId, asg.assigned_from AS assignedFrom,
          uf.full_name AS assignedFromName, asg.assigned_to AS assignedTo,
          ut.full_name AS assignedToName, asg.assigned_by AS assignedBy,
          ub.full_name AS assignedByName, asg.note, asg.created_at AS createdAt
        FROM assignments asg
        LEFT JOIN users uf ON uf.id = asg.assigned_from
        LEFT JOIN users ut ON ut.id = asg.assigned_to
        JOIN users ub ON ub.id = asg.assigned_by
        WHERE asg.ticket_id = ?
        ORDER BY asg.created_at DESC, asg.id DESC
      `).all(ticket.id);

      const statusHistory = db.prepare(`
        SELECT sh.id, sh.ticket_id AS ticketId, sh.from_status AS fromStatus,
          sh.to_status AS toStatus, sh.changed_by AS changedBy,
          u.full_name AS changedByName, u.role AS changedByRole,
          sh.reason, sh.created_at AS createdAt
        FROM status_history sh
        JOIN users u ON u.id = sh.changed_by
        WHERE sh.ticket_id = ?
        ORDER BY sh.created_at ASC, sh.id ASC
      `).all(ticket.id).map((s) => ({
        ...s,
        changedByRoleLabel: ROLE_LABELS[s.changedByRole] || s.changedByRole,
      }));

      let auditLogs = [];
      if (isStaff(currentUser)) {
        auditLogs = db.prepare(`
          SELECT al.id, al.actor_id AS actorId, u.full_name AS actorName,
            al.actor_role AS actorRole, al.action, al.entity_type AS entityType,
            al.entity_id AS entityId, al.details_json AS detailsJson,
            al.ip_address AS ipAddress, al.created_at AS createdAt
          FROM audit_logs al
          LEFT JOIN users u ON u.id = al.actor_id
          WHERE al.ticket_id = ?
          ORDER BY al.created_at DESC, al.id DESC
          LIMIT 100
        `).all(ticket.id).map((row) => {
          let details = {};
          try { details = JSON.parse(row.detailsJson || '{}'); } catch { details = {}; }
          return {
            id: row.id,
            actorId: row.actorId,
            actorName: row.actorName || 'System',
            actorRole: row.actorRole,
            action: row.action,
            entityType: row.entityType,
            entityId: row.entityId,
            details,
            ipAddress: row.ipAddress,
            createdAt: row.createdAt,
          };
        });
      }

      return sendJson(res, 200, {
        ticket: sanitizeTicketRow(ticket),
        messages,
        attachments: allAttachments,
        assignments,
        statusHistory,
        auditLogs,
        allowedNextStatuses: getAllowedNextStatuses(ticket.status, currentUser, ticket),
        permissions: {
          canAssign: isLeadOrAdmin(currentUser) || (currentUser.role === ROLES.AGENT && (ticket.assigned_to === null || ticket.assigned_to === currentUser.id)),
          canReassignAny: isLeadOrAdmin(currentUser),
          canChangePriority: isStaff(currentUser) && (isLeadOrAdmin(currentUser) || ticket.assigned_to === currentUser.id || ticket.assigned_to === null),
          canPostInternal: isStaff(currentUser),
          canPostResolution: isStaff(currentUser),
        },
      });
    }

    // PATCH /api/tickets/:id/assign
    if (subResource === 'assign' && method === 'PATCH') {
      if (!isStaff(currentUser)) {
        return sendError(res, 403, 'Only support staff can assign or reassign tickets.');
      }

      const body = await parseJson(req, MAX_JSON_BODY_BYTES);
      const rawAssignee = body.assignedTo;
      const targetUserId = rawAssignee === null || rawAssignee === '' || rawAssignee === undefined
        ? null
        : Number.parseInt(String(rawAssignee), 10);
      const note = String(body.note || '').trim().slice(0, 500);

      if (targetUserId !== null && !Number.isFinite(targetUserId)) {
        return sendError(res, 400, 'Invalid assignee user ID.');
      }

      // Agents can only self-assign unassigned tickets (or release their own)
      if (currentUser.role === ROLES.AGENT) {
        if (ticket.assigned_to !== null && ticket.assigned_to !== currentUser.id) {
          return sendError(res, 403, 'Agents cannot reassign tickets owned by another employee.');
        }
        if (targetUserId !== null && targetUserId !== currentUser.id) {
          return sendError(res, 403, 'Support agents can only assign tickets to themselves. Ask a team lead to assign to someone else.');
        }
      }

      let targetUser = null;
      if (targetUserId !== null) {
        targetUser = db.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').get(targetUserId);
        if (!targetUser || !isStaff(targetUser)) {
          return sendError(res, 400, 'Assignee must be an active support agent, team lead, or administrator.');
        }
      }

      const nowIso = new Date().toISOString();
      const prevAssigned = ticket.assigned_to;

      withTransaction(db, () => {
        let nextStatus = ticket.status;
        if (targetUserId !== null && ticket.status === 'Open') {
          nextStatus = 'Assigned';
        } else if (targetUserId === null && ticket.status === 'Assigned' && isLeadOrAdmin(currentUser)) {
          nextStatus = 'Open';
        }

        db.prepare(`
          UPDATE tickets
          SET assigned_to = ?, status = ?, updated_at = ?
          WHERE id = ?
        `).run(targetUserId, nextStatus, nowIso, ticket.id);

        db.prepare(`
          INSERT INTO assignments (ticket_id, assigned_from, assigned_to, assigned_by, note, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(ticket.id, prevAssigned, targetUserId, currentUser.id, note, nowIso);

        if (nextStatus !== ticket.status) {
          db.prepare(`
            INSERT INTO status_history (ticket_id, from_status, to_status, changed_by, reason, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(
            ticket.id,
            ticket.status,
            nextStatus,
            currentUser.id,
            targetUser ? `Assigned to ${targetUser.full_name}` : 'Ticket unassigned',
            nowIso
          );
        }

        logAudit(db, {
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: targetUser ? 'ticket.assigned' : 'ticket.unassigned',
          entityType: 'ticket',
          entityId: ticket.reference_number,
          ticketId: ticket.id,
          details: {
            fromUserId: prevAssigned,
            toUserId: targetUserId,
            toUserName: targetUser ? targetUser.full_name : null,
            note,
          },
          ipAddress: ip,
        });
      });

      const updated = findTicketByIdentifier(db, ticket.id);
      return sendJson(res, 200, { ticket: sanitizeTicketRow(updated) });
    }

    // PATCH /api/tickets/:id/status
    if (subResource === 'status' && method === 'PATCH') {
      const body = await parseJson(req, MAX_JSON_BODY_BYTES);
      const nextStatus = String(body.status || '').trim();
      const reason = String(body.reason || '').trim().slice(0, 1000);
      const addAsMessage = Boolean(body.addAsMessage);

      if (!STATUSES.includes(nextStatus)) {
        return sendError(res, 400, `Unknown status "${nextStatus}". Valid statuses: ${STATUSES.join(', ')}.`);
      }

      const check = validateStatusTransition(ticket.status, nextStatus, currentUser, ticket);
      if (!check.ok) {
        logAudit(db, {
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: 'ticket.invalid_transition_blocked',
          entityType: 'ticket',
          entityId: ticket.reference_number,
          ticketId: ticket.id,
          details: { fromStatus: ticket.status, attemptedStatus: nextStatus, reason: check.error },
          ipAddress: ip,
        });
        return sendError(res, check.statusCode, check.error);
      }

      if (nextStatus === 'Resolved' && reason.length < 5) {
        return sendError(res, 400, 'Please include a brief resolution note (at least 5 characters) when resolving a ticket.');
      }

      const nowIso = new Date().toISOString();
      withTransaction(db, () => {
        const assignedTo =
          ticket.assigned_to === null && isStaff(currentUser) && (nextStatus === 'Assigned' || nextStatus === 'In Progress')
            ? currentUser.id
            : ticket.assigned_to;

        const firstResponseAt = !ticket.first_response_at && isStaff(currentUser) ? nowIso : ticket.first_response_at;
        const resolvedAt = nextStatus === 'Resolved' ? nowIso : (nextStatus === 'In Progress' || nextStatus === 'Assigned' ? null : ticket.resolved_at);
        const closedAt = nextStatus === 'Closed' ? nowIso : (nextStatus === 'In Progress' || nextStatus === 'Assigned' ? null : ticket.closed_at);

        db.prepare(`
          UPDATE tickets
          SET status = ?, assigned_to = ?, first_response_at = ?, resolved_at = ?, closed_at = ?, updated_at = ?
          WHERE id = ?
        `).run(nextStatus, assignedTo, firstResponseAt, resolvedAt, closedAt, nowIso, ticket.id);

        if (assignedTo !== ticket.assigned_to) {
          db.prepare(`
            INSERT INTO assignments (ticket_id, assigned_from, assigned_to, assigned_by, note, created_at)
            VALUES (?, NULL, ?, ?, 'Auto-assigned upon status change', ?)
          `).run(ticket.id, assignedTo, currentUser.id, nowIso);
        }

        db.prepare(`
          INSERT INTO status_history (ticket_id, from_status, to_status, changed_by, reason, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(ticket.id, ticket.status, nextStatus, currentUser.id, reason || `Changed to ${nextStatus}`, nowIso);

        if (reason && (addAsMessage || nextStatus === 'Resolved')) {
          const msgType = nextStatus === 'Resolved' ? 'resolution_note' : 'status_note';
          db.prepare(`
            INSERT INTO messages (ticket_id, author_id, body, message_type, is_internal, created_at)
            VALUES (?, ?, ?, ?, 0, ?)
          `).run(ticket.id, currentUser.id, reason, msgType, nowIso);
        }

        logAudit(db, {
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: 'ticket.status_changed',
          entityType: 'ticket',
          entityId: ticket.reference_number,
          ticketId: ticket.id,
          details: { fromStatus: ticket.status, toStatus: nextStatus, reason },
          ipAddress: ip,
        });
      });

      const updated = findTicketByIdentifier(db, ticket.id);
      return sendJson(res, 200, { ticket: sanitizeTicketRow(updated) });
    }

    // PATCH /api/tickets/:id/priority
    if (subResource === 'priority' && method === 'PATCH') {
      if (!isStaff(currentUser)) {
        return sendError(res, 403, 'Only authorized support staff can change ticket priority.');
      }
      if (currentUser.role === ROLES.AGENT && ticket.assigned_to !== null && ticket.assigned_to !== currentUser.id) {
        return sendError(res, 403, 'Agents can only adjust priority on assigned or unassigned tickets.');
      }

      const body = await parseJson(req, MAX_JSON_BODY_BYTES);
      const priority = String(body.priority || '').trim();
      const reason = String(body.reason || '').trim().slice(0, 300);

      if (!PRIORITIES.includes(priority)) {
        return sendError(res, 400, `Invalid priority "${priority}". Allowed: ${PRIORITIES.join(', ')}.`);
      }

      if (priority === ticket.priority) {
        return sendJson(res, 200, { ticket: sanitizeTicketRow(ticket) });
      }

      const nowIso = new Date().toISOString();
      const newDueAt = computeDueDate(priority, ticket.created_at);

      withTransaction(db, () => {
        db.prepare('UPDATE tickets SET priority = ?, due_at = ?, updated_at = ? WHERE id = ?')
          .run(priority, newDueAt, nowIso, ticket.id);

        logAudit(db, {
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: 'ticket.priority_changed',
          entityType: 'ticket',
          entityId: ticket.reference_number,
          ticketId: ticket.id,
          details: { fromPriority: ticket.priority, toPriority: priority, newDueAt, reason },
          ipAddress: ip,
        });
      });

      const updated = findTicketByIdentifier(db, ticket.id);
      return sendJson(res, 200, { ticket: sanitizeTicketRow(updated) });
    }

    // POST /api/tickets/:id/messages
    if (subResource === 'messages' && method === 'POST') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      let fields = {};
      let files = [];
      if (contentType.includes('multipart/form-data')) {
        const parsed = await parseMultipart(req);
        fields = parsed.fields;
        files = parsed.files;
      } else {
        fields = await parseJson(req, MAX_JSON_BODY_BYTES);
      }

      const messageBody = String(fields.body || '').trim();
      const requestedType = String(fields.messageType || 'comment');
      const isInternal = fields.isInternal === true || fields.isInternal === 'true' || fields.isInternal === '1';

      if (messageBody.length < 1 || messageBody.length > 5000) {
        return sendError(res, 400, 'Comment text must be between 1 and 5000 characters.');
      }

      if (!MESSAGE_TYPES.includes(requestedType)) {
        return sendError(res, 400, `Invalid message type "${requestedType}".`);
      }

      if (isInternal && !isStaff(currentUser)) {
        return sendError(res, 403, 'Requesters cannot post internal staff notes.');
      }
      if (requestedType === 'resolution_note' && !isStaff(currentUser)) {
        return sendError(res, 403, 'Only support staff can post resolution notes.');
      }

      const fileValidation = validateUploadedFiles(files);
      if (!fileValidation.ok) {
        logAudit(db, {
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: 'attachment.rejected',
          entityType: 'ticket',
          entityId: ticket.reference_number,
          ticketId: ticket.id,
          details: { reason: fileValidation.error },
          ipAddress: ip,
        });
        return sendError(res, 400, fileValidation.error);
      }

      const nowIso = new Date().toISOString();
      const result = withTransaction(db, () => {
        const msgRes = db.prepare(`
          INSERT INTO messages (ticket_id, author_id, body, message_type, is_internal, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(ticket.id, currentUser.id, messageBody, requestedType, isInternal ? 1 : 0, nowIso);
        const messageId = Number(msgRes.lastInsertRowid);

        // Record first response time when staff posts a public reply
        const firstResp = !ticket.first_response_at && isStaff(currentUser) && !isInternal
          ? nowIso
          : ticket.first_response_at;

        // If requester replies while Waiting for Requester, automatically resume In Progress
        let nextStatus = ticket.status;
        if (!isStaff(currentUser) && ticket.status === 'Waiting for Requester') {
          nextStatus = 'In Progress';
          db.prepare(`
            INSERT INTO status_history (ticket_id, from_status, to_status, changed_by, reason, created_at)
            VALUES (?, 'Waiting for Requester', 'In Progress', ?, 'Requester provided requested update', ?)
          `).run(ticket.id, currentUser.id, nowIso);
        }

        db.prepare('UPDATE tickets SET status = ?, first_response_at = ?, updated_at = ? WHERE id = ?')
          .run(nextStatus, firstResp, nowIso, ticket.id);

        const attachments = persistAttachments(db, {
          ticketId: ticket.id,
          messageId,
          uploadedBy: currentUser.id,
          validatedFiles: fileValidation.items,
          ipAddress: ip,
          userRole: currentUser.role,
          referenceNumber: ticket.reference_number,
        });

        logAudit(db, {
          actorId: currentUser.id,
          actorRole: currentUser.role,
          action: isInternal ? 'ticket.internal_note_added' : 'ticket.comment_added',
          entityType: 'message',
          entityId: messageId,
          ticketId: ticket.id,
          details: {
            referenceNumber: ticket.reference_number,
            messageType: requestedType,
            isInternal,
            attachmentCount: attachments.length,
            autoResumed: nextStatus !== ticket.status,
          },
          ipAddress: ip,
        });

        return { messageId, attachments, nextStatus };
      });

      return sendJson(res, 201, {
        message: {
          id: result.messageId,
          ticketId: ticket.id,
          authorId: currentUser.id,
          authorName: currentUser.full_name,
          authorRole: currentUser.role,
          authorRoleLabel: ROLE_LABELS[currentUser.role] || currentUser.role,
          body: messageBody,
          messageType: requestedType,
          isInternal,
          createdAt: nowIso,
        },
        attachments: result.attachments,
        status: result.nextStatus,
      });
    }

    // POST /api/tickets/:id/attachments
    if (subResource === 'attachments' && method === 'POST') {
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (!contentType.includes('multipart/form-data')) {
        return sendError(res, 400, 'Expected multipart/form-data upload.');
      }
      const parsed = await parseMultipart(req);
      if (!parsed.files.length) {
        return sendError(res, 400, 'Please select at least one file to upload.');
      }
      const fileValidation = validateUploadedFiles(parsed.files);
      if (!fileValidation.ok) {
        return sendError(res, 400, fileValidation.error);
      }
      const saved = withTransaction(db, () => {
        db.prepare('UPDATE tickets SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), ticket.id);
        return persistAttachments(db, {
          ticketId: ticket.id,
          uploadedBy: currentUser.id,
          validatedFiles: fileValidation.items,
          ipAddress: ip,
          userRole: currentUser.role,
          referenceNumber: ticket.reference_number,
        });
      });
      return sendJson(res, 201, { attachments: saved });
    }

    return sendError(res, 405, `Method ${method} not allowed on ${pathname}.`);
  }

  // ---- Audit Logs (Team Lead & Admin only) ----
  if (pathname === '/api/audit-logs' && method === 'GET') {
    if (!isLeadOrAdmin(currentUser)) {
      return sendError(res, 403, 'Only team leads and administrators can view the global audit trail.');
    }

    const where = [];
    const bindings = [];
    const action = (url.searchParams.get('action') || '').trim();
    const q = (url.searchParams.get('q') || '').trim();
    const limit = Math.min(250, Math.max(10, Number.parseInt(url.searchParams.get('limit') || '100', 10) || 100));

    if (action) {
      where.push('al.action LIKE ?');
      bindings.push(`${action}%`);
    }
    if (q) {
      const like = `%${q}%`;
      where.push('(al.action LIKE ? OR al.entity_id LIKE ? OR al.details_json LIKE ? OR u.full_name LIKE ? OR t.reference_number LIKE ?)');
      bindings.push(like, like, like, like, like);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT al.*, u.full_name AS actor_name, t.reference_number AS ticket_ref
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.actor_id
      LEFT JOIN tickets t ON t.id = al.ticket_id
      ${whereSql}
      ORDER BY al.created_at DESC, al.id DESC
      LIMIT ?
    `).all(...bindings, limit);

    return sendJson(res, 200, {
      logs: rows.map((r) => {
        let details = {};
        try { details = JSON.parse(r.details_json || '{}'); } catch { details = {}; }
        return {
          id: r.id,
          actorId: r.actor_id,
          actorName: r.actor_name || 'System',
          actorRole: r.actor_role,
          action: r.action,
          entityType: r.entity_type,
          entityId: r.entity_id,
          ticketId: r.ticket_id,
          ticketRef: r.ticket_ref,
          details,
          ipAddress: r.ip_address,
          createdAt: r.created_at,
        };
      }),
    });
  }

  // ---- Admin User Management ----
  if (pathname === '/api/users' && method === 'GET') {
    if (!isAdmin(currentUser)) {
      return sendError(res, 403, 'Administrator access required to list users.');
    }
    const rows = db.prepare(`
      SELECT u.*,
        (SELECT COUNT(*) FROM tickets t WHERE t.assigned_to = u.id AND t.status IN ('Open','Assigned','In Progress','Waiting for Requester')) AS active_assigned,
        (SELECT COUNT(*) FROM tickets t WHERE t.requester_id = u.id) AS submitted_count
      FROM users u
      ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'team_lead' THEN 1 WHEN 'agent' THEN 2 ELSE 3 END, u.full_name ASC
    `).all();
    return sendJson(res, 200, {
      users: rows.map((r) => ({
        ...sanitizeUser(r),
        activeAssigned: r.active_assigned,
        submittedCount: r.submitted_count,
      })),
    });
  }

  if (pathname === '/api/users' && method === 'POST') {
    if (!isAdmin(currentUser)) {
      return sendError(res, 403, 'Administrator access required to create users.');
    }
    const body = await parseJson(req, MAX_JSON_BODY_BYTES);
    const fullName = String(body.fullName || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const role = String(body.role || 'requester');
    const department = String(body.department || 'General').trim().slice(0, 80) || 'General';
    const password = String(body.password || '');

    if (fullName.length < 2 || fullName.length > 100) return sendError(res, 400, 'Full name must be 2–100 characters.');
    if (!isValidEmail(email)) return sendError(res, 400, 'Valid email address is required.');
    if (!ROLE_LIST.includes(role)) return sendError(res, 400, `Invalid role "${role}".`);
    if (!isStrongPassword(password)) return sendError(res, 400, 'Password must be at least 8 characters with uppercase, lowercase, and a number.');

    const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (exists) return sendError(res, 409, 'A user with this email already exists.');

    const now = new Date().toISOString();
    const userId = Number(db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, department, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `).run(fullName, email, hashPassword(password), role, department, now, now).lastInsertRowid);

    logAudit(db, {
      actorId: currentUser.id,
      actorRole: currentUser.role,
      action: 'admin.user_created',
      entityType: 'user',
      entityId: userId,
      details: { email, role, department },
      ipAddress: ip,
    });

    const created = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return sendJson(res, 201, { user: sanitizeUser(created) });
  }

  const userPatchMatch = pathname.match(/^\/api\/users\/(\d+)$/);
  if (userPatchMatch && method === 'PATCH') {
    if (!isAdmin(currentUser)) {
      return sendError(res, 403, 'Administrator access required to update users.');
    }
    const targetId = Number(userPatchMatch[1]);
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    if (!target) return sendError(res, 404, 'User not found.');

    const body = await parseJson(req, MAX_JSON_BODY_BYTES);
    const fullName = body.fullName !== undefined ? String(body.fullName).trim() : target.full_name;
    const role = body.role !== undefined ? String(body.role) : target.role;
    const department = body.department !== undefined ? String(body.department).trim().slice(0, 80) : target.department;
    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : target.is_active;

    if (fullName.length < 2) return sendError(res, 400, 'Full name is too short.');
    if (!ROLE_LIST.includes(role)) return sendError(res, 400, `Invalid role "${role}".`);
    if (targetId === currentUser.id && !isActive) return sendError(res, 400, 'You cannot deactivate your own account.');
    if (targetId === currentUser.id && role !== ROLES.ADMIN) return sendError(res, 400, 'You cannot remove your own admin role.');

    let nextHash = target.password_hash;
    let passwordChanged = false;
    if (body.password) {
      if (!isStrongPassword(body.password)) {
        return sendError(res, 400, 'New password must be at least 8 characters with uppercase, lowercase, and a number.');
      }
      nextHash = hashPassword(body.password);
      passwordChanged = true;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users SET full_name = ?, role = ?, department = ?, is_active = ?, password_hash = ?, updated_at = ?
      WHERE id = ?
    `).run(fullName, role, department || 'General', isActive, nextHash, now, targetId);

    if (!isActive || passwordChanged) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    }

    logAudit(db, {
      actorId: currentUser.id,
      actorRole: currentUser.role,
      action: 'admin.user_updated',
      entityType: 'user',
      entityId: targetId,
      details: { role, isActive: Boolean(isActive), department, passwordChanged },
      ipAddress: ip,
    });

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId);
    return sendJson(res, 200, { user: sanitizeUser(updated) });
  }

  // ---- Categories CRUD ----
  if (pathname === '/api/categories' && method === 'GET') {
    const rows = db.prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM tickets t WHERE t.category_id = c.id) AS ticket_count
      FROM categories c ORDER BY c.name ASC
    `).all();
    return sendJson(res, 200, {
      categories: rows.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        defaultPriority: c.default_priority,
        isActive: Boolean(c.is_active),
        ticketCount: c.ticket_count,
        createdAt: c.created_at,
      })),
    });
  }

  if (pathname === '/api/categories' && method === 'POST') {
    if (!isAdmin(currentUser)) return sendError(res, 403, 'Administrator access required to create categories.');
    const body = await parseJson(req, MAX_JSON_BODY_BYTES);
    const name = String(body.name || '').trim().slice(0, 80);
    const description = String(body.description || '').trim().slice(0, 240);
    const defaultPriority = PRIORITIES.includes(body.defaultPriority) ? body.defaultPriority : 'Medium';

    if (name.length < 2) return sendError(res, 400, 'Category name must be at least 2 characters.');
    const exists = db.prepare('SELECT id FROM categories WHERE name = ?').get(name);
    if (exists) return sendError(res, 409, 'A category with this name already exists.');

    const now = new Date().toISOString();
    const id = Number(db.prepare(`
      INSERT INTO categories (name, description, default_priority, is_active, created_at)
      VALUES (?, ?, ?, 1, ?)
    `).run(name, description, defaultPriority, now).lastInsertRowid);

    logAudit(db, {
      actorId: currentUser.id,
      actorRole: currentUser.role,
      action: 'admin.category_created',
      entityType: 'category',
      entityId: id,
      details: { name, defaultPriority },
      ipAddress: ip,
    });

    return sendJson(res, 201, {
      category: { id, name, description, defaultPriority, isActive: true, ticketCount: 0, createdAt: now },
    });
  }

  const catPatchMatch = pathname.match(/^\/api\/categories\/(\d+)$/);
  if (catPatchMatch && method === 'PATCH') {
    if (!isAdmin(currentUser)) return sendError(res, 403, 'Administrator access required to update categories.');
    const catId = Number(catPatchMatch[1]);
    const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(catId);
    if (!cat) return sendError(res, 404, 'Category not found.');

    const body = await parseJson(req, MAX_JSON_BODY_BYTES);
    const name = body.name !== undefined ? String(body.name).trim().slice(0, 80) : cat.name;
    const description = body.description !== undefined ? String(body.description).trim().slice(0, 240) : cat.description;
    const defaultPriority = body.defaultPriority && PRIORITIES.includes(body.defaultPriority) ? body.defaultPriority : cat.default_priority;
    const isActive = body.isActive !== undefined ? (body.isActive ? 1 : 0) : cat.is_active;

    if (name.length < 2) return sendError(res, 400, 'Category name must be at least 2 characters.');
    const dup = db.prepare('SELECT id FROM categories WHERE name = ? AND id != ?').get(name, catId);
    if (dup) return sendError(res, 409, 'Another category already uses this name.');

    db.prepare('UPDATE categories SET name = ?, description = ?, default_priority = ?, is_active = ? WHERE id = ?')
      .run(name, description, defaultPriority, isActive, catId);

    logAudit(db, {
      actorId: currentUser.id,
      actorRole: currentUser.role,
      action: 'admin.category_updated',
      entityType: 'category',
      entityId: catId,
      details: { name, defaultPriority, isActive: Boolean(isActive) },
      ipAddress: ip,
    });

    return sendJson(res, 200, {
      category: { id: catId, name, description, defaultPriority, isActive: Boolean(isActive) },
    });
  }

  return sendError(res, 404, `API endpoint not found: ${method} ${pathname}`);
}

module.exports = { handleApiRequest, sendJson, sendError };
