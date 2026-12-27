import { z } from 'zod';
import { EMAIL_INVALID_MESSAGE, EMAIL_REQUIRED_MESSAGE } from '@/lib/authSchemas';

/**
 * Validation rules for the Settings & Profile forms (Phase 15).
 *
 * Profile rules mirror the approved Stitch copy ("Please enter a valid full name and email
 * address before saving."). Password rules mirror the approved Settings requirements:
 * at least 12 characters, including uppercase, lowercase, and a number.
 */

export const PROFILE_NAME_REQUIRED_MESSAGE = 'Full name is required.';
export const PROFILE_NAME_SHORT_MESSAGE = 'Enter a full name of at least 2 characters.';
export const PROFILE_NAME_LONG_MESSAGE = 'Full name must be 80 characters or fewer.';
export const PROFILE_DISPLAY_NAME_LONG_MESSAGE = 'Display name must be 60 characters or fewer.';
export const PROFILE_FORM_ERROR_MESSAGE =
  'Please enter a valid full name and email address before saving.';

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, PROFILE_NAME_REQUIRED_MESSAGE)
    .min(2, PROFILE_NAME_SHORT_MESSAGE)
    .max(80, PROFILE_NAME_LONG_MESSAGE),
  displayName: z.string().trim().max(60, PROFILE_DISPLAY_NAME_LONG_MESSAGE),
  email: z.string().trim().min(1, EMAIL_REQUIRED_MESSAGE).email(EMAIL_INVALID_MESSAGE),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const PASSWORD_REQUIREMENTS_TEXT =
  'Requirements: at least 12 characters, including uppercase, lowercase, and a number.';

export const PASSWORD_REQUIRED_MESSAGE = 'Current password is required.';
export const NEW_PASSWORD_REQUIRED_MESSAGE = 'New password is required.';
export const NEW_PASSWORD_INVALID_MESSAGE =
  'New password must be at least 12 characters and include an uppercase letter, a lowercase letter, and a number.';
export const CONFIRM_PASSWORD_REQUIRED_MESSAGE = 'Re-enter the new password.';
export const PASSWORD_MISMATCH_MESSAGE = 'Passwords do not match.';
export const PASSWORD_FORM_ERROR_MESSAGE = 'Check the highlighted password fields and try again.';

/** Approved Settings password rule: 12+ characters with uppercase, lowercase, and a number. */
export function isSettingsPasswordValid(value: string): boolean {
  return (
    value.length >= 12 && /[A-Z]/.test(value) && /[a-z]/.test(value) && /[0-9]/.test(value)
  );
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, PASSWORD_REQUIRED_MESSAGE),
    newPassword: z.string().superRefine((value, ctx) => {
      if (value.length === 0) {
        ctx.addIssue({ code: 'custom', message: NEW_PASSWORD_REQUIRED_MESSAGE });
        return;
      }
      if (!isSettingsPasswordValid(value)) {
        ctx.addIssue({ code: 'custom', message: NEW_PASSWORD_INVALID_MESSAGE });
      }
    }),
    confirmPassword: z.string().min(1, CONFIRM_PASSWORD_REQUIRED_MESSAGE),
  })
  .superRefine((values, ctx) => {
    if (values.confirmPassword.length > 0 && values.newPassword !== values.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: PASSWORD_MISMATCH_MESSAGE,
      });
    }
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export const changePasswordDefaultValues: ChangePasswordFormValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};
