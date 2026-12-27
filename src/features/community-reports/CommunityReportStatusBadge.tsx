import { cn } from '@/lib/cn';
import type { ReportStatus } from '@/data/demoCommunityReports';

const base =
  'inline-flex items-center whitespace-nowrap rounded-sm border px-2 py-0.5 font-label text-label-sm';

const tones: Record<ReportStatus, string> = {
  Corroborated: 'border-primary/20 bg-primary/10 text-primary',
  'Under Review': 'border-outline bg-primary-container text-on-surface',
  Unverified: 'border-dashed border-outline bg-surface text-on-surface-variant',
  Rejected: 'border-outline bg-surface-elevated text-on-surface-variant',
};

export interface ReportStatusBadgeProps {
  status: ReportStatus;
  className?: string;
}

/** Moderation-status badge (synthetic demonstration vocabulary from the Stitch design). */
export function ReportStatusBadge({ status, className }: ReportStatusBadgeProps) {
  return <span className={cn(base, tones[status], className)}>{status}</span>;
}
