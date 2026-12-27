/**
 * Pure validation and submission-shaping helpers for the New Investigation screen.
 *
 * These checks validate format only. They never claim a URL was visited, externally checked,
 * or proven safe, and they never claim ownership of a phone number or email address.
 */

import {
  investigationCopy,
  type InvestigationErrors,
  type InvestigationFormValues,
  type InvestigationMode,
} from '@/data/demoInvestigation';

export type UrlFormatState = 'idle' | 'valid' | 'invalid';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_ALLOWED_PATTERN = /^\+?[\d\s().-]+$/;
const HOSTNAME_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const TLD_PATTERN = /\.[a-z]{2,}$/i;

/** Basic URL format validation requiring an explicit http:// or https:// scheme and a real host. */
export function isValidUrlFormat(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return HOSTNAME_PATTERN.test(parsed.hostname) && TLD_PATTERN.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function getUrlFormatState(value: string): UrlFormatState {
  if (!value.trim()) return 'idle';
  return isValidUrlFormat(value) ? 'valid' : 'invalid';
}

/** Reasonable phone format check that does not assume a particular country's numbering plan. */
export function isValidPhoneNumber(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || !PHONE_ALLOWED_PATTERN.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 15;
}

export function isValidEmailFormat(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/** Validates only the active mode's fields. */
export function validateInvestigation(
  mode: InvestigationMode,
  values: InvestigationFormValues,
): InvestigationErrors {
  const errors: InvestigationErrors = {};

  if (mode === 'url') {
    const value = values.url.trim();
    if (!value) errors.url = investigationCopy.url.errorRequired;
    else if (!isValidUrlFormat(value)) errors.url = investigationCopy.url.errorInvalid;
    return errors;
  }

  if (mode === 'message') {
    if (!values.message.trim()) errors.message = investigationCopy.message.errorRequired;
    else if (values.message.length > investigationCopy.message.maxLength) {
      errors.message = investigationCopy.message.errorTooLong;
    }
    return errors;
  }

  if (mode === 'phone') {
    const value = values.phone.trim();
    if (!value) errors.phone = investigationCopy.phone.errorRequired;
    else if (!isValidPhoneNumber(value)) errors.phone = investigationCopy.phone.errorInvalid;
    return errors;
  }

  const sender = values.emailSender.trim();
  const body = values.emailBody.trim();
  if (!sender && !body) {
    errors.emailSender = investigationCopy.email.errorRequired;
  } else if (sender && !isValidEmailFormat(sender)) {
    errors.emailSender = investigationCopy.email.errorInvalidSender;
  }
  return errors;
}

/** Element id that should receive focus when the active mode fails validation. */
export function getFirstInvalidFieldId(mode: InvestigationMode): string {
  if (mode === 'url') return 'url-input';
  if (mode === 'message') return 'message-input';
  if (mode === 'phone') return 'phone-input';
  return 'email-sender';
}

export interface BuiltSubmission {
  artifact: string;
  context?: string;
}

/**
 * Shapes the submitted artifact for the results route.
 * Message text is preserved verbatim; URL and phone values are trimmed. A phone value without
 * a leading `+` is prefixed with the selected country code.
 */
export function buildSubmission(
  mode: InvestigationMode,
  values: InvestigationFormValues,
): BuiltSubmission {
  if (mode === 'url') return { artifact: values.url.trim() };

  if (mode === 'message') return { artifact: values.message };

  if (mode === 'phone') {
    const trimmed = values.phone.trim();
    const artifact = trimmed.startsWith('+') ? trimmed : `${values.phoneCountry} ${trimmed}`.trim();
    const context = values.phoneContext.trim();
    return context ? { artifact, context } : { artifact };
  }

  const sender = values.emailSender.trim();
  const subject = values.emailSubject.trim();
  const artifact = sender || values.emailBody;
  return subject ? { artifact, context: subject } : { artifact };
}
