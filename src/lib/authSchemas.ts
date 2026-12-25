import { z } from 'zod';
import { evaluatePassword } from '@/lib/password';

export const EMAIL_REQUIRED_MESSAGE = 'Email address is required.';
export const EMAIL_INVALID_MESSAGE = 'Enter a valid email address.';

/** Shared email rule used by login, registration, recovery, and change-email forms. */
export const emailFieldSchema = z
  .string()
  .min(1, EMAIL_REQUIRED_MESSAGE)
  .email(EMAIL_INVALID_MESSAGE);

function createStrongPasswordSchema(requiredMessage: string, weakMessage: string) {
  return z.string().superRefine((value, ctx) => {
    if (value.length === 0) {
      ctx.addIssue({ code: 'custom', message: requiredMessage });
      return;
    }
    if (!evaluatePassword(value).isStrong) {
      ctx.addIssue({ code: 'custom', message: weakMessage });
    }
  });
}

export const loginSchema = z.object({
  email: emailFieldSchema,
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .refine((value) => value.trim().length > 0, 'Full name is required.'),
    email: emailFieldSchema,
    password: createStrongPasswordSchema(
      'Password is required.',
      'Password does not meet all security requirements.',
    ),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    terms: z
      .boolean()
      .refine(
        (value) => value === true,
        'You must accept the Terms of Service to create an account.',
      ),
  })
  .superRefine((values, ctx) => {
    if (values.confirmPassword.length > 0 && values.password !== values.confirmPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' });
    }
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const emailFormSchema = z.object({
  email: emailFieldSchema,
});

export type EmailFormValues = z.infer<typeof emailFormSchema>;

export const resetPasswordSchema = z
  .object({
    password: createStrongPasswordSchema(
      'New password is required.',
      'Password must satisfy all four security requirements.',
    ),
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .superRefine((values, ctx) => {
    if (values.confirmPassword.length > 0 && values.password !== values.confirmPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match.' });
    }
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const loginDefaultValues: LoginFormValues = {
  email: '',
  password: '',
  rememberMe: false,
};

export const registerDefaultValues: RegisterFormValues = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
  terms: false,
};

export const emailFormDefaultValues: EmailFormValues = {
  email: '',
};

export const resetPasswordDefaultValues: ResetPasswordFormValues = {
  password: '',
  confirmPassword: '',
};
