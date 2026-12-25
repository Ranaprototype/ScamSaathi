import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Design-preview states (and the StateSwitcher control) exist only in the Vite development
 * server. Production builds always fall back to the real default screen, and any `?state=`
 * query parameter is ignored.
 */
export const AUTH_PREVIEW_ENABLED = import.meta.env.DEV;

export interface AuthPreviewState<T extends string> {
  /** Validated preview state, or the real default when previews are disabled. */
  state: T;
  /** Selects a preview state and mirrors it in the `state` query parameter. */
  setState: (next: T) => void;
  /** True only while running the development server. */
  previewEnabled: boolean;
  /** Increments on every selection so re-selecting the current state re-applies it. */
  nonce: number;
}

export function useAuthPreviewState<T extends string>(
  states: readonly T[],
  defaultState: T,
): AuthPreviewState<T> {
  const [searchParams, setSearchParams] = useSearchParams();
  const [nonce, setNonce] = useState(0);
  const requested = searchParams.get('state');

  const state: T =
    AUTH_PREVIEW_ENABLED && requested && (states as readonly string[]).includes(requested)
      ? (requested as T)
      : defaultState;

  const setState = useCallback(
    (next: T) => {
      setNonce((current) => current + 1);
      setSearchParams(
        (current) => {
          const params = new URLSearchParams(current);
          if (next === defaultState) params.delete('state');
          else params.set('state', next);
          return params;
        },
        { replace: true },
      );
    },
    [defaultState, setSearchParams],
  );

  return { state, setState, previewEnabled: AUTH_PREVIEW_ENABLED, nonce };
}
