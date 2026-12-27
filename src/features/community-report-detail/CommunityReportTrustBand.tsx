import { Users } from 'lucide-react';
import type {
  CommunityPatternCluster,
  CommunityReport,
} from '@/data/demoCommunityReports';
import { communityReportDetailCopy } from '@/data/demoCommunityReportDetail';

export interface CommunityReportTrustBandProps {
  report: CommunityReport;
  cluster: CommunityPatternCluster | null;
}

/**
 * Source and verification status band from Stitch, adapted to avoid implying a real
 * pattern-match analysis or a fabricated submission timestamp. Cluster association is
 * category-matched synthetic fixture data only.
 */
export function CommunityReportTrustBand({ report, cluster }: CommunityReportTrustBandProps) {
  const copy = communityReportDetailCopy.trust;

  return (
    <section
      id="report-trust-band"
      aria-label={copy.ariaLabel}
      className="flex flex-col gap-3 rounded-md border border-outline bg-surface-elevated p-4 sm:p-5"
    >
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-sm border border-outline bg-surface px-2.5 py-1 font-label text-label-sm font-medium text-on-surface">
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{copy.communityChip}</span>
          </span>
          <span
            id="detail-cluster-chip"
            className="inline-flex items-center rounded-sm border border-primary/20 bg-primary/10 px-2.5 py-1 font-label text-label-sm font-medium text-primary"
          >
            {cluster
              ? `${copy.clusterPrefix}${cluster.id}${copy.clusterSuffix}`
              : copy.noClusterChip}
          </span>
        </div>
        <span
          id="detail-submitted"
          className="font-body text-body-sm tabular-nums text-on-surface-variant"
        >
          {copy.submittedPrefix}
          {report.dateLabel}
          {copy.submittedSuffix}
        </span>
      </div>
      <p className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
        {copy.body}
      </p>
    </section>
  );
}
