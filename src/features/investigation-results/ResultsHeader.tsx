import type { ReactNode } from 'react';
import { Clock, Link as LinkIcon, Mail, MessageSquare, Phone } from 'lucide-react';
import { Breadcrumbs } from '@/components/ui';
import type { InvestigationMode } from '@/data/demoInvestigation';
import { resultsCopy } from '@/data/demoResults';

export interface ResultsHeaderProps {
  investigationId: string;
  mode: InvestigationMode | null;
  modeLabel: string | null;
  actions?: ReactNode;
}

const modeIcons: Record<InvestigationMode, typeof LinkIcon> = {
  url: LinkIcon,
  message: MessageSquare,
  phone: Phone,
  email: Mail,
};

/**
 * Results page header from the approved Stitch reference: three-level breadcrumb, title row
 * with the investigation ID + Demonstration Data chips, description, metadata strip, and the
 * action toolbar slot.
 */
export function ResultsHeader({ investigationId, mode, modeLabel, actions }: ResultsHeaderProps) {
  const ModeIcon = mode ? modeIcons[mode] : null;
  const copy = resultsCopy;

  return (
    <header className="flex flex-col gap-gutter-md border-b border-outline pb-6">
      <Breadcrumbs
        items={[
          { label: 'Overview', href: '/overview' },
          { label: 'New Investigation', href: '/investigations/new' },
          { label: copy.title },
        ]}
      />

      <div className="flex flex-col justify-between gap-gutter-md lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-balance font-display text-display-sm text-on-surface">
              {copy.title}
            </h1>
            <span
              id="investigation-id-chip"
              className="max-w-full break-all rounded-sm border border-outline bg-surface-elevated px-2.5 py-0.5 font-mono text-mono-sm text-on-surface"
            >
              {investigationId}
            </span>
            <span
              id="results-demo-chip"
              className="rounded-sm border border-outline bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container"
            >
              {copy.demoChip}
            </span>
          </div>
          <p className="text-pretty font-body text-body-md text-on-surface-variant">
            {copy.description}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-4 font-body text-body-sm text-on-surface-variant">
          {ModeIcon && modeLabel ? (
            <span className="inline-flex items-center gap-1.5">
              <ModeIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Type: <strong className="font-medium text-on-surface">{modeLabel}</strong>
              </span>
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            <span>
              Status:{' '}
              <strong id="header-status-text" className="font-medium text-on-surface">
                {mode ? copy.statusPreview : copy.statusMissing}
              </strong>
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo timestamp: {copy.timestamps.reference}</span>
          </span>
        </div>
      </div>

      {actions}
    </header>
  );
}
