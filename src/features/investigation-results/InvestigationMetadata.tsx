import { ChevronDown } from 'lucide-react';
import {
  resultsCopy,
  type DemoResultProfile,
  type ParsedResultState,
} from '@/data/demoResults';
import { cn } from '@/lib/cn';

export interface InvestigationMetadataProps {
  result: ParsedResultState;
  profile: DemoResultProfile;
}

/**
 * "Investigation Metadata" expandable card from Stitch. Uses native <details>/<summary> for
 * built-in keyboard and assistive-technology semantics. Values state plainly that no analysis,
 * external query, or processing took place.
 */
export function InvestigationMetadata({ result, profile }: InvestigationMetadataProps) {
  const { metadata, timestamps } = resultsCopy;

  const fields = [
    {
      label: metadata.labels.id,
      value: result.investigationId,
      className: 'break-all font-mono text-mono-sm font-medium text-on-surface',
    },
    {
      label: metadata.labels.type,
      value: profile.modeLabel,
      className: 'font-medium text-on-surface',
    },
    {
      label: metadata.labels.status,
      value: metadata.values.status,
      className: 'font-medium text-on-surface',
    },
    {
      label: metadata.labels.sources,
      value: metadata.values.sources,
      className: 'leading-relaxed text-on-surface',
    },
    {
      label: metadata.labels.analyzed,
      value: `${metadata.values.analyzedPrefix}${timestamps.analyzed}`,
      className: 'tabular-nums text-on-surface',
    },
    {
      label: metadata.labels.processing,
      value: metadata.values.processing,
      className: 'leading-relaxed text-on-surface',
    },
  ];

  return (
    <section aria-label={metadata.ariaLabel} className="pt-4">
      <details className="group rounded-md border border-outline bg-surface">
        <summary className="flex cursor-pointer list-none select-none items-center justify-between gap-3 rounded-md px-6 py-4 transition-colors duration-150 hover:bg-surface-elevated [&::-webkit-details-marker]:hidden">
          <h2 className="font-title text-title-md text-on-surface">{metadata.heading}</h2>
          <span className="inline-flex shrink-0 items-center gap-1.5 font-label text-label-sm text-on-surface-variant">
            <span>{metadata.hint}</span>
            <ChevronDown
              className="h-4 w-4 shrink-0 transition-transform duration-150 group-open:rotate-180"
              aria-hidden="true"
            />
          </span>
        </summary>

        <div className="grid grid-cols-1 gap-6 border-t border-outline-subtle px-6 py-5 font-body text-body-sm sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((field) => (
            <div key={field.label} className="min-w-0">
              <span className="font-label text-label-sm text-on-surface-variant">
                {field.label}
              </span>
              <p className={cn('mt-1 break-words [overflow-wrap:anywhere]', field.className)}>
                {field.value}
              </p>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
