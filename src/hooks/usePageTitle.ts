import { useEffect } from 'react';

/** Sets the browser tab title for a screen, following the Stitch naming convention. */
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} — ScamSaathi`;
  }, [title]);
}
