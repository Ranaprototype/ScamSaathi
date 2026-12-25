import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check, Mail, TriangleAlert } from 'lucide-react';
import { AuthLayout } from '@/layouts/AuthLayout';
import { AuthBanner } from '@/components/forms/AuthBanner';
import { FormField } from '@/components/forms/FormField';
import { Button, ButtonLink, StateSwitcher } from '@/components/ui';
import { useAuthPreviewState } from '@/hooks/useAuthPreviewState';
import { useDemoRequest } from '@/hooks/useDemoRequest';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  DEMO_MASKED_EMAIL,
  DEMO_REQUEST_DELAY_MS,
  maskEmailAddress,
} from '@/lib/demoSession';
import {
  emailFormDefaultValues,
  emailFormSchema,
  type EmailFormValues,
} from '@/lib/authSchemas';

const PREVIEW_STATES = [
  'pending',
  'cooldown',
  'change-email',
  'invalid',
  'loading',
  'verified',
] as const;
type PreviewState = (typeof PREVIEW_STATES)[number];

const PREVIEW_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'cooldown', label: 'Resend Cooldown' },
  { value: 'change-email', label: 'Change Email' },
  { value: 'invalid', label: 'Invalid Link' },
  { value: 'loading', label: 'Loading' },
  { value: 'verified', label: 'Verified' },
];

const COOLDOWN_SECONDS = 45;

type VerifyView = 'pending' | 'verified';

/**
 * Email verification screen (demonstration only).
 *
 * The approved Stitch design uses a verification *link* email rather than a six-digit code,
 * so this screen keeps that structure: pending status, masked demo address, change-email form,
 * resend cooldown, and a preview confirmation action. Nothing is emailed or verified for real.
 */
export default function VerifyEmailPage() {
  usePageTitle('Verify email');

  const [view, setView] = useState<VerifyView>('pending');
  const [invalidLink, setInvalidLink] = useState(false);
  const [changeEmailOpen, setChangeEmailOpen] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState(DEMO_MASKED_EMAIL);
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const resendRequest = useDemoRequest();
  const verifyRequest = useDemoRequest();

  const { state: previewState, setState: setPreviewState, previewEnabled, nonce } =
    useAuthPreviewState<PreviewState>(PREVIEW_STATES, 'pending');

  const {
    control: emailControl,
    handleSubmit: handleEmailSubmit,
    reset: resetEmailForm,
  } = useForm<EmailFormValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: emailFormDefaultValues,
  });

  // Simulated resend cooldown countdown.
  const cooldownActive = cooldown > 0;
  useEffect(() => {
    if (!cooldownActive) return;
    const intervalId = window.setInterval(() => {
      setCooldown((current) => (current <= 1 ? 0 : current - 1));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [cooldownActive]);

  // Applies development-only preview states from the StateSwitcher / `?state=` parameter.
  useEffect(() => {
    if (!previewEnabled) return;

    resendRequest.cancel();
    verifyRequest.cancel();
    setView('pending');
    setInvalidLink(false);
    setChangeEmailOpen(false);
    setMaskedEmail(DEMO_MASKED_EMAIL);
    setCooldown(0);
    setResending(false);
    setVerifying(false);
    resetEmailForm(emailFormDefaultValues);

    if (previewState === 'cooldown') {
      setCooldown(COOLDOWN_SECONDS);
    } else if (previewState === 'change-email') {
      setChangeEmailOpen(true);
    } else if (previewState === 'invalid') {
      setInvalidLink(true);
    } else if (previewState === 'loading') {
      setResending(true);
    } else if (previewState === 'verified') {
      setView('verified');
    }
  }, [previewEnabled, previewState, nonce, resendRequest, verifyRequest, resetEmailForm]);

  // Simulated resend: brief loading state, then a 45 second local cooldown.
  const handleResend = () => {
    if (resending || verifying || cooldown > 0) return;

    setResending(true);
    resendRequest.run(DEMO_REQUEST_DELAY_MS, () => {
      setResending(false);
      setInvalidLink(false);
      setCooldown(COOLDOWN_SECONDS);
    });
  };

  // Preview-only confirmation action from the approved design.
  const handleConfirmVerification = () => {
    if (resending || verifying || view !== 'pending') return;

    setVerifying(true);
    verifyRequest.run(DEMO_REQUEST_DELAY_MS, () => {
      setVerifying(false);
      setInvalidLink(false);
      setChangeEmailOpen(false);
      setCooldown(0);
      setView('verified');
    });
  };

  // The update form commits only the masked address and immediately clears the raw input value.
  const onUpdateEmail = (values: EmailFormValues) => {
    setMaskedEmail(maskEmailAddress(values.email));
    resetEmailForm(emailFormDefaultValues);
    setChangeEmailOpen(false);
    setInvalidLink(false);
    setVerifying(false);
    setCooldown(COOLDOWN_SECONDS);
  };

  return (
    <AuthLayout
      title="Verify Your Email"
      description="Confirm your email to activate your private workspace."
      size="wide"
    >
      {previewEnabled ? (
        <StateSwitcher
          options={PREVIEW_OPTIONS}
          value={previewState}
          onChange={(next) => setPreviewState(next as PreviewState)}
          label="State:"
          ariaLabel="Email verification state preview"
          className="border-b border-outline-subtle pb-4"
        />
      ) : null}

      {view === 'pending' ? (
        <div className="flex flex-col gap-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-outline bg-surface-elevated text-on-surface">
            <Mail className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-display-sm text-on-surface">
              Verify your email address
            </h2>
            <p className="font-body text-body-md text-pretty text-on-surface-variant">
              Verification is pending. Open the verification link sent to your demonstration
              email address to activate your workspace.
            </p>
          </div>

          {invalidLink ? (
            <AuthBanner
              tone="status"
              role="alert"
              icon={TriangleAlert}
              title="Verification link invalid or expired"
            >
              This demonstration verification link is no longer valid. Request a new verification
              email to continue.
            </AuthBanner>
          ) : null}

          <div className="flex items-center justify-between gap-3 rounded border border-outline bg-surface-elevated p-3.5">
            <span
              data-masked-email
              className="min-w-0 break-all font-mono text-mono-sm text-on-surface"
            >
              {maskedEmail}
            </span>
            <button
              type="button"
              aria-expanded={changeEmailOpen}
              aria-controls="change-email-form"
              onClick={() => setChangeEmailOpen((open) => !open)}
              className="inline-flex shrink-0 items-center font-label text-label-sm text-on-surface hover:underline max-sm:min-h-11 max-sm:px-1"
            >
              Change email
            </button>
          </div>

          {changeEmailOpen ? (
            <form
              id="change-email-form"
              noValidate
              onSubmit={handleEmailSubmit(onUpdateEmail)}
              className="flex flex-col gap-3 rounded border border-outline bg-surface p-4"
            >
              <FormField
                control={emailControl}
                name="email"
                id="new-verify-email"
                label="Update email address"
                type="email"
                autoComplete="email"
                placeholder="new-email@organization.com"
                inputSize="sm"
              />
              <div className="flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setChangeEmailOpen(false);
                    resetEmailForm(emailFormDefaultValues);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm">
                  Update &amp; Resend
                </Button>
              </div>
            </form>
          ) : null}

          <div className="flex flex-col gap-2.5 pt-1">
            <Button
              type="button"
              size="lg"
              fullWidth
              loading={resending}
              loadingText="Sending verification email..."
              disabled={cooldown > 0 || verifying}
              onClick={handleResend}
            >
              Resend Verification Email
            </Button>

            {cooldown > 0 ? (
              <p className="text-center font-body text-body-sm tabular-nums text-on-surface-variant">
                You can request another verification email in{' '}
                <span className="font-medium text-on-surface">{cooldown}</span>s.
              </p>
            ) : null}

            <Button
              type="button"
              variant="secondary"
              size="md"
              fullWidth
              loading={verifying}
              loadingText="Verifying..."
              disabled={resending}
              onClick={handleConfirmVerification}
            >
              Confirm Verification (Preview User Action)
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-on-primary">
            <Check className="h-5 w-5" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-1.5">
            <h2 className="font-display text-display-sm text-on-surface">Email verified</h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Your demonstration email address has been verified. You can now sign in to your
              ScamSaathi workspace.
            </p>
          </div>

          <ButtonLink
            to="/login"
            replace
            size="lg"
            fullWidth
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
          >
            Continue to Sign In
          </ButtonLink>
        </div>
      )}

      <div className="flex items-center justify-center border-t border-outline-subtle pt-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface hover:underline max-sm:min-h-11 max-sm:min-w-11 max-sm:justify-center"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Sign In</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
