import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface AuthBannerProps {
  /** `error` uses the credentials alert frame; `status` uses the confirmation frame. */
  tone: 'error' | 'status';
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  /** Optional call to action rendered below the message (status banners only). */
  action?: ReactNode;
  /** Overrides the live-region role. Defaults to `alert` for errors and `status` otherwise. */
  role?: 'alert' | 'status';
  className?: string;
}

/** Inline alert / confirmation banner shared by the authentication screens. */
export function AuthBanner({
  tone,
  icon: Icon,
  title,
  children,
  action,
  role,
  className,
}: AuthBannerProps) {
  if (tone === 'error') {
    return (
      <div
        role={role ?? 'alert'}
        className={cn(
          'flex items-start gap-2.5 rounded border border-primary/40 bg-surface-elevated p-3.5',
          className,
        )}
      >
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-label-sm text-on-surface">{title}</span>
          <span className="font-body text-body-sm text-on-surface-variant">{children}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      role={role ?? 'status'}
      className={cn(
        'flex flex-col gap-3 rounded border border-outline bg-surface-elevated p-4',
        className,
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          <span className="font-label text-label-sm text-on-surface">{title}</span>
          <span className="font-body text-body-sm text-on-surface-variant">{children}</span>
        </div>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
