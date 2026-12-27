import { api } from '../api.js';
import {
  escapeHtml,
  statusBadge,
  priorityBadge,
  slaBadge,
  formatRelative,
  isStaffRole,
} from '../utils.js';

export async function renderTicketsList(container, ctx, queryParams) {
  const { user, meta, navigate } = ctx;
  const staff = isStaffRole(user.role);

  const state = {
    scope: queryParams.get('scope') || (staff ? 'all' : 'mine'),
    q: queryParams.get('q') || '',
    categoryId: queryParams.get('categoryId') || '',
    priority: queryParams.get('priority') || '',
    status: queryParams.get('status') || '',
    assignedTo: queryParams.get('assignedTo') || '',
    overdue: queryParams.get('overdue') === 'true',
    sort: queryParams.get('sort') || 'newest',
    page: Math.max(1, Number.parseInt(queryParams.get('page') || '1', 10) || 1),
  };

  function buildSearchParams() {
    const p = new URLSearchParams();
    if (state.scope) p.set('scope', state.scope);
    if (state.q) p.set('q', state.q);
    if (state.categoryId) p.set('categoryId', state.categoryId);
    if (state.priority) p.set('priority', state.priority);
    if (state.status) p.set('status', state.status);
    if (state.assignedTo) p.set('assignedTo', state.assignedTo);
    if (state.overdue) p.set('overdue', 'true');
    if (state.sort && state.sort !== 'newest') p.set('sort', state.sort);
    if (state.page > 1) p.set('page', String(state.page));
    return p;
  }

  const tabs = staff
    ? [
        { id: 'all', label: user.role === 'agent' ? 'All Visible' : 'All Tickets', icon: 'bi-grid' },
        { id: 'queue', label: 'Assigned to Me', icon: 'bi-person-workspace' },
        { id: 'unassigned', label: 'Unassigned', icon: 'bi-inbox' },
        { id: 'mine', label: 'Submitted by Me', icon: 'bi-send' },
      ]
    : [{ id: 'mine', label: 'My Ticket History', icon: 'bi-clock-history' }];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${staff ? 'Support Ticket Queue' : 'My Support Tickets'}</h1>
        <p class="page-subtitle">Search and filter by ticket reference number, category, priority, status, or assigned employee</p>
      </div>
      <div class="d-flex gap-2 flex-wrap">
        <a id="export-csv-link" href="/api/tickets/export.csv" class="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1">
          <i class="bi bi-file-earmark-spreadsheet" aria-hidden="true"></i>Export CSV
        </a>
        <button type="button" class="btn btn-primary btn-sm d-inline-flex align-items-center gap-1" id="queue-new-ticket">
          <i class="bi bi-plus-lg" aria-hidden="true"></i>New Ticket
        </button>
      </div>
    </div>

    ${staff ? `
      <ul class="nav filter-tabs gap-1 mb-3" role="tablist" aria-label="Queue views">
        ${tabs.map((tab) => `
          <li class="nav-item" role="presentation">
            <button type="button" class="nav-link ${state.scope === tab.id ? 'active' : ''}" data-scope="${tab.id}" role="tab" aria-selected="${state.scope === tab.id}">
              <i class="bi ${tab.icon} me-1" aria-hidden="true"></i>${escapeHtml(tab.label)}
            </button>
          </li>
        `).join('')}
      </ul>
    ` : ''}

    <!-- Semantic Search & Filters Card -->
    <section class="hd-card mb-3" aria-label="Search and filter tickets">
      <div class="hd-card-body py-3">
        <search>
          <form id="ticket-filter-form" class="row g-2 align-items-end">
            <div class="col-12 col-md-4 col-xl-3">
              <label for="f-q" class="form-label small fw-semibold mb-1">Ticket # or Keyword</label>
              <input
                type="search"
                id="f-q"
                name="q"
                class="form-control form-control-sm"
                value="${escapeHtml(state.q)}"
                placeholder="HD-2026-0001, Wi-Fi, Maya..."
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
              >
            </div>
            <div class="col-6 col-md-4 col-xl-2">
              <label for="f-cat" class="form-label small fw-semibold mb-1">Category</label>
              <select id="f-cat" name="categoryId" class="form-select form-select-sm">
                <option value="">All Categories</option>
                ${meta.categories.map((c) => `
                  <option value="${c.id}" ${String(c.id) === state.categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>
                `).join('')}
              </select>
            </div>
            <div class="col-6 col-md-4 col-xl-2">
              <label for="f-priority" class="form-label small fw-semibold mb-1">Priority</label>
              <select id="f-priority" name="priority" class="form-select form-select-sm">
                <option value="">All Priorities</option>
                ${meta.priorities.map((p) => `
                  <option value="${escapeHtml(p)}" ${p === state.priority ? 'selected' : ''}>${escapeHtml(p)}</option>
                `).join('')}
              </select>
            </div>
            <div class="col-6 col-md-4 col-xl-2">
              <label for="f-status" class="form-label small fw-semibold mb-1">Status</label>
              <select id="f-status" name="status" class="form-select form-select-sm">
                <option value="">All Statuses</option>
                <option value="pending" ${state.status === 'pending' ? 'selected' : ''}>All Pending (Active)</option>
                ${meta.statuses.map((s) => `
                  <option value="${escapeHtml(s)}" ${s === state.status ? 'selected' : ''}>${escapeHtml(s)}</option>
                `).join('')}
              </select>
            </div>
            ${staff ? `
              <div class="col-6 col-md-4 col-xl-2">
                <label for="f-assigned" class="form-label small fw-semibold mb-1">Assigned Employee</label>
                <select id="f-assigned" name="assignedTo" class="form-select form-select-sm">
                  <option value="">Anyone</option>
                  <option value="unassigned" ${state.assignedTo === 'unassigned' ? 'selected' : ''}>Unassigned</option>
                  ${meta.agents.map((a) => `
                    <option value="${a.id}" ${String(a.id) === state.assignedTo ? 'selected' : ''}>${escapeHtml(a.fullName)}</option>
                  `).join('')}
                </select>
              </div>
            ` : ''}
            <div class="col-6 col-md-4 col-xl-1">
              <label for="f-sort" class="form-label small fw-semibold mb-1">Sort</label>
              <select id="f-sort" name="sort" class="form-select form-select-sm">
                <option value="newest" ${state.sort === 'newest' ? 'selected' : ''}>Newest</option>
                <option value="updated" ${state.sort === 'updated' ? 'selected' : ''}>Updated</option>
                <option value="priority" ${state.sort === 'priority' ? 'selected' : ''}>Priority</option>
                <option value="due" ${state.sort === 'due' ? 'selected' : ''}>SLA Due</option>
                <option value="oldest" ${state.sort === 'oldest' ? 'selected' : ''}>Oldest</option>
              </select>
            </div>
            <div class="col-12 d-flex align-items-center justify-content-between flex-wrap gap-2 pt-1">
              <div class="form-check">
                <input class="form-check-input" type="checkbox" id="f-overdue" ${state.overdue ? 'checked' : ''}>
                <label class="form-check-label small fw-medium text-danger" for="f-overdue">
                  Show overdue tickets only
                </label>
              </div>
              <div class="d-flex gap-2">
                <button type="button" class="btn btn-sm btn-link text-decoration-none text-muted" id="btn-reset-filters">Reset</button>
                <button type="submit" class="btn btn-sm btn-primary px-3"><i class="bi bi-funnel me-1" aria-hidden="true"></i>Apply Filters</button>
              </div>
            </div>
          </form>
        </search>
      </div>
    </section>

    <!-- Results Table -->
    <section class="hd-card" aria-labelledby="tickets-table-caption">
      <div class="hd-card-header py-2">
        <h2 id="tickets-table-caption" class="h6 fw-semibold mb-0">Loading tickets...</h2>
        <span class="small text-muted" id="tickets-count-meta"></span>
      </div>
      <div id="tickets-table-container"></div>
      <div class="px-3 py-2 border-top d-flex align-items-center justify-content-between flex-wrap gap-2" id="tickets-pagination"></div>
    </section>
  `;

  const tableBox = container.querySelector('#tickets-table-container');
  const captionEl = container.querySelector('#tickets-table-caption');
  const countMeta = container.querySelector('#tickets-count-meta');
  const paginationEl = container.querySelector('#tickets-pagination');
  const csvLink = container.querySelector('#export-csv-link');

  async function loadTickets() {
    const params = buildSearchParams();
    csvLink.href = `/api/tickets/export.csv?${params.toString()}`;
    window.history.replaceState(null, '', `#/tickets${params.toString() ? `?${params.toString()}` : ''}`);

    tableBox.innerHTML = `<div class="text-center py-5 text-muted"><div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>Fetching tickets...</div>`;

    const res = await api.get(`/api/tickets?${params.toString()}`);
    const { tickets, pagination } = res;

    captionEl.textContent = `${pagination.total} ${pagination.total === 1 ? 'Ticket' : 'Tickets'} Found`;
    countMeta.textContent = `Page ${pagination.page} of ${pagination.totalPages}`;

    if (!tickets.length) {
      tableBox.innerHTML = `
        <div class="text-center py-5 px-3">
          <i class="bi bi-inbox fs-1 text-muted opacity-50" aria-hidden="true"></i>
          <h3 class="h6 fw-semibold mt-2 mb-1">No matching tickets</h3>
          <p class="small text-muted mb-3">Try adjusting your search query or filters, or submit a new support request.</p>
          <button type="button" class="btn btn-sm btn-primary" id="empty-new-ticket">Submit New Ticket</button>
        </div>
      `;
      tableBox.querySelector('#empty-new-ticket')?.addEventListener('click', () => navigate('#/submit'));
      paginationEl.innerHTML = '';
      return;
    }

    tableBox.innerHTML = `
      <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="tickets-table-caption">
        <table>
          <thead>
            <tr>
              <th scope="col">Reference</th>
              <th scope="col">Subject &amp; Requester</th>
              <th scope="col">Category</th>
              <th scope="col">Priority</th>
              <th scope="col">Status</th>
              <th scope="col">Assigned To</th>
              <th scope="col">SLA Due</th>
              <th scope="col">Activity</th>
            </tr>
          </thead>
          <tbody>
            ${tickets.map((t) => `
              <tr class="ticket-row ${t.isOverdue ? 'is-overdue-row' : ''}" data-ref="${escapeHtml(t.referenceNumber)}" tabindex="0">
                <th scope="row">
                  <span class="ref-code">${escapeHtml(t.referenceNumber)}</span>
                </th>
                <td data-label="Subject">
                  <div class="fw-semibold text-dark">${escapeHtml(t.subject)}</div>
                  <div class="small text-muted">${escapeHtml(t.requesterName)} · ${escapeHtml(formatRelative(t.createdAt))}</div>
                </td>
                <td data-label="Category"><span class="small">${escapeHtml(t.categoryName)}</span></td>
                <td data-label="Priority">${priorityBadge(t.priority)}</td>
                <td data-label="Status">${statusBadge(t.status)}</td>
                <td data-label="Owner">
                  ${t.assignedToName
                    ? `<span class="small fw-medium">${escapeHtml(t.assignedToName)}</span>`
                    : '<span class="small text-muted fst-italic">Unassigned</span>'}
                </td>
                <td data-label="SLA">${slaBadge(t)}</td>
                <td data-label="Activity">
                  <span class="small text-muted text-nowrap">
                    <i class="bi bi-chat-left-text me-1" aria-hidden="true"></i>${t.messageCount ?? 0}
                    ${(t.attachmentCount ?? 0) > 0 ? `<i class="bi bi-paperclip ms-2 me-1" aria-hidden="true"></i>${t.attachmentCount}` : ''}
                  </span>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    tableBox.querySelectorAll('tr.ticket-row').forEach((row) => {
      const open = () => navigate(`#/tickets/${encodeURIComponent(row.dataset.ref)}`);
      row.addEventListener('click', open);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });

    if (pagination.totalPages <= 1) {
      paginationEl.innerHTML = `<span class="small text-muted">Showing all ${pagination.total} tickets</span>`;
    } else {
      paginationEl.innerHTML = `
        <span class="small text-muted">Showing page ${pagination.page} of ${pagination.totalPages} (${pagination.total} total)</span>
        <div class="btn-group btn-group-sm" role="group" aria-label="Pagination">
          <button type="button" class="btn btn-outline-secondary" data-page="${pagination.page - 1}" ${pagination.page <= 1 ? 'disabled' : ''}>Previous</button>
          <button type="button" class="btn btn-outline-secondary" data-page="${pagination.page + 1}" ${pagination.page >= pagination.totalPages ? 'disabled' : ''}>Next</button>
        </div>
      `;
      paginationEl.querySelectorAll('[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.page = Number(btn.dataset.page);
          loadTickets();
        });
      });
    }
  }

  // Event bindings
  container.querySelector('#queue-new-ticket').addEventListener('click', () => navigate('#/submit'));

  container.querySelectorAll('[data-scope]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.scope = btn.dataset.scope;
      state.page = 1;
      container.querySelectorAll('[data-scope]').forEach((b) => {
        const active = b.dataset.scope === state.scope;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      loadTickets();
    });
  });

  const form = container.querySelector('#ticket-filter-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    state.q = form.querySelector('#f-q').value.trim();
    state.categoryId = form.querySelector('#f-cat').value;
    state.priority = form.querySelector('#f-priority').value;
    state.status = form.querySelector('#f-status').value;
    state.assignedTo = form.querySelector('#f-assigned')?.value || '';
    state.sort = form.querySelector('#f-sort').value;
    state.overdue = form.querySelector('#f-overdue').checked;
    state.page = 1;
    loadTickets();
  });

  container.querySelector('#btn-reset-filters').addEventListener('click', () => {
    state.q = '';
    state.categoryId = '';
    state.priority = '';
    state.status = '';
    state.assignedTo = '';
    state.sort = 'newest';
    state.overdue = false;
    state.page = 1;
    form.reset();
    loadTickets();
  });

  await loadTickets();
}
