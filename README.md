# HelpDesk Pro — Big Bucks Innovation

Full-stack customer support ticketing system built with:
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
- **Backend:** Node.js, Express (REST API under `/api/v1`)
- **Database:** PostgreSQL 16 (raw parameterized SQL via `pg`, no ORM)

## Documentation
- [Software Requirements Specification (SRS)](docs/SRS.md)
- [Entity-Relationship Diagram (Mermaid)](docs/ER_DIAGRAM.md)
- [API Plan](docs/API_PLAN.md)
- [Smoke-Test Script](docs/smoke-test.sh)

## Repository Structure
```text
HELPDESK/
├── docker-compose.yml       # PostgreSQL 16 with persistent volume
├── docs/                    # SRS, ER diagram, API plan, smoke-test.sh
├── backend/                 # Express REST API + SQL migrations + uploads
└── frontend/                # Next.js App Router + Tailwind CSS UI
```

## Quick Start

### 1. Start PostgreSQL 16
```bash
docker compose up -d
```
Verify the container is healthy:
```bash
docker compose ps
```

### 2. Configure & Run Backend
```bash
cd backend
cp .env.example .env
npm install
```

Apply the schema, backward-compatible account preference migration, and seed data. Choose **either** option:

**Option A — Using Node.js (works on Windows even without `psql`):**
```bash
node src/migrations/run-migrations.js
```
> This executes `001_init.sql`, `002_performance_and_tour_pref.sql`, and `seed.sql`, and sets a freshly hashed bcrypt password (`Password123!`) for all demo accounts.

**Option B — Using `psql` via Docker:**
```bash
docker exec -i helpdesk_pro_db psql -U helpdesk -d helpdesk_pro < src/migrations/001_init.sql
docker exec -i helpdesk_pro_db psql -U helpdesk -d helpdesk_pro < src/migrations/002_performance_and_tour_pref.sql
docker exec -i helpdesk_pro_db psql -U helpdesk -d helpdesk_pro < src/migrations/seed.sql
```
*(If using Option B, note that the static hash in `seed.sql` should be generated for `Password123!` via `node -e "console.log(require('bcryptjs').hashSync('Password123!', 10))"` or updated by running Option A.)*

Start the backend API server (default `http://localhost:4000`):
```bash
npm run dev
```

Verify health check:
```bash
curl http://localhost:4000/api/v1/health
```

### 3. Configure & Run Frontend
Open a second terminal:
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

## Demo Accounts
All seeded accounts share the development password **`Password123!`**:

| Role | Name | Email |
| --- | --- | --- |
| Admin | Alex Rivera | `admin@bigbucksinnovation.com` |
| Agent | Sarah Chen | `sarah.agent@bigbucksinnovation.com` |
| Agent | Mike Patel | `mike.agent@bigbucksinnovation.com` |
| Customer | Alice Johnson | `alice@acme.example` |
| Customer | Bob Martinez | `bob@globex.example` |

In development mode, the `/login` page also provides quick-fill buttons for these accounts.

## Running the Smoke Tests
With PostgreSQL and the backend running on `http://localhost:4000`:
```bash
bash docs/smoke-test.sh
```
The script verifies:
1. Live health check with PostgreSQL connectivity
2. Login for admin, agent, and customer
3. RBAC denial (customer denied from `/users` and `/metrics/summary`, and cannot post internal notes)
4. Internal note redaction (customer `GET /tickets/:id` never includes `is_internal_note: true`)
5. Attachment upload (`POST /tickets/:id/attachments`)
6. Invalid status transition rejection (`open -> resolved` returns `409`)
