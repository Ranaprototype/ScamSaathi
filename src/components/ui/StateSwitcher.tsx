import { cn } from '@/lib/cn';

export interface StateSwitcherOption {
  value: string;
  label: string;
}

export interface StateSwitcherProps {
  options: StateSwitcherOption[];
  value: string;
  onChange: (value: string) => void;
  /** Short prefix shown before the options, e.g. "State:" or "View:". */
  label?: string;
  ariaLabel: string;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Design-reference testing control from the Stitch exports.
 * It only changes the preview state of a screen. It is not production navigation.
 */
export function StateSwitcher({
  options,
  value,
  onChange,
  label,
  ariaLabel,
  size = 'sm',
  className,
}: StateSwitcherProps) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('flex flex-wrap items-center gap-1.5', className)}
    >
      {label ? (
        <span className="mr-0.5 font-label text-label-sm text-on-surface-variant">{label}</span>
      ) : null}

      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'whitespace-nowrap rounded border font-label text-label-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-sm:min-h-11',
              size === 'sm' ? 'px-2 py-1' : 'px-2.5 py-1',
              isActive
                ? 'border-primary bg-primary text-on-primary'
                : 'border-outline bg-surface text-on-surface-variant hover:bg-surface-elevated hover:text-on-surface',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
