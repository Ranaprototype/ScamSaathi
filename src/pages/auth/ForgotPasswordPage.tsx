import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { AuthLayout } from '@/layouts/AuthLayout';
import { AuthBanner } from '@/components/forms/AuthBanner';
import { FormField } from '@/components/forms/FormField';
import { Button, StateSwitcher } from '@/components/ui';
import { useAuthPreviewState } from '@/hooks/useAuthPreviewState';
import { useDemoRequest } from '@/hooks/useDemoRequest';
import { usePageTitle } from '@/hooks/usePageTitle';
import { DEMO_PROFILE, DEMO_REQUEST_DELAY_MS } from '@/lib/demoSession';
import {
  emailFormDefaultValues,
  emailFormSchema,
  type EmailFormValues,
} from '@/lib/authSchemas';

const PREVIEW_STATES = ['default', 'validation', 'loading', 'sent'] as const;
type PreviewState = (typeof PREVIEW_STATES)[number];

const PREVIEW_OPTIONS = [
  { value: 'default', label: 'Default' },
  { value: 'validation', label: 'Validation' },
  { value: 'loading', label: 'Sending' },
  { value: 'sent', label: 'Sent' },
];

type ForgotStatus = 'idle' | 'loading' | 'sent';

/**
 * Forgot password screen (demonstration only).
 * The request is simulated locally: no email is sent and no account is looked up.
 */
export default function ForgotPasswordPage() {
  usePageTitle('Reset password');

  const [status, setStatus] = useState<ForgotStatus>('idle');
  const submitRequest = useDemoRequest();

  const { state: previewState, setState: setPreviewState, previewEnabled, nonce } =
    useAuthPreviewState<PreviewState>(PREVIEW_STATES, 'default');

  const {
    control,
    handleSubmit,
    reset,
    trigger,
  } = useForm<EmailFormValues>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: emailFormDefaultValues,
  });

  // Applies development-only preview states from the StateSwitcher / `?state=` parameter.
  useEffect(() => {
    if (!previewEnabled) return;

    submitRequest.cancel();
    setStatus('idle');

    if (previewState === 'validation') {
      reset({ email: 'invalid-email' });
      void trigger();
    } else if (previewState === 'loading') {
      reset({ email: DEMO_PROFILE.email });
      setStatus('loading');
    } else if (previewState === 'sent') {
      reset({ email: DEMO_PROFILE.email });
      setStatus('sent');
    } else {
      reset(emailFormDefaultValues);
    }
  }, [previewEnabled, previewState, nonce, reset, trigger, submitRequest]);

  const onSubmit = (_values: EmailFormValues) => {
    if (status === 'loading') return;

    // The address is not stored or transmitted; the confirmation is simulated after a delay.
    setStatus('loading');
    submitRequest.run(DEMO_REQUEST_DELAY_MS, () => {
      setStatus('sent');
    });
  };

  return (
    <AuthLayout
      title="Account Recovery"
      description="Securely regain access to your investigation workspace."
    >
      {previewEnabled ? (
        <StateSwitcher
          options={PREVIEW_OPTIONS}
          value={previewState}
          onChange={(next) => setPreviewState(next as PreviewState)}
          label="State:"
          ariaLabel="Password recovery state preview"
          className="border-b border-outline-subtle pb-4"
        />
      ) : null}

      <div className="flex flex-col gap-1.5">
        <h2 className="font-display text-display-sm text-on-surface">Reset your password</h2>
        <p className="font-body text-body-md text-on-surface-variant">
          Enter your email address to simulate password recovery instructions.
        </p>
      </div>

      {status === 'sent' ? (
        <AuthBanner tone="status" icon={MailCheck} title="Reset request received">
          No email is sent in this demonstration. If an account matched that address in a live
          workspace, password reset instructions would be delivered there, and the response would
          not reveal whether the email is registered.
        </AuthBanner>
      ) : null}

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField
          control={control}
          name="email"
          label="Email address"
          type="email"
          autoComplete="email"
          placeholder="name@organization.com"
        />

        <Button
          type="submit"
          size="lg"
          fullWidth
          loading={status === 'loading'}
          loadingText="Sending reset link..."
        >
          Send Reset Link
        </Button>
      </form>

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
