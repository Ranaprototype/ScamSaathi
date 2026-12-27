/**
 * In-memory-only handoff for investigation prefill and results.
 *
 * Privacy rationale (Phase 19): raw messages/artifacts must not be placed in URL parameters,
 * React Router history state, localStorage, or sessionStorage. Drafts and results live only in
 * module memory, are limited to one active investigation, and are cleared when consumed or when
 * the results view unmounts. Reloading the page intentionally loses them.
 */

import type {
  IncomingInvestigationState,
  InvestigationSubmissionState,
} from '@/data/demoInvestigation';
import type { StoredAiMessageResult } from '@/types/analysis';

export type InvestigationSession =
  | { kind: 'demo'; submission: InvestigationSubmissionState }
  | { kind: 'ai-message'; result: StoredAiMessageResult };

let pendingDraft: IncomingInvestigationState | null = null;
const sessions = new Map<string, InvestigationSession>();

export function setInvestigationDraft(draft: IncomingInvestigationState): void {
  pendingDraft = { ...draft };
}

export function readInvestigationDraft(): IncomingInvestigationState | null {
  return pendingDraft ? { ...pendingDraft } : null;
}

export function clearInvestigationDraft(): void {
  pendingDraft = null;
}

/** Keeps at most one active investigation result so old raw content is released promptly. */
export function saveInvestigationSession(id: string, session: InvestigationSession): void {
  sessions.clear();
  sessions.set(id, session);
}

export function getInvestigationSession(id: string): InvestigationSession | null {
  return sessions.get(id) ?? null;
}

export function clearInvestigationSession(id?: string): void {
  if (id) sessions.delete(id);
  else sessions.clear();
}

export function createAiInvestigationId(): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.toUpperCase();
  return `INV-AI-${randomPart}`;
}
