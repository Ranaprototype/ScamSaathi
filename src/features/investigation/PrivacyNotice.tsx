import { useState } from 'react';
import { Lock } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { investigationCopy } from '@/data/demoInvestigation';

export interface PrivacyNoticeProps {
  /** Message mode sends data to Sarvam AI after consent; other modes remain demo previews. */
  isAiMessage?: boolean;
}

/**
 * Privacy & Data Handling card and its details dialog from the approved Stitch reference.
 * The dialog keeps the Stitch paragraphs and appends an honest mode-specific note.
 */
export function PrivacyNotice({ isAiMessage = false }: PrivacyNoticeProps) {
  const [open, setOpen] = useState(false);
  const { privacy } = investigationCopy;

  return (
    <>
      <div className="flex flex-col justify-between gap-gutter-md rounded-md border border-outline bg-surface-elevated p-gutter-lg sm:flex-row sm:items-start">
        <div className="flex items-start gap-gutter-md">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-outline bg-surface text-on-surface">
            <Lock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1">
            <h3 className="font-title text-title-sm text-on-surface">{privacy.title}</h3>
            <ul className="flex flex-col gap-1 font-body text-body-sm text-on-surface-variant">
              {privacy.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </div>
        </div>

        <button
          id="privacy-info-btn"
          type="button"
          onClick={() => setOpen(true)}
          className="shrink-0 self-start whitespace-nowrap rounded font-label text-label-md text-on-surface transition-colors duration-state-change hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:self-center max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
        >
          {privacy.actionLabel}
        </button>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={privacy.modalTitle}
        size="md"
        footer={
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setOpen(false)}
            className="!text-label-md"
          >
            {privacy.understoodLabel}
          </Button>
        }
      >
        <div className="flex flex-col gap-gutter-sm leading-relaxed text-on-surface-variant">
          {privacy.modalParagraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="rounded border border-outline bg-surface-elevated px-gutter-md py-gutter-sm text-on-surface">
            {isAiMessage ? privacy.modalAiNote : privacy.modalDemoNote}
          </p>
        </div>
      </Modal>
    </>
  );
}
