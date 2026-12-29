interface ResolveDeskLogoProps {
  subtitle?: string;
  size?: 'sm' | 'md';
}

/**
 * Interlocking geometric logo mark for ResolveDesk (Midnight Navy + Sky Blue).
 */
export function ResolveDeskLogo({ subtitle, size = 'md' }: ResolveDeskLogoProps) {
  const iconBox = size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-9 w-9 rounded-lg';

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div
        className={`${iconBox} flex items-center justify-center bg-resolvedesk-navy text-white shadow-sm dark:bg-resolvedesk-sky dark:text-resolvedesk-navy`}
      >
        <svg
          className={size === 'sm' ? 'h-5 w-5' : 'h-5 w-5'}
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          {/* Interlocking geometric diamond/frame mark representing resolved ticket routing */}
          <rect
            x="4"
            y="4"
            width="11"
            height="11"
            rx="3"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <rect
            x="9"
            y="9"
            width="11"
            height="11"
            rx="3"
            className="stroke-resolvedesk-sky dark:stroke-resolvedesk-navy"
            strokeWidth="2.2"
            fill="none"
          />
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div className="truncate font-display text-[15px] font-bold tracking-tight text-resolvedesk-navy dark:text-white">
          ResolveDesk
        </div>
        {subtitle && (
          <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
}
