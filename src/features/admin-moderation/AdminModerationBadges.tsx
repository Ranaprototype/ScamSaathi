import { cn } from '@/lib/cn';
import type { EvidenceStatus, ModerationQueueStatus } from '@/data/demoAdminModeration';

const base =
  'inline-flex items-center whitespace-nowrap rounded-sm border px-2 py-0.5 font-label text-label-sm';

const statusTones: Record<ModerationQueueStatus, string> = {
  Pending: 'border-dashed border-outline bg-surface text-on-surface-variant',
  'Under Review': 'border-outline bg-surface-elevated text-on-surface',
  Corroborated: 'border-primary/20 bg-primary/10 text-primary',
  Rejected: 'border-outline bg-surface-elevated text-on-surface-variant',
};

export interface ModerationStatusBadgeProps {
  status: ModerationQueueStatus;
  className?: string;
}

/** Moderation-status badge using the Stitch queue vocabulary (demo fixture state). */
export function ModerationStatusBadge({ status, className }: ModerationStatusBadgeProps) {
  return <span className={cn(base, statusTones[status], className)}>{status}</span>;
}

const evidenceTones: Record<EvidenceStatus, string> = {
  Complete: 'border-outline bg-surface text-on-surface',
  Partial: 'border-outline bg-surface text-on-surface-variant',
  Insufficient: 'border-outline bg-surface text-on-surface-variant',
};

export interface EvidenceStatusBadgeProps {
  status: EvidenceStatus;
  prefix?: string;
  className?: string;
}

/** Demo-derived evidence-status badge. */
export function EvidenceStatusBadge({ status, prefix = '', className }: EvidenceStatusBadgeProps) {
  return (
    <span className={cn(base, evidenceTones[status], className)}>
      {prefix}
      {status}
    </span>
  );
}
