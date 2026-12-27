import { useState } from 'react';
import { Button, Card, useToast } from '@/components/ui';
import {
  areNotificationPreferencesEqual,
  NOTIFICATION_PREFERENCES,
  SETTINGS_MESSAGES,
} from '@/data/demoSettings';
import { useSettingsStore } from '@/store/useSettingsStore';

/**
 * Notification Preferences section: five synthetic in-app notification toggles with an
 * explicit Save action. Saving stores the local draft only; nothing is delivered.
 */
export function NotificationPreferencesSection() {
  const draft = useSettingsStore((state) => state.draftNotificationPreferences);
  const saved = useSettingsStore((state) => state.savedNotificationPreferences);
  const setDraft = useSettingsStore((state) => state.setDraftNotificationPreference);
  const saveNotificationDraft = useSettingsStore((state) => state.saveNotificationDraft);
  const { toast } = useToast();
  const [savedOnce, setSavedOnce] = useState(false);

  const dirty = !areNotificationPreferencesEqual(draft, saved);
  const statusText = dirty
    ? SETTINGS_MESSAGES.notificationStatusUnsaved
    : savedOnce
      ? SETTINGS_MESSAGES.notificationStatusSaved
      : SETTINGS_MESSAGES.notificationStatusIdle;

  function handleSave() {
    saveNotificationDraft();
    setSavedOnce(true);
    toast(SETTINGS_MESSAGES.notificationSavedToast);
  }

  return (
    <Card
      as="section"
      id="sec-notifications"
      aria-labelledby="heading-notifications"
      padding="lg"
      className="flex scroll-mt-20 flex-col gap-5"
    >
      <div className="border-b border-outline-subtle pb-4">
        <h2
          id="heading-notifications"
          className="font-title text-title-md font-semibold text-on-surface"
        >
          Notification Preferences
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant">
          Choose which workspace events trigger in-app notifications.
        </p>
      </div>

      <div className="divide-y divide-outline-subtle rounded border border-outline">
        {NOTIFICATION_PREFERENCES.map((definition) => (
          <label
            key={definition.id}
            htmlFor={definition.id}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-4 p-4"
          >
            <span className="flex flex-col gap-0.5">
              <span className="block font-label text-label-md text-on-surface">
                {definition.label}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {definition.description}
              </span>
            </span>
            <input
              id={definition.id}
              type="checkbox"
              checked={draft[definition.key]}
              onChange={(event) => setDraft(definition.key, event.target.checked)}
              className="h-4 w-4 shrink-0 rounded border-outline text-primary focus:ring-primary"
            />
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p
          id="notification-prefs-status"
          role="status"
          aria-live="polite"
          className="font-body text-body-sm text-on-surface-variant"
        >
          {statusText}
        </p>
        <Button
          id="save-notif-prefs-btn"
          type="button"
          variant="primary"
          size="md"
          onClick={handleSave}
          className="shrink-0 max-lg:min-h-11"
        >
          Save Preferences
        </Button>
      </div>
    </Card>
  );
}
