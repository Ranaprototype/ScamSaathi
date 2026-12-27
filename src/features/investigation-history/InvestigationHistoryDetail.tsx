import { Button } from '@/components/ui';
import { Modal } from '@/components/ui/Modal';
import { investigationHistoryCopy } from '@/data/demoInvestigationHistory';
import type { InvestigationHistoryRecord } from '@/data/demoInvestigationHistory';

const { detail } = investigationHistoryCopy;

/**
 * Investigation detail modal opened from a history record row.
 * Shows the masked artifact, type, risk, status, date, and summary.
 * Nothing here implies external verification or a real finding.
 */
export interface InvestigationHistoryDetailProps {
  open: boolean;
  onClose: () => void;
  record: InvestigationHistoryRecord | null;
}

export function InvestigationHistoryDetail({
  open,
  onClose,
  record,
}: InvestigationHistoryDetailProps) {
  const footer = (
    <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
      <Button variant="primary" size="md" onClick={onClose}>
        {detail.doneLabel}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={detail.modalTitle}
      size="md"
      bodyClassName="font-body text-body-sm text-on-surface"
      footer={footer}
    >
      {record ? (
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex flex-col gap-1">
            <span id="detail-case-id" className="font-mono text-mono-sm text-on-surface-variant">
              {record.id}
            </span>
            <h2 id="detail-modal-title" className="font-title text-title-md text-on-surface">
              {record.title}
            </h2>
          </div>
          <div
            id="detail-artifact"
            className="p-gutter-md bg-surface-elevated border border-outline rounded font-mono text-mono-sm text-on-surface break-all"
          >
            {record.artifact}
          </div>
          <div className="grid grid-cols-2 gap-gutter-md pt-gutter-xs">
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">
                {detail.typeLabel}
              </p>
              <p id="detail-type" className="font-body text-body-sm text-on-surface mt-0.5">
                {record.type}
              </p>
            </div>
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">
                {detail.riskLabel}
              </p>
              <p id="detail-risk" className="font-body text-body-sm text-on-surface mt-0.5">
                {record.risk}
              </p>
            </div>
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">
                {detail.statusLabel}
              </p>
              <p id="detail-status" className="font-body text-body-sm text-on-surface mt-0.5">
                {record.status}
              </p>
            </div>
            <div>
              <p className="font-label text-label-sm text-on-surface-variant">
                {detail.dateLabel}
              </p>
              <p id="detail-date" className="font-body text-body-sm text-on-surface mt-0.5">
                {record.dateLabel}
              </p>
            </div>
          </div>
          <p
            id="detail-summary"
            className="font-body text-body-sm text-on-surface-variant pt-gutter-xs border-t border-outline-subtle"
          >
            {detail.summaryPrefix} {record.summary} {detail.syntheticNote}
          </p>
        </div>
      ) : null}
    </Modal>
  );
}
