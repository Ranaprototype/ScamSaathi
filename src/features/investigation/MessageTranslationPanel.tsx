import { ChevronDown, CircleAlert, Languages, RefreshCw } from 'lucide-react';
import { Button, Checkbox, Select } from '@/components/ui';
import {
  MAYURA_LANGUAGE_OPTIONS,
  NUMERALS_FORMAT_OPTIONS,
  OUTPUT_SCRIPT_OPTIONS,
  TRANSLATION_MODE_OPTIONS,
  translationCopy,
} from '@/data/translationCopy';
import { cn } from '@/lib/cn';
import type {
  MayuraLanguage,
  StoredTranslationResult,
  TranslationMode,
  TranslationNumeralsFormat,
  TranslationOutputScript,
} from '@/types/translation';
import {
  TranslationResultPanel,
  type AnalysisInputSource,
} from '@/features/investigation/TranslationResultPanel';

export interface TranslationErrorState {
  message: string;
  requestId?: string;
  retryable: boolean;
}

export interface MessageTranslationPanelProps {
  messageLength: number;
  targetLanguage: MayuraLanguage;
  mode: TranslationMode;
  outputScript: TranslationOutputScript | null;
  numeralsFormat: TranslationNumeralsFormat;
  consent: boolean;
  consentError?: string;
  error: TranslationErrorState | null;
  translating: boolean;
  analysisSubmitting: boolean;
  result: StoredTranslationResult | null;
  analysisInput: AnalysisInputSource;
  onTargetLanguageChange: (value: MayuraLanguage) => void;
  onModeChange: (value: TranslationMode) => void;
  onOutputScriptChange: (value: TranslationOutputScript | null) => void;
  onNumeralsFormatChange: (value: TranslationNumeralsFormat) => void;
  onConsentChange: (checked: boolean) => void;
  onTranslate: () => void;
  onRetry: () => void;
  onClearTranslation: () => void;
  onAnalysisInputChange: (value: AnalysisInputSource) => void;
}

const languageOptions = MAYURA_LANGUAGE_OPTIONS.map((option) => ({
  value: option.code,
  label: `${option.name} (${option.code})`,
}));

const modeOptions = TRANSLATION_MODE_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const outputScriptOptions = OUTPUT_SCRIPT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const numeralsOptions = NUMERALS_FORMAT_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

/**
 * Optional Mayura translation panel for Message mode. Translation requires its own explicit
 * consent, never runs automatically, keeps the original message unchanged, and never falls
 * back to a fabricated or demonstration translation.
 */
export function MessageTranslationPanel({
  messageLength,
  targetLanguage,
  mode,
  outputScript,
  numeralsFormat,
  consent,
  consentError,
  error,
  translating,
  analysisSubmitting,
  result,
  analysisInput,
  onTargetLanguageChange,
  onModeChange,
  onOutputScriptChange,
  onNumeralsFormatChange,
  onConsentChange,
  onTranslate,
  onRetry,
  onClearTranslation,
  onAnalysisInputChange,
}: MessageTranslationPanelProps) {
  const copy = translationCopy.panel;
  const consentCopy = translationCopy.consent;
  const errorCopy = translationCopy.error;
  const locked = translating || analysisSubmitting;

  return (
    <section
      id="translation-panel"
      aria-labelledby="translation-heading"
      className="flex flex-col gap-3.5 rounded-md border border-outline bg-surface-elevated p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <Languages className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <h2 id="translation-heading" className="font-title text-title-sm font-semibold text-on-surface">
          {copy.heading}
        </h2>
        <span className="rounded-sm border border-outline bg-surface px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
          {copy.tag}
        </span>
      </div>

      <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
        {copy.description}
      </p>

      <div className="flex flex-col gap-2">
        <Select
          id="translation-target-language"
          value={targetLanguage}
          disabled={locked}
          onChange={(event) => onTargetLanguageChange(event.target.value as MayuraLanguage)}
          label={copy.targetLabel}
          options={languageOptions}
          className="max-lg:min-h-11"
          containerClassName="min-w-0 sm:max-w-sm"
        />
        <p
          id="translation-language-note"
          className="font-body text-body-sm leading-relaxed text-on-surface-variant"
        >
          {copy.targetHint}
        </p>
      </div>

      <p
        id="translation-length-helper"
        className={cn(
          'font-body text-body-sm leading-relaxed',
          messageLength > 1000 ? 'font-medium text-on-surface' : 'text-on-surface-variant',
        )}
      >
        {copy.lengthHelper(messageLength)}
      </p>

      <details
        id="translation-advanced-options"
        className="group rounded border border-outline bg-surface"
      >
        <summary className="flex cursor-pointer list-none select-none items-center justify-between gap-2 rounded px-3 py-2 font-label text-label-sm text-on-surface transition-colors duration-150 hover:bg-surface-elevated max-lg:min-h-11 [&::-webkit-details-marker]:hidden">
          <span>{copy.advancedSummary}</span>
          <ChevronDown
            className="h-4 w-4 shrink-0 text-on-surface-variant transition-transform duration-150 group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="flex flex-col gap-3 border-t border-outline-subtle p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              id="translation-mode"
              label={copy.modeLabel}
              value={mode}
              disabled={locked}
              onChange={(event) => onModeChange(event.target.value as TranslationMode)}
              options={modeOptions}
              className="max-lg:min-h-11"
              containerClassName="min-w-0"
            />
            <Select
              id="translation-output-script"
              label={copy.outputScriptLabel}
              value={outputScript ?? ''}
              disabled={locked}
              onChange={(event) =>
                onOutputScriptChange(
                  event.target.value === ''
                    ? null
                    : (event.target.value as TranslationOutputScript),
                )
              }
              options={outputScriptOptions}
              className="max-lg:min-h-11"
              containerClassName="min-w-0"
            />
            <Select
              id="translation-numerals-format"
              label={copy.numeralsLabel}
              value={numeralsFormat}
              disabled={locked}
              onChange={(event) =>
                onNumeralsFormatChange(event.target.value as TranslationNumeralsFormat)
              }
              options={numeralsOptions}
              className="max-lg:min-h-11"
              containerClassName="min-w-0"
            />
          </div>
          <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
            {copy.advancedNote}
          </p>
        </div>
      </details>

      <div className="flex flex-col gap-2 font-body text-body-sm leading-relaxed text-on-surface-variant">
        <div id="translation-consent-explanation" className="flex flex-col gap-2">
          {consentCopy.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
        <Checkbox
          id="translation-consent-checkbox"
          variant="boxed"
          align="start"
          checked={consent}
          disabled={locked}
          onChange={(event) => onConsentChange(event.target.checked)}
          aria-describedby={
            consentError
              ? 'translation-consent-error'
              : 'translation-consent-explanation'
          }
          aria-invalid={consentError ? true : undefined}
          label={consentCopy.checkboxLabel}
          containerClassName="max-lg:[&>label]:min-h-11"
        />
        {consentError ? (
          <p
            id="translation-consent-error"
            role="alert"
            className="font-body text-body-sm text-on-surface"
          >
            {consentError}
          </p>
        ) : null}
      </div>

      {error ? (
        <div
          id="translation-error"
          role="alert"
          className="flex flex-col justify-between gap-4 rounded-md border border-primary/40 bg-surface p-4 sm:flex-row sm:items-start"
        >
          <div className="flex min-w-0 items-start gap-3">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
            <div className="flex min-w-0 flex-col gap-1.5">
              <h3 className="font-title text-title-sm font-semibold text-on-surface">
                {errorCopy.heading}
              </h3>
              <p
                id="translation-error-message"
                className="break-words font-body text-body-sm leading-relaxed text-on-surface [overflow-wrap:anywhere]"
              >
                {error.message}
              </p>
              {error.requestId ? (
                <p className="break-all font-body text-body-sm text-on-surface-variant">
                  {errorCopy.referencePrefix}
                  <span className="font-mono text-mono-sm">{error.requestId}</span>
                </p>
              ) : null}
              <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
                {errorCopy.noFallbackNote}
              </p>
            </div>
          </div>

          {error.retryable ? (
            <Button
              id="translation-retry-btn"
              type="button"
              variant="secondary"
              size="md"
              loading={translating}
              loadingText={errorCopy.retryingLabel}
              leftIcon={<RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />}
              onClick={onRetry}
              disabled={analysisSubmitting}
              className="shrink-0 max-lg:min-h-11"
            >
              {errorCopy.retryLabel}
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          id="translate-message-btn"
          type="button"
          variant="secondary"
          size="md"
          loading={translating}
          loadingText={copy.translatingLabel}
          leftIcon={<Languages className="h-4 w-4 shrink-0" aria-hidden="true" />}
          onClick={onTranslate}
          disabled={analysisSubmitting}
          className="max-lg:min-h-11 !text-label-md"
        >
          {copy.translateLabel}
        </Button>
        {result ? (
          <Button
            id="clear-translation-btn"
            type="button"
            variant="outline"
            size="md"
            onClick={onClearTranslation}
            disabled={locked}
            className="max-lg:min-h-11 !text-label-md"
          >
            {translationCopy.result.clearLabel}
          </Button>
        ) : null}
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {translating ? copy.translatingAnnouncement : ''}
      </p>

      {result ? (
        <TranslationResultPanel
          result={result}
          analysisInput={analysisInput}
          disabled={locked}
          onAnalysisInputChange={onAnalysisInputChange}
        />
      ) : null}
    </section>
  );
}
