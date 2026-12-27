import { useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  ChevronDown,
  CircleCheck,
  Copy,
  Download,
} from 'lucide-react';
import { Button, DropdownMenu, Modal, buttonClassName, useToast } from '@/components/ui';
import { detailCopy } from '@/data/demoInvestigationDetail';

export interface InvestigationActionsProps {
  investigationId: string;
  archiveOpen: boolean;
  onRequestArchive: () => void;
  onCloseArchive: () => void;
  onConfirmArchive: () => void;
  onCopyId: () => void;
  onMarkReviewed: () => void;
}

/**
 * Header action row from Stitch: Back to Investigation History link, Export Investigation
 * button, and the More actions menu (Copy Case ID, Mark as Reviewed, Archive Investigation),
 * plus the Archive Investigation confirmation dialog.
 *
 * Export is intentionally an honest "unavailable" toast. Every other action is a local
 * frontend demonstration and never persists or submits anything.
 */
export function InvestigationActions({
  investigationId,
  archiveOpen,
  onRequestArchive,
  onCloseArchive,
  onConfirmArchive,
  onCopyId,
  onMarkReviewed,
}: InvestigationActionsProps) {
  const { toast } = useToast();
  const { actions } = detailCopy;
  const moreButtonRef = useRef<HTMLButtonElement | null>(null);

  function handleExport() {
    toast(actions.exportToast);
  }

  /**
   * Runs after the menu item click has closed the menu, returning focus to the More actions
   * trigger first so dialogs opened from the menu capture (and restore) a stable trigger.
   */
  function runFromMenu(action: () => void) {
    window.setTimeout(() => {
      moreButtonRef.current?.focus();
      action();
    }, 0);
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <Link
          id="back-to-history-btn"
          to="/investigation-history"
          className={buttonClassName({
            variant: 'secondary',
            size: 'md',
            className: '!px-3.5',
          })}
        >
          <ArrowLeft className="h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
          <span>{detailCopy.header.backLabel}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            id="export-case-btn"
            type="button"
            variant="primary"
            size="md"
            leftIcon={<Download className="h-4 w-4 shrink-0" aria-hidden="true" />}
            onClick={handleExport}
            className="!px-3.5"
          >
            {detailCopy.header.exportLabel}
          </Button>

          <DropdownMenu
            ariaLabel={actions.moreMenuLabel}
            trigger={
              <Button
                ref={moreButtonRef}
                id="more-actions-btn"
                type="button"
                variant="secondary"
                size="md"
                rightIcon={
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-on-surface-variant"
                    aria-hidden="true"
                  />
                }
                className="!px-3"
              >
                {detailCopy.header.moreLabel}
              </Button>
            }
            items={[
              {
                id: 'copy-case-id',
                label: actions.copyIdLabel,
                icon: Copy,
                onSelect: () => runFromMenu(onCopyId),
              },
              {
                id: 'mark-reviewed',
                label: actions.markReviewedLabel,
                icon: CircleCheck,
                onSelect: () => runFromMenu(onMarkReviewed),
              },
              {
                id: 'archive-investigation',
                label: actions.archiveLabel,
                icon: Archive,
                separatorBefore: true,
                onSelect: () => runFromMenu(onRequestArchive),
              },
            ]}
          />
        </div>
      </div>

      <Modal
        open={archiveOpen}
        onClose={onCloseArchive}
        title={actions.archiveModal.title}
        size="md"
        footer={
          <>
            <Button
              id="cancel-archive-btn"
              type="button"
              variant="secondary"
              size="md"
              onClick={onCloseArchive}
            >
              {actions.archiveModal.cancelLabel}
            </Button>
            <Button
              id="confirm-archive-btn"
              type="button"
              variant="primary"
              size="md"
              onClick={onConfirmArchive}
            >
              {actions.archiveModal.confirmLabel}
            </Button>
          </>
        }
      >
        <p className="font-body text-body-sm leading-relaxed text-on-surface-variant">
          {actions.archiveModal.bodyPrefix}
          <span className="break-all font-mono text-mono-sm text-on-surface">
            {investigationId}
          </span>
          {actions.archiveModal.bodySuffix}
        </p>
      </Modal>
    </>
  );
}
