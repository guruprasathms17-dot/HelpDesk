'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ResolveDeskLogo } from '@/components/brand/ResolveDeskLogo';
import { useTheme } from '@/components/theme/ThemeProvider';
import { StatusBadge } from '@/components/tickets/StatusBadge';
import { ScrollReveal } from '@/components/ui/ScrollReveal';
import { apiRequest, setAuthSession } from '@/lib/apiClient';
import { DEMO_CREDENTIALS } from '@/lib/demoCredentials';
import { TicketStatus, User } from '@/types/helpdesk';

// Generic queue preview items — intentionally no personal names or avatars
const PREVIEW_QUEUE = [
  {
    id: '#TKT-1042',
    subject: 'SSO SAML metadata certificate expired',
    meta: 'Authentication • Escalated',
    priority: 'Urgent',
    badgeClass:
      'bg-resolvedesk-crimson-bg text-resolvedesk-crimson-text dark:bg-red-950/70 dark:text-red-300',
  },
  {
    id: '#TKT-1041',
    subject: 'Webhook retries failing with 429 rate limit',
    meta: 'API & Webhooks • In Progress',
    priority: 'High',
    badgeClass:
      'bg-resolvedesk-amber-bg text-resolvedesk-amber-text dark:bg-amber-950/70 dark:text-amber-300',
  },
  {
    id: '#TKT-1040',
    subject: 'Add 12 enterprise seats to Q1 billing',
    meta: 'Billing • Open',
    priority: 'Medium',
    badgeClass:
      'bg-resolvedesk-sky-bg text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300',
  },
  {
    id: '#TKT-1039',
    subject: 'Custom domain CNAME verification stalled',
    meta: 'DNS & Routing • Waiting',
    priority: 'Medium',
    badgeClass:
      'bg-resolvedesk-sky-bg text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300',
  },
  {
    id: '#TKT-1038',
    subject: 'Export CSV audit log for Q4 compliance',
    meta: 'Reporting • Resolved',
    priority: 'Low',
    badgeClass:
      'bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300',
  },
];

const FEATURE_CARDS = [
  {
    title: 'Unified Omnichannel Queue',
    description:
      'Consolidate every customer issue into one searchable, filterable queue with instant status tabs and live ticket counts.',
    tag: 'Core Inbox',
  },
  {
    title: 'Smart Priority Routing',
    description:
      'Automatically calculate SLA targets for Low, Medium, High, and Urgent tickets so critical incidents never slip.',
    tag: 'SLA Engine',
  },
  {
    title: 'Private Internal Notes',
    description:
      'Collaborate behind the scenes with agent- and admin-only notes that are strictly stripped from customer responses.',
    tag: 'Team Sync',
  },
  {
    title: 'Live Status History & Audit Trail',
    description:
      'Every status transition runs inside a PostgreSQL transaction and records who changed it, when, and why.',
    tag: 'Immutable Log',
  },
  {
    title: 'Role-Based Dashboards',
    description:
      'Tailored workspaces for Customers, Support Agents, and Admins—complete with KPI cards and category analytics.',
    tag: 'Admin / Agent / Customer',
  },
  {
    title: 'Instant File Attachments',
    description:
      'Attach logs, screenshots, and PDF invoices directly to tickets with MIME-type and 5 MB size validation.',
    tag: 'Attachments',
  },
];

const WORKFLOW_STEPS: Array<{
  step: string;
  title: string;
  status: TicketStatus;
  detail: string;
}> = [
  {
    step: '01',
    title: 'Customer Submits',
    status: 'open',
    detail: 'Ticket is created with a sequential ID (TKT-100x) and SLA target.',
  },
  {
    step: '02',
    title: 'Auto-Triage & Priority',
    status: 'in_progress',
    detail: 'Agent picks up the ticket, auto-assigning ownership and priority SLA.',
  },
  {
    step: '03',
    title: 'Agent Works & Adds Internal Notes',
    status: 'waiting_on_customer',
    detail: 'Team collaborates privately with internal notes while requesting info.',
  },
  {
    step: '04',
    title: 'Customer Reply Resumes Queue',
    status: 'in_progress',
    detail: 'Public customer replies automatically resume the ticket to In Progress.',
  },
  {
    step: '05',
    title: 'Resolved & Audited',
    status: 'resolved',
    detail: 'Resolution reason is logged in status history before final closure.',
  },
];

const SECURITY_CARDS = [
  {
    title: 'Role-Based Access Control (RBAC)',
    description:
      'Every API route and workflow transition enforces strict customer, agent, and admin permission boundaries.',
  },
  {
    title: 'Ticket Ownership Isolation',
    description:
      'Customers can only list, view, reply to, or attach files to tickets they own—enforced server-side.',
  },
  {
    title: 'Encrypted JWT Sessions',
    description:
      'Signed Bearer tokens verified on every request against live database account status and role.',
  },
  {
    title: 'Internal Note Redaction',
    description:
      'Internal agent notes are filtered out at the SQL query level whenever a customer loads ticket details.',
  },
  {
    title: 'Safe File Upload Validation',
    description:
      'Strict PDF, PNG, JPG, and TXT allowlist with randomized disk filenames and a 5 MB upload cap.',
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Forgot Password inline state (frontend UI only)
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);

  function scrollToSection(sectionId: string, focusEmail = false) {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (focusEmail) {
      setForgotMode(false);
      window.setTimeout(() => {
        emailInputRef.current?.focus();
      }, 250);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await apiRequest<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
        skipAuthRedirect: true,
      });

      setAuthSession(data.token, data.user);
      if (data.user.role === 'customer') {
        router.replace('/customer');
      } else {
        router.replace('/agent');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetSent(true);
  }

  return (
    <div className="flex min-h-screen flex-col bg-resolvedesk-cloud text-resolvedesk-navy transition-colors dark:bg-dark-canvas dark:text-slate-100">
      {/* Editorial Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-resolvedesk-border bg-white/95 px-6 py-3 backdrop-blur dark:border-dark-border dark:bg-dark-surface/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <Link href="/login">
            <ResolveDeskLogo />
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex"
          >
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('features');
              }}
              className="transition-colors hover:text-resolvedesk-navy dark:hover:text-white"
            >
              Features
            </a>
            <a
              href="#workflows"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('workflows');
              }}
              className="transition-colors hover:text-resolvedesk-navy dark:hover:text-white"
            >
              Workflows
            </a>
            <a
              href="#security"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('security');
              }}
              className="transition-colors hover:text-resolvedesk-navy dark:hover:text-white"
            >
              Security
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-resolvedesk-border bg-white text-slate-600 transition-colors hover:bg-slate-50 dark:border-dark-border dark:bg-dark-elevated dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === 'dark' ? (
                <svg className="h-4 w-4 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="4" />
                  <path strokeLinecap="round" d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                </svg>
              ) : (
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>

            <a
              href="#sign-in-card"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('sign-in-card', true);
              }}
              className="hidden rounded-lg px-3 py-2 text-sm font-semibold text-resolvedesk-navy hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-dark-elevated sm:inline-block"
            >
              Log in
            </a>
            <Link
              href="/register"
              className="rounded-lg bg-resolvedesk-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
            >
              Get Started Free
            </Link>
          </div>
        </div>
      </header>

      {/* Split-Screen Hero + Inline Sign-In + Floating Command Center Preview */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10 lg:py-16">
        <section className="grid w-full items-center gap-12 lg:grid-cols-12">
          {/* Left Column: Headline, Benefits & Inline Login Card */}
          <div className="space-y-6 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-resolvedesk-sky-bg px-3 py-1 text-xs font-semibold text-resolvedesk-sky-text dark:border-sky-800/70 dark:bg-sky-950/60 dark:text-sky-300">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 4v5c0 5-3.5 8.5-7 9-3.5-.5-7-4-7-9V7l7-4z" />
                </svg>
                Role-Based Access
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-resolvedesk-emerald-bg px-3 py-1 text-xs font-semibold text-resolvedesk-emerald-text dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                </svg>
                Real-Time Tracking
              </span>
            </div>

            <h1 className="font-display text-4xl font-bold tracking-tight text-resolvedesk-navy dark:text-white sm:text-[42px] sm:leading-[1.12]">
              Resolve tickets{' '}
              <span className="text-resolvedesk-sky">10x faster</span> with
              ResolveDesk
            </h1>

            <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300">
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                Unified inbox for Customers, Agents &amp; Admins
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300">
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                Private internal notes &amp; full status history
              </li>
              <li className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300">
                  <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
                Instant priority routing and live KPI tracking
              </li>
            </ul>

            {/* Inline Login / Forgot Password Card */}
            <div
              id="sign-in-card"
              className="scroll-mt-24 rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface"
            >
              {forgotMode ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-resolvedesk-navy dark:text-white">
                      Reset your password
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotMode(false);
                        setResetSent(false);
                      }}
                      className="text-xs font-semibold text-resolvedesk-sky hover:underline"
                    >
                      Back to Sign In
                    </button>
                  </div>

                  {resetSent ? (
                    <div className="space-y-4">
                      <div className="rounded-lg border border-emerald-200 bg-resolvedesk-emerald-bg px-4 py-3 text-xs font-medium leading-relaxed text-resolvedesk-emerald-text dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                        If an account exists for <strong>{resetEmail}</strong>, a reset link has been sent.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(false);
                          setResetSent(false);
                        }}
                        className="inline-flex w-full items-center justify-center rounded-lg bg-resolvedesk-navy py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
                      >
                        Back to Sign In
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotSubmit} className="space-y-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Enter the email address associated with your ResolveDesk account and we&apos;ll send you instructions to reset your password.
                      </p>
                      <div>
                        <label
                          htmlFor="reset-email"
                          className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Email address
                        </label>
                        <input
                          id="reset-email"
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="you@company.com"
                          className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/50 px-3 py-2 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-resolvedesk-sky/20 dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="submit"
                        className="inline-flex w-full items-center justify-center rounded-lg bg-resolvedesk-navy py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
                      >
                        Send Reset Link
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-resolvedesk-navy dark:text-white">
                      Sign in to your workspace
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DEMO_CREDENTIALS.map((acct) => {
                        const active = email === acct.email;
                        return (
                          <button
                            key={acct.role}
                            type="button"
                            onClick={() => {
                              setEmail(acct.email);
                              setPassword(acct.password);
                              setError('');
                            }}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                              active
                                ? 'bg-resolvedesk-sky-bg text-resolvedesk-sky-text ring-1 ring-resolvedesk-sky/40 dark:bg-sky-950/70 dark:text-sky-300'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-dark-elevated dark:text-slate-300 dark:hover:bg-slate-700'
                            }`}
                          >
                            {acct.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="email"
                          className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Email
                        </label>
                        <input
                          ref={emailInputRef}
                          id="email"
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@company.com"
                          className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/50 px-3 py-2 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-resolvedesk-sky/20 dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100 dark:focus:bg-dark-elevated"
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label
                            htmlFor="password"
                            className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                          >
                            Password
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setResetEmail(email);
                              setResetSent(false);
                              setForgotMode(true);
                            }}
                            className="text-[11px] font-semibold text-resolvedesk-sky hover:underline"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <input
                            id="password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/50 py-2 pl-3 pr-9 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-resolvedesk-sky/20 dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100 dark:focus:bg-dark-elevated"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-resolvedesk-navy dark:hover:text-slate-200"
                          >
                            {showPassword ? (
                              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                                <line x1="1" y1="1" x2="23" y2="23" />
                              </svg>
                            ) : (
                              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-lg border border-red-200 bg-resolvedesk-crimson-bg px-3 py-2 text-xs font-medium text-resolvedesk-crimson-text dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
                        {error}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-resolvedesk-navy py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173a5c] disabled:opacity-50 dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
                    >
                      <span>{submitting ? 'Signing in...' : 'Sign In to ResolveDesk'}</span>
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14m-6-6l6 6-6 6" />
                      </svg>
                    </button>
                  </form>

                  <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    New customer?{' '}
                    <Link
                      href="/register"
                      className="font-semibold text-resolvedesk-sky hover:underline"
                    >
                      Create an account
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Right Column: Floating Support Command Center Preview (NO personal names or avatars) */}
          <div className="relative lg:col-span-6">
            <div className="animate-float-badge mb-3 flex justify-end">
              <div className="inline-flex items-center gap-2 rounded-full border border-resolvedesk-border bg-white px-3.5 py-1.5 text-xs font-semibold text-resolvedesk-navy shadow-md dark:border-dark-border dark:bg-dark-surface dark:text-slate-100">
                <span className="h-2 w-2 rounded-full bg-resolvedesk-emerald" />
                Ticket #TKT-1042 Resolved • 2m ago
              </div>
            </div>

            <div className="animate-float-preview rounded-2xl border border-resolvedesk-border bg-white p-5 shadow-[0_20px_50px_rgba(15,41,66,0.09)] dark:border-dark-border dark:bg-dark-surface dark:shadow-[0_20px_50px_rgba(0,0,0,0.45)] sm:p-6">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3.5 dark:border-dark-border">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-resolvedesk-sky-bg text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="16" rx="2" />
                      <path strokeLinecap="round" d="M3 10h18" />
                    </svg>
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold text-resolvedesk-navy dark:text-white">
                      Support Command Center
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Live Support Queue Preview
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-resolvedesk-sky-bg px-2.5 py-0.5 text-xs font-semibold text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300">
                  5 active
                </span>
              </div>

              <div className="space-y-2.5">
                {PREVIEW_QUEUE.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-resolvedesk-border bg-resolvedesk-cloud/60 px-4 py-3 transition-colors hover:border-resolvedesk-sky/40 dark:border-dark-border dark:bg-dark-elevated/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-resolvedesk-navy dark:text-slate-100">
                        {item.subject}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-medium text-resolvedesk-sky-text dark:text-sky-400">
                          {item.id}
                        </span>{' '}
                        • {item.meta}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${item.badgeClass}`}
                    >
                      {item.priority}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 1: Features Bento Grid */}
        <section id="features" className="scroll-mt-24 mt-24 border-t border-resolvedesk-border pt-16 dark:border-dark-border">
          <ScrollReveal>
            <div className="mb-10 max-w-2xl">
              <span className="inline-block rounded-full bg-resolvedesk-sky-bg px-3 py-1 text-xs font-semibold uppercase tracking-wide text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300">
                Features
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-resolvedesk-navy dark:text-white sm:text-3xl">
                Built for calm, high-velocity support operations
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Every workflow in ResolveDesk is backed by transactional PostgreSQL integrity and clean role-specific interfaces.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((feature, idx) => (
              <ScrollReveal key={feature.title} delayMs={idx * 60}>
                <div className="flex h-full flex-col justify-between rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-resolvedesk-sky/60 hover:shadow-md dark:border-dark-border dark:bg-dark-surface">
                  <div>
                    <span className="inline-block rounded-md bg-resolvedesk-cloud px-2.5 py-1 text-[11px] font-semibold text-resolvedesk-sky-text dark:bg-dark-elevated dark:text-sky-300">
                      {feature.tag}
                    </span>
                    <h3 className="mt-3 font-display text-base font-bold text-resolvedesk-navy dark:text-white">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {feature.description}
                    </p>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Section 2: Workflows Step-by-Step Timeline */}
        <section id="workflows" className="scroll-mt-24 mt-24 border-t border-resolvedesk-border pt-16 dark:border-dark-border">
          <ScrollReveal>
            <div className="mb-10 max-w-2xl">
              <span className="inline-block rounded-full bg-resolvedesk-emerald-bg px-3 py-1 text-xs font-semibold uppercase tracking-wide text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300">
                Workflows
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-resolvedesk-navy dark:text-white sm:text-3xl">
                Deterministic ticket lifecycle from submission to audit
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Status transitions are validated atomically inside SQL transactions with row-level locking and full history logging.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid gap-4 md:grid-cols-5">
            {WORKFLOW_STEPS.map((item, idx) => (
              <ScrollReveal key={item.step} delayMs={idx * 70}>
                <div className="flex h-full flex-col justify-between rounded-xl border border-resolvedesk-border bg-white p-5 shadow-sm dark:border-dark-border dark:bg-dark-surface">
                  <div>
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-400 dark:text-slate-500">
                        STEP {item.step}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                    <h3 className="font-display text-sm font-bold text-resolvedesk-navy dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {item.detail}
                    </p>
                  </div>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/* Section 3: Security & Isolation */}
        <section id="security" className="scroll-mt-24 mt-24 border-t border-resolvedesk-border pt-16 dark:border-dark-border">
          <ScrollReveal>
            <div className="mb-10 max-w-2xl">
              <span className="inline-block rounded-full bg-resolvedesk-amber-bg px-3 py-1 text-xs font-semibold uppercase tracking-wide text-resolvedesk-amber-text dark:bg-amber-950/70 dark:text-amber-300">
                Security
              </span>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-resolvedesk-navy dark:text-white sm:text-3xl">
                Strict isolation &amp; auditability by default
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                Designed for Big Bucks Innovation with server-enforced access controls and zero client-side trust assumptions.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {SECURITY_CARDS.map((card, idx) => (
              <ScrollReveal key={card.title} delayMs={idx * 60}>
                <div className="flex h-full flex-col rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface">
                  <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-resolvedesk-navy text-white dark:bg-resolvedesk-sky dark:text-resolvedesk-navy">
                    <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 4v5c0 5-3.5 8.5-7 9-3.5-.5-7-4-7-9V7l7-4z" />
                    </svg>
                  </div>
                  <h3 className="font-display text-base font-bold text-resolvedesk-navy dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {card.description}
                  </p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-16 border-t border-resolvedesk-border bg-white/80 px-6 py-6 dark:border-dark-border dark:bg-dark-surface/80">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400 sm:flex-row">
          <span>ResolveDesk • Big Bucks Innovation Support Platform</span>
          <div className="flex items-center gap-5">
            <a
              href="#sign-in-card"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('sign-in-card', true);
              }}
              className="font-semibold text-resolvedesk-navy hover:underline dark:text-slate-200"
            >
              Sign in
            </a>
            <Link href="/register" className="font-semibold text-resolvedesk-sky hover:underline">
              Create account
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
