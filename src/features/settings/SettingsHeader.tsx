import { Button, PageHeader } from '@/components/ui';
import {
  SETTINGS_PAGE_DESCRIPTION,
  SETTINGS_PAGE_TITLE,
  SETTINGS_DEMO_CHIP,
} from '@/data/demoSettings';

export interface SettingsHeaderProps {
  /** True when Account Preferences or Privacy & Data draft values differ from saved values. */
  dirty: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

/**
 * Page header with the synthetic demonstration chip and the Stitch "Unsaved changes" banner.
 * The banner only appears while local preference drafts differ from their saved local state.
 */
export function SettingsHeader({ dirty, onDiscard, onSave }: SettingsHeaderProps) {
  return (
    <PageHeader
      title={SETTINGS_PAGE_TITLE}
      breadcrumbs={[{ label: 'Overview', href: '/overview' }, { label: SETTINGS_PAGE_TITLE }]}
      meta={
        <span
          id="settings-demo-chip"
          className="rounded-sm border border-outline bg-primary-container px-2.5 py-0.5 font-label text-label-sm text-on-primary-container"
        >
          {SETTINGS_DEMO_CHIP}
        </span>
      }
      description={SETTINGS_PAGE_DESCRIPTION}
      bordered
      actions={
        dirty ? (
          <div
            id="unsaved-banner"
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center gap-3 rounded border border-primary/40 bg-surface-elevated px-3.5 py-2"
          >
            <span className="font-label text-label-sm text-on-surface">Unsaved changes</span>
            <button
              id="discard-all-btn"
              type="button"
              onClick={onDiscard}
              className="rounded font-label text-label-sm text-on-surface-variant transition-colors duration-state-change hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary max-lg:inline-flex max-lg:min-h-11 max-lg:items-center max-lg:px-2"
            >
              Discard
            </button>
            <Button
              id="save-all-btn"
              type="button"
              variant="primary"
              size="sm"
              onClick={onSave}
              aria-label="Save workspace preferences"
              className="max-lg:min-h-11"
            >
              Save
            </Button>
          </div>
        ) : undefined
      }
    />
  );
}
