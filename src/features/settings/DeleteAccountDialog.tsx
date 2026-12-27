import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button, Input, Modal, useToast } from '@/components/ui';
import { SETTINGS_MESSAGES } from '@/data/demoSettings';

export interface DeleteAccountDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Delete Account confirmation dialog with the Stitch "Type DELETE to confirm" gate.
 * Deletion is not connected: confirming only shows an honest demonstration toast and removes
 * no data. Sensitive fields are never pre-filled.
 */
export function DeleteAccountDialog({ open, onClose }: DeleteAccountDialogProps) {
  const { toast } = useToast();
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (open) setTyped('');
  }, [open]);

  const confirmed = typed.trim() === 'DELETE';

  function handleConfirm() {
    if (!confirmed) return;
    setTyped('');
    onClose();
    toast(SETTINGS_MESSAGES.deleteToast);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={SETTINGS_MESSAGES.deleteTitle}
      description={SETTINGS_MESSAGES.deleteBody}
      icon={TriangleAlert}
      size="md"
      hideCloseButton
      closeOnBackdrop={false}
      footer={
        <>
          <Button
            id="delete-cancel-btn"
            type="button"
            variant="secondary"
            size="md"
            onClick={onClose}
            className="max-lg:min-h-11"
          >
            Cancel
          </Button>
          <Button
            id="delete-confirm-btn"
            type="button"
            variant="primary"
            size="md"
            disabled={!confirmed}
            onClick={handleConfirm}
            className="max-lg:min-h-11"
          >
            Delete Account
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div
          id="delete-demo-notice"
          role="note"
          className="rounded border border-outline bg-surface-elevated p-3 font-body text-body-sm text-on-surface"
        >
          {SETTINGS_MESSAGES.deleteNotice}
        </div>
        <Input
          id="delete-confirm-input"
          label={
            <>
              Type <code className="font-mono">DELETE</code> to confirm
            </>
          }
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          placeholder="DELETE"
          autoComplete="off"
          spellCheck={false}
          font="mono"
          aria-describedby="delete-demo-notice"
          className="max-lg:min-h-11"
        />
      </div>
    </Modal>
  );
}
