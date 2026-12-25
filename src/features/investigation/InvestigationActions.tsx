import { Search } from 'lucide-react';
import { Button } from '@/components/ui';
import { investigationCopy } from '@/data/demoInvestigation';

export interface InvestigationActionsProps {
  submitting: boolean;
  onClear: () => void;
}

/**
 * Form footer note and actions. Submitting shows the approved Stitch loading state
 * ("Analyzing artifact...") on a disabled button, announces progress through a polite live
 * region, and is wired by the page to a simulated delay followed by synthetic results.
 */
export function InvestigationActions({ submitting, onClear }: InvestigationActionsProps) {
  return (
    <div className="flex flex-col justify-between gap-gutter-md border-t border-outline-subtle pt-gutter-sm sm:flex-row sm:items-center">
      <p className="text-balance font-body text-body-sm text-on-surface-variant">
        {investigationCopy.actions.disclaimer}
      </p>

      <div className="flex shrink-0 flex-wrap items-center gap-gutter-sm sm:justify-end">
        <Button
          id="clear-form-btn"
          type="button"
          variant="secondary"
          size="lg"
          onClick={onClear}
          disabled={submitting}
          className="!text-label-lg"
        >
          {investigationCopy.actions.clearLabel}
        </Button>
        <Button
          id="investigate-btn"
          type="submit"
          size="lg"
          loading={submitting}
          loadingText={investigationCopy.actions.loadingLabel}
          leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          className="!text-label-lg disabled:!opacity-80 sm:!px-gutter-xl"
        >
          {investigationCopy.actions.submitLabel}
        </Button>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {submitting ? investigationCopy.actions.loadingAnnouncement : ''}
      </p>
    </div>
  );
}
