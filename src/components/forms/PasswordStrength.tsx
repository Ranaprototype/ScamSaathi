import { PASSWORD_REQUIREMENTS, evaluatePassword } from '@/lib/password';
import { cn } from '@/lib/cn';

/** Strength summary for the right side of a password field label. */
export function PasswordStrengthLabel({ password }: { password: string }) {
  const { label } = evaluatePassword(password);
  return (
    <span aria-live="polite" className="font-label text-label-sm text-on-surface-variant">
      {label}
    </span>
  );
}

export interface PasswordStrengthProps {
  password: string;
  /** Shows the four-segment strength meter used on the Set New Password screen. */
  showMeter?: boolean;
  className?: string;
}

/**
 * Password requirement checklist shared by registration and password reset.
 * Each item reflects one of the four approved security requirements in real time.
 */
export function PasswordStrength({ password, showMeter = false, className }: PasswordStrengthProps) {
  const { results, score } = evaluatePassword(password);

  return (
    <div className={cn('flex flex-col', className)}>
      {showMeter ? (
        <div className="grid grid-cols-4 gap-1.5 pb-2" aria-hidden="true" data-password-meter>
          {[0, 1, 2, 3].map((index) => (
            <span
              key={index}
              data-filled={index < score ? 'true' : 'false'}
              className={cn('h-1 rounded-full', index < score ? 'bg-primary' : 'bg-outline')}
            />
          ))}
        </div>
      ) : null}

      <ul aria-label="Password requirements" className="grid grid-cols-2 gap-1.5">
        {PASSWORD_REQUIREMENTS.map((requirement) => {
          const met = results[requirement.key];
          return (
            <li
              key={requirement.key}
              data-requirement={requirement.key}
              data-met={met ? 'true' : 'false'}
              className={cn(
                'flex items-center gap-1.5 font-body text-body-sm',
                met ? 'font-medium text-on-surface' : 'text-on-surface-variant',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'h-1.5 w-1.5 shrink-0 rounded-full',
                  met ? 'bg-primary' : 'bg-outline',
                )}
              />
              <span>{requirement.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
