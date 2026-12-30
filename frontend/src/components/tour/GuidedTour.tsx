'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { requestWorkspaceTour } from '@/lib/apiClient';
import { UserRole } from '@/types/helpdesk';

export interface TourStep {
  id: string;
  target?: string;
  nextRouteSelector?: string;
  returnToWorkspace?: string;
  title: string;
  description: string;
}

const TOUR_STEPS_BY_ROLE: Record<UserRole, TourStep[]> = {
  customer: [
    {
      id: 'new-ticket',
      target: '[data-tour="new-ticket-cta"]',
      title: 'Submit a New Ticket',
      description:
        'Start a support request here. Add a clear description and choose a priority so our team can respond quickly.',
    },
    {
      id: 'ticket-filters',
      target: '[data-tour="queue-filters"]',
      title: 'Find a Ticket',
      description:
        'Search by ticket number, title, or category, or filter your list by status.',
    },
    {
      id: 'ticket-list',
      target: '[data-tour="ticket-list"]',
      title: 'Follow Your Requests',
      description:
        'Open one of your requests to review its status and timeline. Continue to the first ticket for a quick look at replies and attachments.',
      nextRouteSelector: '[data-tour="ticket-list"] a[href]',
    },
    {
      id: 'ticket-reply',
      target: '[data-tour="reply-area"]',
      title: 'Reply & Attach Files',
      description:
        'Reply to your support agent here and attach screenshots or documents to your request.',
      returnToWorkspace: '/customer',
    },
  ],
  agent: [
    {
      id: 'status-tabs',
      target: '[data-tour="status-tabs"]',
      title: 'Status Tabs',
      description:
        'Switch between ticket statuses to focus on the work that needs your attention.',
    },
    {
      id: 'queue-filters',
      target: '[data-tour="queue-filters"]',
      title: 'Queue Filters & Search',
      description:
        'Narrow the queue by search text, priority, or assignee, including unassigned tickets and tickets assigned to you.',
    },
    {
      id: 'ticket-list',
      target: '[data-tour="ticket-list"]',
      title: 'Work a Ticket',
      description:
        'Open a ticket to review its history, assign an agent, and update its status. Continue to the first ticket to see the collaboration tools.',
      nextRouteSelector: '[data-tour="ticket-list"] a[href]',
    },
    {
      id: 'internal-notes',
      target: '[data-tour="reply-area"]',
      title: 'Collaborate with Internal Notes',
      description:
        'Use Internal note in the reply area to share private agent-only context that customers cannot see.',
      returnToWorkspace: '/agent',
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

interface GuidedTourProps {
  role: UserRole;
  userId: string;
  open: boolean;
  initialStepIndex?: number;
  onClose: () => void;
}

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PADDING = 8;

export function GuidedTour({
  role,
  userId,
  open,
  initialStepIndex = 0,
  onClose,
}: GuidedTourProps) {
  const router = useRouter();
  const steps = TOUR_STEPS_BY_ROLE[role] || [];
  const [stepIndex, setStepIndex] = useState(initialStepIndex);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [tooltipHeight, setTooltipHeight] = useState(220);
  const [ticketNavigationLoading, setTicketNavigationLoading] = useState(false);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const currentStep = steps[stepIndex];

  const markSeenAndClose = useCallback(() => {
    setStepIndex(0);
    onClose();
  }, [onClose]);

  const navigateToTicketDetail = useCallback(() => {
    const href = currentStep?.nextRouteSelector
      ? document
          .querySelector<HTMLAnchorElement>(currentStep.nextRouteSelector)
          ?.getAttribute('href')
      : null;
    const expectedPrefix = role === 'customer' ? '/customer/tickets/' : '/agent/tickets/';
    if (!href || !href.startsWith(expectedPrefix)) {
      markSeenAndClose();
      return;
    }

    requestWorkspaceTour(userId, true, stepIndex + 1);
    router.push(href);
  }, [currentStep, markSeenAndClose, role, router, stepIndex, userId]);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      setRect(null);
      return;
    }

    let frame = 0;
    let hasScrolledToTarget = false;
    let observedTarget: HTMLElement | null = null;

    function scheduleMeasure() {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    }

    const resizeObserver = new ResizeObserver(scheduleMeasure);

    function measure() {
      const selector = currentStep?.target;
      if (!selector) {
        setRect(null);
        return;
      }

      const el = document.querySelector<HTMLElement>(selector);
      if (!el) {
        if (observedTarget) {
          resizeObserver.unobserve(observedTarget);
          observedTarget = null;
        }
        setRect(null);
        return;
      }

      if (el !== observedTarget) {
        if (observedTarget) resizeObserver.unobserve(observedTarget);
        observedTarget = el;
        resizeObserver.observe(el);
      }

      if (!hasScrolledToTarget) {
        hasScrolledToTarget = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      const box = el.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) {
        setRect(null);
        return;
      }

      const width = Math.min(box.width + PADDING * 2, window.innerWidth - 16);
      const height = Math.min(box.height + PADDING * 2, window.innerHeight - 16);
      setRect({
        top: Math.max(8, Math.min(box.top - PADDING, window.innerHeight - height - 8)),
        left: Math.max(8, Math.min(box.left - PADDING, window.innerWidth - width - 8)),
        width,
        height,
      });
    }

    measure();
    const mutationObserver = new MutationObserver(scheduleMeasure);
    mutationObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'style'],
      childList: true,
      subtree: true,
    });
    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);

    return () => {
      window.cancelAnimationFrame(frame);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
    };
  }, [currentStep?.target, open, stepIndex]);

  useEffect(() => {
    if (!open || !currentStep?.nextRouteSelector) {
      setTicketNavigationLoading(false);
      return;
    }

    const ticketList = document.querySelector<HTMLElement>('[data-tour="ticket-list"]');
    if (!ticketList) {
      setTicketNavigationLoading(false);
      return;
    }
    const list = ticketList;

    function updateLoadingState() {
      setTicketNavigationLoading(list.getAttribute('aria-busy') === 'true');
    }

    updateLoadingState();
    const observer = new MutationObserver(updateLoadingState);
    observer.observe(list, {
      attributes: true,
      attributeFilter: ['aria-busy'],
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [currentStep?.nextRouteSelector, open, stepIndex]);

  useEffect(() => {
    if (!open || !tooltipRef.current) return;
    const resizeObserver = new ResizeObserver(([entry]) => {
      setTooltipHeight(entry.contentRect.height);
    });
    resizeObserver.observe(tooltipRef.current);
    return () => resizeObserver.disconnect();
  }, [open, stepIndex]);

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
  const backdropAreas = rect
    ? [
        { top: 0, left: 0, width: window.innerWidth, height: rect.top },
        {
          top: rect.top + rect.height,
          left: 0,
          width: window.innerWidth,
          height: Math.max(0, window.innerHeight - rect.top - rect.height),
        },
        { top: rect.top, left: 0, width: rect.left, height: rect.height },
        {
          top: rect.top,
          left: rect.left + rect.width,
          width: Math.max(0, window.innerWidth - rect.left - rect.width),
          height: rect.height,
        },
      ]
    : [];

  // Compute safe tooltip position near the highlighted element (or centered fallback)
  let tooltipStyle: React.CSSProperties = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)',
  };

  if (rect && typeof window !== 'undefined') {
    const tooltipWidth = Math.min(340, window.innerWidth - 32);
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const preferTop =
      spaceBelow < tooltipHeight + 24 && rect.top >= tooltipHeight + 24;

    const idealLeft = rect.left;
    const clampedLeft = Math.max(
      16,
      Math.min(idealLeft, window.innerWidth - tooltipWidth - 16)
    );

    tooltipStyle = {
      width: tooltipWidth,
      left: clampedLeft,
      top: preferTop
        ? rect.top - 12
        : Math.min(
            rect.top + rect.height + 12,
            Math.max(16, window.innerHeight - tooltipHeight - 16)
          ),
      maxHeight: 'calc(100vh - 2rem)',
      overflowY: 'auto',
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

      {rect &&
        backdropAreas.map((area, index) => (
          <div
            key={index}
            className="fixed bg-slate-950/60 backdrop-blur-[1px]"
            style={area}
            onClick={markSeenAndClose}
          />
        ))}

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
        ref={tooltipRef}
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
                disabled={Boolean(currentStep.nextRouteSelector && ticketNavigationLoading)}
                onClick={() => {
                  if (currentStep.returnToWorkspace) {
                    requestWorkspaceTour(userId, true, stepIndex - 1);
                    router.push(currentStep.returnToWorkspace);
                  } else {
                    setStepIndex((i) => Math.max(0, i - 1));
                  }
                }}
                className="rounded-lg border border-resolvedesk-border bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-resolvedesk-cloud dark:border-dark-border dark:bg-dark-elevated dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Back
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (currentStep.nextRouteSelector) {
                  navigateToTicketDetail();
                } else if (isLast) {
                  markSeenAndClose();
                } else {
                  setStepIndex((i) => Math.min(steps.length - 1, i + 1));
                }
              }}
              className="rounded-lg bg-resolvedesk-navy px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#173a5c] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400"
            >
              {currentStep.nextRouteSelector && ticketNavigationLoading
                ? 'Loading tickets...'
                : currentStep.nextRouteSelector
                  ? 'Open Ticket'
                : isLast
                  ? 'Finish'
                  : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
