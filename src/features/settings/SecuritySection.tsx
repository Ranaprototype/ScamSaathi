import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Laptop, Smartphone } from 'lucide-react';
import { Button, Card, ConfirmDialog, useToast } from '@/components/ui';
import { FormField } from '@/components/forms/FormField';
import {
  changePasswordDefaultValues,
  changePasswordSchema,
  PASSWORD_FORM_ERROR_MESSAGE,
  PASSWORD_REQUIREMENTS_TEXT,
  type ChangePasswordFormValues,
} from '@/lib/settingsSchemas';
import { DEMO_SETTINGS_SESSIONS, SETTINGS_MESSAGES } from '@/data/demoSettings';
import { useSettingsStore } from '@/store/useSettingsStore';

/**
 * Security section: Change Password form (RHF + Zod validation, honestly demonstration-only),
 * Two-Factor Authentication preview, and synthetic Active Sessions list.
 */
export function SecuritySection() {
  const twoFactorEnabled = useSettingsStore((state) => state.twoFactorEnabled);
  const otherSessionsCleared = useSettingsStore((state) => state.otherSessionsCleared);
  const setTwoFactorEnabled = useSettingsStore((state) => state.setTwoFactorEnabled);
  const clearOtherSessions = useSettingsStore((state) => state.clearOtherSessions);
  const { toast } = useToast();

  const [twoFactorDialogOpen, setTwoFactorDialogOpen] = useState(false);
  const [sessionsDialogOpen, setSessionsDialogOpen] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);
  const passwordFormRef = useRef<HTMLFormElement | null>(null);

  const {
    control,
    handleSubmit,
    reset,
    clearErrors,
    formState: { errors, isDirty },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: changePasswordDefaultValues,
  });

  function onPasswordValid() {
    reset(changePasswordDefaultValues);
    clearErrors();
    setPasswordFeedback(SETTINGS_MESSAGES.passwordDemo);
    toast(SETTINGS_MESSAGES.passwordDemo);
  }

  function onPasswordInvalid() {
    setPasswordFeedback(null);
    const firstInvalid = passwordFormRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    firstInvalid?.focus();
  }

  function handleToggleTwoFactor() {
    const next = !twoFactorEnabled;
    setTwoFactorEnabled(next);
    setTwoFactorDialogOpen(false);
    toast(
      next ? SETTINGS_MESSAGES.twoFactorEnabledToast : SETTINGS_MESSAGES.twoFactorDisabledToast,
    );
  }

  function handleRequestClearOtherSessions() {
    if (otherSessionsCleared) {
      toast(SETTINGS_MESSAGES.sessionsNoneToast);
      return;
    }
    setSessionsDialogOpen(true);
  }

  function handleConfirmClearOtherSessions() {
    clearOtherSessions();
    setSessionsDialogOpen(false);
    toast(SETTINGS_MESSAGES.sessionsToast);
  }

  const hasPasswordErrors = Boolean(
    errors.currentPassword || errors.newPassword || errors.confirmPassword,
  );
  const currentSession = DEMO_SETTINGS_SESSIONS.find((session) => session.id === 'current');
  const otherSession = DEMO_SETTINGS_SESSIONS.find((session) => session.id === 'other');

  return (
    <Card
      as="section"
      id="sec-security"
      aria-labelledby="heading-security"
      padding="lg"
      className="flex scroll-mt-20 flex-col gap-6"
    >
      <div className="border-b border-outline-subtle pb-4">
        <h2
          id="heading-security"
          className="font-title text-title-md font-semibold text-on-surface"
        >
          Security
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant">
          Password management, two-factor authentication, and active workspace sessions (interface
          states).
        </p>
      </div>

      {/* Change Password */}
      <form
        ref={passwordFormRef}
        id="password-form"
        noValidate
        onSubmit={handleSubmit(onPasswordValid, onPasswordInvalid)}
        className="flex flex-col gap-4 border-b border-outline-subtle pb-6"
      >
        <h3 className="font-label text-label-md text-on-surface">Change Password</h3>

        {hasPasswordErrors ? (
          <div
            id="password-error-box"
            role="alert"
            className="rounded border border-primary/40 bg-surface-elevated p-3 font-body text-body-sm text-on-surface"
          >
            {PASSWORD_FORM_ERROR_MESSAGE}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField
            control={control}
            name="currentPassword"
            id="current-password"
            password
            label="Current Password"
            placeholder="••••••••••••"
            autoComplete="current-password"
            className="max-lg:min-h-11"
          />
          <FormField
            control={control}
            name="newPassword"
            id="new-password"
            password
            label="New Password"
            placeholder="Minimum 12 characters"
            autoComplete="new-password"
            className="max-lg:min-h-11"
          />
          <FormField
            control={control}
            name="confirmPassword"
            id="confirm-password"
            password
            label="Confirm New Password"
            placeholder="Re-enter new password"
            autoComplete="new-password"
            className="max-lg:min-h-11"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            id="password-requirements"
            className="font-body text-body-sm text-on-surface-variant"
          >
            {PASSWORD_REQUIREMENTS_TEXT}
          </p>
          <Button
            id="update-password-btn"
            type="submit"
            variant="primary"
            size="md"
            className="shrink-0 max-lg:min-h-11"
          >
            Update Password
          </Button>
        </div>

        {passwordFeedback && !isDirty ? (
          <p
            id="password-demo-status"
            role="status"
            aria-live="polite"
            className="rounded border border-outline bg-surface-elevated p-3 font-body text-body-sm text-on-surface"
          >
            {passwordFeedback}
          </p>
        ) : null}
      </form>

      {/* Two-Factor Authentication */}
      <div className="flex flex-col justify-between gap-4 border-b border-outline-subtle pb-6 sm:flex-row sm:items-center">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-label text-label-md text-on-surface">
              Two-Factor Authentication (2FA)
            </h3>
            <span
              id="twofa-badge"
              className="rounded-sm border border-outline bg-surface-elevated px-2 py-0.5 font-label text-label-sm text-on-surface-variant"
            >
              {twoFactorEnabled ? 'Enabled (Demo State)' : 'Disabled (Demo State)'}
            </span>
          </div>
          <p className="font-body text-body-sm text-on-surface-variant">
            Interface state preview — backend authenticator enrollment is not connected in this
            workspace.
          </p>
        </div>
        <Button
          id="toggle-twofa-btn"
          type="button"
          variant="secondary"
          size="md"
          onClick={() => setTwoFactorDialogOpen(true)}
          className="shrink-0 max-lg:min-h-11"
        >
          {twoFactorEnabled ? 'Disable 2FA' : 'Enable 2FA'}
        </Button>
      </div>

      {/* Active Sessions */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-label text-label-md text-on-surface">Active Sessions (Demo)</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Devices currently signed in to this demonstration workspace.
            </p>
          </div>
          <Button
            id="signout-sessions-btn"
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleRequestClearOtherSessions}
            className="shrink-0 max-lg:min-h-11"
          >
            Sign Out Other Sessions
          </Button>
        </div>

        <div
          id="sessions-list"
          className="divide-y divide-outline-subtle rounded border border-outline"
        >
          {currentSession ? (
            <div className="flex items-center justify-between gap-3 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <Laptop className="h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block break-words font-body text-body-sm font-medium text-on-surface">
                    {currentSession.device}
                  </span>
                  <span className="block font-body text-body-sm tabular-nums text-on-surface-variant">
                    Last active: {currentSession.lastActive}
                  </span>
                </div>
              </div>
              <span className="shrink-0 rounded-sm border border-outline bg-primary-container px-2 py-0.5 font-label text-label-sm text-on-surface">
                {currentSession.badge}
              </span>
            </div>
          ) : null}

          {otherSession && !otherSessionsCleared ? (
            <div id="secondary-session-row" className="flex items-center justify-between gap-3 p-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <Smartphone
                  className="h-4 w-4 shrink-0 text-on-surface-variant"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="block break-words font-body text-body-sm font-medium text-on-surface">
                    {otherSession.device}
                  </span>
                  <span className="block font-body text-body-sm tabular-nums text-on-surface-variant">
                    Last active: {otherSession.lastActive}
                  </span>
                </div>
              </div>
              <span className="shrink-0 font-label text-label-sm text-on-surface-variant">
                {otherSession.badge}
              </span>
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={twoFactorDialogOpen}
        onClose={() => setTwoFactorDialogOpen(false)}
        onConfirm={handleToggleTwoFactor}
        title={
          twoFactorEnabled
            ? SETTINGS_MESSAGES.twoFactorDisableTitle
            : SETTINGS_MESSAGES.twoFactorEnableTitle
        }
        description={
          twoFactorEnabled
            ? SETTINGS_MESSAGES.twoFactorDisableBody
            : SETTINGS_MESSAGES.twoFactorEnableBody
        }
        confirmLabel="Confirm"
        cancelLabel="Cancel"
      />

      <ConfirmDialog
        open={sessionsDialogOpen}
        onClose={() => setSessionsDialogOpen(false)}
        onConfirm={handleConfirmClearOtherSessions}
        title={SETTINGS_MESSAGES.sessionsTitle}
        description={SETTINGS_MESSAGES.sessionsBody}
        confirmLabel="Confirm"
        cancelLabel="Cancel"
      />
    </Card>
  );
}
