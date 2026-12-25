import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

export type IconButtonVariant = 'secondary' | 'primary' | 'ghost';
export type IconButtonSize = 'sm' | 'md' | 'lg';

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Lucide icon shown inside the button. */
  icon: LucideIcon;
  /** Required accessible name for the icon-only button. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  loading?: boolean;
  /** Shows the unread indicator dot used by the Stitch design. */
  showBadge?: boolean;
}

const base =
  'relative inline-flex shrink-0 items-center justify-center rounded transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-[0.97] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 max-sm:min-h-11 max-sm:min-w-11';

const variants: Record<IconButtonVariant, string> = {
  secondary:
    'border border-outline bg-surface text-on-surface-variant hover:bg-surface-elevated hover:text-on-surface',
  primary: 'border border-primary bg-primary text-on-primary hover:border-primary-hover hover:bg-primary-hover',
  ghost: 'text-on-surface-variant hover:bg-surface-elevated hover:text-on-surface',
};

const sizes: Record<IconButtonSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-10 w-10',
};

const iconSizes: Record<IconButtonSize, string> = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-4 w-4',
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    icon: Icon,
    label,
    variant = 'secondary',
    size = 'md',
    loading = false,
    showBadge = false,
    disabled,
    className,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], className)}
      {...rest}
    >
      {loading ? (
        <LoaderCircle
          className={cn('shrink-0 animate-spin-mono', iconSizes[size])}
          aria-hidden="true"
        />
      ) : (
        <Icon className={cn('shrink-0', iconSizes[size])} aria-hidden="true" />
      )}
      {showBadge ? (
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 inline-block h-2 w-2 rounded-full bg-primary"
        />
      ) : null}
    </button>
  );
});
