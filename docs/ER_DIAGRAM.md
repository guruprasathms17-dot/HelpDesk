# Entity-Relationship Diagram (ER Diagram)

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        varchar role "CHECK: customer | agent | admin"
        boolean is_active
        varchar avatar_url
        timestamptz created_at
        timestamptz updated_at
    }

    TICKETS {
        uuid id PK
        varchar ticket_number UK "e.g. TKT-1001"
        varchar title
        text description
        varchar category
        varchar priority "CHECK: low | medium | high | urgent"
        varchar status "CHECK: open | in_progress | waiting_on_customer | resolved | closed | reopened"
        uuid customer_id FK "RESTRICT"
        uuid assigned_agent_id FK "SET NULL (nullable)"
        timestamptz sla_due_at
        timestamptz resolved_at
        timestamptz closed_at
        timestamptz created_at
        timestamptz updated_at
    }

    TICKET_MESSAGES {
        uuid id PK
        uuid ticket_id FK "CASCADE"
        uuid sender_id FK "RESTRICT"
        text message_body
        boolean is_internal_note "DEFAULT FALSE"
        timestamptz created_at
    }

    TICKET_ATTACHMENTS {
        uuid id PK
        uuid ticket_id FK "CASCADE"
        uuid message_id FK "CASCADE (nullable)"
        uuid uploaded_by FK "RESTRICT"
        varchar file_name
        varchar file_url
        varchar mime_type
        integer file_size_bytes
        timestamptz created_at
    }

    TICKET_STATUS_HISTORY {
        uuid id PK
        uuid ticket_id FK "CASCADE"
        uuid changed_by FK "RESTRICT"
        varchar from_status "nullable for initial creation"
        varchar to_status
        text reason
        timestamptz created_at
    }

    USERS ||--o{ TICKETS : "creates (customer_id)"
    USERS ||--o{ TICKETS : "assigned to (assigned_agent_id)"
    USERS ||--o{ TICKET_MESSAGES : "sends (sender_id)"
    USERS ||--o{ TICKET_ATTACHMENTS : "uploads (uploaded_by)"
    USERS ||--o{ TICKET_STATUS_HISTORY : "changes (changed_by)"
    TICKETS ||--o{ TICKET_MESSAGES : "has"
    TICKETS ||--o{ TICKET_ATTACHMENTS : "has"
    TICKETS ||--o{ TICKET_STATUS_HISTORY : "tracks"
    TICKET_MESSAGES ||--o{ TICKET_ATTACHMENTS : "optionally attaches"
```

## Indexes
- `idx_tickets_customer_id` on `tickets(customer_id)`
- `idx_tickets_assigned_agent_id` on `tickets(assigned_agent_id)`
- `idx_tickets_status_priority` on `tickets(status, priority)`
- `idx_ticket_messages_ticket_created` on `ticket_messages(ticket_id, created_at)`
- `idx_ticket_status_history_ticket_id` on `ticket_status_history(ticket_id)`
