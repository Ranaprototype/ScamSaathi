import { threatIntelCopy, intelligenceSourceRows } from '@/data/demoThreatIntelligence';
import { cn } from '@/lib/cn';

/**
 * Intelligence Sources section from Stitch, adapted for honesty: instead of invented external
 * feeds and sync timestamps, the four rows describe the provenance status of the four evidence
 * lanes (Observed Facts, Analytical Observations, External Verified Intelligence, Unverified
 * Community Claims) with the external lane explicitly Not Connected.
 */
export function IntelligenceSources() {
  const { sources } = threatIntelCopy;

  return (
    <section
      aria-label={sources.ariaLabel}
      className="flex flex-col gap-3.5 border-t border-outline-subtle pt-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-title text-title-md font-semibold tracking-tight text-on-surface">
            {sources.heading}
          </h2>
          <p className="mt-0.5 font-body text-body-sm text-on-surface-variant">
            {sources.subtitle}
          </p>
        </div>
        <span className="font-label text-label-sm text-on-surface-variant">
          {sources.helper}
        </span>
      </div>

      <div className="divide-y divide-outline-subtle rounded-md border border-outline bg-surface">
        {intelligenceSourceRows.map((row) => (
          <div
            key={row.id}
            id={`source-row-${row.id}`}
            data-source-row={row.id}
            className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:px-5"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-body text-body-sm font-medium text-on-surface">
                  {row.title}
                </span>
                <span className="rounded-sm border border-outline bg-surface-elevated px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
                  {row.badge}
                </span>
              </div>
              <span className="font-body text-body-sm leading-relaxed text-on-surface-variant">
                {row.description}
              </span>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-4">
              <span
                className={cn(
                  'inline-flex items-center whitespace-nowrap rounded-sm border px-2.5 py-0.5 font-label text-label-sm',
                  row.statusTone === 'demo'
                    ? 'border-outline bg-primary-container text-on-surface'
                    : 'border-outline bg-surface-elevated text-on-surface-variant',
                )}
              >
                {row.status}
              </span>
              <span className="whitespace-nowrap font-body text-body-sm tabular-nums text-on-surface-variant">
                {row.syncLabel}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
