'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { UPLOAD_DIR } = require('./config');
const { nextReferenceNumber, withTransaction } = require('./db');
const { hashPassword } = require('./security');
const { computeDueDate, logAudit } = require('./ticketRules');

function hoursAgoIso(hours) {
  return new Date(Date.now() - hours * 3600 * 1000).toISOString();
}

function seedDatabase(db) {
  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get();
  if (existingUsers && existingUsers.count > 0) {
    return false;
  }

  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  withTransaction(db, () => {
    const now = new Date().toISOString();

    const insertUser = db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, department, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const adminId = Number(insertUser.run('Elena Vance', 'admin@helpdeskpro.local', hashPassword('Admin@123'), 'admin', 'IT Governance', now, now).lastInsertRowid);
    const leadId = Number(insertUser.run('Marcus Reid', 'lead@helpdeskpro.local', hashPassword('Lead@123'), 'team_lead', 'Support Operations', now, now).lastInsertRowid);
    const agent1Id = Number(insertUser.run('Priya Nair', 'priya@helpdeskpro.local', hashPassword('Agent@123'), 'agent', 'IT Support', now, now).lastInsertRowid);
    const agent2Id = Number(insertUser.run('Arjun Mehta', 'arjun@helpdeskpro.local', hashPassword('Agent@123'), 'agent', 'Accounts & Billing', now, now).lastInsertRowid);
    const agent3Id = Number(insertUser.run('Chloe Brooks', 'chloe@helpdeskpro.local', hashPassword('Agent@123'), 'agent', 'Facilities Desk', now, now).lastInsertRowid);
    const req1Id = Number(insertUser.run('Maya Lin', 'maya@helpdeskpro.local', hashPassword('User@123'), 'requester', 'Computer Science Dept', now, now).lastInsertRowid);
    const req2Id = Number(insertUser.run('Rohan Kapoor', 'rohan@helpdeskpro.local', hashPassword('User@123'), 'requester', 'Finance Office', now, now).lastInsertRowid);
    const req3Id = Number(insertUser.run('Hannah Brooks', 'hannah@helpdeskpro.local', hashPassword('User@123'), 'requester', 'Library Services', now, now).lastInsertRowid);

    const insertCategory = db.prepare(`
      INSERT INTO categories (name, description, default_priority, is_active, created_at)
      VALUES (?, ?, ?, 1, ?)
    `);

    const catIt = Number(insertCategory.run('IT & Hardware', 'Laptops, projectors, printers, Wi-Fi and workstation issues.', 'High', now).lastInsertRowid);
    const catAccess = Number(insertCategory.run('Account & Access', 'Login problems, password resets, MFA and role permissions.', 'High', now).lastInsertRowid);
    const catBilling = Number(insertCategory.run('Billing & Payments', 'Invoices, fee receipts, refunds and payment gateway errors.', 'Medium', now).lastInsertRowid);
    const catFacilities = Number(insertCategory.run('Facilities & Maintenance', 'Air conditioning, lighting, seating and lab safety repairs.', 'Medium', now).lastInsertRowid);
    const catAcademic = Number(insertCategory.run('Academic & HR Services', 'Course enrollment, transcripts, leave records and ID cards.', 'Low', now).lastInsertRowid);
    const catGeneral = Number(insertCategory.run('General Inquiry', 'General complaints, feedback and cross-department questions.', 'Low', now).lastInsertRowid);

    const insertTicket = db.prepare(`
      INSERT INTO tickets (
        reference_number, category_id, requester_id, assigned_to, subject, description,
        priority, status, due_at, first_response_at, resolved_at, closed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMessage = db.prepare(`
      INSERT INTO messages (ticket_id, author_id, body, message_type, is_internal, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertAssignment = db.prepare(`
      INSERT INTO assignments (ticket_id, assigned_from, assigned_to, assigned_by, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const insertStatus = db.prepare(`
      INSERT INTO status_history (ticket_id, from_status, to_status, changed_by, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const seedTicket = (spec) => {
      const createdIso = hoursAgoIso(spec.createdHoursAgo);
      const dueIso = spec.dueHoursAgo
        ? hoursAgoIso(spec.dueHoursAgo)
        : computeDueDate(spec.priority, createdIso);
      const ref = nextReferenceNumber(db, new Date(createdIso));
      const updatedIso = spec.updatedHoursAgo !== undefined ? hoursAgoIso(spec.updatedHoursAgo) : createdIso;
      const firstRespIso = spec.firstResponseHoursAgo !== undefined ? hoursAgoIso(spec.firstResponseHoursAgo) : null;
      const resolvedIso = spec.resolvedHoursAgo !== undefined ? hoursAgoIso(spec.resolvedHoursAgo) : null;
      const closedIso = spec.closedHoursAgo !== undefined ? hoursAgoIso(spec.closedHoursAgo) : null;

      const ticketId = Number(insertTicket.run(
        ref,
        spec.categoryId,
        spec.requesterId,
        spec.assignedTo ?? null,
        spec.subject,
        spec.description,
        spec.priority,
        spec.status,
        dueIso,
        firstRespIso,
        resolvedIso,
        closedIso,
        createdIso,
        updatedIso
      ).lastInsertRowid);

      insertStatus.run(ticketId, null, 'Open', spec.requesterId, 'Ticket submitted by requester', createdIso);
      logAudit(db, {
        actorId: spec.requesterId,
        actorRole: 'requester',
        action: 'ticket.created',
        entityType: 'ticket',
        entityId: ref,
        ticketId,
        details: { priority: spec.priority, subject: spec.subject },
        ipAddress: '127.0.0.1',
      });

      if (spec.assignments) {
        for (const a of spec.assignments) {
          const ts = hoursAgoIso(a.hoursAgo);
          insertAssignment.run(ticketId, a.from ?? null, a.to ?? null, a.by, a.note || '', ts);
        }
      }

      if (spec.transitions) {
        for (const t of spec.transitions) {
          const ts = hoursAgoIso(t.hoursAgo);
          insertStatus.run(ticketId, t.from, t.to, t.by, t.reason || '', ts);
        }
      }

      if (spec.messages) {
        for (const m of spec.messages) {
          const ts = hoursAgoIso(m.hoursAgo);
          insertMessage.run(ticketId, m.authorId, m.body, m.type || 'comment', m.internal ? 1 : 0, ts);
        }
      }

      return { ticketId, ref };
    };

    // 1. Overdue Urgent Ticket — In Progress
    const t1 = seedTicket({
      categoryId: catIt,
      requesterId: req1Id,
      assignedTo: agent1Id,
      subject: 'Campus Wi-Fi dropping every 10 minutes in Lab 3B',
      description: 'All 30 workstations in Lab 3B disconnect from the eduroam/internal SSID repeatedly during practical exams. Students cannot submit their lab assessments.',
      priority: 'Urgent',
      status: 'In Progress',
      createdHoursAgo: 18,
      dueHoursAgo: 10, // Overdue
      firstResponseHoursAgo: 16,
      updatedHoursAgo: 2,
      assignments: [
        { from: null, to: agent1Id, by: leadId, note: 'Escalated immediately to network specialist.', hoursAgo: 17 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Assigned for urgent investigation', hoursAgo: 17 },
        { from: 'Assigned', to: 'In Progress', by: agent1Id, reason: 'Checking AP-3B controller logs on site', hoursAgo: 16 },
      ],
      messages: [
        { authorId: agent1Id, body: 'Hi Maya, I am inspecting the access point in Lab 3B and checking controller lease logs. We have placed a temporary hotspot nearby.', hoursAgo: 16 },
        { authorId: agent1Id, body: 'Internal note: AP firmware crashed twice with DHCP pool exhaustion. Preparing switch uplink restart during lunch break.', internal: true, hoursAgo: 6 },
        { authorId: req1Id, body: 'Thanks Priya, the temporary hotspot is helping but two afternoon batches are scheduled today.', hoursAgo: 2 },
      ],
    });

    // Attach a sample diagnostic log file to ticket 1
    const sampleLog = '2026-12-26 14:02:11 AP-3B DHCP_LEASE_WARN pool 98% utilized\n2026-12-26 14:12:04 AP-3B LINK_RESET reason=watchdog_timeout\n';
    const storedName = `${crypto.randomUUID()}.txt`;
    fs.writeFileSync(path.join(UPLOAD_DIR, storedName), sampleLog, 'utf8');
    db.prepare(`
      INSERT INTO attachments (ticket_id, message_id, uploaded_by, original_name, stored_name, mime_type, size_bytes, created_at)
      VALUES (?, NULL, ?, ?, ?, ?, ?, ?)
    `).run(t1.ticketId, req1Id, 'ap-3b-diagnostic.txt', storedName, 'text/plain; charset=utf-8', Buffer.byteLength(sampleLog), hoursAgoIso(18));

    // 2. Open — Unassigned High Ticket
    seedTicket({
      categoryId: catAccess,
      requesterId: req2Id,
      assignedTo: null,
      subject: 'Locked out of Finance ERP portal after MFA reset',
      description: 'My authenticator app stopped generating valid codes after changing phones. The ERP portal locked my account after three attempts and payroll approval is due tomorrow.',
      priority: 'High',
      status: 'Open',
      createdHoursAgo: 12,
      dueHoursAgo: 4, // Overdue
      updatedHoursAgo: 12,
    });

    // 3. Assigned — Medium Ticket
    seedTicket({
      categoryId: catBilling,
      requesterId: req1Id,
      assignedTo: agent2Id,
      subject: 'Duplicate charge on semester laboratory fee receipt',
      description: 'Online payment timed out on the first try so I retried, and now both transactions (#TXN88412 and #TXN88419) show debited on my bank statement.',
      priority: 'Medium',
      status: 'Assigned',
      createdHoursAgo: 6,
      updatedHoursAgo: 4,
      assignments: [
        { from: null, to: agent2Id, by: leadId, note: 'Please reconcile with gateway settlement sheet.', hoursAgo: 4 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Routed to Billing desk', hoursAgo: 4 },
      ],
      messages: [
        { authorId: agent2Id, body: 'Internal note: Checking bank batch file from yesterday evening before confirming refund ETA.', internal: true, hoursAgo: 3 },
      ],
    });

    // 4. Waiting for Requester
    seedTicket({
      categoryId: catIt,
      requesterId: req3Id,
      assignedTo: agent1Id,
      subject: 'Barcode scanner not pairing with Circulation Desk PC',
      description: 'The handheld USB scanner beeps twice when scanning ISBN labels but no text appears in the library management software.',
      priority: 'Medium',
      status: 'Waiting for Requester',
      createdHoursAgo: 28,
      dueHoursAgo: 4, // Overdue
      firstResponseHoursAgo: 25,
      updatedHoursAgo: 15,
      assignments: [
        { from: null, to: agent1Id, by: agent1Id, note: 'Self-assigned from queue.', hoursAgo: 26 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: agent1Id, reason: 'Self-assigned', hoursAgo: 26 },
        { from: 'Assigned', to: 'In Progress', by: agent1Id, reason: 'Started remote troubleshooting', hoursAgo: 25 },
        { from: 'In Progress', to: 'Waiting for Requester', by: agent1Id, reason: 'Requested scanner serial number and USB port test', hoursAgo: 15 },
      ],
      messages: [
        { authorId: agent1Id, body: 'Could you please unplug the scanner, plug it into a rear USB port, and share the serial number printed under the handle?', hoursAgo: 15 },
      ],
    });

    // 5. In Progress — Facilities
    seedTicket({
      categoryId: catFacilities,
      requesterId: req3Id,
      assignedTo: agent3Id,
      subject: 'Air conditioning unit leaking near quiet reading zone',
      description: 'Water is dripping slowly onto the corner study table near window 4 on the second floor. We placed a bucket underneath for now.',
      priority: 'High',
      status: 'In Progress',
      createdHoursAgo: 5,
      firstResponseHoursAgo: 4,
      updatedHoursAgo: 1,
      assignments: [
        { from: null, to: agent3Id, by: leadId, note: 'Send maintenance technician with tray.', hoursAgo: 4.5 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Assigned to Facilities Desk', hoursAgo: 4.5 },
        { from: 'Assigned', to: 'In Progress', by: agent3Id, reason: 'Technician dispatched to floor 2', hoursAgo: 4 },
      ],
      messages: [
        { authorId: agent3Id, body: 'Our HVAC technician has cordoned off the table and is clearing the condensate drain line now.', hoursAgo: 1 },
      ],
    });

    // 6. Resolved — IT
    seedTicket({
      categoryId: catIt,
      requesterId: req2Id,
      assignedTo: agent1Id,
      subject: 'Shared network printer showing Offline on Finance workstations',
      description: 'None of the four laptops on the Finance corridor can print invoices to HP-LJ-402.',
      priority: 'High',
      status: 'Resolved',
      createdHoursAgo: 42,
      firstResponseHoursAgo: 40,
      resolvedHoursAgo: 35,
      updatedHoursAgo: 35,
      assignments: [
        { from: null, to: agent1Id, by: leadId, note: 'Check static IP binding.', hoursAgo: 41 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Assigned to IT Support', hoursAgo: 41 },
        { from: 'Assigned', to: 'In Progress', by: agent1Id, reason: 'Inspecting print spooler', hoursAgo: 40 },
        { from: 'In Progress', to: 'Resolved', by: agent1Id, reason: 'Assigned permanent DHCP reservation and flushed spooler', hoursAgo: 35 },
      ],
      messages: [
        { authorId: agent1Id, body: 'Resolution: The printer picked up a new DHCP address after the weekend power cycle. Assigned a permanent reservation (10.20.4.55) and verified test pages from all four laptops.', type: 'resolution_note', hoursAgo: 35 },
      ],
    });

    // 7. Resolved — Billing
    seedTicket({
      categoryId: catBilling,
      requesterId: req3Id,
      assignedTo: agent2Id,
      subject: 'GST invoice missing department billing address',
      description: 'Vendor invoice #INV-2026-091 needs our institutional GSTIN and updated campus address before reimbursement.',
      priority: 'Low',
      status: 'Resolved',
      createdHoursAgo: 60,
      firstResponseHoursAgo: 55,
      resolvedHoursAgo: 20,
      updatedHoursAgo: 20,
      assignments: [
        { from: null, to: agent2Id, by: leadId, note: 'Reissue PDF invoice.', hoursAgo: 58 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Assigned to Billing', hoursAgo: 58 },
        { from: 'Assigned', to: 'In Progress', by: agent2Id, reason: 'Updating vendor profile', hoursAgo: 55 },
        { from: 'In Progress', to: 'Resolved', by: agent2Id, reason: 'Corrected invoice emailed and archived', hoursAgo: 20 },
      ],
      messages: [
        { authorId: agent2Id, body: 'The corrected invoice with GSTIN and full billing address has been generated and sent to your institutional email.', type: 'resolution_note', hoursAgo: 20 },
      ],
    });

    // 8. Closed — Academic
    seedTicket({
      categoryId: catAcademic,
      requesterId: req1Id,
      assignedTo: agent2Id,
      subject: 'Replacement request for damaged staff ID badge',
      description: 'My smart card chip stopped opening the seminar hall reader after the corner cracked.',
      priority: 'Low',
      status: 'Closed',
      createdHoursAgo: 120,
      firstResponseHoursAgo: 112,
      resolvedHoursAgo: 72,
      closedHoursAgo: 48,
      updatedHoursAgo: 48,
      assignments: [
        { from: null, to: agent2Id, by: leadId, note: 'Print replacement badge.', hoursAgo: 118 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Assigned', hoursAgo: 118 },
        { from: 'Assigned', to: 'In Progress', by: agent2Id, reason: 'Encoding new card', hoursAgo: 112 },
        { from: 'In Progress', to: 'Resolved', by: agent2Id, reason: 'Card ready at Reception Desk', hoursAgo: 72 },
        { from: 'Resolved', to: 'Closed', by: req1Id, reason: 'Picked up and verified card works', hoursAgo: 48 },
      ],
      messages: [
        { authorId: agent2Id, body: 'Your replacement smart ID badge is printed and ready for pickup at Building A reception.', type: 'resolution_note', hoursAgo: 72 },
        { authorId: req1Id, body: 'Picked up today and confirmed door access works. Thank you!', hoursAgo: 48 },
      ],
    });

    // 9. Open — Unassigned General
    seedTicket({
      categoryId: catGeneral,
      requesterId: req1Id,
      assignedTo: null,
      subject: 'Request for late-evening shuttle stop near Innovation Block',
      description: 'Several students working on final-year capstone projects leave after 8:00 PM. Adding one stop at the Innovation Block gate would improve safety.',
      priority: 'Low',
      status: 'Open',
      createdHoursAgo: 10,
      updatedHoursAgo: 10,
    });

    // 10. Assigned — Facilities
    seedTicket({
      categoryId: catFacilities,
      requesterId: req2Id,
      assignedTo: agent3Id,
      subject: 'Conference Room B projector HDMI cable intermittently blanks out',
      description: 'During board presentations, the display turns black for 2–3 seconds whenever someone shifts the table cable.',
      priority: 'Medium',
      status: 'Assigned',
      createdHoursAgo: 3,
      updatedHoursAgo: 2,
      assignments: [
        { from: null, to: agent3Id, by: leadId, note: 'Replace HDMI cable with shielded 4K cable.', hoursAgo: 2 },
      ],
      transitions: [
        { from: 'Open', to: 'Assigned', by: leadId, reason: 'Assigned to Facilities', hoursAgo: 2 },
      ],
    });

    logAudit(db, {
      actorId: adminId,
      actorRole: 'admin',
      action: 'system.seeded',
      entityType: 'system',
      entityId: 'bootstrap',
      details: { users: 8, categories: 6, tickets: 10 },
      ipAddress: '127.0.0.1',
    });
  });

  return true;
}

module.exports = { seedDatabase };
