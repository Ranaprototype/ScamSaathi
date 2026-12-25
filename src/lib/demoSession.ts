/**
 * Frontend-only demonstration session helpers.
 *
 * The "session" is a synthetic demo profile stored in localStorage so a page refresh keeps the
 * demonstration signed in. It is NOT authentication, contains no password, token, or credential,
 * and never stores anything the visitor types into the forms.
 */

export const DEMO_SESSION_STORAGE_KEY = 'scamsaathi.demo-session.v1';

/** Synthetic demo identity. Never derived from values entered by the visitor. */
export const DEMO_PROFILE = {
  name: 'Ananya Kulkarni',
  email: 'ananya.kulkarni@demo-workspace.scamsaathi',
} as const;

/** Masked address shown on the email verification screen, per the approved Stitch design. */
export const DEMO_MASKED_EMAIL = 'a••••a@demo-workspace.scamsaathi';

/**
 * Reserved demo password that makes the simulated sign-in fail with the
 * "Incorrect email or password" state. Used by the Invalid Login preview state
 * and documented for manual testing.
 */
export const DEMO_REJECT_PASSWORD = 'wrong-password';

/** Duration of simulated requests (matches the Stitch preview scripts). */
export const DEMO_REQUEST_DELAY_MS = 700;

/** How long success banners stay visible before the demo navigates onward. */
export const DEMO_REDIRECT_DELAY_MS = 900;

export interface DemoSession {
  demo: true;
  name: string;
  email: string;
  signedInAt: string;
}

export function createDemoSession(now: Date = new Date()): DemoSession {
  return {
    demo: true,
    name: DEMO_PROFILE.name,
    email: DEMO_PROFILE.email,
    signedInAt: now.toISOString(),
  };
}

export function isDemoSession(value: unknown): value is DemoSession {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.demo === true &&
    candidate.name === DEMO_PROFILE.name &&
    candidate.email === DEMO_PROFILE.email &&
    typeof candidate.signedInAt === 'string'
  );
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readStoredDemoSession(): DemoSession | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isDemoSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeStoredDemoSession(session: DemoSession): void {
  try {
    getStorage()?.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage may be unavailable (private mode, quota). The in-memory session still works.
  }
}

export function clearStoredDemoSession(): void {
  try {
    getStorage()?.removeItem(DEMO_SESSION_STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

/** Masks an email address as `a••••a@domain` for the simulated verification screen. */
export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) return DEMO_MASKED_EMAIL;
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 1) return `${local[0]}••••@${domain}`;
  return `${local[0]}••••${local[local.length - 1]}@${domain}`;
}
