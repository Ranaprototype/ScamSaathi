import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, ConfirmDialog, useToast } from '@/components/ui';
import { SETTINGS_MESSAGES } from '@/data/demoSettings';
import { useAuthStore } from '@/store/useAuthStore';

export interface AccountActionsSectionProps {
  onOpenDelete: () => void;
}

/**
 * Account Actions section. "Sign Out" ends the real local demonstration session and returns
 * to /login; "Delete Account" opens the honest demonstration-only confirmation dialog.
 */
export function AccountActionsSection({ onOpenDelete }: AccountActionsSectionProps) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const signOutDemo = useAuthStore((state) => state.signOutDemo);
  const [signOutOpen, setSignOutOpen] = useState(false);

  function handleConfirmSignOut() {
    setSignOutOpen(false);
    signOutDemo();
    toast(SETTINGS_MESSAGES.signOutToast);
    navigate('/login', { replace: true });
  }

  return (
    <section
      id="sec-account-actions"
      aria-labelledby="heading-danger"
      className="flex scroll-mt-20 flex-col gap-4 rounded-md border border-primary/30 bg-surface p-gutter-xl"
    >
      <div className="border-b border-outline-subtle pb-3">
        <h2
          id="heading-danger"
          className="font-title text-title-md font-semibold text-on-surface"
        >
          Account Actions
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant">
          Sign out of your current session or permanently delete your workspace account.
        </p>
      </div>

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <span className="block font-label text-label-md text-on-surface">
            Sign out of ScamSaathi
          </span>
          <span className="font-body text-body-sm text-on-surface-variant">
            Ends your current active session on this browser.
          </span>
        </div>
        <Button
          id="signout-btn"
          type="button"
          variant="secondary"
          size="md"
          onClick={() => setSignOutOpen(true)}
          className="shrink-0 max-lg:min-h-11"
        >
          Sign Out
        </Button>
      </div>

      <div className="flex flex-col justify-between gap-4 border-t border-outline-subtle pt-4 sm:flex-row sm:items-center">
        <div>
          <span className="block font-label text-label-md text-on-surface">Delete Account</span>
          <span className="font-body text-body-sm text-on-surface-variant">
            Permanently removes your profile, investigation history, and workspace preferences.
            This cannot be undone.
          </span>
        </div>
        <Button
          id="danger-delete-account-btn"
          type="button"
          variant="primary"
          size="md"
          onClick={onOpenDelete}
          className="shrink-0 max-lg:min-h-11"
        >
          Delete Account
        </Button>
      </div>

      <ConfirmDialog
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        onConfirm={handleConfirmSignOut}
        title={SETTINGS_MESSAGES.signOutTitle}
        description={SETTINGS_MESSAGES.signOutBody}
        confirmLabel="Sign Out"
        cancelLabel="Cancel"
      />
    </section>
  );
}
