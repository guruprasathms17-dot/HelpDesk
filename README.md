# HelpDesk Pro — Complaint & Support Ticket Management System

A full-stack complaint and support ticketing web application built with **HTML5, CSS3, JavaScript (ES Modules), Bootstrap 5.3** on the frontend and a **zero-dependency Node.js + SQLite (`node:sqlite`) REST API** on the backend.

> **Why Node.js + built-in SQLite?** No external database server (MySQL/MongoDB/Postgres) or `npm install` packages are required — it runs immediately with `node server.js` using Node.js v22.5+ (verified on v24.21.0) with real relational tables, foreign keys, WAL mode, prepared statements, ACID transactions, and persistent disk storage (`data/helpdesk.db`).

---

## Quick Start

```bash
# Start the server (automatically creates & seeds data/helpdesk.db on first run)
npm start
# or directly:
node server.js
```

Open **http://127.0.0.1:3000** in your browser.

### Other Commands

```bash
# Run automated backend API, RBAC, state-machine, upload & search tests
npm test

# Auto-restart server on file changes during development
npm run dev

# Wipe local SQLite database and re-seed fresh demo data on next start
npm run reset-db
```

---

## Demo Accounts (Ready to Test)

One-click sign-in buttons for each role are also built right into the Login screen:

| Role | Email | Password | Key Permissions |
|---|---|---|---|
| **System Administrator** | `admin@helpdeskpro.local` | `Admin@123` | Full dashboard, assign any ticket, users & categories CRUD, audit trail, transition matrix |
| **Team Lead** | `lead@helpdeskpro.local` | `Lead@123` | View all tickets, assign/reassign to any agent, SLA & agent workload, audit trail |
| **Support Agent** | `priya@helpdeskpro.local` | `Agent@123` | Agent queue, self-assign unassigned tickets, internal staff notes, resolve tickets |
| **Support Agent** | `arjun@helpdeskpro.local` | `Agent@123` | Accounts & Billing support queue |
| **Requester** | `maya@helpdeskpro.local` | `User@123` | Submit tickets with attachments, follow own ticket history, reply & confirm/reopen resolved tickets |
| **Requester** | `rohan@helpdeskpro.local` | `User@123` | Isolated requester account (cannot view Maya's tickets) |

Self-registration from the login page automatically assigns the **Requester** role.

---

## Architecture & Database Schema

```mermaid
erDiagram
  users ||--o{ tickets : submits
  users ||--o{ tickets : assigned_to
  categories ||--o{ tickets : classifies
  tickets ||--o{ messages : contains
  tickets ||--o{ attachments : stores
  tickets ||--o{ assignments : tracks
  tickets ||--o{ status_history : records
  tickets ||--o{ audit_logs : logs
  users ||--o{ sessions : authenticates
```

**SQLite Tables (`src/db.js`):**
- `users` — accounts, scrypt password hashes, role (`requester`, `agent`, `team_lead`, `admin`), department, active flag
- `sessions` — SHA-256 hashed server-side session tokens mapped to `HttpOnly; SameSite=Lax` cookies
- `categories` — support categories with descriptions & default priority
- `ticket_sequences` — atomic per-year counter generating unique reference numbers (`HD-2026-0001`)
- `tickets` — core ticket record, SLA `due_at`, `first_response_at`, `resolved_at`, `closed_at`
- `messages` — conversation thread (`comment`, `status_note`, `resolution_note`, `is_internal` flag)
- `attachments` — file metadata pointing to UUID-named files in `uploads/` (outside static root)
- `assignments` — full owner transfer history
- `status_history` — immutable timeline of every status change
- `audit_logs` — timestamped audit trail including blocked transitions, rejected uploads & access denials

---

## Status Transition State Machine

| From Status | Allowed Next Status | Permitted Roles |
|---|---|---|
| `Open` | `Assigned`, `In Progress` | Agent, Team Lead, Admin |
| `Open` | `Closed` | Team Lead, Admin |
| `Assigned` | `Open` | Team Lead, Admin |
| `Assigned` | `In Progress`, `Waiting for Requester`, `Resolved` | Agent, Team Lead, Admin |
| `In Progress` | `Assigned`, `Waiting for Requester`, `Resolved` | Agent, Team Lead, Admin |
| `Waiting for Requester` | `In Progress` | Requester (also auto-resumes on reply), Agent, Team Lead, Admin |
| `Waiting for Requester` | `Resolved` | Agent, Team Lead, Admin |
| `Resolved` | `In Progress` | Requester, Agent, Team Lead, Admin |
| `Resolved` | `Closed` | Requester, Team Lead, Admin |
| `Closed` | `In Progress` | Team Lead, Admin |

*All invalid jumps (e.g. `Open → Resolved` directly or `Closed → Waiting for Requester`) are rejected server-side with HTTP `400` and recorded in `audit_logs`.*

---

## REST API Reference

| Method & Endpoint | Description | Access |
|---|---|---|
| `GET /api/health` | Server & SQLite connectivity check | Public |
| `POST /api/auth/register` | Create requester account | Public |
| `POST /api/auth/login` | Sign in (sets HttpOnly session cookie) | Public |
| `POST /api/auth/logout` | End session | Authenticated |
| `GET /api/auth/me` | Current user profile | Authenticated |
| `GET /api/meta` | Categories, statuses, SLA hours, transitions, staff list | Authenticated |
| `GET /api/dashboard` | KPIs, overdue tickets, status/priority/category charts, agent workload | Authenticated (role-scoped) |
| `GET /api/tickets` | Search, filter (`q`, `categoryId`, `priority`, `status`, `assignedTo`, `overdue`, `scope`), sort & paginate | Authenticated (role-scoped) |
| `GET /api/tickets/export.csv` | Formula-injection-safe CSV export | Authenticated (role-scoped) |
| `POST /api/tickets` | Create ticket (JSON or multipart with attachments) | Authenticated |
| `GET /api/tickets/:id` | Ticket detail by ID or Reference # (`HD-2026-0001`) | Ticket owner / Staff |
| `PATCH /api/tickets/:id/assign` | Self-assign (Agent) or assign/reassign anyone (Lead/Admin) | Staff |
| `PATCH /api/tickets/:id/status` | State-machine validated status update & resolution note | Role-gated per transition |
| `PATCH /api/tickets/:id/priority` | Update priority & recalculate SLA target | Staff |
| `POST /api/tickets/:id/messages` | Post public reply, internal note, or resolution note (+ attachments) | Ticket owner / Staff |
| `POST /api/tickets/:id/attachments` | Upload validated attachment | Ticket owner / Staff |
| `GET /api/attachments/:id/download` | Authenticated download with `nosniff` & `attachment` header | Ticket owner / Staff |
| `GET /api/audit-logs` | Global filterable audit trail | Team Lead / Admin |
| `GET / POST / PATCH /api/users` | User & role administration | Admin |
| `GET / POST / PATCH /api/categories` | Category & default priority CRUD | Read: Auth · Write: Admin |

---

## Security Highlights

- **Password Security:** `crypto.scrypt` with random 16-byte salt + constant-time `timingSafeEqual`.
- **Sessions & CSRF:** SHA-256 hashed session tokens in SQLite, `HttpOnly; SameSite=Lax` cookies, same-origin validation.
- **Attachment Safety:** Strict extension allowlist (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.txt`, `.csv`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.zip`), 5 MB max per file, declared MIME validation, AND **magic-byte header verification** (blocks spoofed `.exe`/`.html`/`.js`). Stored with UUID filenames outside `public/` and downloaded via authenticated route.
- **XSS & Injection Defense:** Prepared SQL statements everywhere, strict HTML escaping on the frontend, CSV formula sanitization, and a strict Content Security Policy (`script-src 'self'`).
- **Offline-Ready UI:** Bootstrap 5.3.3 and Bootstrap Icons 1.11.3 are bundled locally in `public/vendor/`.
