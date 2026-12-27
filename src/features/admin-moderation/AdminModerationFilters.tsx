import { Search, ShieldAlert } from 'lucide-react';
import { Button, Input, Select } from '@/components/ui';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  adminModerationCopy,
  evidenceFilterOptions,
  hasActiveModerationFilters,
  moderationCategoryFilterOptions,
  moderationStatusFilterOptions,
  type ModerationQueueFilters,
} from '@/data/demoAdminModeration';

export interface AdminModerationFiltersProps {
  filters: ModerationQueueFilters;
  resultCount: number;
  totalCount: number;
  onChange: (patch: Partial<ModerationQueueFilters>) => void;
  onClear: () => void;
}

/**
 * Moderation queue search + Category / Evidence / Status filters from Stitch, plus the honest
 * separation notice, live result count, Clear filters control, and an explicit note that the
 * evidence status is demo-derived from synthetic fixture fields.
 */
export function AdminModerationFilters({
  filters,
  resultCount,
  totalCount,
  onChange,
  onClear,
}: AdminModerationFiltersProps) {
  const copy = adminModerationCopy.filters;
  const active = hasActiveModerationFilters(filters);
  const isCompactSearch = !useMediaQuery('(min-width: 640px)');

  return (
    <section aria-label={copy.ariaLabel} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-md border border-outline bg-surface-elevated p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            id="mod-search"
            type="search"
            aria-label={copy.searchAriaLabel}
            placeholder={isCompactSearch ? copy.mobileSearchPlaceholder : copy.searchPlaceholder}
            value={filters.q}
            onChange={(event) => onChange({ q: event.target.value })}
            leadingIcon={Search}
            inputSize="sm"
            autoComplete="off"
            spellCheck={false}
            containerClassName="min-w-0 flex-1"
            className="max-lg:min-h-11"
          />

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:shrink-0">
            <Select
              id="filter-category"
              aria-label={copy.categoryAriaLabel}
              inputSize="sm"
              options={moderationCategoryFilterOptions}
              value={filters.category}
              onChange={(event) => onChange({ category: event.target.value })}
              containerClassName="col-span-2 min-w-0 sm:col-span-1"
              className="max-lg:min-h-11"
            />
            <Select
              id="filter-evidence"
              aria-label={copy.evidenceAriaLabel}
              inputSize="sm"
              options={evidenceFilterOptions}
              value={filters.evidence}
              onChange={(event) => onChange({ evidence: event.target.value })}
              containerClassName="min-w-0"
              className="max-lg:min-h-11"
            />
            <Select
              id="filter-status"
              aria-label={copy.statusAriaLabel}
              inputSize="sm"
              options={moderationStatusFilterOptions}
              value={filters.status}
              onChange={(event) => onChange({ status: event.target.value })}
              containerClassName="min-w-0"
              className="max-lg:min-h-11"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <p className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{copy.notice}</span>
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">{copy.evidenceNote}</p>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-2 px-1 sm:flex-row sm:items-center">
        <span
          id="moderation-count-label"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="font-body text-body-sm tabular-nums text-on-surface-variant"
        >
          {copy.countPrefix}
          {resultCount}
          {copy.countMiddle}
          {totalCount}
          {copy.countSuffix}
        </span>

        {active ? (
          <Button
            id="moderation-clear-btn"
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClear}
            className="max-lg:min-h-11"
          >
            {copy.clearLabel}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
