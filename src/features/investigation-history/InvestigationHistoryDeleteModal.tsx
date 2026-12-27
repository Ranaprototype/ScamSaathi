import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import { investigationHistoryCopy } from '@/data/demoInvestigationHistory';

const { delete: deleteCopy } = investigationHistoryCopy;

/**
 * Delete confirmation modal for removing a history entry from the local preview.
 * Nothing is persisted or synced — removal is local to this view only.
 */
export interface InvestigationHistoryDeleteModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (id: string) => void;
  pendingId: string | null;
  pendingTitle: string;
}

export function InvestigationHistoryDeleteModal({
  open,
  onClose,
  onConfirm,
  pendingId,
  pendingTitle,
}: InvestigationHistoryDeleteModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={deleteCopy.title}
      size="sm"
      bodyClassName="font-body text-body-sm text-on-surface"
    >
      <div className="flex items-start gap-gutter-md">
        <span className="w-9 h-9 rounded-full bg-surface-elevated border border-outline flex items-center justify-center shrink-0 text-on-surface">
          <Trash2 className="w-4 h-4" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-gutter-xs">
          <p className="font-body text-body-sm text-on-surface-variant">
            {deleteCopy.body(pendingId ?? '', pendingTitle)}
          </p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Demonstration preview: removing only hides the entry locally in this view — nothing is stored or deleted.
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
        <Button variant="secondary" size="md" onClick={onClose}>
          {deleteCopy.cancel}
        </Button>
        <Button
          variant="primary"
          size="md"
          onClick={() => {
            if (pendingId) {
              onConfirm(pendingId);
            }
            onClose();
          }}
        >
          {deleteCopy.confirm}
        </Button>
      </div>
    </Modal>
  );
}
