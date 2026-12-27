import { api } from '../api.js';
import {
  escapeHtml,
  statusBadge,
  priorityBadge,
  slaBadge,
  formatRelative,
  isStaffRole,
  roleBadge,
  initials,
} from '../utils.js';

export async function renderDashboard(container, ctx) {
  const { user, navigate } = ctx;
  const staff = isStaffRole(user.role);

  container.innerHTML = `
    <div class="d-flex align-items-center justify-content-center py-5 text-muted">
      <div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>
      Loading dashboard metrics...
    </div>
  `;

  const data = await api.get('/api/dashboard');
  const s = data.summary;
  const totalSafe = Math.max(1, s.totalTickets);

  const statusColors = {
    Open: '#2563eb',
    Assigned: '#4f46e5',
    'In Progress': '#d97706',
    'Waiting for Requester': '#9333ea',
    Resolved: '#16a34a',
    Closed: '#64748b',
  };

  const priorityColors = {
    Urgent: '#dc2626',
    High: '#ea580c',
    Medium: '#0284c7',
    Low: '#64748b',
  };

  const statusRows = Object.entries(data.statusCounts).map(([status, count]) => {
    const pct = Math.round((count / totalSafe) * 100);
    return `
      <div class="dist-row">
        <div class="d-flex justify-content-between align-items-center small">
          <span class="fw-medium">${escapeHtml(status)}</span>
          <span class="text-muted">${count} <span class="opacity-75">(${pct}%)</span></span>
        </div>
        <div class="dist-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(status)} tickets: ${count}">
          <div class="dist-fill" style="width:${pct}%; background:${statusColors[status] || '#0f4c81'}"></div>
        </div>
      </div>
    `;
  }).join('');

  const priorityRows = Object.entries(data.priorityCounts).map(([priority, count]) => {
    const pct = Math.round((count / totalSafe) * 100);
    return `
      <div class="dist-row">
        <div class="d-flex justify-content-between align-items-center small">
          <span class="fw-medium">${escapeHtml(priority)}</span>
          <span class="text-muted">${count}</span>
        </div>
        <div class="dist-track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(priority)} priority: ${count}">
          <div class="dist-fill" style="width:${pct}%; background:${priorityColors[priority] || '#0f4c81'}"></div>
        </div>
      </div>
    `;
  }).join('');

  const categoryRows = (data.categoryBreakdown || []).slice(0, 6).map((cat) => {
    const pct = Math.round((cat.count / totalSafe) * 100);
    return `
      <div class="dist-row">
        <div class="d-flex justify-content-between align-items-center small">
          <span class="fw-medium text-truncate pe-2">${escapeHtml(cat.name)}</span>
          <span class="text-muted">${cat.count}</span>
        </div>
        <div class="dist-track">
          <div class="dist-fill" style="width:${pct}%; background:#0d9488"></div>
        </div>
      </div>
    `;
  }).join('') || '<p class="text-muted small mb-0">No category data yet.</p>';

  const maxLoad = Math.max(1, ...(data.agentWorkload || []).map((a) => a.activePending));

  const workloadSection = staff ? `
    <section class="hd-card mb-4" aria-labelledby="workload-heading">
      <div class="hd-card-header">
        <div>
          <h2 id="workload-heading" class="h6 fw-bold mb-0"><i class="bi bi-people me-2 text-primary" aria-hidden="true"></i>Support-Agent Workload</h2>
          <p class="small text-muted mb-0">Active pending tickets, overdue items, and resolved count per support employee</p>
        </div>
        <button type="button" class="btn btn-sm btn-outline-primary" data-dash-nav="#/tickets?scope=unassigned">
          View Unassigned (${s.unassignedTickets})
        </button>
      </div>
      <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="workload-heading">
        <table>
          <thead>
            <tr>
              <th scope="col">Support Employee</th>
              <th scope="col">Role</th>
              <th scope="col">Active Queue</th>
              <th scope="col">In Progress</th>
              <th scope="col">Waiting</th>
              <th scope="col">Overdue</th>
              <th scope="col">Resolved</th>
              <th scope="col" style="min-width:140px;">Load</th>
            </tr>
          </thead>
          <tbody>
            ${(data.agentWorkload || []).map((a) => {
              const barPct = Math.round((a.activePending / maxLoad) * 100);
              const barColor = a.overdue > 0 ? '#dc2626' : (a.activePending >= 3 ? '#d97706' : '#0d9488');
              return `
                <tr class="ticket-row" data-dash-nav="#/tickets?assignedTo=${a.id}">
                  <th scope="row">
                    <div class="d-flex align-items-center gap-2">
                      <span class="user-avatar-sm" aria-hidden="true">${escapeHtml(initials(a.fullName))}</span>
                      <div class="min-w-0">
                        <div class="fw-semibold text-truncate">${escapeHtml(a.fullName)}</div>
                        <div class="small text-muted fw-normal text-truncate">${escapeHtml(a.department)}</div>
                      </div>
                    </div>
                  </th>
                  <td data-label="Role">${roleBadge(a.role, a.roleLabel)}</td>
                  <td data-label="Active Queue"><span class="fw-bold">${a.activePending}</span></td>
                  <td data-label="In Progress">${a.inProgress}</td>
                  <td data-label="Waiting">${a.waiting}</td>
                  <td data-label="Overdue">${a.overdue > 0 ? `<span class="hd-badge overdue-pill">${a.overdue} overdue</span>` : '<span class="text-muted">0</span>'}</td>
                  <td data-label="Resolved"><span class="text-success fw-semibold">${a.resolved}</span></td>
                  <td data-label="Load">
                    <div class="dist-track m-0" style="height:0.5rem;">
                      <div class="dist-fill" style="width:${barPct}%; background:${barColor};"></div>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>
  ` : '';

  const overdueSection = data.overdueTickets.length > 0 ? `
    <section class="hd-card mb-4 border-danger-subtle" aria-labelledby="overdue-heading">
      <div class="hd-card-header bg-danger-subtle bg-opacity-25">
        <div>
          <h2 id="overdue-heading" class="h6 fw-bold text-danger mb-0"><i class="bi bi-exclamation-octagon-fill me-2" aria-hidden="true"></i>Overdue Tickets Requiring Attention (${s.overdueTickets})</h2>
          <p class="small text-muted mb-0">Tickets that have crossed their priority SLA target due date</p>
        </div>
        <button type="button" class="btn btn-sm btn-outline-danger" data-dash-nav="#/tickets?overdue=true">View All Overdue</button>
      </div>
      <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="overdue-heading">
        <table>
          <thead>
            <tr>
              <th scope="col">Reference</th>
              <th scope="col">Subject</th>
              <th scope="col">Priority</th>
              <th scope="col">Status</th>
              <th scope="col">Owner</th>
              <th scope="col">SLA Status</th>
            </tr>
          </thead>
          <tbody>
            ${data.overdueTickets.map((t) => `
              <tr class="ticket-row is-overdue-row" data-dash-nav="#/tickets/${encodeURIComponent(t.referenceNumber)}">
                <th scope="row"><span class="ref-code">${escapeHtml(t.referenceNumber)}</span></th>
                <td data-label="Subject">
                  <div class="fw-medium">${escapeHtml(t.subject)}</div>
                  <div class="small text-muted">${escapeHtml(t.categoryName)} · ${escapeHtml(t.requesterName)}</div>
                </td>
                <td data-label="Priority">${priorityBadge(t.priority)}</td>
                <td data-label="Status">${statusBadge(t.status)}</td>
                <td data-label="Owner">${t.assignedToName ? escapeHtml(t.assignedToName) : '<span class="text-danger small fw-semibold">Unassigned</span>'}</td>
                <td data-label="SLA">${slaBadge(t)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  ` : '';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">${staff ? 'Operations Dashboard' : 'My Support Dashboard'}</h1>
        <p class="page-subtitle">Welcome back, <strong>${escapeHtml(user.fullName)}</strong> · Live overview powered by SQLite backend</p>
      </div>
      <div class="d-flex gap-2 flex-wrap">
        <a href="/api/tickets/export.csv" class="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1">
          <i class="bi bi-download" aria-hidden="true"></i>Export CSV
        </a>
        <button type="button" class="btn btn-primary btn-sm d-inline-flex align-items-center gap-1" data-dash-nav="#/submit">
          <i class="bi bi-plus-lg" aria-hidden="true"></i>Submit New Ticket
        </button>
      </div>
    </div>

    <!-- KPI Row -->
    <div class="row g-3 mb-4">
      <div class="col-6 col-xl-3">
        <div class="hd-card kpi-card clickable" tabindex="0" role="button" data-dash-nav="#/tickets?status=pending">
          <div>
            <div class="kpi-label">Pending Tickets</div>
            <div class="kpi-value">${s.pendingTickets}</div>
            <div class="kpi-meta">Out of ${s.totalTickets} total visible</div>
          </div>
          <span class="kpi-icon kpi-icon-amber" aria-hidden="true"><i class="bi bi-hourglass-split"></i></span>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="hd-card kpi-card clickable" tabindex="0" role="button" data-dash-nav="#/tickets?overdue=true">
          <div>
            <div class="kpi-label">Overdue Tickets</div>
            <div class="kpi-value ${s.overdueTickets > 0 ? 'text-danger' : ''}">${s.overdueTickets}</div>
            <div class="kpi-meta">${s.overdueTickets > 0 ? 'Past SLA deadline' : 'All within SLA'}</div>
          </div>
          <span class="kpi-icon kpi-icon-red" aria-hidden="true"><i class="bi bi-alarm"></i></span>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="hd-card kpi-card clickable" tabindex="0" role="button" data-dash-nav="${staff ? '#/tickets?scope=unassigned' : '#/tickets?status=Resolved'}">
          <div>
            <div class="kpi-label">${staff ? 'Unassigned Queue' : 'Resolved Tickets'}</div>
            <div class="kpi-value">${staff ? s.unassignedTickets : s.resolvedTotal}</div>
            <div class="kpi-meta">${staff ? `${s.myAssignedPending} assigned to you` : 'Completed & closed'}</div>
          </div>
          <span class="kpi-icon kpi-icon-blue" aria-hidden="true"><i class="bi ${staff ? 'bi-inbox' : 'bi-check2-circle'}"></i></span>
        </div>
      </div>
      <div class="col-6 col-xl-3">
        <div class="hd-card kpi-card">
          <div>
            <div class="kpi-label">SLA Compliance</div>
            <div class="kpi-value text-success">${s.slaCompliancePct}%</div>
            <div class="kpi-meta">Avg resolution: ${s.avgResolutionHours} hrs</div>
          </div>
          <span class="kpi-icon kpi-icon-teal" aria-hidden="true"><i class="bi bi-shield-check"></i></span>
        </div>
      </div>
    </div>

    ${overdueSection}

    <!-- Distribution Row -->
    <div class="row g-3 mb-4">
      <div class="col-md-6 col-xl-4">
        <section class="hd-card h-100" aria-labelledby="dist-status-h">
          <div class="hd-card-header">
            <h2 id="dist-status-h" class="h6 fw-bold mb-0">By Ticket Status</h2>
          </div>
          <div class="hd-card-body">${statusRows}</div>
        </section>
      </div>
      <div class="col-md-6 col-xl-4">
        <section class="hd-card h-100" aria-labelledby="dist-priority-h">
          <div class="hd-card-header">
            <h2 id="dist-priority-h" class="h6 fw-bold mb-0">By Priority Level</h2>
          </div>
          <div class="hd-card-body">${priorityRows}</div>
        </section>
      </div>
      <div class="col-xl-4">
        <section class="hd-card h-100" aria-labelledby="dist-cat-h">
          <div class="hd-card-header">
            <h2 id="dist-cat-h" class="h6 fw-bold mb-0">Top Categories</h2>
          </div>
          <div class="hd-card-body">${categoryRows}</div>
        </section>
      </div>
    </div>

    ${workloadSection}

    <!-- Recent Activity -->
    <section class="hd-card" aria-labelledby="recent-heading">
      <div class="hd-card-header">
        <h2 id="recent-heading" class="h6 fw-bold mb-0"><i class="bi bi-clock-history me-2 text-primary" aria-hidden="true"></i>Recently Updated Tickets</h2>
        <button type="button" class="btn btn-sm btn-outline-primary" data-dash-nav="#/tickets">Open Full Queue</button>
      </div>
      <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="recent-heading">
        <table>
          <thead>
            <tr>
              <th scope="col">Ticket #</th>
              <th scope="col">Subject</th>
              <th scope="col">Category</th>
              <th scope="col">Priority</th>
              <th scope="col">Status</th>
              <th scope="col">Updated</th>
            </tr>
          </thead>
          <tbody>
            ${data.recentTickets.length ? data.recentTickets.map((t) => `
              <tr class="ticket-row ${t.isOverdue ? 'is-overdue-row' : ''}" data-dash-nav="#/tickets/${encodeURIComponent(t.referenceNumber)}">
                <th scope="row"><span class="ref-code">${escapeHtml(t.referenceNumber)}</span></th>
                <td data-label="Subject">
                  <div class="fw-medium">${escapeHtml(t.subject)}</div>
                  <div class="small text-muted">${escapeHtml(t.assignedToName || 'Unassigned')}</div>
                </td>
                <td data-label="Category">${escapeHtml(t.categoryName)}</td>
                <td data-label="Priority">${priorityBadge(t.priority)}</td>
                <td data-label="Status">${statusBadge(t.status)}</td>
                <td data-label="Updated"><span class="small text-muted">${escapeHtml(formatRelative(t.updatedAt))}</span></td>
              </tr>
            `).join('') : `
              <tr><td colspan="6" class="text-center py-4 text-muted">No tickets yet. Submit your first support request!</td></tr>
            `}
          </tbody>
        </table>
      </div>
    </section>
  `;

  container.querySelectorAll('[data-dash-nav]').forEach((el) => {
    el.addEventListener('click', () => navigate(el.dataset.dashNav));
    if (el.getAttribute('role') === 'button') {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          navigate(el.dataset.dashNav);
        }
      });
    }
  });
}
