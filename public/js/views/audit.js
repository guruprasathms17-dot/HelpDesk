import { api } from '../api.js';
import { escapeHtml, formatDateTime, actionLabel, roleBadge } from '../utils.js';

export async function renderAuditLogs(container, ctx) {
  const { navigate } = ctx;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">System Audit Trail</h1>
        <p class="page-subtitle">Immutable timestamped record of ticket actions, transitions, security denials, and admin updates</p>
      </div>
    </div>

    <section class="hd-card mb-3">
      <div class="hd-card-body py-3">
        <search>
          <form id="audit-filter-form" class="row g-2 align-items-end">
            <div class="col-md-5">
              <label for="a-q" class="form-label small fw-semibold mb-1">Search</label>
              <input type="search" id="a-q" class="form-control form-control-sm" placeholder="Ticket #, user name, or action..." autocorrect="off" spellcheck="false">
            </div>
            <div class="col-md-4">
              <label for="a-action" class="form-label small fw-semibold mb-1">Event Group</label>
              <select id="a-action" class="form-select form-select-sm">
                <option value="">All Events</option>
                <option value="ticket.">Ticket Actions</option>
                <option value="attachment.">Attachments</option>
                <option value="security.">Security Events</option>
                <option value="auth.">Authentication</option>
                <option value="admin.">Admin Changes</option>
              </select>
            </div>
            <div class="col-md-3">
              <button type="submit" class="btn btn-sm btn-primary w-100"><i class="bi bi-funnel me-1" aria-hidden="true"></i>Filter Logs</button>
            </div>
          </form>
        </search>
      </div>
    </section>

    <section class="hd-card" aria-labelledby="audit-caption">
      <div class="hd-card-header py-2">
        <h2 id="audit-caption" class="h6 fw-semibold mb-0">Audit Events</h2>
      </div>
      <div id="audit-table-box"></div>
    </section>
  `;

  const box = container.querySelector('#audit-table-box');
  const caption = container.querySelector('#audit-caption');

  async function load() {
    const params = new URLSearchParams();
    const q = container.querySelector('#a-q').value.trim();
    const action = container.querySelector('#a-action').value;
    if (q) params.set('q', q);
    if (action) params.set('action', action);

    box.innerHTML = `<div class="text-center py-5 text-muted"><div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>Loading audit trail...</div>`;
    const { logs } = await api.get(`/api/audit-logs?${params.toString()}`);
    caption.textContent = `${logs.length} Recent Audit Events`;

    box.innerHTML = `
      <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="audit-caption">
        <table>
          <thead>
            <tr>
              <th scope="col">Timestamp</th>
              <th scope="col">Action</th>
              <th scope="col">Actor</th>
              <th scope="col">Entity</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            ${logs.length ? logs.map((l) => {
              const isAlert = l.action.includes('blocked') || l.action.includes('denied') || l.action.includes('rejected') || l.action.includes('failed');
              const detailSummary = Object.entries(l.details || {})
                .filter(([, v]) => v !== null && v !== undefined && v !== '')
                .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                .join(' · ');
              return `
                <tr class="${isAlert ? 'is-overdue-row' : ''}">
                  <th scope="row"><span class="small text-nowrap fw-normal text-muted">${escapeHtml(formatDateTime(l.createdAt))}</span></th>
                  <td data-label="Action">
                    <span class="hd-badge ${isAlert ? 'overdue-pill' : 'bg-light text-dark border'}">${escapeHtml(actionLabel(l.action))}</span>
                  </td>
                  <td data-label="Actor">
                    <div class="small fw-semibold">${escapeHtml(l.actorName)}</div>
                    ${l.actorRole ? roleBadge(l.actorRole, l.actorRole.replace('_', ' ')) : ''}
                  </td>
                  <td data-label="Entity">
                    ${l.ticketRef
                      ? `<button type="button" class="btn btn-link btn-sm p-0 ref-code text-decoration-none" data-open-ticket="${escapeHtml(l.ticketRef)}">${escapeHtml(l.ticketRef)}</button>`
                      : `<span class="small text-muted">${escapeHtml(l.entityType)} ${escapeHtml(l.entityId || '')}</span>`}
                  </td>
                  <td data-label="Details"><span class="small text-muted text-break">${escapeHtml(detailSummary || '—')}</span></td>
                </tr>
              `;
            }).join('') : '<tr><td colspan="5" class="text-center py-4 text-muted">No matching audit entries.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    box.querySelectorAll('[data-open-ticket]').forEach((btn) => {
      btn.addEventListener('click', () => navigate(`#/tickets/${encodeURIComponent(btn.dataset.openTicket)}`));
    });
  }

  container.querySelector('#audit-filter-form').addEventListener('submit', (e) => {
    e.preventDefault();
    load();
  });

  await load();
}
