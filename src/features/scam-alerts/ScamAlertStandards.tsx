import { Shield } from 'lucide-react';
import { scamAlertsCopy } from '@/data/demoScamAlerts';

/** "Alert Provenance & Separation Standards" notice card from the approved Stitch reference. */
export function ScamAlertStandards() {
  const { standards } = scamAlertsCopy;

  return (
    <section
      aria-label={standards.ariaLabel}
      className="border-t border-outline-subtle pt-6"
    >
      <div className="flex flex-col gap-3 rounded-md border border-outline bg-surface-elevated p-6">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <h2 className="font-title text-title-md font-semibold text-on-surface">
            {standards.heading}
          </h2>
        </div>
        <ul className="grid grid-cols-1 gap-2.5 font-body text-body-sm text-on-surface-variant md:grid-cols-2">
          {standards.items.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-on-surface"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
