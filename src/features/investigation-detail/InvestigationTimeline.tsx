import { detailCopy, type DetailTimelineEvent } from '@/data/demoInvestigationDetail';

export interface InvestigationTimelineProps {
  events: DetailTimelineEvent[];
}

/**
 * "Activity Timeline" section from Stitch. Every fixture entry describes synthetic fixture
 * preparation; entries prepended by local interactions are marked "Just now (Demo)" and are
 * never persisted. The heading carries the Stitch "Demo Audit Log" badge.
 */
export function InvestigationTimeline({ events }: InvestigationTimelineProps) {
  const { timeline } = detailCopy;

  return (
    <section aria-label={timeline.ariaLabel} className="flex flex-col gap-4 lg:col-span-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-title text-title-md font-semibold tracking-tight text-on-surface">
          {timeline.heading}
        </h2>
        <span className="font-label text-label-sm text-on-surface-variant">{timeline.badge}</span>
      </div>

      <ol
        id="activity-timeline"
        className="flex flex-col gap-4 rounded-md border border-outline bg-surface p-5"
      >
        {events.map((event, index) => (
          <li key={event.id} className="flex items-start gap-3">
            <span
              className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                index === 0 ? 'bg-primary' : 'bg-on-surface-variant'
              }`}
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="break-words font-label text-label-sm font-medium text-on-surface">
                {event.title}
              </span>
              <span className="break-words font-body text-body-sm leading-relaxed text-on-surface-variant">
                {event.description}
              </span>
              <span className="break-words font-mono text-mono-sm tabular-nums text-on-surface-variant">
                {event.timestamp}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
