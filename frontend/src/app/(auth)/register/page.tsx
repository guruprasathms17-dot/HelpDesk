'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ResolveDeskLogo } from '@/components/brand/ResolveDeskLogo';
import { apiRequest, setAuthSession } from '@/lib/apiClient';
import { User } from '@/types/helpdesk';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const data = await apiRequest<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
        }),
        skipAuthRedirect: true,
      });

      setAuthSession(data.token, data.user);
      router.replace('/customer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-resolvedesk-cloud px-4 py-12 dark:bg-dark-canvas">
      <div className="w-full max-w-md rounded-2xl border border-resolvedesk-border bg-white p-8 shadow-sm dark:border-dark-border dark:bg-dark-surface">
        <div className="mb-6 flex flex-col items-center text-center">
          <ResolveDeskLogo />
          <h1 className="mt-5 font-display text-2xl font-bold text-resolvedesk-navy dark:text-white">
            Create Account
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Register as a customer to submit support tickets
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="full_name"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Full name
            </label>
            <input
              id="full_name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Jane Doe"
              className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/40 px-3 py-2 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="jane@example.com"
              className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/40 px-3 py-2 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Password (min 8 characters)
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/40 px-3 py-2 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-resolvedesk-crimson-bg px-3 py-2 text-sm text-resolvedesk-crimson-text dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-resolvedesk-navy py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#173a5c] disabled:opacity-50 dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
          >
            {submitting ? 'Creating account...' : 'Create customer account'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-slate-600 dark:text-slate-400">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-resolvedesk-sky hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
