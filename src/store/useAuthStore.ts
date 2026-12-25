import { create } from 'zustand';
import {
  clearStoredDemoSession,
  createDemoSession,
  readStoredDemoSession,
  writeStoredDemoSession,
  type DemoSession,
} from '@/lib/demoSession';

export interface DemoSignInOptions {
  /** When true the demo session is kept in localStorage; otherwise it lives in memory only. */
  remember: boolean;
}

interface AuthState {
  /** Frontend-only demonstration session. This is not a security boundary. */
  session: DemoSession | null;
  signInDemo: (options: DemoSignInOptions) => DemoSession;
  signOutDemo: () => void;
}

/**
 * Minimal client-side demonstration authentication state.
 *
 * - Signing in creates a synthetic demo session (fixed demo profile only).
 * - `remember` persists that profile to localStorage so a refresh stays signed in.
 * - No password, token, or visitor-entered value is ever stored.
 */
export const useAuthStore = create<AuthState>((set) => ({
  session: readStoredDemoSession(),
  signInDemo: ({ remember }) => {
    const session = createDemoSession();
    if (remember) {
      writeStoredDemoSession(session);
    } else {
      clearStoredDemoSession();
    }
    set({ session });
    return session;
  },
  signOutDemo: () => {
    clearStoredDemoSession();
    set({ session: null });
  },
}));
