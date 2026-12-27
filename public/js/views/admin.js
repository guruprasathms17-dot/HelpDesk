import { api } from '../api.js';
import { escapeHtml, roleBadge, priorityBadge, showToast } from '../utils.js';

export async function renderAdmin(container, ctx) {
  const { meta, refreshMeta } = ctx;
  let activeTab = 'users';

  async function renderTab() {
    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Administrator Console</h1>
          <p class="page-subtitle">Manage user accounts, support categories, SLA targets, and role transition rules</p>
        </div>
      </div>

      <ul class="nav filter-tabs gap-1 mb-3" role="tablist">
        <li class="nav-item"><button type="button" class="nav-link ${activeTab === 'users' ? 'active' : ''}" data-admin-tab="users"><i class="bi bi-people me-1" aria-hidden="true"></i>Users &amp; Roles</button></li>
        <li class="nav-item"><button type="button" class="nav-link ${activeTab === 'categories' ? 'active' : ''}" data-admin-tab="categories"><i class="bi bi-tags me-1" aria-hidden="true"></i>Categories</button></li>
        <li class="nav-item"><button type="button" class="nav-link ${activeTab === 'matrix' ? 'active' : ''}" data-admin-tab="matrix"><i class="bi bi-shield-lock me-1" aria-hidden="true"></i>Workflow Rules Matrix</button></li>
      </ul>

      <div id="admin-tab-content">
        <div class="text-center py-5 text-muted"><div class="spinner-border spinner-border-sm text-primary me-2" role="status"></div>Loading...</div>
      </div>
    `;

    container.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.adminTab;
        renderTab();
      });
    });

    const content = container.querySelector('#admin-tab-content');

    if (activeTab === 'users') {
      const { users } = await api.get('/api/users');
      content.innerHTML = `
        <section class="hd-card" aria-labelledby="users-heading">
          <div class="hd-card-header">
            <h2 id="users-heading" class="h6 fw-bold mb-0">Registered Accounts (${users.length})</h2>
            <button type="button" class="btn btn-primary btn-sm" id="btn-add-user"><i class="bi bi-person-plus me-1" aria-hidden="true"></i>Add User</button>
          </div>
          <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="users-heading">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name &amp; Email</th>
                  <th scope="col">Role</th>
                  <th scope="col">Department</th>
                  <th scope="col">Status</th>
                  <th scope="col">Workload</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${users.map((u) => `
                  <tr>
                    <th scope="row">
                      <div class="fw-semibold">${escapeHtml(u.fullName)}</div>
                      <div class="small text-muted fw-normal">${escapeHtml(u.email)}</div>
                    </th>
                    <td data-label="Role">${roleBadge(u.role, u.roleLabel)}</td>
                    <td data-label="Department">${escapeHtml(u.department)}</td>
                    <td data-label="Status">
                      ${u.isActive
                        ? '<span class="hd-badge bg-success-subtle text-success">Active</span>'
                        : '<span class="hd-badge bg-secondary-subtle text-secondary">Deactivated</span>'}
                    </td>
                    <td data-label="Workload"><span class="small text-muted">${u.activeAssigned} assigned · ${u.submittedCount} submitted</span></td>
                    <td data-label="Actions">
                      <button type="button" class="btn btn-sm btn-outline-primary" data-edit-user="${u.id}">Edit</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;

      const openUserModal = (existing = null) => {
        const modalEl = document.getElementById('appModal');
        document.getElementById('appModalTitle').textContent = existing ? `Edit User: ${existing.fullName}` : 'Create New User';
        document.getElementById('appModalBody').innerHTML = `
          <form id="modal-user-form">
            <div class="row g-3">
              <div class="col-md-6">
                <label for="mu-name" class="form-label small fw-semibold">Full Name</label>
                <input id="mu-name" class="form-control" required minlength="2" value="${escapeHtml(existing?.fullName || '')}">
              </div>
              <div class="col-md-6">
                <label for="mu-email" class="form-label small fw-semibold">Email Address</label>
                <input id="mu-email" type="email" class="form-control" required ${existing ? 'disabled' : ''} value="${escapeHtml(existing?.email || '')}">
              </div>
              <div class="col-md-6">
                <label for="mu-role" class="form-label small fw-semibold">Role</label>
                <select id="mu-role" class="form-select">
                  ${meta.roles.map((r) => `<option value="${escapeHtml(r.value)}" ${(existing?.role || 'agent') === r.value ? 'selected' : ''}>${escapeHtml(r.label)}</option>`).join('')}
                </select>
              </div>
              <div class="col-md-6">
                <label for="mu-dept" class="form-label small fw-semibold">Department</label>
                <input id="mu-dept" class="form-control" value="${escapeHtml(existing?.department || 'Support Operations')}">
              </div>
              <div class="col-md-6">
                <label for="mu-pass" class="form-label small fw-semibold">${existing ? 'Reset Password (leave blank to keep)' : 'Initial Password'}</label>
                <input id="mu-pass" type="password" class="form-control" ${existing ? '' : 'required'} placeholder="Min 8 chars, Aa1...">
              </div>
              ${existing ? `
                <div class="col-md-6 d-flex align-items-end pb-2">
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" id="mu-active" ${existing.isActive ? 'checked' : ''}>
                    <label class="form-check-label small fw-semibold" for="mu-active">Account Active</label>
                  </div>
                </div>
              ` : ''}
            </div>
            <div id="mu-err" class="alert alert-danger py-2 mt-3 mb-0 small d-none" role="alert"></div>
            <div class="d-flex justify-content-end gap-2 mt-4">
              <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Create User'}</button>
            </div>
          </form>
        `;
        const bsModal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
        bsModal.show();

        document.getElementById('modal-user-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errEl = document.getElementById('mu-err');
          errEl.classList.add('d-none');
          const payload = {
            fullName: document.getElementById('mu-name').value.trim(),
            role: document.getElementById('mu-role').value,
            department: document.getElementById('mu-dept').value.trim(),
          };
          const pass = document.getElementById('mu-pass').value;
          if (pass) payload.password = pass;

          try {
            if (existing) {
              payload.isActive = document.getElementById('mu-active').checked;
              await api.patch(`/api/users/${existing.id}`, payload);
              showToast('User updated successfully.', 'success');
            } else {
              payload.email = document.getElementById('mu-email').value.trim();
              await api.post('/api/users', payload);
              showToast('User created successfully.', 'success');
            }
            bsModal.hide();
            await refreshMeta();
            renderTab();
          } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('d-none');
          }
        });
      };

      content.querySelector('#btn-add-user').addEventListener('click', () => openUserModal(null));
      content.querySelectorAll('[data-edit-user]').forEach((btn) => {
        const target = users.find((u) => u.id === Number(btn.dataset.editUser));
        btn.addEventListener('click', () => openUserModal(target));
      });
    } else if (activeTab === 'categories') {
      const { categories } = await api.get('/api/categories');
      content.innerHTML = `
        <section class="hd-card" aria-labelledby="cats-heading">
          <div class="hd-card-header">
            <h2 id="cats-heading" class="h6 fw-bold mb-0">Ticket Categories (${categories.length})</h2>
            <button type="button" class="btn btn-primary btn-sm" id="btn-add-cat"><i class="bi bi-plus-lg me-1" aria-hidden="true"></i>Add Category</button>
          </div>
          <div class="table-wrapper responsive-stack" tabindex="0" role="region" aria-labelledby="cats-heading">
            <table>
              <thead>
                <tr>
                  <th scope="col">Category</th>
                  <th scope="col">Description</th>
                  <th scope="col">Default Priority</th>
                  <th scope="col">Tickets</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${categories.map((c) => `
                  <tr>
                    <th scope="row">${escapeHtml(c.name)}</th>
                    <td data-label="Description"><span class="small text-muted">${escapeHtml(c.description)}</span></td>
                    <td data-label="Default Priority">${priorityBadge(c.defaultPriority)}</td>
                    <td data-label="Tickets">${c.ticketCount}</td>
                    <td data-label="Status">${c.isActive ? '<span class="hd-badge bg-success-subtle text-success">Active</span>' : '<span class="hd-badge bg-secondary-subtle text-secondary">Disabled</span>'}</td>
                    <td data-label="Actions"><button type="button" class="btn btn-sm btn-outline-primary" data-edit-cat="${c.id}">Edit</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;

      const openCatModal = (existing = null) => {
        const modalEl = document.getElementById('appModal');
        document.getElementById('appModalTitle').textContent = existing ? `Edit Category: ${existing.name}` : 'Add Ticket Category';
        document.getElementById('appModalBody').innerHTML = `
          <form id="modal-cat-form">
            <div class="mb-3">
              <label for="mc-name" class="form-label small fw-semibold">Category Name</label>
              <input id="mc-name" class="form-control" required minlength="2" value="${escapeHtml(existing?.name || '')}">
            </div>
            <div class="mb-3">
              <label for="mc-desc" class="form-label small fw-semibold">Description</label>
              <textarea id="mc-desc" class="form-control" rows="2">${escapeHtml(existing?.description || '')}</textarea>
            </div>
            <div class="row g-3">
              <div class="col-md-6">
                <label for="mc-prio" class="form-label small fw-semibold">Default Priority</label>
                <select id="mc-prio" class="form-select">
                  ${meta.priorities.map((p) => `<option value="${escapeHtml(p)}" ${(existing?.defaultPriority || 'Medium') === p ? 'selected' : ''}>${escapeHtml(p)}</option>`).join('')}
                </select>
              </div>
              ${existing ? `
                <div class="col-md-6 d-flex align-items-end pb-2">
                  <div class="form-check form-switch">
                    <input class="form-check-input" type="checkbox" id="mc-active" ${existing.isActive ? 'checked' : ''}>
                    <label class="form-check-label small fw-semibold" for="mc-active">Enabled for new tickets</label>
                  </div>
                </div>
              ` : ''}
            </div>
            <div id="mc-err" class="alert alert-danger py-2 mt-3 mb-0 small d-none" role="alert"></div>
            <div class="d-flex justify-content-end gap-2 mt-4">
              <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
              <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Create Category'}</button>
            </div>
          </form>
        `;
        const bsModal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
        bsModal.show();

        document.getElementById('modal-cat-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const errEl = document.getElementById('mc-err');
          errEl.classList.add('d-none');
          const payload = {
            name: document.getElementById('mc-name').value.trim(),
            description: document.getElementById('mc-desc').value.trim(),
            defaultPriority: document.getElementById('mc-prio').value,
          };
          try {
            if (existing) {
              payload.isActive = document.getElementById('mc-active').checked;
              await api.patch(`/api/categories/${existing.id}`, payload);
              showToast('Category updated.', 'success');
            } else {
              await api.post('/api/categories', payload);
              showToast('Category created.', 'success');
            }
            bsModal.hide();
            await refreshMeta();
            renderTab();
          } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove('d-none');
          }
        });
      };

      content.querySelector('#btn-add-cat').addEventListener('click', () => openCatModal(null));
      content.querySelectorAll('[data-edit-cat]').forEach((btn) => {
        const target = categories.find((c) => c.id === Number(btn.dataset.editCat));
        btn.addEventListener('click', () => openCatModal(target));
      });
    } else {
      content.innerHTML = `
        <section class="hd-card" aria-labelledby="matrix-heading">
          <div class="hd-card-header">
            <div>
              <h2 id="matrix-heading" class="h6 fw-bold mb-0">Enforced Status Transition &amp; Role Matrix</h2>
              <p class="small text-muted mb-0">Transitions not listed here are strictly blocked server-side and recorded in the audit log</p>
            </div>
          </div>
          <div class="table-wrapper" tabindex="0" role="region" aria-labelledby="matrix-heading">
            <table>
              <thead>
                <tr>
                  <th scope="col">From Status</th>
                  <th scope="col">Allowed Next Status</th>
                  <th scope="col">Permitted Roles</th>
                </tr>
              </thead>
              <tbody>
                ${Object.entries(meta.transitions).flatMap(([from, targets]) =>
                  Object.entries(targets).map(([to, roles]) => `
                    <tr>
                      <th scope="row">${escapeHtml(from)}</th>
                      <td><strong>→ ${escapeHtml(to)}</strong></td>
                      <td>${roles.map((r) => roleBadge(r, r.replace('_', ' '))).join(' ')}</td>
                    </tr>
                  `)
                ).join('')}
              </tbody>
            </table>
          </div>
        </section>
      `;
    }
  }

  await renderTab();
}
