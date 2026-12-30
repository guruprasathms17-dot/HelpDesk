import { UserRole } from '@/types/helpdesk';

export interface DemoCredential {
  role: UserRole;
  label: string;
  email: string;
  password: string;
}

const DEFAULT_DEMO_PASSWORD =
  process.env.NEXT_PUBLIC_DEMO_PASSWORD || 'Guru@2007';

/**
 * Centralized demo shortcut credentials for the Login card.
 * Defaults match backend/src/migrations/seed.sql, run-migrations.js, and README.md.
 * Override via NEXT_PUBLIC_DEMO_PASSWORD or role-specific NEXT_PUBLIC_DEMO_*_PASSWORD
 * in frontend/.env.local if your Neon database uses a custom password.
 */
export const DEMO_CREDENTIALS: DemoCredential[] = [
  {
    role: 'admin',
    label: 'Admin',
    email:
      process.env.NEXT_PUBLIC_DEMO_ADMIN_EMAIL ||
      'admin@bigbucksinnovation.com',
    password:
      process.env.NEXT_PUBLIC_DEMO_ADMIN_PASSWORD || DEFAULT_DEMO_PASSWORD,
  },
  {
    role: 'agent',
    label: 'Agent',
    email:
      process.env.NEXT_PUBLIC_DEMO_AGENT_EMAIL ||
      'sarah.agent@bigbucksinnovation.com',
    password:
      process.env.NEXT_PUBLIC_DEMO_AGENT_PASSWORD || DEFAULT_DEMO_PASSWORD,
  },
  {
    role: 'customer',
    label: 'Customer',
    email:
      process.env.NEXT_PUBLIC_DEMO_CUSTOMER_EMAIL || 'alice@acme.example',
    password:
      process.env.NEXT_PUBLIC_DEMO_CUSTOMER_PASSWORD || DEFAULT_DEMO_PASSWORD,
  },
];
