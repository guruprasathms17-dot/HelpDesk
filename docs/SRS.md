# Software Requirements Specification (SRS)
## HelpDesk Pro — Big Bucks Innovation

### 1. Purpose
HelpDesk Pro is a full-stack customer support ticketing platform built for **Big Bucks Innovation**. It allows customers to submit and track support requests, agents to triage and resolve issues with internal collaboration notes, and administrators to manage user roles and overall ticket workflows.

### 2. Tech Stack
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend:** Node.js, Express (plain JavaScript, REST API under `/api/v1`)
- **Database:** PostgreSQL 16 (raw parameterized SQL via `pg`, no ORM)
- **Authentication:** JWT Bearer tokens with `bcryptjs` password hashing
- **File Uploads:** Multer disk storage (`backend/uploads`) with MIME/extension allowlist and 5 MB limit

### 3. User Roles & Permissions (RBAC)
| Capability | Customer | Agent | Admin |
| --- | :---: | :---: | :---: |
| Register account (forced `customer` role) | Yes | — | — |
| Create support ticket | Yes | Yes | Yes |
| View own tickets | Yes | Yes | Yes |
| View all tickets | No | Yes | Yes |
| View internal notes | No (stripped server-side) | Yes | Yes |
| Post public reply | Yes (own tickets) | Yes | Yes |
| Post internal note | No (403 Forbidden) | Yes | Yes |
| Assign / reassign ticket | No | Yes | Yes |
| Change ticket priority | No | Yes | Yes |
| List agents / users | No | Yes | Yes |
| Change user roles | No | No | Yes |
| Reopen closed ticket | No | No | Yes |

### 4. Functional Requirements
1. **Authentication:**
   - `POST /api/v1/auth/register` creates a user with forced role `customer` and returns a JWT.
   - `POST /api/v1/auth/login` verifies email and bcrypt password hash, checks `is_active`, and returns a JWT.
   - `GET /api/v1/auth/me` returns the authenticated user profile.
2. **Ticket Lifecycle (Transactional State Machine):**
   - `(new) -> open` (customer, agent, admin) — generates `ticket_number`, sets `sla_due_at`, logs `from_status: null`.
   - `open -> in_progress` (agent, admin) — auto-assigns acting agent if unassigned.
   - `open -> closed` (customer, admin) — sets `closed_at`.
   - `in_progress -> waiting_on_customer` (agent, admin).
   - `in_progress -> resolved` (agent, admin) — sets `resolved_at`, requires `reason`.
   - `waiting_on_customer -> in_progress` (customer, agent, admin) — also auto-triggered when a customer sends a public reply.
   - `waiting_on_customer -> resolved` (agent, admin) — sets `resolved_at`.
   - `resolved -> closed` (customer, admin) — sets `closed_at`.
   - `resolved -> reopened` (customer, agent, admin) — requires `reason`, clears `resolved_at`.
   - `closed -> reopened` (admin) — requires `reason`, clears `closed_at`.
   - `reopened -> in_progress` (agent, admin).
   - Every transition executes inside a PostgreSQL transaction (`BEGIN`/`COMMIT`/`ROLLBACK`) updating `tickets` and inserting an audit row in `ticket_status_history`.
3. **Messaging & Internal Notes:**
   - Customers may only post public messages on their own tickets; attempting `is_internal_note: true` returns `403`.
   - Agents and admins may post both public replies and internal notes.
   - `GET /api/v1/tickets/:id` filters out `is_internal_note = true` whenever the requester is a `customer`.
4. **File Attachments:**
   - Allowed types: PDF, PNG, JPG/JPEG, TXT. Maximum size: 5 MB per file.
   - Stored on disk under `backend/uploads` with randomized filenames and served via `/uploads`.
   - Customers can only upload to or delete their own attachments on their own tickets; agents/admins can manage attachments on any ticket.
5. **Metrics & Dashboard:**
   - `GET /api/v1/metrics/summary` returns counts by status, priority, unassigned count, and overdue SLA count for agents and admins.

### 5. Non-Functional Requirements
- Consistent `{ "error": "...", "message": "..." }` JSON error format for all 4xx/5xx responses.
- All SQL queries use parameterized placeholders (`$1`, `$2`, ...) to prevent SQL injection.
- Passwords hashed with bcrypt; JWT secret and DB credentials configured via environment variables.
- Responsive UI across desktop and mobile viewports.
