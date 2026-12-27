import { Search, ShieldCheck } from 'lucide-react';
import { Select } from '@/components/ui';
import {
  alertCategoryPills,
  alertDateOptions,
  alertPriorityOptions,
  alertReadOptions,
  alertRegionOptions,
  alertSortOptions,
  alertSourceOptions,
  alertStatusOptions,
  hasActiveScamAlertFilters,
  scamAlertsCopy,
  type ScamAlertFilters,
  type ScamAlertSortDirection,
} from '@/data/demoScamAlerts';

export interface ScamAlertFiltersProps {
  filters: ScamAlertFilters;
  sort: ScamAlertSortDirection;
  resultCount: number;
  totalCount: number;
  onChange: (patch: Partial<ScamAlertFilters>) => void;
  onSortChange: (direction: ScamAlertSortDirection) => void;
  onClear: () => void;
}

/**
 * Scam Alerts category pills, search, six filter selects, and separation notice from the
 * approved Stitch reference. The Stitch prototype's dev-only "View: Default/Loading/Empty/Error"
 * switcher is omitted; the real empty state comes from filtering. A minimal Sort control
 * (newest / oldest first) is added because Phase 11 requires sorting while Stitch has none.
 */
export function ScamAlertFilters({
  filters,
  sort,
  resultCount,
  totalCount,
  onChange,
  onSortChange,
  onClear,
}: ScamAlertFiltersProps) {
  const copy = scamAlertsCopy.filters;
  const active = hasActiveScamAlertFilters(filters);
  const selectContainer = 'min-w-0';

  return (
    <section aria-label={copy.ariaLabel} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3.5 rounded-md border border-outline bg-surface-elevated p-4">
        {/* Category pills */}
        <div
          id="alert-category-pills"
          role="group"
          aria-label={copy.categoryGroupLabel}
          className="flex flex-wrap items-center gap-1.5"
        >
          {alertCategoryPills.map((pill) => {
            const selected = filters.category === pill.value;
            return (
              <button
                key={pill.value}
                type="button"
                data-category={pill.value}
                aria-pressed={selected}
                onClick={() => onChange({ category: pill.value })}
                className={
                  selected
                    ? 'rounded bg-primary px-3 py-1.5 font-label text-label-sm text-on-primary transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-sm:min-h-11'
                    : 'rounded border border-outline bg-surface px-3 py-1.5 font-label text-label-sm text-on-surface-variant transition-colors duration-state-change hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-sm:min-h-11'
                }
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* Search */}
        <div className="relative min-w-0">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center text-on-surface-variant"
          >
            <Search className="h-4 w-4" />
          </span>
          <input
            id="alert-search"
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

        {/* Dropdown filters */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          <Select
            id="filter-priority"
            aria-label={copy.selectAriaLabels.priority}
            inputSize="sm"
            options={alertPriorityOptions}
            value={filters.priority}
            onChange={(event) => onChange({ priority: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-source"
            aria-label={copy.selectAriaLabels.source}
            inputSize="sm"
            options={alertSourceOptions}
            value={filters.source}
            onChange={(event) => onChange({ source: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-read"
            aria-label={copy.selectAriaLabels.read}
            inputSize="sm"
            options={alertReadOptions}
            value={filters.read}
            onChange={(event) => onChange({ read: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-date"
            aria-label={copy.selectAriaLabels.date}
            inputSize="sm"
            options={alertDateOptions}
            value={filters.date}
            onChange={(event) => onChange({ date: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-region"
            aria-label={copy.selectAriaLabels.region}
            inputSize="sm"
            options={alertRegionOptions}
            value={filters.region}
            onChange={(event) => onChange({ region: event.target.value })}
            containerClassName={selectContainer}
          />
          <Select
            id="filter-status"
            aria-label={copy.selectAriaLabels.status}
            inputSize="sm"
            options={alertStatusOptions}
            value={filters.status}
            onChange={(event) => onChange({ status: event.target.value })}
            containerClassName={selectContainer}
          />
        </div>
      </div>

      {/* Separation notice + count + sort + clear */}
      <div className="flex flex-col justify-between gap-2 px-1 sm:flex-row sm:items-center">
        <p className="flex items-start gap-2 font-body text-body-sm text-on-surface-variant">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <span>{copy.notice}</span>
        </p>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="alert-sort"
              className="whitespace-nowrap font-label text-label-sm text-on-surface-variant"
            >
              {copy.sortLabel}
            </label>
            <select
              id="alert-sort"
              aria-label={copy.sortAriaLabel}
              value={sort}
              onChange={(event) =>
                onSortChange(event.target.value === 'oldest' ? 'oldest' : 'newest')
              }
              className="h-8 rounded border border-outline bg-surface px-2 font-body text-body-sm text-on-surface transition-colors duration-state-change focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary max-sm:min-h-11"
            >
              {alertSortOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <span
            id="results-count"
            aria-live="polite"
            aria-atomic="true"
            className="shrink-0 font-body text-body-sm tabular-nums text-on-surface-variant"
          >
            {copy.countPrefix}
            {resultCount}
            {copy.countMiddle}
            {totalCount}
            {copy.countSuffix}
          </span>

          {active ? (
            <button
              id="alert-clear-filters"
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
