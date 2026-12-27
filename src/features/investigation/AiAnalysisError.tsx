import { CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';
import { investigationCopy } from '@/data/demoInvestigation';

export interface AiAnalysisErrorProps {
  message: string;
  requestId?: string;
  submitting: boolean;
  onRetry: () => void;
}

/** Honest error state for a failed AI analysis request, with manual retry. */
export function AiAnalysisError({
  message,
  requestId,
  submitting,
  onRetry,
}: AiAnalysisErrorProps) {
  const copy = investigationCopy.aiError;

  return (
    <div
      id="ai-analysis-error"
      role="alert"
      className="flex flex-col justify-between gap-4 rounded-md border border-primary/40 bg-surface-elevated p-4 sm:flex-row sm:items-start"
    >
      <div className="flex min-w-0 items-start gap-3">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <h2 className="font-title text-title-sm font-semibold text-on-surface">
            {copy.heading}
          </h2>
          <p
            id="ai-analysis-error-message"
            className="break-words font-body text-body-sm leading-relaxed text-on-surface"
          >
            {message}
          </p>
          {requestId ? (
            <p className="break-all font-body text-body-sm text-on-surface-variant">
              {copy.referencePrefix}
              <span className="font-mono text-mono-sm">{requestId}</span>
            </p>
          ) : null}
          <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
            {copy.noFallbackNote}
          </p>
        </div>
      </div>

      <Button
        id="ai-analysis-retry-btn"
        type="button"
        variant="secondary"
        size="md"
        loading={submitting}
        loadingText={copy.retryingLabel}
        leftIcon={<RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />}
        onClick={onRetry}
        className="shrink-0 max-lg:min-h-11"
      >
        {copy.retryLabel}
      </Button>
    </div>
  );
}
