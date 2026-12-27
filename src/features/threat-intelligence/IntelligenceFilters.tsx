import { Search, ShieldCheck } from 'lucide-react';
import { Select } from '@/components/ui';
import {
  categoryOptions,
  dateFilterOptions,
  hasActiveThreatFilters,
  indicatorTypeOptions,
  severityFilterOptions,
  sourceFilterOptions,
  statusFilterOptions,
  threatIntelCopy,
  type ThreatFilters,
} from '@/data/demoThreatIntelligence';

export interface IntelligenceFiltersProps {
  filters: ThreatFilters;
  onChange: (patch: Partial<ThreatFilters>) => void;
  onClear: () => void;
  resultCount: number;
  totalCount: number;
}

/**
 * Search and filter panel from Stitch (search input + six selects), plus the honest separation
 * notice, live result count, and Clear filters action. The Stitch prototype's view-state
 * switcher is intentionally omitted; real empty results are handled by the records section.
 */
export function IntelligenceFilters({
  filters,
  onChange,
  onClear,
  resultCount,
  totalCount,
}: IntelligenceFiltersProps) {
  const copy = threatIntelCopy.filters;
  const active = hasActiveThreatFilters(filters);
  const selectClass = 'min-w-0';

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
            id="intel-search"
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
            options={categoryOptions}
            value={filters.category}
            onChange={(event) => onChange({ category: event.target.value })}
            containerClassName={selectClass}
          />
          <Select
            id="filter-type"
            aria-label={copy.selectAriaLabels.type}
            inputSize="sm"
            options={indicatorTypeOptions}
            value={filters.type}
            onChange={(event) => onChange({ type: event.target.value })}
            containerClassName={selectClass}
          />
          <Select
            id="filter-severity"
            aria-label={copy.selectAriaLabels.severity}
            inputSize="sm"
            options={severityFilterOptions}
            value={filters.severity}
            onChange={(event) => onChange({ severity: event.target.value })}
            containerClassName={selectClass}
          />
          <Select
            id="filter-status"
            aria-label={copy.selectAriaLabels.status}
            inputSize="sm"
            options={statusFilterOptions}
            value={filters.status}
            onChange={(event) => onChange({ status: event.target.value })}
            containerClassName={selectClass}
          />
          <Select
            id="filter-source"
            aria-label={copy.selectAriaLabels.source}
            inputSize="sm"
            options={sourceFilterOptions}
            value={filters.source}
            onChange={(event) => onChange({ source: event.target.value })}
            containerClassName={selectClass}
          />
          <Select
            id="filter-date"
            aria-label={copy.selectAriaLabels.date}
            inputSize="sm"
            options={dateFilterOptions}
            value={filters.date}
            onChange={(event) => onChange({ date: event.target.value })}
            containerClassName={selectClass}
          />
        </div>
      </div>

      <div className="flex flex-col justify-between gap-2 px-1 sm:flex-row sm:items-center">
        <p className="flex items-start gap-1.5 font-body text-body-sm text-on-surface-variant">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-on-surface"
            aria-hidden="true"
          />
          <span>{copy.notice}</span>
        </p>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <span
            id="results-count-label"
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
              id="clear-filters-btn"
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
