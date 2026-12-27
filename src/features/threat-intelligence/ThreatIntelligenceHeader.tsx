import { Clock, Download, RefreshCw } from 'lucide-react';
import { Breadcrumbs, Button, useToast } from '@/components/ui';
import { threatIntelCopy } from '@/data/demoThreatIntelligence';

/**
 * Threat Intelligence page header from the approved Stitch reference: breadcrumb, title with
 * Demonstration Data chip, honest description, demo snapshot time, and Refresh / Export actions.
 * Refresh and Export are honest frontend demonstrations (no fetch, no file generated).
 */
export function ThreatIntelligenceHeader() {
  const { toast } = useToast();
  const copy = threatIntelCopy;

  return (
    <header aria-label={copy.header.ariaLabel} className="flex flex-col gap-4 border-b border-outline pb-6">
      <Breadcrumbs
        items={[{ label: 'Overview', href: '/overview' }, { label: copy.title }]}
      />

      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-balance font-display text-display-sm text-on-surface">
              {copy.title}
            </h1>
            <span
              id="threat-demo-chip"
              className="rounded-sm border border-outline bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container"
            >
              {copy.demoChip}
            </span>
          </div>
          <p className="text-pretty font-body text-body-md text-on-surface-variant">
            {copy.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <span
            id="intel-last-updated"
            className="mr-1 inline-flex items-center gap-1.5 font-body text-body-sm tabular-nums text-on-surface-variant"
          >
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {copy.header.snapshotPrefix}
              {copy.header.snapshotTime}
            </span>
          </span>

          <Button
            id="refresh-intel-btn"
            type="button"
            variant="secondary"
            size="md"
            leftIcon={<RefreshCw className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" aria-hidden="true" />}
            onClick={() => toast(copy.header.refreshToast)}
            className="!px-3.5"
          >
            {copy.header.refreshLabel}
          </Button>

          <Button
            id="export-intel-btn"
            type="button"
            variant="primary"
            size="md"
            leftIcon={<Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
            onClick={() => toast(copy.header.exportToast)}
            className="!px-3.5"
          >
            {copy.header.exportLabel}
          </Button>
        </div>
      </div>
    </header>
  );
}
