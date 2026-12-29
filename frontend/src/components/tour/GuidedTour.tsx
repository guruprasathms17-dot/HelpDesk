'use client';

import { useCallback, useEffect, useState } from 'react';
import { UserRole } from '@/types/helpdesk';

export interface TourStep {
  id: string;
  target?: string;
  title: string;
  description: string;
}

const TOUR_STEPS_BY_ROLE: Record<UserRole, TourStep[]> = {
  customer: [
    {
      id: 'new-ticket',
      target: '[data-tour="new-ticket"]',
      title: 'Submit a New Ticket',
      description:
        'Click here anytime to report an issue or submit a request. Pick a category and priority so our team can respond quickly.',
    },
    {
      id: 'my-tickets',
      target: '[data-tour="nav-customer"]',
      title: 'Track My Tickets',
      description:
        'Use My Tickets to view all your active and past requests, filter by status, and search by ticket number or title.',
    },
    {
      id: 'reply',
      target: '[data-tour="reply-area"]',
      title: 'Reply & Attach Files',
      description:
        'Open any ticket to reply to your support agent, upload screenshots or PDFs, and check the full status timeline.',
    },
  ],
  agent: [
    {
      id: 'queue-filters',
      target: '[data-tour="queue-filters"]',
      title: 'Queue Filters & Search',
      description:
        'Quickly narrow down tickets by search text, priority, or assignee (including Unassigned and Assigned to me).',
    },
    {
      id: 'status-controls',
      target: '[data-tour="status-tabs"]',
      title: 'Status Controls & Tabs',
      description:
        'Switch between status tabs with live counts here, and open any ticket card to run workflow transitions and assign agents.',
    },
    {
      id: 'internal-notes',
      target: '[data-tour="reply-area"]',
      title: 'Collaborate with Internal Notes',
      description:
        'Inside any ticket workspace, toggle "Internal note" before sending to leave private agent-only context hidden from customers.',
    },
  ],
  admin: [
    {
      id: 'kpi-overview',
      target: '[data-tour="kpi-cards"]',
      title: 'Live KPI Overview',
      description:
        'Monitor real-time counts for Total, Open / Pending, Resolved, and Closed tickets—plus overdue SLAs and unassigned work.',
    },
    {
      id: 'charts',
      target: '[data-tour="analytics-charts"]',
      title: 'Status & Category Breakdown',
      description:
        'Interactive charts visualize your current ticket distribution by status, category, and priority using live API data.',
    },
    {
      id: 'manage-users',
      target: '[data-tour="nav-admin-users"]',
      title: 'Manage Users & Roles',
      description:
        'Visit Manage Users to view all accounts and promote or update user roles between customer, agent, and admin.',
    },
  ],
};

export function getTourStorageKey(role: UserRole): string {
  return `helpdesk_pro_tour_seen_${role}`;
}

interface GuidedTourProps {
  role: UserRole;
  open: boolean;
  onClose: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;

export function GuidedTour({ role, open, onClose }: GuidedTourProps) {
  const steps = TOUR_STEPS_BY_ROLE[role] || [];
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<TargetRect | null>(null);

  const currentStep = steps[stepIndex];

  const markSeenAndClose = useCallback(() => {
    try {
      window.localStorage.setItem(getTourStorageKey(role), 'true');
    } catch {
      // ignore storage errors
    }
    setStepIndex(0);
    onClose();
  }, [onClose, role]);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      setRect(null);
      return;
    }

    function measure() {
      const selector = currentStep?.target;
      if (!selector) {
        setRect(null);
        return;
      }

      const el = document.querySelector(selector) as HTMLElement | null;
      if (!el) {
        setRect(null);
        return;
      }

      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) {
        setRect(null);
        return;
      }

      setRect({
        top: Math.max(8, box.top - PADDING),
        left: Math.max(8, box.left - PADDING),
        width: box.width + PADDING * 2,
        height: box.height + PADDING * 2,
      });
    }

    const timer = window.setTimeout(measure, 120);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [currentStep?.target, open, stepIndex]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') markSeenAndClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [markSeenAndClose, open]);

  if (!open || !currentStep) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  // Compute safe tooltip position near the highlighted element (or centered fallback)
  let tooltipStyle: React.CSSProperties = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  };

  if (rect && typeof window !== 'undefined') {
    const tooltipWidth = Math.min(340, window.innerWidth - 32);
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const preferTop = spaceBelow < 210 && rect.top > 210;

    const idealLeft = rect.left;
    const clampedLeft = Math.max(
      16,
      Math.min(idealLeft, window.innerWidth - tooltipWidth - 16)
    );

    tooltipStyle = {
      width: tooltipWidth,
      left: clampedLeft,
      top: preferTop
        ? Math.max(16, rect.top - 12)
        : Math.min(window.innerHeight - 16, rect.top + rect.height + 12),
      transform: preferTop ? 'translateY(-100%)' : 'none',
    };
  }

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="Guided onboarding tour"
    >
      {/* Dimmed backdrop when target isn't found on current view */}
      {!rect && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px] transition-opacity"
          onClick={markSeenAndClose}
        />
      )}

      {/* Spotlight cutout around the active target element */}
      {rect && (
        <div
          className="tour-spotlight pointer-events-none fixed rounded-xl border-2 border-resolvedesk-sky"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
          }}
        />
      )}

      {/* Click-outside layer to dismiss */}
      {rect && (
        <div
          className="fixed inset-0 bg-transparent"
          onClick={markSeenAndClose}
        />
      )}

      {/* Tooltip card */}
      <div
        className="tour-tooltip-enter fixed z-[60] w-[calc(100vw-2rem)] max-w-[340px] rounded-xl border border-resolvedesk-border bg-white p-5 shadow-2xl dark:border-dark-border dark:bg-dark-surface"
        style={tooltipStyle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="inline-flex items-center rounded-full bg-resolvedesk-sky-bg px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-resolvedesk-sky-text dark:bg-sky-950/80 dark:text-sky-300">
            Step {stepIndex + 1} of {steps.length}
          </span>
          <button
            type="button"
            onClick={markSeenAndClose}
            className="text-xs font-medium text-slate-400 hover:text-resolvedesk-navy dark:hover:text-slate-200"
          >
            Skip
          </button>
        </div>

        <h3 className="font-display text-base font-semibold text-resolvedesk-navy dark:text-white">
          {currentStep.title}
        </h3>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {currentStep.description}
        </p>

        {/* Progress dots */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {steps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-5 bg-resolvedesk-navy dark:bg-resolvedesk-sky'
                    : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="rounded-lg border border-resolvedesk-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  markSeenAndClose();
                } else {
                  setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                }
              }}
              className="rounded-lg bg-resolvedesk-navy px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
            >
              {isLast ? 'Finish' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
