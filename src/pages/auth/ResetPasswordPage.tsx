import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  KeyRound,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { AuthLayout, type AuthBrandBullet } from '@/layouts/AuthLayout';
import { AuthBanner } from '@/components/forms/AuthBanner';
import { FormField } from '@/components/forms/FormField';
import { PasswordStrength, PasswordStrengthLabel } from '@/components/forms/PasswordStrength';
import { Button, ButtonLink, StateSwitcher } from '@/components/ui';
import { useAuthPreviewState } from '@/hooks/useAuthPreviewState';
import { useDemoRequest } from '@/hooks/useDemoRequest';
import { usePageTitle } from '@/hooks/usePageTitle';
import { DEMO_REDIRECT_DELAY_MS, DEMO_REQUEST_DELAY_MS } from '@/lib/demoSession';
import {
  resetPasswordDefaultValues,
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from '@/lib/authSchemas';

const PREVIEW_STATES = ['default', 'validation', 'expired', 'loading', 'success'] as const;
type PreviewState = (typeof PREVIEW_STATES)[number];

const PREVIEW_OPTIONS = [
  { value: 'default', label: 'Default' },
  { value: 'validation', label: 'Validation' },
  { value: 'expired', label: 'Invalid / Expired Link' },
  { value: 'loading', label: 'Loading' },
  { value: 'success', label: 'Success' },
];

const BRAND_BULLETS: AuthBrandBullet[] = [
  { icon: KeyRound, text: 'Recovery links expire automatically after 15 minutes' },
  { icon: ShieldCheck, text: 'Previous workspace sessions are revoked upon reset' },
];

const DEMO_FILL: ResetPasswordFormValues = {
  password: 'StrongPass#2026',
  confirmPassword: 'StrongPass#2026',
};

type ResetView = 'form' | 'loading' | 'expired' | 'success';

/**
 * Set new password screen (demonstration only).
 * No password is changed anywhere; a valid submission shows the approved confirmation
 * state and moves on to the simulated sign-in screen.
 */
export default function ResetPasswordPage() {
  usePageTitle('Set new password');

  const navigate = useNavigate();
  const [view, setView] = useState<ResetView>('form');
  const submitRequest = useDemoRequest();
  const redirectRequest = useDemoRequest();

  const { state: previewState, setState: setPreviewState, previewEnabled, nonce } =
    useAuthPreviewState<PreviewState>(PREVIEW_STATES, 'default');

  const {
    control,
    handleSubmit,
    reset,
    trigger,
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: resetPasswordDefaultValues,
  });

  const password = useWatch({ control, name: 'password' }) ?? '';

  // Applies development-only preview states from the StateSwitcher / `?state=` parameter.
  useEffect(() => {
    if (!previewEnabled) return;

    submitRequest.cancel();
    redirectRequest.cancel();
    setView('form');

    if (previewState === 'validation') {
      reset({ password: 'weakpass', confirmPassword: 'different' });
      void trigger();
    } else if (previewState === 'expired') {
      reset(resetPasswordDefaultValues);
      setView('expired');
    } else if (previewState === 'loading') {
      reset(DEMO_FILL);
      setView('loading');
    } else if (previewState === 'success') {
      reset(resetPasswordDefaultValues);
      setView('success');
    } else {
      reset(resetPasswordDefaultValues);
    }
  }, [previewEnabled, previewState, nonce, reset, trigger, submitRequest, redirectRequest]);

  const onSubmit = (_values: ResetPasswordFormValues) => {
    if (view !== 'form') return;

    // No credential exists to change; the reset is simulated locally.
    setView('loading');
    submitRequest.run(DEMO_REQUEST_DELAY_MS, () => {
      setView('success');
      redirectRequest.run(DEMO_REDIRECT_DELAY_MS, () => {
        navigate('/login', { replace: true });
      });
    });
  };

  const banner = (() => {
    if (view === 'expired') {
      return (
        <AuthBanner
          tone="status"
          role="alert"
          icon={TriangleAlert}
          title="Invalid or expired reset link"
          action={
            <ButtonLink
              to="/forgot-password"
              size="md"
              rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Request New Reset Link
            </ButtonLink>
          }
        >
          This password recovery token has expired or has already been used. Request a new
          recovery link to continue.
        </AuthBanner>
      );
    }

    if (view === 'success') {
      return (
        <AuthBanner
          tone="status"
          icon={CircleCheck}
          title="Password updated (Demonstration)"
          action={
            <ButtonLink
              to="/login"
              replace
              size="md"
              rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Return to Login
            </ButtonLink>
          }
        >
          No real credential was changed. This demonstration simulated a successful reset; you
          can return to the sign-in screen.
        </AuthBanner>
      );
    }

    return null;
  })();

  return (
    <AuthLayout
      title="Account Recovery"
      description="Create a strong, unique password to protect your private investigation workspace."
      bullets={BRAND_BULLETS}
    >
      {previewEnabled ? (
        <StateSwitcher
          options={PREVIEW_OPTIONS}
          value={previewState}
          onChange={(next) => setPreviewState(next as PreviewState)}
          label="State:"
          ariaLabel="Set new password state preview"
          className="border-b border-outline-subtle pb-4"
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-display-sm text-on-surface">Set New Password</h2>
        <p className="font-body text-body-md text-on-surface-variant">
          Create a new password to regain access to your workspace.
        </p>
      </div>

      {banner}

      {view === 'form' || view === 'loading' ? (
        <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormField
            control={control}
            name="password"
            password
            label="New password"
            labelAccessory={<PasswordStrengthLabel password={password} />}
            footer={<PasswordStrength password={password} showMeter />}
            autoComplete="new-password"
            placeholder="Enter a strong password"
          />

          <FormField
            control={control}
            name="confirmPassword"
            password
            label="Confirm password"
            autoComplete="new-password"
            placeholder="Re-enter your new password"
          />

          <Button
            type="submit"
            size="lg"
            fullWidth
            loading={view === 'loading'}
            loadingText="Resetting password..."
            className="mt-1"
          >
            Reset Password
          </Button>
        </form>
      ) : null}

      <div className="flex items-center justify-center border-t border-outline-subtle pt-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface hover:underline max-sm:min-h-11 max-sm:min-w-11 max-sm:justify-center"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Return to Login</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
