import { Info, Search } from 'lucide-react';
import { Select } from '@/components/ui';
import {
  categoryFilterOptions,
  communityReportsCopy,
  dateFilterOptions,
  hasActiveCommunityReportFilters,
  languageFilterOptions,
  regionFilterOptions,
  statusFilterOptions,
  submissionFilterOptions,
  type CommunityReportFilters,
  type ReportSortDirection,
} from '@/data/demoCommunityReports';

export interface CommunityReportFiltersProps {
  filters: CommunityReportFilters;
  sort: ReportSortDirection;
  resultCount: number;
  totalCount: number;
  onChange: (patch: Partial<CommunityReportFilters>) => void;
  onSortChange: (direction: ReportSortDirection) => void;
  onClear: () => void;
}

/**
 * Community Reports search + six filters from Stitch, plus the honest separation notice, live
 * count, Clear filters control, and a minimal Sort control (newest / oldest first) added
 * because Phase 10 requires sorting while the Stitch design has no sort control.
 */
export function CommunityReportFilters({
  filters,
  sort,
  resultCount,
  totalCount,
  onChange,
  onSortChange,
  onClear,
}: CommunityReportFiltersProps) {
  const copy = communityReportsCopy.filters;
  const active = hasActiveCommunityReportFilters(filters);
  const selectContainer = 'min-w-0';

  return (
    <section aria-label={copy.ariaLabel} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-md border border-outline bg-surface-elevated p-4">
        <div className="relative min-w-0">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center text-on-surface-variant"
          >
            <Search className="h-4 w-4" />
          </span>
          <input
            id="report-search"
            type="search"
            aria-label={copy.searchAriaLabel}
            placeholder={copy.searchPlaceholder}
            value={filters.q}
            onChange={(event) => onChange({ q: event.target.value })}
            autoComplete="off"
            spellCheck={false}
            className="h-9 w-full rounded border border-outline bg-surface pl-9 pr-3 font-body text-body-sm text-on-surface transition-colors duration-state-change placeholder:text-on-surface-variant focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary max-sm:min-h-11"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <Select
            id="filter-category"
            aria-label={copy.selectAriaLabels.category}
            inputSize="sm"
            options={categoryFilterOptions}
            value={filters.category}
            onChange={(event) => onChange({ category: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-submission"
            aria-label={copy.selectAriaLabels.type}
            inputSize="sm"
            options={submissionFilterOptions}
            value={filters.type}
            onChange={(event) => onChange({ type: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-status"
            aria-label={copy.selectAriaLabels.status}
            inputSize="sm"
            options={statusFilterOptions}
            value={filters.status}
            onChange={(event) => onChange({ status: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-date"
            aria-label={copy.selectAriaLabels.date}
            inputSize="sm"
            options={dateFilterOptions}
            value={filters.date}
            onChange={(event) => onChange({ date: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-language"
            aria-label={copy.selectAriaLabels.language}
            inputSize="sm"
            options={languageFilterOptions}
            value={filters.language}
            onChange={(event) => onChange({ language: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-region"
            aria-label={copy.selectAriaLabels.region}
            inputSize="sm"
            options={regionFilterOptions}
            value={filters.region}
            onChange={(event) => onChange({ region: event.target.value })}
            containerClassName={selectContainer}
          />
        </div>
      </div>

      <div className="flex flex-col justify-between gap-2 px-1 sm:flex-row sm:items-center">
        <p className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <span>{copy.notice}</span>
        </p>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="report-sort"
              className="whitespace-nowrap font-label text-label-sm text-on-surface-variant"
            >
              {copy.sortLabel}
            </label>
            <select
              id="report-sort"
              aria-label={copy.sortAriaLabel}
              value={sort}
              onChange={(event) =>
                onSortChange(event.target.value === 'oldest' ? 'oldest' : 'newest')
              }
              className="h-8 rounded border border-outline bg-surface px-2 font-body text-body-sm text-on-surface transition-colors duration-state-change focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary max-sm:min-h-11"
            >
              <option value="newest">{copy.sortNewest}</option>
              <option value="oldest">{copy.sortOldest}</option>
            </select>
          </div>

          <span
            id="cr-count-label"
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
            <button
              id="cr-clear-btn"
              type="button"
              onClick={onClear}
              className="rounded font-label text-label-sm text-on-surface transition-colors duration-state-change hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-sm:inline-flex max-sm:min-h-11 max-sm:items-center max-sm:px-1"
            >
              {copy.clearFiltersLabel}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
