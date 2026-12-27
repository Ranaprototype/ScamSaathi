import {
  communityReportDetailCopy,
  type ReportTimelineEntry,
} from '@/data/demoCommunityReportDetail';
import { cn } from '@/lib/cn';

export interface CommunityReportTimelineProps {
  entries: ReportTimelineEntry[];
}

/**
 * "Timeline of Report Updates" section from Stitch. Every entry describes synthetic fixture
 * preparation, demo status, or a category-matched demo cluster; no real moderation or
 * verification timestamps are fabricated.
 */
export function CommunityReportTimeline({ entries }: CommunityReportTimelineProps) {
  const copy = communityReportDetailCopy.timeline;

  return (
    <section
      id="report-timeline-section"
      aria-label={copy.ariaLabel}
      className="flex flex-col gap-3 lg:col-span-5"
    >
      <h2 className="font-title text-title-md font-semibold text-on-surface">{copy.heading}</h2>
      <ol
        id="report-timeline"
        className="flex flex-col gap-4 rounded-md border border-outline bg-surface p-4 sm:p-5"
      >
        {entries.map((entry) => (
          <li key={entry.id} className="flex items-start gap-3">
            <span
              className={cn(
                'mt-1 h-2 w-2 shrink-0 rounded-full',
                entry.primary ? 'bg-primary' : 'bg-on-surface-variant',
              )}
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="break-words font-label text-label-sm font-medium text-on-surface [overflow-wrap:anywhere]">
                {entry.title}
              </span>
              <span className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant [overflow-wrap:anywhere]">
                {entry.description}
              </span>
              <span className="break-words font-mono text-mono-sm tabular-nums text-on-surface-variant [overflow-wrap:anywhere]">
                {entry.meta}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
