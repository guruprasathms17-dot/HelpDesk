import { api } from '../api.js';
import {
  escapeHtml,
  statusBadge,
  priorityBadge,
  slaBadge,
  roleBadge,
  formatDateTime,
  formatBytes,
  initials,
  showToast,
  actionLabel,
  isStaffRole,
} from '../utils.js';

export async function renderTicketDetail(container, ctx, ticketRef) {
  const { user, meta, navigate } = ctx;
  const staff = isStaffRole(user.role);

  container.innerHTML = `
    <div class="text-center py-5 text-muted">
      <div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
      Loading ticket ${escapeHtml(ticketRef)}...
    </div>
  `;

  let data;
  try {
    data = await api.get(`/api/tickets/${encodeURIComponent(ticketRef)}`);
  } catch (err) {
    container.innerHTML = `
      <div class="hd-card p-5 text-center">
        <i class="bi bi-shield-x fs-1 text-danger" aria-hidden="true"></i>
        <h1 class="h5 fw-bold mt-2">${escapeHtml(err.message)}</h1>
        <p class="text-muted small mb-3">Check the ticket reference number or verify that your account has permission to view it.</p>
        <button type="button" class="btn btn-primary btn-sm" id="btn-err-back">Back to Tickets</button>
      </div>
    `;
    container.querySelector('#btn-err-back')?.addEventListener('click', () => navigate('#/tickets'));
    return;
  }

  const {
    ticket,
    messages,
    attachments,
    assignments,
    statusHistory,
    auditLogs,
    allowedNextStatuses,
    permissions,
  } = data;

  const attachmentsByMsg = new Map();
  const rootAttachments = [];
  for (const att of attachments) {
    if (att.messageId) {
      if (!attachmentsByMsg.has(att.messageId)) attachmentsByMsg.set(att.messageId, []);
      attachmentsByMsg.get(att.messageId).push(att);
    } else {
      rootAttachments.push(att);
    }
  }

  const renderAttachmentChip = (a) => `
    <a href="/api/attachments/${a.id}/download" class="btn btn-sm btn-light border d-inline-flex align-items-center gap-2 text-start">
      <i class="bi bi-file-earmark-arrow-down text-primary" aria-hidden="true"></i>
      <span class="text-truncate" style="max-width:200px;">${escapeHtml(a.originalName)}</span>
      <span class="text-muted small">(${formatBytes(a.sizeBytes)})</span>
    </a>
  `;

  const messageHtml = messages.length ? messages.map((m) => {
    const cls = m.isInternal
      ? 'is-internal'
      : (m.messageType === 'resolution_note' ? 'is-resolution' : (m.messageType === 'status_note' ? 'is-status-note' : ''));
    const msgAtts = attachmentsByMsg.get(m.id) || [];
    const typeTag = m.isInternal
      ? '<span class="hd-badge bg-warning-subtle text-warning-emphasis border border-warning-subtle"><i class="bi bi-lock-fill" aria-hidden="true"></i>Internal Note (Staff Only)</span>'
      : (m.messageType === 'resolution_note'
          ? '<span class="hd-badge bg-success-subtle text-success border border-success-subtle"><i class="bi bi-check-circle-fill" aria-hidden="true"></i>Resolution Note</span>'
          : (m.messageType === 'status_note'
              ? '<span class="hd-badge bg-light text-secondary border"><i class="bi bi-arrow-left-right" aria-hidden="true"></i>Status Update</span>'
              : ''));
    return `
      <article class="thread-message ${cls}">
        <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap mb-2">
          <div class="d-flex align-items-center gap-2">
            <span class="user-avatar-sm" aria-hidden="true">${escapeHtml(initials(m.authorName))}</span>
            <div>
              <span class="fw-semibold small">${escapeHtml(m.authorName)}</span>
              <span class="ms-1">${roleBadge(m.authorRole, m.authorRoleLabel)}</span>
            </div>
          </div>
          <div class="d-flex align-items-center gap-2 flex-wrap">
            ${typeTag}
            <time class="small text-muted" datetime="${escapeHtml(m.createdAt)}">${escapeHtml(formatDateTime(m.createdAt))}</time>
          </div>
        </div>
        <div class="thread-body">${escapeHtml(m.body)}</div>
        ${msgAtts.length ? `
          <div class="mt-2 pt-2 border-top d-flex flex-wrap gap-2">
            ${msgAtts.map(renderAttachmentChip).join('')}
          </div>
        ` : ''}
      </article>
    `;
  }).join('') : `
    <div class="text-center py-4 text-muted small border rounded-3 bg-light">
      No replies yet. Use the form below to post a comment or update.
    </div>
  `;

  // Build Assignment control HTML based on RBAC
  let assignControlHtml = '';
  if (permissions.canReassignAny) {
    assignControlHtml = `
      <form id="assign-form" class="mb-3 pb-3 border-bottom">
        <label for="assign-select" class="form-label small fw-semibold mb-1">Assigned Owner</label>
        <select id="assign-select" class="form-select form-select-sm mb-2">
          <option value="">— Unassigned —</option>
          ${meta.agents.map((a) => `
            <option value="${a.id}" ${ticket.assignedTo === a.id ? 'selected' : ''}>${escapeHtml(a.fullName)} (${escapeHtml(a.roleLabel)})</option>
          `).join('')}
        </select>
        <input type="text" id="assign-note" class="form-control form-control-sm mb-2" placeholder="Assignment note (optional)" maxlength="500">
        <button type="submit" class="btn btn-sm btn-outline-primary w-100">Update Assignment</button>
      </form>
    `;
  } else if (permissions.canAssign && staff) {
    const ownedByMe = ticket.assignedTo === user.id;
    assignControlHtml = `
      <div class="mb-3 pb-3 border-bottom">
        <div class="small fw-semibold mb-1">Assigned Owner</div>
        <div class="small mb-2">${ticket.assignedToName ? escapeHtml(ticket.assignedToName) : '<span class="text-muted fst-italic">Unassigned</span>'}</div>
        ${!ownedByMe
          ? `<button type="button" class="btn btn-sm btn-primary w-100" id="btn-take-ownership"><i class="bi bi-hand-index me-1" aria-hidden="true"></i>Take Ownership</button>`
          : `<button type="button" class="btn btn-sm btn-outline-secondary w-100" id="btn-release-ticket">Release to Queue</button>`}
      </div>
    `;
  } else {
    assignControlHtml = `
      <div class="mb-3 pb-3 border-bottom">
        <div class="small fw-semibold mb-1">Assigned Owner</div>
        <div class="small">${ticket.assignedToName ? escapeHtml(ticket.assignedToName) : '<span class="text-muted fst-italic">Pending assignment</span>'}</div>
      </div>
    `;
  }

  // Priority Control
  const priorityControlHtml = permissions.canChangePriority ? `
    <form id="priority-form" class="mb-3 pb-3 border-bottom">
      <label for="prio-select" class="form-label small fw-semibold mb-1">Priority (SLA: ${meta.slaHours[ticket.priority]}h)</label>
      <div class="input-group input-group-sm">
        <select id="prio-select" class="form-select">
          ${meta.priorities.map((p) => `
            <option value="${escapeHtml(p)}" ${ticket.priority === p ? 'selected' : ''}>${escapeHtml(p)} (${meta.slaHours[p]}h)</option>
          `).join('')}
        </select>
        <button type="submit" class="btn btn-outline-primary">Save</button>
      </div>
    </form>
  ` : `
    <div class="mb-3 pb-3 border-bottom">
      <div class="small fw-semibold mb-1">Priority</div>
      <div>${priorityBadge(ticket.priority)}</div>
    </div>
  `;

  // Status Transition Control (strictly shows valid transitions for this role)
  const statusControlHtml = allowedNextStatuses.length > 0 ? `
    <form id="status-form">
      <label for="status-select" class="form-label small fw-semibold mb-1">Update Status</label>
      <select id="status-select" class="form-select form-select-sm mb-2" required>
        <option value="">Choose next status...</option>
        ${allowedNextStatuses.map((s) => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join('')}
      </select>
      <textarea id="status-reason" class="form-control form-control-sm mb-2" rows="2" placeholder="Reason or resolution note (required for Resolved)" maxlength="1000"></textarea>
      <div class="form-check mb-2">
        <input class="form-check-input" type="checkbox" id="status-add-msg" checked>
        <label class="form-check-label small" for="status-add-msg">Post note to conversation thread</label>
      </div>
      <div id="status-err" class="small text-danger mb-2 d-none" role="alert"></div>
      <button type="submit" class="btn btn-sm btn-primary w-100">Apply Status Change</button>
    </form>
  ` : `
    <div class="small text-muted">
      <i class="bi bi-info-circle me-1" aria-hidden="true"></i>
      No further status transitions are available for your role from <strong>${escapeHtml(ticket.status)}</strong>.
    </div>
  `;

  container.innerHTML = `
    <div class="mb-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
      <button type="button" class="btn btn-sm btn-outline-secondary" id="detail-back-btn">
        <i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Back to Tickets
      </button>
      <span class="small text-muted">Last updated ${escapeHtml(formatDateTime(ticket.updatedAt))}</span>
    </div>

    ${ticket.isOverdue ? `
      <div class="alert alert-danger d-flex align-items-center gap-2 py-2 mb-3" role="alert">
        <i class="bi bi-alarm-fill fs-5" aria-hidden="true"></i>
        <div class="small"><strong>SLA Overdue:</strong> Target resolution time (${escapeHtml(formatDateTime(ticket.dueAt))}) has passed.</div>
      </div>
    ` : ''}

    <div class="row g-4">
      <!-- Left Main Column: Description, Thread, Composer -->
      <div class="col-lg-8">
        <section class="hd-card mb-4">
          <div class="hd-card-body">
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span class="ref-code fs-6">${escapeHtml(ticket.referenceNumber)}</span>
              ${statusBadge(ticket.status)}
              ${priorityBadge(ticket.priority)}
              ${slaBadge(ticket)}
            </div>
            <h1 class="h4 fw-bold text-dark mb-2">${escapeHtml(ticket.subject)}</h1>
            <div class="small text-muted mb-3">
              Submitted by <strong>${escapeHtml(ticket.requesterName)}</strong>
              (${escapeHtml(ticket.requesterDepartment)} · ${escapeHtml(ticket.requesterEmail)})
              on ${escapeHtml(formatDateTime(ticket.createdAt))} ·
              Category: <strong>${escapeHtml(ticket.categoryName)}</strong>
            </div>
            <div class="p-3 bg-light rounded-3 border thread-body">${escapeHtml(ticket.description)}</div>
            ${rootAttachments.length ? `
              <div class="mt-3">
                <div class="small fw-semibold text-muted mb-2"><i class="bi bi-paperclip me-1" aria-hidden="true"></i>Ticket Attachments</div>
                <div class="d-flex flex-wrap gap-2">${rootAttachments.map(renderAttachmentChip).join('')}</div>
              </div>
            ` : ''}
          </div>
        </section>

        <!-- Conversation Thread -->
        <section class="hd-card mb-4" aria-labelledby="thread-heading">
          <div class="hd-card-header">
            <h2 id="thread-heading" class="h6 fw-bold mb-0"><i class="bi bi-chat-square-text me-2 text-primary" aria-hidden="true"></i>Conversation Thread (${messages.length})</h2>
          </div>
          <div class="hd-card-body d-flex flex-column gap-3">
            ${messageHtml}
          </div>
        </section>

        <!-- Reply Composer -->
        <section class="hd-card" aria-labelledby="reply-heading">
          <div class="hd-card-header">
            <h2 id="reply-heading" class="h6 fw-bold mb-0"><i class="bi bi-reply me-2 text-primary" aria-hidden="true"></i>Add Comment or Update</h2>
          </div>
          <div class="hd-card-body">
            <form id="reply-form">
              ${staff ? `
                <fieldset class="mb-3">
                  <legend class="form-label small fw-semibold mb-1">Visibility &amp; Note Type</legend>
                  <div class="d-flex flex-wrap gap-3">
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="replyMode" id="mode-public" value="public" checked>
                      <label class="form-check-label small" for="mode-public">Public Reply (visible to requester)</label>
                    </div>
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="replyMode" id="mode-internal" value="internal">
                      <label class="form-check-label small text-warning-emphasis fw-medium" for="mode-internal"><i class="bi bi-lock-fill me-1" aria-hidden="true"></i>Internal Note (staff only)</label>
                    </div>
                    <div class="form-check">
                      <input class="form-check-input" type="radio" name="replyMode" id="mode-resolution" value="resolution">
                      <label class="form-check-label small text-success fw-medium" for="mode-resolution"><i class="bi bi-check-circle me-1" aria-hidden="true"></i>Resolution Note</label>
                    </div>
                  </div>
                </fieldset>
              ` : ''}
              <label for="reply-body" class="form-label small fw-semibold mb-1">Message</label>
              <textarea id="reply-body" class="form-control mb-2" rows="4" required maxlength="5000" placeholder="Write a reply, troubleshooting update, or follow-up question..."></textarea>
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                  <label for="reply-files" class="btn btn-sm btn-outline-secondary mb-0">
                    <i class="bi bi-paperclip me-1" aria-hidden="true"></i>Attach Files
                  </label>
                  <input type="file" id="reply-files" class="visually-hidden" multiple accept="${escapeHtml(meta.uploadRules.allowedExtensions.join(','))}">
                  <span class="small text-muted ms-2" id="reply-files-label">No files selected</span>
                </div>
                <button type="submit" class="btn btn-primary btn-sm px-4" id="reply-submit-btn">
                  <i class="bi bi-send me-1" aria-hidden="true"></i>Post Reply
                </button>
              </div>
              <div id="reply-err" class="alert alert-danger py-2 mt-2 mb-0 small d-none" role="alert"></div>
            </form>
          </div>
        </section>
      </div>

      <!-- Right Sidebar Column: Actions, Attachments, Status History, Assignments, Audit -->
      <div class="col-lg-4 d-flex flex-column gap-3">
        <section class="hd-card" aria-labelledby="actions-heading">
          <div class="hd-card-header">
            <h2 id="actions-heading" class="h6 fw-bold mb-0"><i class="bi bi-sliders me-2 text-primary" aria-hidden="true"></i>Ticket Controls</h2>
          </div>
          <div class="hd-card-body">
            ${assignControlHtml}
            ${priorityControlHtml}
            ${statusControlHtml}
          </div>
        </section>

        <section class="hd-card" aria-labelledby="meta-heading">
          <div class="hd-card-header">
            <h2 id="meta-heading" class="h6 fw-bold mb-0">Key Dates &amp; SLA</h2>
          </div>
          <div class="hd-card-body small d-flex flex-column gap-2">
            <div class="d-flex justify-content-between"><span class="text-muted">Created</span><span class="fw-medium">${escapeHtml(formatDateTime(ticket.createdAt))}</span></div>
            <div class="d-flex justify-content-between"><span class="text-muted">First Response</span><span class="fw-medium">${ticket.firstResponseAt ? escapeHtml(formatDateTime(ticket.firstResponseAt)) : 'Pending'}</span></div>
            <div class="d-flex justify-content-between"><span class="text-muted">SLA Due</span><span class="fw-medium ${ticket.isOverdue ? 'text-danger' : ''}">${escapeHtml(formatDateTime(ticket.dueAt))}</span></div>
            ${ticket.resolvedAt ? `<div class="d-flex justify-content-between"><span class="text-muted">Resolved</span><span class="fw-medium text-success">${escapeHtml(formatDateTime(ticket.resolvedAt))}</span></div>` : ''}
            ${ticket.closedAt ? `<div class="d-flex justify-content-between"><span class="text-muted">Closed</span><span class="fw-medium">${escapeHtml(formatDateTime(ticket.closedAt))}</span></div>` : ''}
          </div>
        </section>

        <section class="hd-card" aria-labelledby="history-heading">
          <div class="hd-card-header">
            <h2 id="history-heading" class="h6 fw-bold mb-0"><i class="bi bi-diagram-3 me-2 text-primary" aria-hidden="true"></i>Status History</h2>
          </div>
          <div class="hd-card-body">
            <ol class="hd-timeline small">
              ${statusHistory.map((h) => `
                <li class="hd-timeline-item">
                  <span class="hd-timeline-dot" aria-hidden="true"></span>
                  <div class="fw-semibold">${h.fromStatus ? `${escapeHtml(h.fromStatus)} → ` : ''}${escapeHtml(h.toStatus)}</div>
                  <div class="text-muted">${escapeHtml(h.changedByName)} · ${escapeHtml(formatDateTime(h.createdAt))}</div>
                  ${h.reason ? `<div class="text-body-secondary fst-italic mt-1">${escapeHtml(h.reason)}</div>` : ''}
                </li>
              `).join('')}
            </ol>
          </div>
        </section>

        ${assignments.length ? `
          <section class="hd-card" aria-labelledby="asg-heading">
            <div class="hd-card-header">
              <h2 id="asg-heading" class="h6 fw-bold mb-0"><i class="bi bi-person-lines-fill me-2 text-primary" aria-hidden="true"></i>Assignment History</h2>
            </div>
            <div class="hd-card-body small d-flex flex-column gap-2">
              ${assignments.map((a) => `
                <div class="border-bottom pb-2">
                  <div class="fw-semibold">
                    ${escapeHtml(a.assignedFromName || 'Unassigned')} → ${escapeHtml(a.assignedToName || 'Unassigned')}
                  </div>
                  <div class="text-muted">By ${escapeHtml(a.assignedByName)} · ${escapeHtml(formatDateTime(a.createdAt))}</div>
                  ${a.note ? `<div class="fst-italic text-body-secondary">${escapeHtml(a.note)}</div>` : ''}
                </div>
              `).join('')}
            </div>
          </section>
        ` : ''}

        ${staff && auditLogs.length ? `
          <section class="hd-card" aria-labelledby="ticket-audit-heading">
            <div class="hd-card-header">
              <h2 id="ticket-audit-heading" class="h6 fw-bold mb-0"><i class="bi bi-journal-text me-2 text-primary" aria-hidden="true"></i>Audit Trail (${auditLogs.length})</h2>
            </div>
            <div class="hd-card-body small p-0" style="max-height:280px; overflow-y:auto;">
              <ul class="list-group list-group-flush">
                ${auditLogs.map((l) => `
                  <li class="list-group-item py-2">
                    <div class="d-flex justify-content-between gap-2">
                      <span class="fw-semibold">${escapeHtml(actionLabel(l.action))}</span>
                      <span class="text-muted text-nowrap">${escapeHtml(formatDateTime(l.createdAt))}</span>
                    </div>
                    <div class="text-muted">By ${escapeHtml(l.actorName)} (${escapeHtml(l.actorRole || 'system')})</div>
                  </li>
                `).join('')}
              </ul>
            </div>
          </section>
        ` : ''}
      </div>
    </div>
  `;

  // Wire handlers
  container.querySelector('#detail-back-btn').addEventListener('click', () => navigate('#/tickets'));

  // Assignment handlers
  container.querySelector('#assign-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const assignedTo = container.querySelector('#assign-select').value || null;
    const note = container.querySelector('#assign-note').value.trim();
    try {
      await api.patch(`/api/tickets/${ticket.id}/assign`, { assignedTo, note });
      showToast('Ticket assignment updated.', 'success');
      await renderTicketDetail(container, ctx, ticket.referenceNumber);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  container.querySelector('#btn-take-ownership')?.addEventListener('click', async () => {
    try {
      await api.patch(`/api/tickets/${ticket.id}/assign`, { assignedTo: user.id, note: 'Self-assigned from queue' });
      showToast('You are now the owner of this ticket.', 'success');
      await renderTicketDetail(container, ctx, ticket.referenceNumber);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  container.querySelector('#btn-release-ticket')?.addEventListener('click', async () => {
    try {
      await api.patch(`/api/tickets/${ticket.id}/assign`, { assignedTo: null, note: 'Released back to queue' });
      showToast('Ticket released back to the unassigned queue.', 'info');
      await renderTicketDetail(container, ctx, ticket.referenceNumber);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  // Priority handler
  container.querySelector('#priority-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const priority = container.querySelector('#prio-select').value;
    try {
      await api.patch(`/api/tickets/${ticket.id}/priority`, { priority });
      showToast(`Priority updated to ${priority} (SLA recalculated).`, 'success');
      await renderTicketDetail(container, ctx, ticket.referenceNumber);
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  // Status handler
  container.querySelector('#status-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = container.querySelector('#status-err');
    errEl.classList.add('d-none');
    const nextStatus = container.querySelector('#status-select').value;
    const reason = container.querySelector('#status-reason').value.trim();
    const addAsMessage = container.querySelector('#status-add-msg').checked;
    if (!nextStatus) {
      errEl.textContent = 'Please select a target status.';
      errEl.classList.remove('d-none');
      return;
    }
    try {
      await api.patch(`/api/tickets/${ticket.id}/status`, { status: nextStatus, reason, addAsMessage });
      showToast(`Status changed to ${nextStatus}.`, 'success');
      await renderTicketDetail(container, ctx, ticket.referenceNumber);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('d-none');
    }
  });

  // Reply composer handler
  const replyFilesInput = container.querySelector('#reply-files');
  const replyFilesLabel = container.querySelector('#reply-files-label');
  replyFilesInput.addEventListener('change', () => {
    const count = replyFilesInput.files.length;
    replyFilesLabel.textContent = count ? `${count} file(s) selected` : 'No files selected';
  });

  container.querySelector('#reply-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const replyErr = container.querySelector('#reply-err');
    replyErr.classList.add('d-none');
    const bodyText = container.querySelector('#reply-body').value.trim();
    if (!bodyText) {
      replyErr.textContent = 'Please enter a comment before posting.';
      replyErr.classList.remove('d-none');
      return;
    }

    const mode = container.querySelector('input[name="replyMode"]:checked')?.value || 'public';
    const isInternal = mode === 'internal';
    const messageType = mode === 'resolution' ? 'resolution_note' : 'comment';

    const fd = new FormData();
    fd.append('body', bodyText);
    fd.append('isInternal', String(isInternal));
    fd.append('messageType', messageType);
    for (const f of replyFilesInput.files) fd.append('attachments', f);

    const btn = container.querySelector('#reply-submit-btn');
    btn.disabled = true;
    try {
      await api.post(`/api/tickets/${ticket.id}/messages`, fd);
      showToast(isInternal ? 'Internal note saved.' : 'Reply posted.', 'success');
      await renderTicketDetail(container, ctx, ticket.referenceNumber);
    } catch (err) {
      replyErr.textContent = err.message;
      replyErr.classList.remove('d-none');
      btn.disabled = false;
    }
  });
}
