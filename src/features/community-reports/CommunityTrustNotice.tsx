import { Lock } from 'lucide-react';
import { communityReportsCopy } from '@/data/demoCommunityReports';

/** "Privacy & Community Trust Standards" notice card from the Stitch reference. */
export function CommunityTrustNotice() {
  const { privacy } = communityReportsCopy;

  return (
    <section aria-label={privacy.ariaLabel} className="border-t border-outline-subtle pt-8">
      <div className="flex flex-col gap-3 rounded-md border border-outline bg-surface-elevated p-6">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
          <h2 className="font-title text-title-md font-semibold text-on-surface">
            {privacy.heading}
          </h2>
        </div>
        <ul className="grid grid-cols-1 gap-2.5 font-body text-body-sm text-on-surface-variant md:grid-cols-2">
          {privacy.items.map((item, index) => (
            <li
              key={item}
              className={`flex items-start gap-2 ${index === privacy.items.length - 1 ? 'md:col-span-2' : ''}`}
            >
              <span
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-on-surface"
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
