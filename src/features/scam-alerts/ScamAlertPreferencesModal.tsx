import { useEffect, useState, type FormEvent } from 'react';
import { Button, Checkbox, Modal, Select } from '@/components/ui';
import {
  alertCategoryPills,
  preferenceLanguageOptions,
  preferenceRegionOptions,
  scamAlertsCopy,
  type ScamAlertPreferences,
} from '@/data/demoScamAlerts';

export interface ScamAlertPreferencesModalProps {
  open: boolean;
  preferences: ScamAlertPreferences;
  onCancel: () => void;
  onSave: (next: ScamAlertPreferences) => void;
}

const preferenceCategories = alertCategoryPills.filter((pill) => pill.value !== 'all');

/**
 * "Alert Preferences" modal from the approved Stitch reference. It is a local-only
 * demonstration: Save keeps the draft in this view only (no storage, sync, or delivery), and the
 * email channel is explicitly noted as not connected.
 */
export function ScamAlertPreferencesModal({
  open,
  preferences,
  onCancel,
  onSave,
}: ScamAlertPreferencesModalProps) {
  const copy = scamAlertsCopy.preferences;
  const [draft, setDraft] = useState<ScamAlertPreferences>(preferences);

  // Re-seed the draft from the applied preferences each time the modal opens.
  useEffect(() => {
    if (open) setDraft(preferences);
  }, [open, preferences]);

  function update<K extends keyof ScamAlertPreferences>(key: K, value: ScamAlertPreferences[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSave(draft);
  }

  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={copy.title}
      description={copy.description}
      size="lg"
      footer={
        <>
          <Button
            id="cancel-preferences-btn"
            type="button"
            variant="secondary"
            size="md"
            onClick={onCancel}
            className="!px-4"
          >
            {copy.cancelLabel}
          </Button>
          <Button
            id="save-preferences-btn"
            type="submit"
            form="preferences-form"
            variant="primary"
            size="md"
            className="!px-4"
          >
            {copy.saveLabel}
          </Button>
        </>
      }
    >
      <form id="preferences-form" noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
        <p className="rounded border border-outline bg-surface-elevated px-gutter-md py-gutter-sm font-body text-body-sm leading-relaxed text-on-surface">
          {copy.localOnlyNote}
        </p>

        <Checkbox
          id="pref-enabled"
          variant="boxed"
          align="start"
          checked={draft.enabled}
          onChange={(event) => update('enabled', event.target.checked)}
          label={copy.enabledTitle}
          description={copy.enabledBody}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-label text-label-md text-on-surface">
            {copy.priorityHeading}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Checkbox
              id="pref-high"
              variant="boxed"
              checked={draft.high}
              onChange={(event) => update('high', event.target.checked)}
              label={copy.priorityHigh}
            />
            <Checkbox
              id="pref-medium"
              variant="boxed"
              checked={draft.medium}
              onChange={(event) => update('medium', event.target.checked)}
              label={copy.priorityMedium}
            />
            <Checkbox
              id="pref-info"
              variant="boxed"
              checked={draft.informational}
              onChange={(event) => update('informational', event.target.checked)}
              label={copy.priorityInfo}
            />
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-label text-label-md text-on-surface">
            {copy.categoriesHeading}
          </legend>
          <div className="grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2">
            {preferenceCategories.map((category) => (
              <Checkbox
                key={category.value}
                id={`pref-category-${category.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                checked={draft.categories[category.value] ?? true}
                onChange={(event) =>
                  update('categories', {
                    ...draft.categories,
                    [category.value]: event.target.checked,
                  })
                }
                label={category.label}
              />
            ))}
          </div>
        </fieldset>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            id="pref-language"
            label={copy.languageLabel}
            inputSize="sm"
            options={preferenceLanguageOptions}
            value={draft.language}
            onChange={(event) => update('language', event.target.value)}
          />
          <Select
            id="pref-region"
            label={copy.regionLabel}
            inputSize="sm"
            options={preferenceRegionOptions}
            value={draft.region}
            onChange={(event) => update('region', event.target.value)}
          />
        </div>

        <fieldset className="flex flex-col gap-2 border-t border-outline-subtle pt-2">
          <legend className="mb-1 font-label text-label-md text-on-surface">
            {copy.deliveryHeading}
          </legend>
          <Checkbox
            id="pref-inapp"
            variant="boxed"
            align="start"
            checked={draft.inApp}
            onChange={(event) => update('inApp', event.target.checked)}
            label={copy.inAppTitle}
            description={copy.inAppBody}
          />
          <Checkbox
            id="pref-email"
            variant="boxed"
            align="start"
            checked={draft.email}
            onChange={(event) => update('email', event.target.checked)}
            label={copy.emailTitle}
            description={copy.emailBody}
          />
        </fieldset>
      </form>
    </Modal>
  );
}
