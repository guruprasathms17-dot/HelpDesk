/**
 * Safe DOM/string helpers, formatters, badges, and accessible notifications.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function initials(name) {
  const parts = String(name || 'U').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'U';
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelative(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  const diffMs = Date.now() - d.getTime();
  const absSec = Math.floor(Math.abs(diffMs) / 1000);
  const future = diffMs < 0;
  let label;
  if (absSec < 60) label = 'just now';
  else if (absSec < 3600) label = `${Math.floor(absSec / 60)}m`;
  else if (absSec < 86400) label = `${Math.floor(absSec / 3600)}h`;
  else label = `${Math.floor(absSec / 86400)}d`;

  if (label === 'just now') return label;
  return future ? `in ${label}` : `${label} ago`;
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function statusBadge(status) {
  const slug = String(status || '').toLowerCase().replace(/\s+/g, '-');
  const icons = {
    Open: 'bi-envelope-open',
    Assigned: 'bi-person-check',
    'In Progress': 'bi-arrow-repeat',
    'Waiting for Requester': 'bi-hourglass-split',
    Resolved: 'bi-check-circle',
    Closed: 'bi-archive',
  };
  const icon = icons[status] || 'bi-circle';
  return `<span class="hd-badge status-${escapeHtml(slug)}"><i class="bi ${icon}" aria-hidden="true"></i>${escapeHtml(status)}</span>`;
}

export function priorityBadge(priority) {
  const slug = String(priority || '').toLowerCase();
  const icons = {
    Low: 'bi-arrow-down',
    Medium: 'bi-dash',
    High: 'bi-arrow-up',
    Urgent: 'bi-exclamation-triangle-fill',
  };
  const icon = icons[priority] || 'bi-flag';
  return `<span class="hd-badge priority-${escapeHtml(slug)}"><i class="bi ${icon}" aria-hidden="true"></i>${escapeHtml(priority)}</span>`;
}

export function roleBadge(role, roleLabel) {
  const label = roleLabel || role;
  return `<span class="hd-badge role-${escapeHtml(role)}">${escapeHtml(label)}</span>`;
}

export function slaBadge(ticket) {
  if (ticket.status === 'Resolved' || ticket.status === 'Closed') {
    return `<span class="text-muted small"><i class="bi bi-check2-all text-success me-1" aria-hidden="true"></i>Completed</span>`;
  }
  const dueMs = new Date(ticket.dueAt).getTime();
  const diffHrs = (dueMs - Date.now()) / 3600000;
  if (diffHrs < 0) {
    return `<span class="hd-badge overdue-pill"><i class="bi bi-alarm-fill" aria-hidden="true"></i>Overdue ${escapeHtml(formatRelative(ticket.dueAt))}</span>`;
  }
  if (diffHrs <= 4) {
    return `<span class="hd-badge priority-high"><i class="bi bi-clock-history" aria-hidden="true"></i>Due ${escapeHtml(formatRelative(ticket.dueAt))}</span>`;
  }
  return `<span class="small text-muted"><i class="bi bi-clock me-1" aria-hidden="true"></i>Due ${escapeHtml(formatRelative(ticket.dueAt))}</span>`;
}

export function announce(message) {
  const el = document.getElementById('sr-announcer');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => { el.textContent = message; }, 40);
}

export function showToast(message, variant = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const iconMap = {
    success: 'bi-check-circle-fill text-success',
    danger: 'bi-exclamation-octagon-fill text-danger',
    warning: 'bi-exclamation-triangle-fill text-warning',
    info: 'bi-info-circle-fill text-primary',
  };

  const toastEl = document.createElement('div');
  toastEl.className = 'toast align-items-center bg-white border shadow-sm';
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  toastEl.innerHTML = `
    <div class="d-flex">
      <div class="toast-body d-flex align-items-center gap-2">
        <i class="bi ${iconMap[variant] || iconMap.info}" aria-hidden="true"></i>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
  `;
  container.appendChild(toastEl);
  announce(message);

  if (window.bootstrap?.Toast) {
    const inst = new window.bootstrap.Toast(toastEl, { delay: 4200 });
    toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
    inst.show();
  } else {
    setTimeout(() => toastEl.remove(), 4200);
  }
}

export function actionLabel(action) {
  const map = {
    'ticket.created': 'Ticket Created',
    'ticket.assigned': 'Ticket Assigned',
    'ticket.unassigned': 'Ticket Unassigned',
    'ticket.status_changed': 'Status Changed',
    'ticket.priority_changed': 'Priority Changed',
    'ticket.comment_added': 'Comment Posted',
    'ticket.internal_note_added': 'Internal Note',
    'ticket.invalid_transition_blocked': 'Invalid Transition Blocked',
    'attachment.uploaded': 'Attachment Uploaded',
    'attachment.rejected': 'Attachment Rejected',
    'security.access_denied': 'Access Denied',
    'tickets.exported_csv': 'CSV Exported',
    'auth.registered': 'User Registered',
    'auth.login_success': 'Sign In',
    'auth.login_failed': 'Failed Sign In',
    'auth.logout': 'Sign Out',
    'admin.user_created': 'User Created',
    'admin.user_updated': 'User Updated',
    'admin.category_created': 'Category Created',
    'admin.category_updated': 'Category Updated',
    'system.seeded': 'System Seeded',
  };
  return map[action] || action;
}

export function isStaffRole(role) {
  return role === 'agent' || role === 'team_lead' || role === 'admin';
}

export function isLeadOrAdminRole(role) {
  return role === 'team_lead' || role === 'admin';
}
