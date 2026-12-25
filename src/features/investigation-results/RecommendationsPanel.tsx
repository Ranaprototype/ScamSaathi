import { Flag, KeyRound, Link2Off, PhoneCall, ShieldOff } from 'lucide-react';
import { recommendedNextSteps, resultsCopy, type NextStepIcon } from '@/data/demoResults';

const stepIcons: Record<NextStepIcon, typeof ShieldOff> = {
  'shield-off': ShieldOff,
  'link-off': Link2Off,
  key: KeyRound,
  phone: PhoneCall,
  flag: Flag,
};

/** "Recommended Next Steps" section from the approved Stitch reference. */
export function RecommendationsPanel() {
  return (
    <section aria-label="Recommended next steps" className="flex flex-col gap-3.5 lg:col-span-5">
      <h2 className="font-title text-title-md font-semibold tracking-tight text-on-surface">
        {resultsCopy.recommendations.heading}
      </h2>

      <ul
        id="recommended-steps"
        className="divide-y divide-outline-subtle rounded-md border border-outline bg-surface"
      >
        {recommendedNextSteps.map((step) => {
          const Icon = stepIcons[step.icon];
          return (
            <li
              key={step.id}
              className="flex items-start gap-3 px-5 py-4 font-body text-body-sm leading-relaxed text-on-surface"
            >
              <Icon
                className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant"
                aria-hidden="true"
              />
              <span>{step.text}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
