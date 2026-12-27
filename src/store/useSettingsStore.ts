import { create } from 'zustand';
import {
  DEFAULT_ACCOUNT_PREFERENCES,
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_PRIVACY_PREFERENCES,
  DEFAULT_SETTINGS_PROFILE,
  type AccountPreferenceKey,
  type AccountPreferences,
  type NotificationPreferenceKey,
  type NotificationPreferences,
  type PrivacyPreferenceKey,
  type PrivacyPreferences,
  type SettingsProfile,
} from '@/data/demoSettings';

/**
 * Local demonstration state for the Settings & Profile screen (Phase 15).
 *
 * Everything lives in memory for the current page session only. There is no persistence,
 * no backend call, and no network request; a page reload restores the synthetic defaults.
 */
export interface SettingsState {
  profile: SettingsProfile;

  savedAccountPreferences: AccountPreferences;
  draftAccountPreferences: AccountPreferences;
  savedPrivacyPreferences: PrivacyPreferences;
  draftPrivacyPreferences: PrivacyPreferences;

  savedNotificationPreferences: NotificationPreferences;
  draftNotificationPreferences: NotificationPreferences;

  twoFactorEnabled: boolean;
  otherSessionsCleared: boolean;

  updateProfile: (values: Pick<SettingsProfile, 'fullName' | 'displayName' | 'email'>) => void;
  setDraftAccountPreference: (key: AccountPreferenceKey, value: string) => void;
  setDraftPrivacyPreference: (key: PrivacyPreferenceKey, value: boolean) => void;
  savePreferenceDraft: () => void;
  discardPreferenceDraft: () => void;
  setDraftNotificationPreference: (key: NotificationPreferenceKey, value: boolean) => void;
  saveNotificationDraft: () => void;
  setTwoFactorEnabled: (enabled: boolean) => void;
  clearOtherSessions: () => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  profile: { ...DEFAULT_SETTINGS_PROFILE },

  savedAccountPreferences: { ...DEFAULT_ACCOUNT_PREFERENCES },
  draftAccountPreferences: { ...DEFAULT_ACCOUNT_PREFERENCES },
  savedPrivacyPreferences: { ...DEFAULT_PRIVACY_PREFERENCES },
  draftPrivacyPreferences: { ...DEFAULT_PRIVACY_PREFERENCES },

  savedNotificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
  draftNotificationPreferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },

  twoFactorEnabled: false,
  otherSessionsCleared: false,

  updateProfile: (values) =>
    set((state) => ({
      profile: { ...state.profile, ...values },
    })),

  setDraftAccountPreference: (key, value) =>
    set((state) => ({
      draftAccountPreferences: {
        ...state.draftAccountPreferences,
        [key]: value,
      },
    })),

  setDraftPrivacyPreference: (key, value) =>
    set((state) => ({
      draftPrivacyPreferences: {
        ...state.draftPrivacyPreferences,
        [key]: value,
      },
    })),

  savePreferenceDraft: () =>
    set((state) => ({
      savedAccountPreferences: { ...state.draftAccountPreferences },
      savedPrivacyPreferences: { ...state.draftPrivacyPreferences },
    })),

  discardPreferenceDraft: () =>
    set((state) => ({
      draftAccountPreferences: { ...state.savedAccountPreferences },
      draftPrivacyPreferences: { ...state.savedPrivacyPreferences },
    })),

  setDraftNotificationPreference: (key, value) =>
    set((state) => ({
      draftNotificationPreferences: {
        ...state.draftNotificationPreferences,
        [key]: value,
      },
    })),

  saveNotificationDraft: () =>
    set((state) => ({
      savedNotificationPreferences: { ...state.draftNotificationPreferences },
    })),

  setTwoFactorEnabled: (enabled) => set({ twoFactorEnabled: enabled }),

  clearOtherSessions: () => set({ otherSessionsCleared: true }),
}));
