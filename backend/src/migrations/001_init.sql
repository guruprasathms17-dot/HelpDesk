-- HelpDesk Pro Initial Schema Migration
-- Compatible with PostgreSQL 16+

-- Enable UUID generation via pgcrypto (gen_random_uuid() is also built into PG 13+)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Sequence for human-readable ticket numbers (TKT-1001, TKT-1002, ...)
CREATE SEQUENCE IF NOT EXISTS ticket_number_seq START WITH 1001 INCREMENT BY 1;

-- 1. Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('customer', 'agent', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tickets table
CREATE TABLE IF NOT EXISTS tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number VARCHAR(30) NOT NULL UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'General',
    priority VARCHAR(20) NOT NULL DEFAULT 'medium'
        CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    status VARCHAR(30) NOT NULL DEFAULT 'open'
        CHECK (status IN (
            'open',
            'in_progress',
            'waiting_on_customer',
            'resolved',
            'closed',
            'reopened'
        )),
    customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    assigned_agent_id UUID REFERENCES users(id) ON DELETE SET NULL,
    sla_due_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Ticket messages table (supports internal agent/admin notes)
CREATE TABLE IF NOT EXISTS ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    message_body TEXT NOT NULL,
    is_internal_note BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Ticket attachments table
CREATE TABLE IF NOT EXISTS ticket_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES ticket_messages(id) ON DELETE CASCADE,
    uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    file_name VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    mime_type VARCHAR(150) NOT NULL,
    file_size_bytes INTEGER NOT NULL CHECK (file_size_bytes >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Ticket status history (immutable audit trail)
CREATE TABLE IF NOT EXISTS ticket_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    changed_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    from_status VARCHAR(30)
        CHECK (from_status IS NULL OR from_status IN (
            'open',
            'in_progress',
            'waiting_on_customer',
            'resolved',
            'closed',
            'reopened'
        )),
    to_status VARCHAR(30) NOT NULL
        CHECK (to_status IN (
            'open',
            'in_progress',
            'waiting_on_customer',
            'resolved',
            'closed',
            'reopened'
        )),
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Performance indexes
CREATE INDEX IF NOT EXISTS idx_tickets_customer_id
    ON tickets(customer_id);

CREATE INDEX IF NOT EXISTS idx_tickets_assigned_agent_id
    ON tickets(assigned_agent_id);

CREATE INDEX IF NOT EXISTS idx_tickets_status_priority
    ON tickets(status, priority);

CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created
    ON ticket_messages(ticket_id, created_at);

CREATE INDEX IF NOT EXISTS idx_ticket_status_history_ticket_id
    ON ticket_status_history(ticket_id);
