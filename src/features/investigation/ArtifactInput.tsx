import { CircleAlert, CircleCheck } from 'lucide-react';
import { cn } from '@/lib/cn';
import {
  investigationCopy,
  phoneCountryOptions,
  type InvestigationErrors,
  type InvestigationField,
  type InvestigationFormValues,
  type InvestigationMode,
} from '@/data/demoInvestigation';
import { getUrlFormatState } from '@/lib/investigationValidation';

export interface ArtifactInputProps {
  mode: InvestigationMode;
  values: InvestigationFormValues;
  errors: InvestigationErrors;
  onChange: (field: InvestigationField, value: string) => void;
}

const controlBase =
  'w-full rounded border border-outline bg-surface text-on-surface placeholder-on-surface-variant transition-colors duration-state-change focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary aria-[invalid=true]:border-primary';

const fieldLabelClass = 'font-title text-title-sm text-on-surface';
const helperClass = 'font-body text-body-sm text-on-surface-variant';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 font-body text-body-sm text-on-surface"
    >
      <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

function UrlPanel({
  values,
  errors,
  onChange,
}: Omit<ArtifactInputProps, 'mode'>) {
  const formatState = getUrlFormatState(values.url);
  const error = errors.url;
  const badgeText =
    formatState === 'valid'
      ? investigationCopy.url.badgeValid
      : formatState === 'invalid'
        ? investigationCopy.url.badgeInvalid
        : investigationCopy.url.badgeIdle;

  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-gutter-xs">
        <label htmlFor="url-input" className={cn(fieldLabelClass, 'min-w-0')}>
          {investigationCopy.url.label}
        </label>
        <span
          id="url-validation-badge"
          aria-live="polite"
          className={cn(
            'shrink-0 text-right font-label text-label-sm',
            formatState === 'valid'
              ? 'font-medium text-on-surface'
              : 'text-on-surface-variant',
          )}
        >
          {badgeText}
        </span>
      </div>

      <div className="relative">
        <input
          id="url-input"
          name="url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder={investigationCopy.url.placeholder}
          value={values.url}
          onChange={(event) => onChange('url', event.target.value)}
          aria-required="true"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'url-input-error url-helper' : 'url-helper'}
          className={cn(
            controlBase,
            'h-11 pl-gutter-md pr-10 font-mono text-mono-md',
          )}
        />
        {formatState === 'valid' ? (
          <span
            id="url-status-icon"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant"
          >
            <CircleCheck className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>

      <FieldError id="url-input-error" message={error} />

      <p id="url-helper" className={helperClass}>
        {investigationCopy.url.helper}
      </p>
    </div>
  );
}

function MessagePanel({
  values,
  errors,
  onChange,
}: Omit<ArtifactInputProps, 'mode'>) {
  const error = errors.message;
  const maxLength = investigationCopy.message.maxLength;

  return (
    <div className="flex flex-col gap-gutter-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-gutter-xs">
        <label htmlFor="message-input" className={cn(fieldLabelClass, 'min-w-0')}>
          {investigationCopy.message.label}
        </label>
        <span
          id="message-char-count"
          className="shrink-0 whitespace-nowrap font-mono text-mono-sm tabular-nums text-on-surface-variant"
        >
          {`${values.message.length.toLocaleString('en-US')}${investigationCopy.message.counterSuffix}`}
        </span>
      </div>

      <textarea
        id="message-input"
        name="message"
        rows={6}
        maxLength={maxLength}
        placeholder={investigationCopy.message.placeholder}
        value={values.message}
        onChange={(event) => onChange('message', event.target.value)}
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'message-input-error message-helper' : 'message-helper'}
        className={cn(
          controlBase,
          'min-h-[132px] resize-y p-gutter-md font-body text-body-md leading-relaxed',
        )}
      />

      <FieldError id="message-input-error" message={error} />

      <p id="message-helper" className={helperClass}>
        {investigationCopy.message.helper}
      </p>
    </div>
  );
}

function PhonePanel({
  values,
  errors,
  onChange,
}: Omit<ArtifactInputProps, 'mode'>) {
  const error = errors.phone;

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="flex flex-col gap-gutter-sm">
        <label htmlFor="phone-input" className={fieldLabelClass}>
          {investigationCopy.phone.label}
        </label>

        <div className="flex flex-col gap-gutter-sm sm:flex-row">
          <select
            id="phone-country"
            name="phoneCountry"
            aria-label={investigationCopy.phone.countryLabel}
            value={values.phoneCountry}
            onChange={(event) => onChange('phoneCountry', event.target.value)}
            className={cn(
              controlBase,
              'h-11 px-gutter-md font-mono text-mono-sm sm:w-40',
            )}
          >
            {phoneCountryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <input
            id="phone-input"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            placeholder={investigationCopy.phone.placeholder}
            value={values.phone}
            onChange={(event) => onChange('phone', event.target.value)}
            aria-required="true"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'phone-input-error' : undefined}
            className={cn(
              controlBase,
              'h-11 w-full min-w-0 px-gutter-md font-mono text-mono-md sm:w-auto sm:flex-1',
            )}
          />
        </div>

        <FieldError id="phone-input-error" message={error} />
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <label htmlFor="phone-context" className="font-label text-label-md text-on-surface">
          {investigationCopy.phone.contextLabel}
        </label>
        <input
          id="phone-context"
          name="phoneContext"
          type="text"
          autoComplete="off"
          placeholder={investigationCopy.phone.contextPlaceholder}
          value={values.phoneContext}
          onChange={(event) => onChange('phoneContext', event.target.value)}
          className={cn(
            controlBase,
            'h-10 px-gutter-md font-body text-body-sm max-sm:min-h-11',
          )}
        />
      </div>
    </div>
  );
}

function EmailPanel({
  values,
  errors,
  onChange,
}: Omit<ArtifactInputProps, 'mode'>) {
  const senderError = errors.emailSender;

  return (
    <div className="flex flex-col gap-gutter-md">
      <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="email-sender" className={fieldLabelClass}>
            {investigationCopy.email.senderLabel}
          </label>
          <input
            id="email-sender"
            name="emailSender"
            type="email"
            inputMode="email"
            autoComplete="off"
            spellCheck={false}
            placeholder={investigationCopy.email.senderPlaceholder}
            value={values.emailSender}
            onChange={(event) => onChange('emailSender', event.target.value)}
            aria-invalid={senderError ? true : undefined}
            aria-describedby={senderError ? 'email-sender-error' : undefined}
            className={cn(
              controlBase,
              'h-10 px-gutter-md font-mono text-mono-sm max-sm:min-h-11',
            )}
          />
          <FieldError id="email-sender-error" message={senderError} />
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <label htmlFor="email-subject" className={fieldLabelClass}>
            {investigationCopy.email.subjectLabel}
          </label>
          <input
            id="email-subject"
            name="emailSubject"
            type="text"
            autoComplete="off"
            placeholder={investigationCopy.email.subjectPlaceholder}
            value={values.emailSubject}
            onChange={(event) => onChange('emailSubject', event.target.value)}
            className={cn(
              controlBase,
              'h-10 px-gutter-md font-body text-body-sm max-sm:min-h-11',
            )}
          />
        </div>
      </div>

      <div className="flex flex-col gap-gutter-xs">
        <label htmlFor="email-body" className={fieldLabelClass}>
          {investigationCopy.email.bodyLabel}
        </label>
        <textarea
          id="email-body"
          name="emailBody"
          rows={5}
          placeholder={investigationCopy.email.bodyPlaceholder}
          value={values.emailBody}
          onChange={(event) => onChange('emailBody', event.target.value)}
          className={cn(
            controlBase,
            'min-h-[120px] resize-y p-gutter-md font-body text-body-sm leading-relaxed',
          )}
        />
      </div>
    </div>
  );
}

/**
 * Renders the active artifact field panel. All panels are mounted inside the shared Tabs
 * primitive so each tab is associated with an accessible tabpanel, while hidden panels stay
 * inert through the `hidden` attribute.
 */
export function ArtifactInput({ mode, values, errors, onChange }: ArtifactInputProps) {
  const shared = { values, errors, onChange };

  if (mode === 'url') return <UrlPanel {...shared} />;
  if (mode === 'message') return <MessagePanel {...shared} />;
  if (mode === 'phone') return <PhonePanel {...shared} />;
  return <EmailPanel {...shared} />;
}
