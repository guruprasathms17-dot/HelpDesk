import { api } from '../api.js';
import { escapeHtml, formatBytes, showToast, announce } from '../utils.js';

export async function renderSubmitTicket(container, ctx) {
  const { meta, navigate } = ctx;
  const activeCategories = meta.categories.filter((c) => c.isActive);
  const { allowedExtensions, maxFileBytes, maxFilesPerRequest } = meta.uploadRules;
  const maxMb = Math.round(maxFileBytes / (1024 * 1024));

  let selectedFiles = [];

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Submit a Support Ticket</h1>
        <p class="page-subtitle">A unique reference number (e.g., HD-2026-XXXX) will be generated immediately for tracking</p>
      </div>
      <button type="button" class="btn btn-outline-secondary btn-sm" id="back-to-tickets">
        <i class="bi bi-arrow-left me-1" aria-hidden="true"></i>Back to Tickets
      </button>
    </div>

    <div id="submit-result-box"></div>

    <div class="row g-4" id="submit-form-grid">
      <div class="col-lg-8">
        <section class="hd-card" aria-labelledby="submit-form-heading">
          <div class="hd-card-header">
            <h2 id="submit-form-heading" class="h6 fw-bold mb-0"><i class="bi bi-ticket-perforated me-2 text-primary" aria-hidden="true"></i>Request Details</h2>
            <span class="small text-muted">Fields marked <span class="text-danger">*</span> are required</span>
          </div>
          <div class="hd-card-body">
            <form id="submit-ticket-form" novalidate>
              <div class="row g-3">
                <div class="col-md-7">
                  <label for="t-category" class="form-label fw-semibold">Category <span class="text-danger" aria-hidden="true">*</span></label>
                  <span id="cat-desc-hint" class="form-hint">Choose the department or issue type that best matches your request.</span>
                  <select id="t-category" name="categoryId" class="form-select" required aria-describedby="cat-desc-hint">
                    <option value="">Select a category...</option>
                    ${activeCategories.map((c) => `
                      <option value="${c.id}" data-desc="${escapeHtml(c.description)}" data-default-priority="${escapeHtml(c.defaultPriority)}">${escapeHtml(c.name)}</option>
                    `).join('')}
                  </select>
                  <div class="field-error-msg">Please select a ticket category.</div>
                </div>

                <div class="col-md-5">
                  <label for="t-priority" class="form-label fw-semibold">Priority Level <span class="text-danger" aria-hidden="true">*</span></label>
                  <span id="prio-hint" class="form-hint">Urgency determines SLA target response window.</span>
                  <select id="t-priority" name="priority" class="form-select" required aria-describedby="prio-hint">
                    ${meta.priorities.map((p) => `
                      <option value="${escapeHtml(p)}" ${p === 'Medium' ? 'selected' : ''}>${escapeHtml(p)} (SLA: ${meta.slaHours[p]}h)</option>
                    `).join('')}
                  </select>
                </div>

                <div class="col-12">
                  <label for="t-subject" class="form-label fw-semibold">Subject <span class="text-danger" aria-hidden="true">*</span></label>
                  <span id="subj-hint" class="form-hint">Short summary of the issue (4–160 characters).</span>
                  <input
                    type="text"
                    id="t-subject"
                    name="subject"
                    class="form-control"
                    required
                    minlength="4"
                    maxlength="160"
                    placeholder="e.g., Projector HDMI signal missing in Seminar Hall 2"
                    aria-describedby="subj-hint"
                  >
                  <div class="field-error-msg">Please enter a subject between 4 and 160 characters.</div>
                </div>

                <div class="col-12">
                  <div class="d-flex justify-content-between align-items-baseline">
                    <label for="t-description" class="form-label fw-semibold mb-1">Description <span class="text-danger" aria-hidden="true">*</span></label>
                    <span class="small text-muted" id="desc-counter">0 / 5000</span>
                  </div>
                  <span id="desc-hint" class="form-hint">Include steps to reproduce, location/room number, error messages, or relevant IDs.</span>
                  <textarea
                    id="t-description"
                    name="description"
                    class="form-control"
                    rows="5"
                    required
                    minlength="10"
                    maxlength="5000"
                    placeholder="Describe the problem in detail so our support agent can resolve it faster..."
                    aria-describedby="desc-hint"
                  ></textarea>
                  <div class="field-error-msg">Please describe the issue (at least 10 characters).</div>
                </div>

                <div class="col-12">
                  <label for="t-files" class="form-label fw-semibold">Optional Attachments</label>
                  <span class="form-hint">Up to ${maxFilesPerRequest} files, max ${maxMb} MB each. Allowed: ${escapeHtml(allowedExtensions.join(', '))}</span>
                  <div class="dropzone" id="file-dropzone" tabindex="0" role="button" aria-label="Upload attachment files">
                    <i class="bi bi-cloud-arrow-up fs-2 text-primary" aria-hidden="true"></i>
                    <div class="fw-semibold mt-1">Click to choose files or drag and drop here</div>
                    <div class="small text-muted">Screenshots, PDFs, logs, or spreadsheets</div>
                    <input type="file" id="t-files" class="visually-hidden" multiple accept="${escapeHtml(allowedExtensions.join(','))}">
                  </div>
                  <ul class="list-group mt-2" id="selected-files-list"></ul>
                </div>

                <div class="col-12">
                  <div id="submit-error-alert" class="alert alert-danger d-none mb-0" role="alert"></div>
                </div>

                <div class="col-12 d-flex justify-content-end gap-2 pt-2">
                  <button type="button" class="btn btn-outline-secondary" id="cancel-submit-btn">Cancel</button>
                  <button type="submit" class="btn btn-primary px-4" id="submit-ticket-btn">
                    <i class="bi bi-send me-1" aria-hidden="true"></i>Submit Ticket
                  </button>
                </div>
              </div>
            </form>
          </div>
        </section>
      </div>

      <div class="col-lg-4">
        <aside class="hd-card mb-3">
          <div class="hd-card-header">
            <h2 class="h6 fw-bold mb-0"><i class="bi bi-clock-history me-2 text-primary" aria-hidden="true"></i>SLA Response Targets</h2>
          </div>
          <div class="hd-card-body">
            <ul class="list-unstyled mb-0 small d-flex flex-column gap-2">
              ${meta.priorities.map((p) => `
                <li class="d-flex justify-content-between align-items-center py-1 border-bottom">
                  <span class="fw-semibold">${escapeHtml(p)}</span>
                  <span class="text-muted">Target resolution: <strong>${meta.slaHours[p]} hrs</strong></span>
                </li>
              `).join('')}
            </ul>
          </div>
        </aside>

        <aside class="hd-card">
          <div class="hd-card-header">
            <h2 class="h6 fw-bold mb-0"><i class="bi bi-lightbulb me-2 text-warning" aria-hidden="true"></i>Tips for Faster Help</h2>
          </div>
          <div class="hd-card-body small text-muted">
            <ul class="mb-0 ps-3 d-flex flex-column gap-2">
              <li>Attach a screenshot or error log showing the exact failure message.</li>
              <li>Mention your room number, device asset ID, or transaction reference.</li>
              <li>Once submitted, you can reply directly in the conversation thread to add updates.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  `;

  const form = container.querySelector('#submit-ticket-form');
  const catSelect = container.querySelector('#t-category');
  const catHint = container.querySelector('#cat-desc-hint');
  const prioSelect = container.querySelector('#t-priority');
  const descInput = container.querySelector('#t-description');
  const descCounter = container.querySelector('#desc-counter');
  const fileInput = container.querySelector('#t-files');
  const dropzone = container.querySelector('#file-dropzone');
  const fileListEl = container.querySelector('#selected-files-list');
  const errorAlert = container.querySelector('#submit-error-alert');
  const submitBtn = container.querySelector('#submit-ticket-btn');

  container.querySelector('#back-to-tickets').addEventListener('click', () => navigate('#/tickets'));
  container.querySelector('#cancel-submit-btn').addEventListener('click', () => navigate('#/tickets'));

  catSelect.addEventListener('change', () => {
    const opt = catSelect.options[catSelect.selectedIndex];
    if (opt && opt.value) {
      catHint.textContent = opt.dataset.desc || 'Selected category.';
      if (opt.dataset.defaultPriority) {
        prioSelect.value = opt.dataset.defaultPriority;
      }
    } else {
      catHint.textContent = 'Choose the department or issue type that best matches your request.';
    }
  });

  descInput.addEventListener('input', () => {
    descCounter.textContent = `${descInput.value.length} / 5000`;
  });

  function renderFileList() {
    if (!selectedFiles.length) {
      fileListEl.innerHTML = '';
      return;
    }
    fileListEl.innerHTML = selectedFiles.map((f, idx) => `
      <li class="list-group-item d-flex align-items-center justify-content-between py-2">
        <div class="d-flex align-items-center gap-2 min-w-0">
          <i class="bi bi-paperclip text-primary" aria-hidden="true"></i>
          <span class="small fw-medium text-truncate">${escapeHtml(f.name)}</span>
          <span class="small text-muted">(${formatBytes(f.size)})</span>
        </div>
        <button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" data-remove-file="${idx}" aria-label="Remove ${escapeHtml(f.name)}">
          <i class="bi bi-x" aria-hidden="true"></i>
        </button>
      </li>
    `).join('');

    fileListEl.querySelectorAll('[data-remove-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedFiles.splice(Number(btn.dataset.removeFile), 1);
        renderFileList();
      });
    });
  }

  function addFiles(fileArray) {
    errorAlert.classList.add('d-none');
    for (const file of fileArray) {
      if (selectedFiles.length >= maxFilesPerRequest) {
        showToast(`Maximum ${maxFilesPerRequest} attachments allowed per ticket.`, 'warning');
        break;
      }
      const dotIdx = file.name.lastIndexOf('.');
      const ext = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
      if (!allowedExtensions.includes(ext)) {
        errorAlert.textContent = `File "${file.name}" (${ext || 'no extension'}) is not allowed. Permitted: ${allowedExtensions.join(', ')}.`;
        errorAlert.classList.remove('d-none');
        continue;
      }
      if (file.size > maxFileBytes) {
        errorAlert.textContent = `File "${file.name}" exceeds the ${maxMb} MB limit.`;
        errorAlert.classList.remove('d-none');
        continue;
      }
      if (file.size === 0) {
        errorAlert.textContent = `File "${file.name}" is empty.`;
        errorAlert.classList.remove('d-none');
        continue;
      }
      selectedFiles.push(file);
    }
    renderFileList();
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', () => {
    addFiles([...fileInput.files]);
    fileInput.value = '';
  });

  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    addFiles([...e.dataTransfer.files]);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorAlert.classList.add('d-none');
    form.classList.add('was-validated');

    if (!form.checkValidity()) {
      const firstInvalid = form.querySelector(':invalid');
      firstInvalid?.focus();
      announce('Please fix the highlighted form errors before submitting.');
      return;
    }

    const fd = new FormData();
    fd.append('categoryId', catSelect.value);
    fd.append('priority', prioSelect.value);
    fd.append('subject', form.querySelector('#t-subject').value.trim());
    fd.append('description', descInput.value.trim());
    selectedFiles.forEach((f) => fd.append('attachments', f));

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-1" role="status"></span>Submitting...`;

    try {
      const res = await api.post('/api/tickets', fd);
      const created = res.ticket;
      showToast(`Ticket ${created.referenceNumber} created successfully!`, 'success');

      container.querySelector('#submit-form-grid').classList.add('d-none');
      container.querySelector('#submit-result-box').innerHTML = `
        <div class="hd-card border-success-subtle">
          <div class="hd-card-body text-center py-5 px-4">
            <div class="d-inline-flex align-items-center justify-content-center rounded-circle bg-success-subtle text-success mb-3" style="width:4rem;height:4rem;">
              <i class="bi bi-check-lg fs-1" aria-hidden="true"></i>
            </div>
            <h2 class="h4 fw-bold mb-1">Ticket Submitted Successfully</h2>
            <p class="text-muted mb-3">Save this unique reference number to track updates and communication history:</p>
            <div class="d-inline-block px-4 py-2 bg-light border rounded-3 mb-4">
              <span class="ref-code fs-4">${escapeHtml(created.referenceNumber)}</span>
            </div>
            <p class="small text-muted mb-4">
              Priority: <strong>${escapeHtml(created.priority)}</strong> · Status: <strong>${escapeHtml(created.status)}</strong> · Attachments uploaded: <strong>${res.attachments.length}</strong>
            </p>
            <div class="d-flex justify-content-center gap-2 flex-wrap">
              <button type="button" class="btn btn-primary" id="view-created-btn">
                <i class="bi bi-eye me-1" aria-hidden="true"></i>View Ticket Details
              </button>
              <button type="button" class="btn btn-outline-secondary" id="submit-another-btn">Submit Another Ticket</button>
            </div>
          </div>
        </div>
      `;
      container.querySelector('#view-created-btn').addEventListener('click', () => {
        navigate(`#/tickets/${encodeURIComponent(created.referenceNumber)}`);
      });
      container.querySelector('#submit-another-btn').addEventListener('click', () => {
        renderSubmitTicket(container, ctx);
      });
    } catch (err) {
      errorAlert.textContent = err.message || 'Unable to submit ticket.';
      errorAlert.classList.remove('d-none');
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="bi bi-send me-1" aria-hidden="true"></i>Submit Ticket`;
    }
  });
}
