-- HelpDesk Pro Seed Data (Development / Demo)
-- All demo accounts share the dev password: Password123!
-- Bcrypt hash (cost 10) for "Password123!"
-- Demo logins:
--   Admin:      admin@bigbucksinnovation.com
--   Agent 1:    sarah.agent@bigbucksinnovation.com
--   Agent 2:    mike.agent@bigbucksinnovation.com
--   Customer 1: alice@acme.example
--   Customer 2: bob@globex.example

-- 1. Seed Users (1 admin, 2 agents, 2 customers)
INSERT INTO users (id, full_name, email, password_hash, role, is_active, avatar_url)
VALUES
    (
        '11111111-1111-1111-1111-111111111101',
        'Alex Rivera (Admin)',
        'admin@bigbucksinnovation.com',
        '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        'admin',
        TRUE,
        NULL
    ),
    (
        '11111111-1111-1111-1111-111111111102',
        'Sarah Chen',
        'sarah.agent@bigbucksinnovation.com',
        '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        'agent',
        TRUE,
        NULL
    ),
    (
        '11111111-1111-1111-1111-111111111103',
        'Mike Patel',
        'mike.agent@bigbucksinnovation.com',
        '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        'agent',
        TRUE,
        NULL
    ),
    (
        '11111111-1111-1111-1111-111111111104',
        'Alice Johnson',
        'alice@acme.example',
        '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        'customer',
        TRUE,
        NULL
    ),
    (
        '11111111-1111-1111-1111-111111111105',
        'Bob Martinez',
        'bob@globex.example',
        '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy',
        'customer',
        TRUE,
        NULL
    )
ON CONFLICT (id) DO NOTHING;

-- 2. Seed Tickets (6 sample tickets across all statuses)
INSERT INTO tickets (
    id,
    ticket_number,
    title,
    description,
    category,
    priority,
    status,
    customer_id,
    assigned_agent_id,
    sla_due_at,
    resolved_at,
    closed_at,
    created_at,
    updated_at
)
VALUES
    (
        '22222222-2222-2222-2222-222222222201',
        'TKT-1001',
        'Unable to export monthly billing invoice as PDF',
        'When I click Export PDF on the December invoice screen, the button spins for 5 seconds and shows a blank error dialog.',
        'Billing',
        'high',
        'open',
        '11111111-1111-1111-1111-111111111104',
        NULL,
        NOW() + INTERVAL '8 hours',
        NULL,
        NULL,
        NOW() - INTERVAL '2 hours',
        NOW() - INTERVAL '2 hours'
    ),
    (
        '22222222-2222-2222-2222-222222222202',
        'TKT-1002',
        'SSO login fails for new workspace members',
        'Three new team members added this morning receive an Invalid SAML Assertion error when signing in via Okta.',
        'Authentication',
        'urgent',
        'in_progress',
        '11111111-1111-1111-1111-111111111104',
        '11111111-1111-1111-1111-111111111102',
        NOW() + INTERVAL '2 hours',
        NULL,
        NULL,
        NOW() - INTERVAL '5 hours',
        NOW() - INTERVAL '1 hour'
    ),
    (
        '22222222-2222-2222-2222-222222222203',
        'TKT-1003',
        'Webhook retries delayed during peak traffic',
        'Our payment confirmation webhook experienced 4-minute delivery delays between 14:00 and 15:00 UTC.',
        'API & Webhooks',
        'high',
        'waiting_on_customer',
        '11111111-1111-1111-1111-111111111105',
        '11111111-1111-1111-1111-111111111103',
        NOW() + INTERVAL '10 hours',
        NULL,
        NULL,
        NOW() - INTERVAL '1 day',
        NOW() - INTERVAL '3 hours'
    ),
    (
        '22222222-2222-2222-2222-222222222204',
        'TKT-1004',
        'Add CSV export option to analytics dashboard',
        'It would be helpful to export weekly active user metrics to CSV for our leadership review.',
        'Feature Request',
        'low',
        'resolved',
        '11111111-1111-1111-1111-111111111105',
        '11111111-1111-1111-1111-111111111102',
        NOW() + INTERVAL '24 hours',
        NOW() - INTERVAL '4 hours',
        NULL,
        NOW() - INTERVAL '3 days',
        NOW() - INTERVAL '4 hours'
    ),
    (
        '22222222-2222-2222-2222-222222222205',
        'TKT-1005',
        'Update company tax ID on annual receipt',
        'Please update our organization tax ID on the 2026 annual receipt to 94-3829104.',
        'Billing',
        'medium',
        'closed',
        '11111111-1111-1111-1111-111111111104',
        '11111111-1111-1111-1111-111111111103',
        NOW() - INTERVAL '1 day',
        NOW() - INTERVAL '2 days',
        NOW() - INTERVAL '1 day',
        NOW() - INTERVAL '5 days',
        NOW() - INTERVAL '1 day'
    ),
    (
        '22222222-2222-2222-2222-222222222206',
        'TKT-1006',
        'Mobile notifications stop arriving after password reset',
        'I reset my password last night and push notifications on iOS have stopped working again after initially resuming.',
        'Notifications',
        'medium',
        'reopened',
        '11111111-1111-1111-1111-111111111105',
        '11111111-1111-1111-1111-111111111102',
        NOW() + INTERVAL '16 hours',
        NULL,
        NULL,
        NOW() - INTERVAL '4 days',
        NOW() - INTERVAL '30 minutes'
    )
ON CONFLICT (id) DO NOTHING;

-- Advance ticket_number_seq past seeded tickets so the next ticket is TKT-1007
SELECT setval('ticket_number_seq', 1006, TRUE);

-- 3. Seed Messages (including internal notes that customers must never see)
INSERT INTO ticket_messages (id, ticket_id, sender_id, message_body, is_internal_note, created_at)
VALUES
    (
        '33333333-3333-3333-3333-333333333301',
        '22222222-2222-2222-2222-222222222201',
        '11111111-1111-1111-1111-111111111104',
        'I tried both Chrome and Firefox and the PDF export still fails on invoice #INV-2026-12.',
        FALSE,
        NOW() - INTERVAL '90 minutes'
    ),
    (
        '33333333-3333-3333-3333-333333333302',
        '22222222-2222-2222-2222-222222222202',
        '11111111-1111-1111-1111-111111111102',
        'Hi Alice, we are checking your Okta ACS URL configuration right now and will update you shortly.',
        FALSE,
        NOW() - INTERVAL '3 hours'
    ),
    (
        '33333333-3333-3333-3333-333333333303',
        '22222222-2222-2222-2222-222222222202',
        '11111111-1111-1111-1111-111111111102',
        'INTERNAL: SAML certificate thumbprint rotated last night; verifying if tenant cache holds stale cert.',
        TRUE,
        NOW() - INTERVAL '2 hours'
    ),
    (
        '33333333-3333-3333-3333-333333333304',
        '22222222-2222-2222-2222-222222222203',
        '11111111-1111-1111-1111-111111111103',
        'Could you share one example webhook delivery ID from the 14:00-15:00 UTC window so we can trace it?',
        FALSE,
        NOW() - INTERVAL '3 hours'
    ),
    (
        '33333333-3333-3333-3333-333333333305',
        '22222222-2222-2222-2222-222222222203',
        '11111111-1111-1111-1111-111111111103',
        'INTERNAL: Queue worker #3 showed elevated CPU around 14:15 UTC. Waiting on customer delivery ID to correlate.',
        TRUE,
        NOW() - INTERVAL '2 hours 50 minutes'
    ),
    (
        '33333333-3333-3333-3333-333333333306',
        '22222222-2222-2222-2222-222222222204',
        '11111111-1111-1111-1111-111111111102',
        'CSV export has been enabled for your workspace under Analytics -> Export.',
        FALSE,
        NOW() - INTERVAL '4 hours'
    ),
    (
        '33333333-3333-3333-3333-333333333307',
        '22222222-2222-2222-2222-222222222206',
        '11111111-1111-1111-1111-111111111105',
        'Notifications worked once after signing back in, then stopped again this morning.',
        FALSE,
        NOW() - INTERVAL '30 minutes'
    )
ON CONFLICT (id) DO NOTHING;

-- 4. Seed Ticket Status History
INSERT INTO ticket_status_history (id, ticket_id, changed_by, from_status, to_status, reason, created_at)
VALUES
    ('44444444-4444-4444-4444-444444444401', '22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111104', NULL, 'open', 'Ticket created', NOW() - INTERVAL '2 hours'),

    ('44444444-4444-4444-4444-444444444402', '22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111104', NULL, 'open', 'Ticket created', NOW() - INTERVAL '5 hours'),
    ('44444444-4444-4444-4444-444444444403', '22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111102', 'open', 'in_progress', 'Investigating Okta SAML configuration', NOW() - INTERVAL '3 hours'),

    ('44444444-4444-4444-4444-444444444404', '22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111105', NULL, 'open', 'Ticket created', NOW() - INTERVAL '1 day'),
    ('44444444-4444-4444-4444-444444444405', '22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111103', 'open', 'in_progress', 'Started reviewing webhook logs', NOW() - INTERVAL '12 hours'),
    ('44444444-4444-4444-4444-444444444406', '22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111103', 'in_progress', 'waiting_on_customer', 'Requested sample delivery ID from customer', NOW() - INTERVAL '3 hours'),

    ('44444444-4444-4444-4444-444444444407', '22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111105', NULL, 'open', 'Ticket created', NOW() - INTERVAL '3 days'),
    ('44444444-4444-4444-4444-444444444408', '22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111102', 'open', 'in_progress', 'Enabled CSV export flag for workspace', NOW() - INTERVAL '1 day'),
    ('44444444-4444-4444-4444-444444444409', '22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111102', 'in_progress', 'resolved', 'Feature enabled and verified in Analytics view', NOW() - INTERVAL '4 hours'),

    ('44444444-4444-4444-4444-444444444410', '22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111104', NULL, 'open', 'Ticket created', NOW() - INTERVAL '5 days'),
    ('44444444-4444-4444-4444-444444444411', '22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111103', 'open', 'in_progress', 'Updating tax ID in billing system', NOW() - INTERVAL '3 days'),
    ('44444444-4444-4444-4444-444444444412', '22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111103', 'in_progress', 'resolved', 'Reissued annual receipt with updated tax ID', NOW() - INTERVAL '2 days'),
    ('44444444-4444-4444-4444-444444444413', '22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111104', 'resolved', 'closed', 'Customer confirmed receipt looks correct', NOW() - INTERVAL '1 day'),

    ('44444444-4444-4444-4444-444444444414', '22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111105', NULL, 'open', 'Ticket created', NOW() - INTERVAL '4 days'),
    ('44444444-4444-4444-4444-444444444415', '22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111102', 'open', 'in_progress', 'Checking device token registration', NOW() - INTERVAL '2 days'),
    ('44444444-4444-4444-4444-444444444416', '22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111102', 'in_progress', 'resolved', 'Cleared stale APNS token', NOW() - INTERVAL '1 day'),
    ('44444444-4444-4444-4444-444444444417', '22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111105', 'resolved', 'reopened', 'Push notifications stopped again this morning', NOW() - INTERVAL '30 minutes')
ON CONFLICT (id) DO NOTHING;
