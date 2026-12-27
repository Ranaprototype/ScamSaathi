import { Info } from 'lucide-react';
import { adminModerationCopy } from '@/data/demoAdminModeration';

/** Honest demonstration notice for the Admin Moderation workspace. */
export function AdminModerationNotice() {
  const { demoNotice } = adminModerationCopy;

  return (
    <div
      id="moderation-demo-notice"
      role="note"
      className="flex items-start gap-gutter-md rounded-md border border-outline bg-surface-elevated px-gutter-lg py-gutter-md"
    >
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
      <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
        <span className="font-medium text-on-surface">{demoNotice.lead}</span> {demoNotice.body}
      </p>
    </div>
  );
}
