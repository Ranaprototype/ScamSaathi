import { Button, Modal } from '@/components/ui';
import { adminModerationCopy } from '@/data/demoAdminModeration';

export interface AdminModerationInfoDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Honest moderation-information dialog opened from the Demonstration Data chip. Explains the
 * synthetic dataset, separation of moderation and verification, demo-derived evidence status,
 * and local-only actions without inventing any real moderation or verification claims.
 */
export function AdminModerationInfoDialog({ open, onClose }: AdminModerationInfoDialogProps) {
  const copy = adminModerationCopy.info;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={copy.title}
      description={copy.description}
      size="lg"
      footer={
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={onClose}
          className="max-lg:min-h-11"
        >
          {copy.closeLabel}
        </Button>
      }
    >
      <ul id="moderation-info-list" className="flex flex-col gap-3">
        {copy.points.map((point) => (
          <li key={point.heading} className="flex flex-col gap-1">
            <h3 className="font-label text-label-md font-semibold text-on-surface">
              {point.heading}
            </h3>
            <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
              {point.body}
            </p>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
