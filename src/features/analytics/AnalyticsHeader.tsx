/**
 * Analytics page header: breadcrumb, title, Demonstration Data chip, description,
 * date-range selector, and export actions.
 *
 * The "Last updated" style real-time timestamp from the Stitch reference is intentionally
 * omitted — demonstration data is static and must not imply real-time updates.
 */

import { useState } from 'react';
import { Clock, Download } from 'lucide-react';
import { Button } from '@/components/ui';
import { PageHeader } from '@/components/ui';
import { Select } from '@/components/ui';
import { DATE_RANGE_PRESETS, type DateRangePreset } from '@/data/demoAnalytics';

export interface AnalyticsHeaderProps {
  dateRange: DateRangePreset;
  onDateRangeChange: (value: DateRangePreset) => void;
  onExportCsv: () => void;
  onExportPdf: () => void;
}

export function AnalyticsHeader({
  dateRange,
  onDateRangeChange,
  onExportCsv,
  onExportPdf,
}: AnalyticsHeaderProps) {
  const [exportOpen, setExportOpen] = useState(false);

  return (
    <PageHeader
      title="Analytics"
      breadcrumbs={[
        { label: 'Overview', href: '/overview' },
        { label: 'Analytics' },
      ]}
      meta={
        <span className="px-2.5 py-0.5 bg-primary-container text-on-primary-container border border-outline rounded-sm font-label text-label-sm">
          Demonstration Data
        </span>
      }
      description={
        <>
          Understand investigation activity, observed scam patterns and security trends across
          your workspace.{' '}
          <span className="font-mono text-mono-sm text-on-surface-variant">
            All metrics are synthetic demonstration data.
          </span>
        </>
      }
      bordered
      actions={
        <div className="flex items-center flex-wrap gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant tabular-nums">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Demo snapshot · {dateRange}</span>
          </div>
          <Select
            id="header-date-range"
            label="Date range"
            options={DATE_RANGE_PRESETS.map((p) => ({ label: p.label, value: p.value }))}
            value={dateRange}
            onChange={(event) => onDateRangeChange(event.target.value as DateRangePreset)}
            inputSize="sm"
            className="w-auto min-w-[150px]"
          />
          <div
            className="relative group"
            onMouseLeave={() => setExportOpen(false)}
            onMouseEnter={() => setExportOpen(true)}
          >
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={onExportCsv}
              className="whitespace-nowrap"
            >
              Export Report
            </Button>
            {exportOpen && (
              <div className="absolute right-0 mt-1.5 w-44 bg-surface border border-outline rounded-md shadow-sm z-30 py-1">
                <button
                  type="button"
                  onClick={onExportCsv}
                  className="w-full px-3 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-elevated flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="w-full px-3 py-2 text-left font-body text-body-sm text-on-surface hover:bg-surface-elevated flex items-center gap-2"
                >
                  <Download className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>
      }
    />
  );
}
