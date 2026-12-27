import { Card, Select } from '@/components/ui';
import { ACCOUNT_PREFERENCE_FIELDS } from '@/data/demoSettings';
import { useSettingsStore } from '@/store/useSettingsStore';

/**
 * Account Preferences section: regional formatting and default workspace behavior selects.
 * Values are local draft state; the header "Unsaved changes" banner appears until saved.
 */
export function AccountPreferencesSection() {
  const draft = useSettingsStore((state) => state.draftAccountPreferences);
  const setDraft = useSettingsStore((state) => state.setDraftAccountPreference);

  return (
    <Card
      as="section"
      id="sec-account"
      aria-labelledby="heading-account"
      padding="lg"
      className="flex scroll-mt-20 flex-col gap-5"
    >
      <div className="border-b border-outline-subtle pb-4">
        <h2
          id="heading-account"
          className="font-title text-title-md font-semibold text-on-surface"
        >
          Account Preferences
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant">
          Regional formatting and default workspace behavior.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {ACCOUNT_PREFERENCE_FIELDS.map((field) => (
          <Select
            key={field.id}
            id={field.id}
            label={field.label}
            options={field.options}
            value={draft[field.key]}
            onChange={(event) => setDraft(field.key, event.target.value)}
            containerClassName={field.fullWidth ? 'sm:col-span-2' : undefined}
            className="max-lg:min-h-11"
          />
        ))}
      </div>

      <p id="account-preferences-note" className="font-body text-body-sm text-on-surface-variant">
        Interface preview only — these selections are kept in this page session after you choose
        Save above and reset on reload. They do not change other screens or reach a server.
      </p>
    </Card>
  );
}
