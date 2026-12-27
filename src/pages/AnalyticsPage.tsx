/**
 * Analytics page (Phase 14), built against the approved Stitch reference.
 *
 * All metrics, charts, and percentages derive from the fixed synthetic dataset in
 * @/data/demoAnalytics and are clearly labelled as demonstration data. Filters and the date
 * range are mirrored into the URL query so deep links and browser Back/Forward restore the
 * view. No backend, no network requests.
 */

import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '@/components/ui';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  analyticsRecords,
  DATE_RANGE_PRESETS,
  DEFAULT_DATE_RANGE,
  type DateRangePreset,
  INVESTIGATION_TYPES,
  RISK_CLASSIFICATIONS,
  SCAM_CATEGORIES,
  INVESTIGATION_STATUSES,
  ANALYTICS_DEMO_NOTICE,
} from '@/data/demoAnalytics';
import {
  filterRecords,
  isEmpty,
  type AnalyticsFilters as AnalyticsFiltersType,
  DEFAULT_FILTERS,
} from '@/lib/analyticsCalculations';
import { AnalyticsHeader } from '@/features/analytics/AnalyticsHeader';
import { AnalyticsFilters } from '@/features/analytics/AnalyticsFilters';
import { AnalyticsOverview } from '@/features/analytics/AnalyticsOverview';
import { InvestigationTrendChart } from '@/features/analytics/InvestigationTrendChart';
import { RiskDistributionChart } from '@/features/analytics/RiskDistributionChart';
import { CategoryDistributionChart } from '@/features/analytics/CategoryDistributionChart';
import { IndicatorBreakdownChart } from '@/features/analytics/IndicatorBreakdownChart';
import { AnalyticsSummary } from '@/features/analytics/AnalyticsSummary';
import { AnalyticsEmptyState } from '@/features/analytics/AnalyticsEmptyState';

function parseFilters(searchParams: URLSearchParams): AnalyticsFiltersType {
  const range = (searchParams.get('range') ?? DEFAULT_DATE_RANGE) as DateRangePreset;
  const validRanges = DATE_RANGE_PRESETS.map((p) => p.value);
  const coerceFilter = (value: string | null, valid: string[]): string =>
    value !== null && valid.includes(value) ? value : 'all';
  return {
    dateRange: validRanges.includes(range) ? range : DEFAULT_DATE_RANGE,
    type: coerceFilter(searchParams.get('type'), INVESTIGATION_TYPES) as AnalyticsFiltersType['type'],
    category: coerceFilter(searchParams.get('category'), SCAM_CATEGORIES) as AnalyticsFiltersType['category'],
    risk: coerceFilter(searchParams.get('risk'), RISK_CLASSIFICATIONS) as AnalyticsFiltersType['risk'],
    status: coerceFilter(searchParams.get('status'), INVESTIGATION_STATUSES) as AnalyticsFiltersType['status'],
  };
}

function filtersToSearchParams(filters: AnalyticsFiltersType): Record<string, string> {
  return {
    range: filters.dateRange,
    type: filters.type,
    category: filters.category,
    risk: filters.risk,
    status: filters.status,
  };
}

export default function AnalyticsPage() {
  usePageTitle('Analytics');
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = parseFilters(searchParams);
  const filtered = useMemo(() => filterRecords(analyticsRecords, filters), [filters]);
  const empty = isEmpty(filtered);

  function applyFilters(patch: Partial<AnalyticsFiltersType>) {
    const next = { ...filters, ...patch };
    const params = filtersToSearchParams(next);
    setSearchParams(params, { replace: true });
  }

  function resetFilters() {
    const params = filtersToSearchParams(DEFAULT_FILTERS);
    setSearchParams(params, { replace: true });
  }

  function handleExportCsv() {
    setTimeout(() => {
      toast('CSV report exported (demonstration data).');
    }, 900);
  }

  function handleExportPdf() {
    setTimeout(() => {
      toast('PDF report ready (demonstration data).');
    }, 900);
  }

  function handleRestoreDefault() {
    resetFilters();
  }

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-gutter-xl pb-gutter-xl">
      <AnalyticsHeader
        dateRange={filters.dateRange}
        onDateRangeChange={(value) => applyFilters({ dateRange: value })}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
      />

      <AnalyticsFilters
        type={filters.type}
        category={filters.category}
        risk={filters.risk}
        status={filters.status}
        onChange={(patch: Partial<AnalyticsFiltersType>) => applyFilters(patch)}
        onReset={resetFilters}
      />

      <p className="font-body text-body-sm text-on-surface-variant">
        {ANALYTICS_DEMO_NOTICE}
      </p>

      {empty ? (
        <AnalyticsEmptyState onRestoreDefault={handleRestoreDefault} />
      ) : (
        <div className="flex flex-col gap-8">
          <AnalyticsOverview records={filtered} />

          <InvestigationTrendChart records={filtered} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <RiskDistributionChart records={filtered} />
            <CategoryDistributionChart records={filtered} />
          </div>

          <IndicatorBreakdownChart records={filtered} />

          <AnalyticsSummary records={filtered} />
        </div>
      )}
    </div>
  );
}
