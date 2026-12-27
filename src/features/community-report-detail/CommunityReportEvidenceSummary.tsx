import { useState } from 'react';
import { ChevronDown, FileText, Lock, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui';
import type { CommunityReport } from '@/data/demoCommunityReports';
import {
  communityReportDetailCopy,
  getEvidenceSummaryText,
  type ReportIndicatorRow,
} from '@/data/demoCommunityReportDetail';
import { cn } from '@/lib/cn';
import { redactPii } from '@/lib/redaction';

export interface CommunityReportEvidenceSummaryProps {
  report: CommunityReport;
  rows: ReportIndicatorRow[];
}

/**
 * "Evidence Summary" card from Stitch. The header badge avoids claiming an automated check
 * occurred, and the expandable panel keeps the four evidence lanes visibly separate using
 * the same labels as the Community Reports list panel.
 */
export function CommunityReportEvidenceSummary({
  report,
  rows,
}: CommunityReportEvidenceSummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const copy = communityReportDetailCopy.evidence;
  const summary = getEvidenceSummaryText(rows);
  const lanes = report.lanes;

  const laneItems = [
    {
      id: 'observed-facts',
      label: copy.laneLabels.observedFacts,
      text: redactPii(lanes.observedFacts),
      dashed: false,
    },
    {
      id: 'analytical-observations',
      label: copy.laneLabels.analytical,
      text: redactPii(lanes.analyticalObservations),
      dashed: false,
    },
    {
      id: 'external-intelligence',
      label: copy.laneLabels.external,
      text: redactPii(lanes.externalIntelligence),
      dashed: false,
    },
    {
      id: 'community-claims',
      label: copy.laneLabels.community,
      text: redactPii(lanes.communityClaim),
      dashed: true,
    },
  ];

  return (
    <div
      id="report-evidence-card"
      className="flex flex-col rounded-md border border-outline bg-surface lg:col-span-5"
    >
      <div className="flex items-center justify-between gap-2 rounded-t-md border-b border-outline bg-surface-elevated px-4 py-3 sm:px-5 sm:py-3.5">
        <h2 className="min-w-0 font-title text-title-sm font-semibold text-on-surface">
          {copy.heading}
        </h2>
        <span className="shrink-0 text-right font-label text-label-sm text-on-surface-variant">
          {copy.badge}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-label text-label-sm text-on-surface">{copy.artifactsLabel}</span>
            <span className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
              {summary.artifacts}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-label text-label-sm text-on-surface">{copy.signalsLabel}</span>
            <span className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
              {summary.signals}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-label text-label-sm text-on-surface">{copy.boundaryLabel}</span>
            <span className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
              {summary.boundary}
            </span>
          </div>
        </div>

        <div className="border-t border-outline-subtle pt-4">
          <Button
            id="toggle-evidence-lanes-btn"
            type="button"
            variant="secondary"
            size="sm"
            aria-expanded={expanded}
            aria-controls="evidence-lanes-panel"
            onClick={() => setExpanded((current) => !current)}
            rightIcon={
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 shrink-0 text-on-surface-variant transition-transform duration-150',
                  expanded && 'rotate-180',
                )}
                aria-hidden="true"
              />
            }
            className="min-h-11 !px-3"
          >
            {expanded ? copy.collapseLabel : copy.expandLabel}
          </Button>

          <div
            id="evidence-lanes-panel"
            hidden={!expanded}
            className="mt-4 flex flex-col gap-3"
          >
            <h3 className="font-label text-label-md font-semibold text-on-surface">
              {copy.lanesHeading}
            </h3>
            {laneItems.map((lane) => (
              <div
                key={lane.id}
                data-lane={lane.id}
                className={cn(
                  'flex flex-col gap-1.5 rounded border p-3.5',
                  lane.dashed
                    ? 'border-dashed border-outline bg-surface-elevated'
                    : 'border-outline bg-surface',
                )}
              >
                <h4 className="font-label text-label-md font-semibold text-on-surface">
                  {lane.label}
                </h4>
                <p className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
                  {lane.text}
                </p>
              </div>
            ))}
            <p className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
              {copy.lanesNote}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
