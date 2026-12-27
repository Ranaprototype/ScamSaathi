import { CircleAlert } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { scamAlertsCopy } from '@/data/demoScamAlerts';

export interface ScamAlertDismissModalProps {
  /** The alert pending dismissal, or null when the dialog is closed. */
  alertId: string | null;
  alertTitle: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * "Dismiss this scam alert?" confirmation dialog from the approved Stitch reference. Dismissing
 * is a local-only preview action: nothing is stored or deleted, and reloading restores the
 * synthetic fixture alert.
 */
export function ScamAlertDismissModal({
  alertId,
  alertTitle,
  onCancel,
  onConfirm,
}: ScamAlertDismissModalProps) {
  const copy = scamAlertsCopy.dismiss;

  return (
    <Modal
      open={alertId !== null}
      onClose={onCancel}
      title={copy.title}
      icon={CircleAlert}
      size="md"
      footer={
        <>
          <Button
            id="cancel-dismiss-btn"
            type="button"
            variant="secondary"
            size="md"
            onClick={onCancel}
            className="!px-4"
          >
            {copy.cancelLabel}
          </Button>
          <Button
            id="confirm-dismiss-btn"
            type="button"
            variant="primary"
            size="md"
            onClick={onConfirm}
            className="!px-4"
          >
            {copy.confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p id="dismiss-modal-desc" className="font-body text-body-sm leading-relaxed text-on-surface-variant">
          {copy.body}
        </p>
        {alertId ? (
          <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
            Dismissing{' '}
            <span className="font-mono text-mono-sm text-on-surface">{alertId}</span> (
            <span className="text-on-surface">{alertTitle}</span>)
          </p>
        ) : null}
        <p className="rounded border border-outline bg-surface-elevated px-gutter-md py-gutter-sm font-body text-body-sm leading-relaxed text-on-surface">
          {copy.localOnlyNote}
        </p>
      </div>
    </Modal>
  );
}
