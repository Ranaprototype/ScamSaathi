/**
 * Front-end-only PII redaction helpers for the Community Reports demonstration.
 *
 * These helpers mask the common sensitive tokens a visitor might paste into a community report
 * preview: URLs (host defanged, query stripped), email addresses, phone numbers and long digit
 * runs (account / card / UPI-like). They are a conservative demonstration safeguard, not a
 * complete anonymisation guarantee.
 */

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const PHONE_PATTERN = /\+?\d(?:[\d\s().-]{5,})\d/g;
const LONG_DIGIT_PATTERN = /\b\d{8,}\b/g;
const DOMAIN_PATTERN =
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|info|xyz|online|io|in|co|app|site|shop|club|top|buzz|live|me)\b/gi;
// Query strings and fragments on bare or already-defanged URLs/domains are removed too.
const URL_QUERY_PATTERN =
  /\b((?:https?:\/\/)?(?:[a-z0-9-]+(?:\.|\[\.\]))+[a-z]{2,}(?:\/[^\s<>"']*)?)[?#][^\s<>"']*/gi;

export function defangDomain(domain: string): string {
  // Normalise already-defanged hosts first so re-redacting fixture data is idempotent.
  return domain.replace(/\[\.\]/g, '.').replace(/\./g, '[.]');
}

function maskDigits(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 6) return value;
  const hasPlus = value.trim().startsWith('+');
  const prefix = `${hasPlus ? '+' : ''}${digits.slice(0, 2)}`;
  return `${prefix}-${digits.slice(2, 4)}***-**${digits.slice(-2)}`;
}

function redactUrl(value: string): string {
  try {
    // Parse with real dots so URLs that are already defanged still drop query tokens.
    const parsed = new URL(value.replace(/\[\.\]/g, '.'));
    const path = parsed.pathname === '/' ? '' : parsed.pathname;
    return `${parsed.protocol}//${defangDomain(parsed.hostname)}${path}`;
  } catch {
    return defangDomain(value.replace(/[?#].*$/, ''));
  }
}

function redactEmail(value: string): string {
  const [local, domain] = value.split('@');
  return `${local.slice(0, 1)}***@${defangDomain(domain ?? '')}`;
}

/** Masks URLs, email addresses, phone numbers, long digit runs and domain-like tokens. */
export function redactPii(input: string): string {
  if (!input) return input;
  let output = input;
  output = output.replace(URL_PATTERN, (url) => redactUrl(url));
  output = output.replace(URL_QUERY_PATTERN, '$1');
  output = output.replace(EMAIL_PATTERN, (email) => redactEmail(email));
  output = output.replace(PHONE_PATTERN, (phone) => maskDigits(phone));
  output = output.replace(LONG_DIGIT_PATTERN, (digits) => maskDigits(digits));
  output = output.replace(DOMAIN_PATTERN, (domain) => defangDomain(domain));
  return output;
}

/** Redacts a free-text indicator field (URL / phone / email / domain) for public preview. */
export function redactIndicator(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  // Bare domain values without a scheme or @ are defanged as domains.
  if (!/^https?:\/\//i.test(trimmed) && !trimmed.includes('@') && /^[\w.-]+\.[a-z]{2,}$/i.test(trimmed)) {
    return defangDomain(trimmed);
  }
  return redactPii(trimmed);
}
