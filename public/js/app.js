import { api } from './api.js';
import {
  escapeHtml,
  initials,
  roleBadge,
  showToast,
  isStaffRole,
  isLeadOrAdminRole,
} from './utils.js';
import { renderDashboard } from './views/dashboard.js';
import { renderTicketsList } from './views/tickets.js';
import { renderSubmitTicket } from './views/submit.js';
import { renderTicketDetail } from './views/detail.js';
import { renderAdmin } from './views/admin.js';
import { renderAuditLogs } from './views/audit.js';

const DEMO_ACCOUNTS = [
  { role: 'System Admin', name: 'Elena Vance', email: 'admin@helpdeskpro.local', pass: 'Admin@123', desc: 'Full dashboard, users, categories & audit' },
  { role: 'Team Lead', name: 'Marcus Reid', email: 'lead@helpdeskpro.local', pass: 'Lead@123', desc: 'Assign any ticket, SLA & workload' },
  { role: 'Support Agent', name: 'Priya Nair', email: 'priya@helpdeskpro.local', pass: 'Agent@123', desc: 'Agent queue, internal notes & resolve' },
  { role: 'Requester', name: 'Maya Lin', email: 'maya@helpdeskpro.local', pass: 'User@123', desc: 'Submit tickets & follow history' },
];

const appState = {
  user: null,
  meta: null,
};

const authShell = document.getElementById('auth-shell');
const appShell = document.getElementById('app-shell');
const mainContent = document.getElementById('main-content');

function navigate(hash) {
  const target = hash.startsWith('#') ? hash : `#${hash}`;
  if (window.location.hash === target) {
    renderRoute();
  } else {
    window.location.hash = target;
  }
  // Hide mobile offcanvas if open
  const offcanvasEl = document.getElementById('mobileSidebar');
  if (offcanvasEl && window.bootstrap?.Offcanvas) {
    window.bootstrap.Offcanvas.getInstance(offcanvasEl)?.hide();
  }
}

async function refreshMeta() {
  appState.meta = await api.get('/api/meta');
}

function buildNavItems(user) {
  const staff = isStaffRole(user.role);
  const lead = isLeadOrAdminRole(user.role);
  const admin = user.role === 'admin';

  const items = [
    { section: 'Workspace' },
    { route: '#/dashboard', icon: 'bi-speedometer2', label: 'Dashboard' },
    { route: '#/submit', icon: 'bi-plus-circle', label: 'Submit Ticket' },
    { route: '#/tickets', icon: staff ? 'bi-inboxes' : 'bi-ticket-detailed', label: staff ? 'Ticket Queue' : 'My Tickets' },
  ];

  if (staff) {
    items.push(
      { route: '#/tickets?scope=queue', icon: 'bi-person-workspace', label: 'Assigned to Me' },
      { route: '#/tickets?scope=unassigned', icon: 'bi-inbox', label: 'Unassigned Queue' },
      { route: '#/tickets?overdue=true', icon: 'bi-alarm', label: 'Overdue Alerts' }
    );
  }

  if (lead || admin) {
    items.push({ section: 'Governance' });
    items.push({ route: '#/audit', icon: 'bi-journal-text', label: 'Audit Trail' });
  }
  if (admin) {
    items.push({ route: '#/admin', icon: 'bi-gear', label: 'Admin Console' });
  }

  return items;
}

function renderSidebar() {
  const user = appState.user;
  const items = buildNavItems(user);
  const currentHash = window.location.hash || '#/dashboard';

  const html = items.map((item) => {
    if (item.section) {
      return `<div class="nav-section-label">${escapeHtml(item.section)}</div>`;
    }
    const isActive = currentHash === item.route ||
      (item.route === '#/tickets' && currentHash.startsWith('#/tickets/') && !currentHash.includes('?'));
    return `
      <button type="button" class="sidebar-link ${isActive ? 'active' : ''}" data-nav="${escapeHtml(item.route)}">
        <i class="bi ${item.icon}" aria-hidden="true"></i>
        <span>${escapeHtml(item.label)}</span>
      </button>
    `;
  }).join('');

  document.getElementById('desktop-nav').innerHTML = html;
  document.getElementById('mobile-nav').innerHTML = html;

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  document.getElementById('sidebar-user-card').innerHTML = `
    <span class="user-avatar" aria-hidden="true">${escapeHtml(initials(user.fullName))}</span>
    <div class="min-w-0 flex-grow-1">
      <div class="small fw-semibold text-white text-truncate">${escapeHtml(user.fullName)}</div>
      <div class="small text-secondary text-truncate" style="font-size:0.72rem;">${escapeHtml(user.roleLabel)}</div>
    </div>
  `;

  document.getElementById('topbar-avatar').textContent = initials(user.fullName);
  document.getElementById('topbar-username').textContent = user.fullName;
  document.getElementById('dropdown-fullname').textContent = user.fullName;
  document.getElementById('dropdown-email').textContent = user.email;
  document.getElementById('dropdown-role-badge').innerHTML = roleBadge(user.role, user.roleLabel);
}

function renderAuthScreen(mode = 'login') {
  appShell.classList.add('d-none');
  authShell.classList.remove('d-none');

  authShell.innerHTML = `
    <div class="auth-container row g-0">
      <div class="col-lg-5 auth-hero d-flex flex-column justify-content-between">
        <div>
          <div class="d-flex align-items-center gap-2 mb-4">
            <span class="brand-mark" aria-hidden="true"><i class="bi bi-headset"></i></span>
            <div>
              <div class="fw-bold fs-4 lh-1">HelpDesk Pro</div>
              <div class="small opacity-75">Complaint &amp; Support Ticket System</div>
            </div>
          </div>
          <h1 class="h4 fw-bold mb-3">Every request tracked, owned, and resolved with full history.</h1>
          <p class="small opacity-75 mb-4">
            Structured ticketing backed by a relational SQLite database with unique reference numbers, SLA tracking, strict status transitions, role-based access control, and an immutable audit trail.
          </p>
        </div>

        <div>
          <div class="small text-uppercase fw-semibold opacity-75 mb-2" style="letter-spacing:0.06em;">Quick Demo Sign-In</div>
          <div class="d-flex flex-column gap-2">
            ${DEMO_ACCOUNTS.map((acc, idx) => `
              <button type="button" class="demo-account-btn" data-demo-idx="${idx}">
                <div class="d-flex justify-content-between align-items-center">
                  <span class="fw-semibold small">${escapeHtml(acc.role)} · ${escapeHtml(acc.name)}</span>
                  <i class="bi bi-arrow-right-short" aria-hidden="true"></i>
                </div>
                <div class="opacity-75" style="font-size:0.74rem;">${escapeHtml(acc.desc)}</div>
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="col-lg-7 p-4 p-md-5 d-flex flex-column justify-content-center">
        <div class="d-flex gap-2 mb-4 border-bottom pb-3" role="tablist">
          <button type="button" class="btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-outline-secondary'}" id="tab-login" role="tab" aria-selected="${mode === 'login'}">Sign In</button>
          <button type="button" class="btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-outline-secondary'}" id="tab-register" role="tab" aria-selected="${mode === 'register'}">Create Requester Account</button>
        </div>

        <div id="auth-error" class="alert alert-danger py-2 small d-none" role="alert"></div>

        ${mode === 'login' ? `
          <form id="login-form" aria-labelledby="login-heading">
            <h2 id="login-heading" class="h4 fw-bold mb-1">Welcome back</h2>
            <p class="text-muted small mb-4">Sign in with your account credentials or pick a demo role on the left.</p>

            <div class="mb-3">
              <label for="login-email" class="form-label small fw-semibold">Email Address</label>
              <input type="email" id="login-email" name="email" class="form-control" required autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="you@helpdeskpro.local">
            </div>

            <div class="mb-3">
              <label for="login-password" class="form-label small fw-semibold">Password</label>
              <div class="input-group">
                <input type="password" id="login-password" name="password" class="form-control" required autocomplete="current-password" placeholder="Enter your password">
                <button type="button" class="btn btn-outline-secondary" id="toggle-login-pw" aria-pressed="false" aria-label="Show password">
                  <i class="bi bi-eye" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <button type="submit" class="btn btn-primary w-100 py-2 fw-semibold" id="login-submit-btn">Sign In</button>
          </form>
        ` : `
          <form id="register-form" aria-labelledby="reg-heading">
            <h2 id="reg-heading" class="h4 fw-bold mb-1">Create your account</h2>
            <p class="text-muted small mb-4">Self-registered users receive the <strong>Requester</strong> role to submit and track tickets.</p>

            <div class="row g-3">
              <div class="col-12">
                <label for="reg-name" class="form-label small fw-semibold">Full Name</label>
                <input type="text" id="reg-name" name="fullName" class="form-control" required minlength="2" maxlength="100" autocomplete="name" placeholder="e.g., Samira Patel">
              </div>
              <div class="col-md-7">
                <label for="reg-email" class="form-label small fw-semibold">Email Address</label>
                <input type="email" id="reg-email" name="email" class="form-control" required autocomplete="email" autocorrect="off" autocapitalize="none" spellcheck="false" placeholder="samira@example.com">
              </div>
              <div class="col-md-5">
                <label for="reg-dept" class="form-label small fw-semibold">Department / Unit</label>
                <input type="text" id="reg-dept" name="department" class="form-control" maxlength="80" placeholder="e.g., Biology Dept">
              </div>
              <div class="col-12">
                <label for="reg-password" class="form-label small fw-semibold">Password</label>
                <span class="form-hint">Minimum 8 characters with uppercase, lowercase, and at least one number.</span>
                <div class="input-group">
                  <input type="password" id="reg-password" name="password" class="form-control" required minlength="8" autocomplete="new-password" pattern="(?=.*\\d)(?=.*[a-z])(?=.*[A-Z]).{8,}">
                  <button type="button" class="btn btn-outline-secondary" id="toggle-reg-pw" aria-pressed="false" aria-label="Show password">
                    <i class="bi bi-eye" aria-hidden="true"></i>
                  </button>
                </div>
              </div>
              <div class="col-12">
                <button type="submit" class="btn btn-primary w-100 py-2 fw-semibold" id="reg-submit-btn">Create Account &amp; Sign In</button>
              </div>
            </div>
          </form>
        `}
      </div>
    </div>
  `;

  authShell.querySelector('#tab-login').addEventListener('click', () => renderAuthScreen('login'));
  authShell.querySelector('#tab-register').addEventListener('click', () => renderAuthScreen('register'));

  const bindPwToggle = (btnId, inputId) => {
    const btn = authShell.querySelector(btnId);
    const input = authShell.querySelector(inputId);
    if (!btn || !input) return;
    btn.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.setAttribute('aria-pressed', String(!showing));
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      btn.innerHTML = `<i class="bi ${showing ? 'bi-eye' : 'bi-eye-slash'}" aria-hidden="true"></i>`;
    });
  };
  bindPwToggle('#toggle-login-pw', '#login-password');
  bindPwToggle('#toggle-reg-pw', '#reg-password');

  const authError = authShell.querySelector('#auth-error');

  async function performLogin(email, password) {
    authError.classList.add('d-none');
    try {
      const res = await api.post('/api/auth/login', { email, password });
      appState.user = res.user;
      await refreshMeta();
      authShell.classList.add('d-none');
      appShell.classList.remove('d-none');
      window.location.hash = '#/dashboard';
      await renderRoute();
      showToast(`Signed in as ${appState.user.fullName} (${appState.user.roleLabel}).`, 'success');
    } catch (err) {
      authError.textContent = err.message;
      authError.classList.remove('d-none');
    }
  }

  authShell.querySelectorAll('[data-demo-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const acc = DEMO_ACCOUNTS[Number(btn.dataset.demoIdx)];
      performLogin(acc.email, acc.pass);
    });
  });

  authShell.querySelector('#login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = authShell.querySelector('#login-submit-btn');
    btn.disabled = true;
    await performLogin(
      authShell.querySelector('#login-email').value.trim(),
      authShell.querySelector('#login-password').value
    );
    btn.disabled = false;
  });

  authShell.querySelector('#register-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    authError.classList.add('d-none');
    const btn = authShell.querySelector('#reg-submit-btn');
    btn.disabled = true;
    try {
      const res = await api.post('/api/auth/register', {
        fullName: authShell.querySelector('#reg-name').value.trim(),
        email: authShell.querySelector('#reg-email').value.trim(),
        department: authShell.querySelector('#reg-dept').value.trim() || 'General',
        password: authShell.querySelector('#reg-password').value,
      });
      appState.user = res.user;
      await refreshMeta();
      authShell.classList.add('d-none');
      appShell.classList.remove('d-none');
      window.location.hash = '#/dashboard';
      await renderRoute();
      showToast('Account created! Welcome to HelpDesk Pro.', 'success');
    } catch (err) {
      authError.textContent = err.message;
      authError.classList.remove('d-none');
    } finally {
      btn.disabled = false;
    }
  });
}

async function renderRoute() {
  if (!appState.user) {
    renderAuthScreen('login');
    return;
  }

  renderSidebar();

  const rawHash = window.location.hash || '#/dashboard';
  const [pathPart, queryPart = ''] = rawHash.replace(/^#/, '').split('?');
  const queryParams = new URLSearchParams(queryPart);
  const ctx = {
    user: appState.user,
    meta: appState.meta,
    navigate,
    refreshMeta,
  };

  try {
    if (pathPart === '/' || pathPart === '/dashboard') {
      await renderDashboard(mainContent, ctx);
    } else if (pathPart === '/submit') {
      await renderSubmitTicket(mainContent, ctx);
    } else if (pathPart === '/tickets') {
      await renderTicketsList(mainContent, ctx, queryParams);
    } else if (pathPart.startsWith('/tickets/')) {
      const ticketRef = decodeURIComponent(pathPart.slice('/tickets/'.length));
      await renderTicketDetail(mainContent, ctx, ticketRef);
    } else if (pathPart === '/admin') {
      if (appState.user.role !== 'admin') {
        mainContent.innerHTML = `<div class="alert alert-danger">Administrator access required.</div>`;
        return;
      }
      await renderAdmin(mainContent, ctx);
    } else if (pathPart === '/audit') {
      if (!isLeadOrAdminRole(appState.user.role)) {
        mainContent.innerHTML = `<div class="alert alert-danger">Team Lead or Administrator access required to view audit logs.</div>`;
        return;
      }
      await renderAuditLogs(mainContent, ctx);
    } else {
      await renderDashboard(mainContent, ctx);
    }
    mainContent.scrollTop = 0;
  } catch (err) {
    if (err.status === 401) {
      appState.user = null;
      renderAuthScreen('login');
      showToast('Your session expired. Please sign in again.', 'warning');
      return;
    }
    mainContent.innerHTML = `
      <div class="alert alert-danger" role="alert">
        <strong>Error:</strong> ${escapeHtml(err.message || 'Unexpected error occurred.')}
      </div>
    `;
  }
}

// Global shell listeners
document.getElementById('global-search-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('global-search-input').value.trim();
  if (!q) {
    navigate('#/tickets');
    return;
  }
  if (/^HD-\d{4}-\d+$/i.test(q)) {
    navigate(`#/tickets/${encodeURIComponent(q.toUpperCase())}`);
  } else {
    navigate(`#/tickets?q=${encodeURIComponent(q)}`);
  }
});

document.getElementById('btn-sign-out')?.addEventListener('click', async () => {
  try {
    await api.post('/api/auth/logout');
  } catch {
    // ignore
  }
  appState.user = null;
  appState.meta = null;
  renderAuthScreen('login');
  showToast('You have been signed out.', 'info');
});

window.addEventListener('hashchange', renderRoute);

// Bootstrap session
(async function init() {
  try {
    const me = await api.get('/api/auth/me');
    appState.user = me.user;
    await refreshMeta();
    authShell.classList.add('d-none');
    appShell.classList.remove('d-none');
    if (!window.location.hash) {
      window.location.hash = '#/dashboard';
    }
    await renderRoute();
  } catch {
    renderAuthScreen('login');
  }
})();
