# HelpDesk Pro API Plan (`/api/v1`)

All endpoints return JSON. Errors follow:
```json
{
  "error": "ErrorCodeOrTitle",
  "message": "Human-readable explanation"
}
```

## Health
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | Public | Returns API status and live PostgreSQL connectivity check |

## Auth
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/register` | Public | Registers a new user (always forces `role='customer'`), returns `{ token, user }` |
| POST | `/api/v1/auth/login` | Public | Authenticates email/password, returns `{ token, user }` |
| GET | `/api/v1/auth/me` | Bearer | Returns the currently authenticated user |

## Users
| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/users?role=agent` | `agent`, `admin` | Lists users, optionally filtered by `role` |
| GET | `/api/v1/users/me/settings` | Bearer | Returns the authenticated user's workspace-tour preferences |
| PATCH | `/api/v1/users/me/settings` | Bearer | Updates the authenticated user's `automatic_tour_enabled` preference |
| PATCH | `/api/v1/users/:id/role` | `admin` | Updates a user's role (`customer`, `agent`, `admin`) |

## Tickets
| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/tickets` | Any | Lists tickets with `page`, `limit`, `search`, `status`, `priority`, `assigned_to`. Customers see only their own tickets. |
| POST | `/api/v1/tickets` | Any | Creates a ticket (`open`), generates `ticket_number`, computes `sla_due_at`, inserts initial `ticket_status_history` row in a transaction |
| GET | `/api/v1/tickets/:id` | Any (owner or staff) | Returns ticket detail with `messages`, `attachments`, and `status_history`. Strips `is_internal_note = true` for customers. |
| PATCH | `/api/v1/tickets/:id/assign` | `agent`, `admin` | Assigns or unassigns an agent (`{ assigned_agent_id }`) |
| PATCH | `/api/v1/tickets/:id/priority` | `agent`, `admin` | Updates ticket priority and recalculates SLA (`{ priority }`) |
| PATCH | `/api/v1/tickets/:id/status` | Role-gated per transition | Executes a transactional status transition (`{ to_status, reason }`) validated by `ticketStateMachine.js` |

## Messages
| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/tickets/:id/messages` | Any (owner or staff) | Adds a reply (`{ message_body, is_internal_note }`). Rejects internal notes from customers (`403`). Auto-transitions `waiting_on_customer -> in_progress` on customer public reply. |

## Attachments
| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/tickets/:id/attachments` | Any (owner or staff) | Uploads a file (`multipart/form-data`, field `file`, optional `message_id`). Max 5 MB. Allowlist: PDF, PNG, JPG/JPEG, TXT. |
| DELETE | `/api/v1/attachments/:id` | Owner, `agent`, `admin` | Deletes attachment record and removes file from disk |

## Metrics
| Method | Endpoint | Auth / Role | Description |
| --- | --- | --- | --- |
| GET | `/api/v1/metrics/summary` | `agent`, `admin` | Returns ticket KPI counts (`total`, `by_status`, `by_priority`, `unassigned`, `overdue_sla`) |
