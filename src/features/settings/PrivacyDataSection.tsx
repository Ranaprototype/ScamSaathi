import { useEffect, useRef, useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { Button, Card, Modal, useToast } from '@/components/ui';
import {
  PRIVACY_GUARANTEES,
  PRIVACY_TOGGLES,
  SETTINGS_MESSAGES,
} from '@/data/demoSettings';
import { useSettingsStore } from '@/store/useSettingsStore';

export interface PrivacyDataSectionProps {
  onOpenDelete: () => void;
}

/**
 * Privacy & Data section: synthetic privacy guarantees, consent toggles in local draft state,
 * an honest demonstration-only "Download My Data" progress state (no file is created), and the
 * entry point to the Delete Account confirmation dialog.
 */
export function PrivacyDataSection({ onOpenDelete }: PrivacyDataSectionProps) {
  const draft = useSettingsStore((state) => state.draftPrivacyPreferences);
  const setDraft = useSettingsStore((state) => state.setDraftPrivacyPreference);
  const { toast } = useToast();

  const [policyOpen, setPolicyOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportTimerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
    },
    [],
  );

  function handleDownloadData() {
    if (exporting) return;
    setExporting(true);
    exportTimerRef.current = window.setTimeout(() => {
      exportTimerRef.current = null;
      setExporting(false);
      toast(SETTINGS_MESSAGES.exportToast);
    }, 1200);
  }

  return (
    <Card
      as="section"
      id="sec-privacy"
      aria-labelledby="heading-privacy"
      padding="lg"
      className="flex scroll-mt-20 flex-col gap-5"
    >
      <div className="flex flex-col justify-between gap-2 border-b border-outline-subtle pb-4 sm:flex-row sm:items-center">
        <div>
          <h2
            id="heading-privacy"
            className="font-title text-title-md font-semibold text-on-surface"
          >
            Privacy &amp; Data
          </h2>
          <p className="font-body text-body-sm text-on-surface-variant">
            Control investigation retention, evidence privacy, and community sharing consent.
          </p>
        </div>
        <button
          id="privacy-policy-link"
          type="button"
          onClick={() => setPolicyOpen(true)}
          className="shrink-0 self-start rounded font-label text-label-sm text-on-surface hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:self-auto max-lg:inline-flex max-lg:min-h-11 max-lg:items-center"
        >
          Privacy Policy (Placeholder)
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {PRIVACY_GUARANTEES.map((item) => (
          <div
            key={item.title}
            className="flex flex-col gap-1 rounded border border-outline bg-surface-elevated p-3.5"
          >
            <span className="font-label text-label-sm text-on-surface">{item.title}</span>
            <p className="font-body text-body-sm text-on-surface-variant">{item.description}</p>
          </div>
        ))}
      </div>

      <div className="divide-y divide-outline-subtle rounded border border-outline">
        {PRIVACY_TOGGLES.map((toggle) => (
          <label
            key={toggle.id}
            htmlFor={toggle.id}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-4 p-4"
          >
            <span className="flex flex-col gap-0.5">
              <span className="block font-label text-label-md text-on-surface">
                {toggle.label}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {toggle.description}
              </span>
            </span>
            <input
              id={toggle.id}
              type="checkbox"
              checked={draft[toggle.key]}
              onChange={(event) => setDraft(toggle.key, event.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-outline text-primary focus:ring-primary"
            />
          </label>
        ))}
      </div>

      {exporting ? (
        <div
          id="data-export-progress"
          role="status"
          aria-live="polite"
          className="flex items-center gap-3 rounded border border-outline bg-surface-elevated p-3.5"
        >
          <LoaderCircle className="h-4 w-4 shrink-0 animate-spin-mono" aria-hidden="true" />
          <span className="font-body text-body-sm text-on-surface">
            {SETTINGS_MESSAGES.exportProgress}
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Button
          id="download-data-btn"
          type="button"
          variant="secondary"
          size="md"
          leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
          onClick={handleDownloadData}
          disabled={exporting}
          aria-busy={exporting || undefined}
          className="max-lg:min-h-11"
        >
          Download My Data
        </Button>
        <Button
          id="privacy-delete-account-btn"
          type="button"
          variant="secondary"
          size="md"
          onClick={onOpenDelete}
          className="text-on-surface-variant hover:text-on-surface max-lg:min-h-11"
        >
          Delete Account...
        </Button>
      </div>

      <Modal
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
        title={SETTINGS_MESSAGES.privacyPolicyTitle}
        description={SETTINGS_MESSAGES.privacyPolicyDescription}
        size="md"
        footer={
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setPolicyOpen(false)}
            className="max-lg:min-h-11"
          >
            Close
          </Button>
        }
      >
        <p className="font-body text-body-sm leading-relaxed text-on-surface">
          {SETTINGS_MESSAGES.privacyPolicyBody}
        </p>
      </Modal>
    </Card>
  );
}
