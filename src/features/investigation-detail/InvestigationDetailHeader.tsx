import type { ReactNode } from 'react';
import { Calendar } from 'lucide-react';
import { Breadcrumbs } from '@/components/ui';
import { detailCopy } from '@/data/demoInvestigationDetail';

export interface InvestigationDetailHeaderProps {
  investigationId: string;
  /** Local case-management status for an existing record; omitted for the missing-record state. */
  status?: string | null;
  createdLabel?: string | null;
  actions?: ReactNode;
}

/**
 * Detail page header from the approved Stitch reference: Overview / Investigation History /
 * Investigation Detail breadcrumb, title row with ID + status + Demonstration Data chips,
 * description, created timestamp, and the action row slot.
 */
export function InvestigationDetailHeader({
  investigationId,
  status,
  createdLabel,
  actions,
}: InvestigationDetailHeaderProps) {
  const copy = detailCopy;
  const hasRecord = Boolean(status);

  return (
    <header className="flex flex-col gap-4 border-b border-outline pb-6">
      <Breadcrumbs
        items={[
          { label: 'Overview', href: '/overview' },
          { label: 'Investigation History', href: '/investigation-history' },
          { label: copy.title },
        ]}
      />

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-balance font-display text-display-sm text-on-surface">
              {copy.title}
            </h1>
            <span
              id="investigation-id-chip"
              className="max-w-full break-all rounded-sm border border-outline bg-surface-elevated px-2.5 py-0.5 font-mono text-mono-sm font-medium text-on-surface"
            >
              {investigationId}
            </span>
            <span
              id="header-status-pill"
              className={
                hasRecord
                  ? 'rounded-sm border border-primary/20 bg-primary/10 px-2.5 py-0.5 font-label text-label-sm text-primary'
                  : 'rounded-sm border border-dashed border-outline bg-surface px-2.5 py-0.5 font-label text-label-sm text-on-surface-variant'
              }
            >
              {status ?? copy.header.missingStatus}
            </span>
            <span
              id="detail-demo-chip"
              className="rounded-sm border border-outline bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container"
            >
              {copy.demoChip}
            </span>
          </div>
          <p className="text-pretty font-body text-body-md text-on-surface-variant">
            {copy.description}
          </p>
        </div>

        {createdLabel ? (
          <div className="flex shrink-0 flex-wrap items-center gap-3 font-body text-body-sm text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {copy.header.createdPrefix}
                {createdLabel}
              </span>
            </span>
          </div>
        ) : null}
      </div>

      {actions}
    </header>
  );
}
