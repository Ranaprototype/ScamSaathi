import { Checkbox } from '@/components/ui';
import { investigationCopy } from '@/data/demoInvestigation';

export interface AiMessageConsentProps {
  messageLength: number;
  consent: boolean;
  onConsentChange: (checked: boolean) => void;
  error?: string;
  disabled?: boolean;
  /** Phase 20: when translated text is chosen for analysis, label the input transparently. */
  inputKind?: 'original' | 'translated';
  targetLanguageLabel?: string;
}

/**
 * Explicit consent and transparency panel for real Sarvam AI message analysis.
 * Shown only in Message mode. It states what is sent, where it goes, that no automatic
 * redaction is applied, and that output is unverified AI assistance. When the user chooses
 * Sarvam Mayura translated text for analysis, this panel states that the translated text is
 * sent instead while the original message remains preserved as Observed Facts.
 */
export function AiMessageConsent({
  messageLength,
  consent,
  onConsentChange,
  error,
  disabled = false,
  inputKind = 'original',
  targetLanguageLabel,
}: AiMessageConsentProps) {
  const copy = investigationCopy.aiConsent;
  const isTranslated = inputKind === 'translated';
  const paragraphs = isTranslated ? copy.translatedParagraphs : copy.paragraphs;
  const processedPrefix = isTranslated
    ? copy.translatedProcessedPrefix
    : copy.processedPrefix;
  const processedSuffix = isTranslated ? copy.translatedProcessedSuffix : copy.processedSuffix;
  const checkboxLabel = isTranslated ? copy.translatedCheckboxLabel : copy.checkboxLabel;
  const characterLabel = `${messageLength.toLocaleString('en-US')} character${
    messageLength === 1 ? '' : 's'
  }`;

  return (
    <section
      aria-labelledby="ai-consent-heading"
      className="flex flex-col gap-3.5 rounded-md border border-outline bg-surface-elevated p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <h2 id="ai-consent-heading" className="font-title text-title-sm font-semibold text-on-surface">
          {copy.heading}
        </h2>
        <span className="rounded-sm border border-outline bg-surface px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
          {copy.tag}
        </span>
        {isTranslated ? (
          <span
            id="ai-consent-translated-tag"
            className="rounded-sm border border-outline bg-primary-container px-2 py-0.5 font-label text-label-sm text-on-primary-container"
          >
            Translated input
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 font-body text-body-sm leading-relaxed text-on-surface-variant">
        {isTranslated ? (
          <p
            id="ai-consent-translated-callout"
            className="rounded border border-outline bg-surface px-gutter-md py-gutter-sm text-on-surface"
          >
            {copy.translatedCallout}
          </p>
        ) : null}
        {paragraphs.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <p
          id="ai-consent-what-will-be-processed"
          className="rounded border border-outline bg-surface px-gutter-md py-gutter-sm text-on-surface"
        >
          {processedPrefix}
          <span className="font-medium">{characterLabel}</span>
          {isTranslated && targetLanguageLabel ? ` (${targetLanguageLabel})` : ''}
          {processedSuffix}
        </p>
      </div>

      <Checkbox
        id="ai-consent-checkbox"
        variant="boxed"
        align="start"
        checked={consent}
        disabled={disabled}
        onChange={(event) => onConsentChange(event.target.checked)}
        aria-describedby={error ? 'ai-consent-error' : 'ai-consent-what-will-be-processed'}
        aria-invalid={error ? true : undefined}
        label={checkboxLabel}
      />

      {error ? (
        <p
          id="ai-consent-error"
          role="alert"
          className="font-body text-body-sm text-on-surface"
        >
          {error}
        </p>
      ) : null}
    </section>
  );
}
