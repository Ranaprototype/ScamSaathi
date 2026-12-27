/**
 * Analytics empty state shown when the selected date range and filter combination returns
 * no records. Includes a "Restore Default View" action that clears all filters.
 */

import { BarChart2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { EmptyState } from '@/components/ui';

export interface AnalyticsEmptyStateProps {
  onRestoreDefault: () => void;
}

export function AnalyticsEmptyState({ onRestoreDefault }: AnalyticsEmptyStateProps) {
  return (
    <EmptyState
      icon={BarChart2}
      title="Insufficient data for this selection"
      description="No workspace investigation records match the selected date range and filter combination. Adjust your filters or run a new investigation."
      action={
        <Button variant="primary" size="sm" onClick={onRestoreDefault}>
          Restore Default View
        </Button>
      }
      className="border border-outline rounded-md bg-surface p-12 text-center flex flex-col items-center gap-3 max-w-md mx-auto"
    />
  );
}
