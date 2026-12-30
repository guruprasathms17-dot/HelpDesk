'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { useTheme } from '@/components/theme/ThemeProvider';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest, requestWorkspaceTour } from '@/lib/apiClient';

interface LocalProfilePrefs {
  displayName: string;
  avatarDataUrl: string | null;
}

function getProfilePrefsKey(userId: string) {
  return `resolvedesk_profile_prefs_${userId}`;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { theme, setTheme } = useTheme();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [tourEnabled, setTourEnabled] = useState(true);
  const [tourSettingsLoading, setTourSettingsLoading] = useState(true);
  const [tourSettingsSaving, setTourSettingsSaving] = useState(false);
  const [tourError, setTourError] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [avatarError, setAvatarError] = useState('');

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.full_name);

    try {
      const raw = window.localStorage.getItem(getProfilePrefsKey(user.id));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LocalProfilePrefs>;
        if (parsed.displayName) setDisplayName(parsed.displayName);
        if (parsed.avatarDataUrl) setAvatarPreview(parsed.avatarDataUrl);
      }
    } catch {
      // ignore storage errors
    }

    let active = true;
    setTourSettingsLoading(true);
    apiRequest<{ settings: { automatic_tour_enabled: boolean } }>('/users/me/settings')
      .then(({ settings }) => {
        if (active) setTourEnabled(settings.automatic_tour_enabled);
      })
      .catch((error: unknown) => {
        if (active) {
          setTourError(
            error instanceof Error ? error.message : 'Unable to load tour settings.'
          );
        }
      })
      .finally(() => {
        if (active) setTourSettingsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-resolvedesk-cloud text-sm text-slate-500 dark:bg-dark-canvas dark:text-slate-400">
        Loading...
      </div>
    );
  }

  const workspaceHref = user.role === 'customer' ? '/customer' : '/agent';
  const initials = (displayName || user.full_name)
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  function handleAvatarSelect(file: File | undefined) {
    if (!file) return;
    setAvatarError('');
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setAvatarError('Please choose a PNG, JPG, or WEBP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Profile photo must be 2 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const trimmed = displayName.trim() || user.full_name;
    setDisplayName(trimmed);
    try {
      const payload: LocalProfilePrefs = {
        displayName: trimmed,
        avatarDataUrl: avatarPreview,
      };
      window.localStorage.setItem(
        getProfilePrefsKey(user.id),
        JSON.stringify(payload)
      );
      setSavedNotice('Profile preferences saved.');
      window.setTimeout(() => setSavedNotice(''), 3000);
    } catch {
      setAvatarError('Unable to save preferences in browser storage.');
    }
  }

  async function handleTourPreferenceChange(enabled: boolean) {
    setTourSettingsSaving(true);
    setTourError('');
    try {
      const { settings } = await apiRequest<{
        settings: { automatic_tour_enabled: boolean };
      }>('/users/me/settings', {
        method: 'PATCH',
        body: JSON.stringify({ automatic_tour_enabled: enabled }),
      });
      setTourEnabled(settings.automatic_tour_enabled);
    } catch (error) {
      setTourError(
        error instanceof Error ? error.message : 'Unable to save tour settings.'
      );
    } finally {
      setTourSettingsSaving(false);
    }
  }

  function handleReplayTour() {
    if (!user) return;
    setTourError('');
    if (!requestWorkspaceTour(user.id, true)) {
      setTourError('Unable to prepare the tour in this browser session.');
      return;
    }
    router.push(workspaceHref);
  }

  return (
    <AppShell
      user={user}
      onLogout={logout}
      title="Profile & Settings"
      subtitle="Manage your profile display, appearance, and workspace onboarding tour."
      actions={
        <Link
          href={workspaceHref}
          className="rounded-lg border border-resolvedesk-border bg-white px-3 py-1.5 text-xs font-semibold text-resolvedesk-navy hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Back to Workspace
        </Link>
      }
    >
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Profile Card */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface"
        >
          <div className="mb-5 flex items-center justify-between gap-4 border-b border-slate-100 pb-4 dark:border-dark-border">
            <div>
              <h2 className="font-display text-base font-bold text-resolvedesk-navy dark:text-white">
                Profile Information
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Update your display name and profile photo preview.
              </p>
            </div>
            <span className="rounded-full bg-resolvedesk-sky-bg px-3 py-1 text-xs font-semibold uppercase tracking-wide text-resolvedesk-sky-text dark:bg-sky-950/70 dark:text-sky-300">
              {user.role}
            </span>
          </div>

          <div className="mb-6 flex flex-wrap items-center gap-5">
            {avatarPreview ? (
              <img
                src={avatarPreview}
                alt={displayName || user.full_name}
                className="h-16 w-16 rounded-full border border-resolvedesk-border object-cover dark:border-dark-border"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-resolvedesk-navy font-display text-lg font-bold text-white dark:bg-resolvedesk-sky dark:text-resolvedesk-navy">
                {initials || 'RD'}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-lg border border-resolvedesk-border bg-white px-3 py-1.5 text-xs font-semibold text-resolvedesk-navy hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Upload Photo
                </button>
                {avatarPreview && (
                  <button
                    type="button"
                    onClick={() => setAvatarPreview(null)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                PNG, JPG, or WEBP up to 2 MB (preview saved locally in browser).
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleAvatarSelect(e.target.files?.[0])}
              />
            </div>
          </div>

          {avatarError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-resolvedesk-crimson-bg px-3 py-2 text-xs font-medium text-resolvedesk-crimson-text dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
              {avatarError}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="display-name"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Display Name
              </label>
              <input
                id="display-name"
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud/50 px-3 py-2 text-sm text-resolvedesk-navy focus:border-resolvedesk-sky focus:bg-white focus:outline-none dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="account-email"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Email Address
              </label>
              <input
                id="account-email"
                type="email"
                disabled
                value={user.email}
                className="w-full rounded-lg border border-resolvedesk-border bg-slate-100 px-3 py-2 text-sm text-slate-500 dark:border-dark-border dark:bg-dark-elevated/50 dark:text-slate-400"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-dark-border">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {savedNotice ? (
                <span className="font-semibold text-resolvedesk-emerald-text dark:text-emerald-300">
                  {savedNotice}
                </span>
              ) : (
                <span>
                  Account status:{' '}
                  <strong className="text-resolvedesk-navy dark:text-slate-200">
                    {user.is_active ? 'Active' : 'Inactive'}
                  </strong>
                </span>
              )}
            </div>
            <button
              type="submit"
              className="rounded-lg bg-resolvedesk-navy px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
            >
              Save Profile
            </button>
          </div>
        </form>

        {/* Appearance Card */}
        <div className="rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-resolvedesk-navy dark:text-white">
                Appearance
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Choose your preferred ResolveDesk color mode. Saved automatically in your browser.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-resolvedesk-border bg-resolvedesk-cloud p-1 dark:border-dark-border dark:bg-dark-elevated">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  theme === 'light'
                    ? 'bg-white text-resolvedesk-navy shadow-sm'
                    : 'text-slate-500 hover:text-resolvedesk-navy dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Light Mode
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  theme === 'dark'
                    ? 'bg-resolvedesk-navy text-white shadow-sm dark:bg-resolvedesk-sky dark:text-resolvedesk-navy'
                    : 'text-slate-500 hover:text-resolvedesk-navy dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                Dark Mode
              </button>
            </div>
          </div>
        </div>

        {/* Guided Onboarding Tour Card */}
        <div className="rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-bold text-resolvedesk-navy dark:text-white">
                  Workspace Guided Tour
                </h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    tourEnabled
                      ? 'bg-resolvedesk-emerald-bg text-resolvedesk-emerald-text dark:bg-emerald-950/70 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-dark-elevated dark:text-slate-300'
                  }`}
                >
                  {tourEnabled ? 'Automatic On' : 'Automatic Off'}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Choose whether the walkthrough starts after each successful login. This preference
                applies only to your account.
              </p>
              <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={tourEnabled}
                  disabled={tourSettingsLoading || tourSettingsSaving || Boolean(tourError)}
                  onChange={(event) => handleTourPreferenceChange(event.target.checked)}
                  className="h-4 w-4 rounded border-resolvedesk-border text-resolvedesk-sky focus:ring-resolvedesk-sky"
                />
                Enable Automatic Guide Tour
                {tourSettingsSaving && <span className="text-slate-400">Saving...</span>}
              </label>
              {tourError && (
                <p role="alert" className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {tourError}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleReplayTour}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-resolvedesk-border bg-white px-4 py-2 text-xs font-semibold text-resolvedesk-navy transition-colors hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <svg className="h-4 w-4 text-resolvedesk-sky" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
              </svg>
              Restart Tour
            </button>
          </div>
        </div>

        {/* Account Metadata Card */}
        <div className="rounded-xl border border-resolvedesk-border bg-white p-6 shadow-sm dark:border-dark-border dark:bg-dark-surface">
          <h2 className="mb-3 font-display text-sm font-bold text-resolvedesk-navy dark:text-white">
            Account Details
          </h2>
          <dl className="grid gap-3 text-xs sm:grid-cols-2">
            <div className="rounded-lg bg-resolvedesk-cloud/70 p-3 dark:bg-dark-elevated">
              <dt className="text-slate-500 dark:text-slate-400">Account ID</dt>
              <dd className="mt-0.5 truncate font-mono font-medium text-resolvedesk-navy dark:text-slate-200">
                {user.id}
              </dd>
            </div>
            <div className="rounded-lg bg-resolvedesk-cloud/70 p-3 dark:bg-dark-elevated">
              <dt className="text-slate-500 dark:text-slate-400">Member Since</dt>
              <dd className="mt-0.5 font-medium text-resolvedesk-navy dark:text-slate-200">
                {new Date(user.created_at).toLocaleDateString()}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </AppShell>
  );
}
