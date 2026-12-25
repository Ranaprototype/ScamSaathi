import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface MobileRecordAction {
  label: string;
  onClick?: () => void;
  href?: string;
  icon?: LucideIcon;
  variant?: 'secondary' | 'primary';
  /** Highlighted state used when this record is selected (Stitch "Viewing"). */
  active?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

export interface MobileRecordCardProps {
  identifier?: ReactNode;
  meta?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  status?: ReactNode;
  /** Short value shown at the end of the footer row, e.g. "3 similar". */
  extra?: ReactNode;
  /** First action renders in the header; extra actions render in the footer. */
  actions?: MobileRecordAction[];
  active?: boolean;
  className?: string;
}

const actionBase =
  'inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded px-3 font-label text-label-sm font-medium transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-40 max-sm:min-h-11';

function actionClasses(action: MobileRecordAction): string {
  const isPrimary = action.active || action.variant === 'primary';
  return cn(
    actionBase,
    isPrimary
      ? 'border border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover'
      : 'border border-outline bg-surface text-on-surface hover:bg-surface-elevated',
    action.disabled && 'pointer-events-none opacity-40',
  );
}

function ActionContent({ action }: { action: MobileRecordAction }) {
  const Icon = action.icon;
  return (
    <>
      {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{action.label}</span>
    </>
  );
}

function RecordAction({ action }: { action: MobileRecordAction }) {
  const className = actionClasses(action);
  const label = action.ariaLabel ?? action.label;

  if (action.href && !action.disabled) {
    if (/^https?:\/\//.test(action.href)) {
      return (
        <a href={action.href} aria-label={label} className={className} onClick={action.onClick}>
          <ActionContent action={action} />
        </a>
      );
    }
    return (
      <Link to={action.href} aria-label={label} className={className} onClick={action.onClick}>
        <ActionContent action={action} />
      </Link>
    );
  }

  return (
    <button
      type="button"
      aria-label={label}
      disabled={action.disabled}
      onClick={action.onClick}
      className={className}
    >
      <ActionContent action={action} />
    </button>
  );
}

export function MobileRecordCard({
  identifier,
  meta,
  title,
  subtitle,
  status,
  extra,
  actions = [],
  active = false,
  className,
}: MobileRecordCardProps) {
  const primaryAction = actions[0];
  const secondaryActions = actions.slice(1);
  const hasHeader = Boolean(identifier || meta || primaryAction);
  const hasFooter = Boolean(status || extra || secondaryActions.length > 0);

  return (
    <article
      className={cn(
        'flex flex-col gap-gutter-sm rounded-md border p-gutter-lg transition-colors duration-state-change',
        active ? 'border-primary/40 bg-surface-elevated' : 'border-outline bg-surface',
        className,
      )}
    >
      {hasHeader ? (
        <div className="flex items-start justify-between gap-gutter-sm">
          <div className="flex min-w-0 flex-col gap-0.5">
            {identifier ? (
              <span className="font-mono text-mono-sm font-medium text-on-surface">{identifier}</span>
            ) : null}
            {meta ? (
              <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                {meta}
              </span>
            ) : null}
          </div>
          {primaryAction ? <RecordAction action={primaryAction} /> : null}
        </div>
      ) : null}

      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="font-body text-body-md font-medium leading-snug text-on-surface">{title}</h3>
        {subtitle ? (
          <span className="font-body text-body-sm text-on-surface-variant">{subtitle}</span>
        ) : null}
      </div>

      {hasFooter ? (
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-t border-outline-subtle pt-gutter-sm">
          <div className="flex flex-wrap items-center gap-1.5">{status}</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {extra ? (
              <span className="font-mono text-mono-sm tabular-nums text-on-surface-variant">
                {extra}
              </span>
            ) : null}
            {secondaryActions.map((action, index) => (
              <RecordAction key={index} action={action} />
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}
