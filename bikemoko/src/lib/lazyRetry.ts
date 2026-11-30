import { lazy, type ComponentType } from 'react';

const FLAG = 'bm.chunkReload';

export const isChunkError = (e: unknown) =>
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk .* failed|Unable to preload CSS/i.test(
    e instanceof Error ? `${e.name} ${e.message}` : String(e),
  );

/**
 * React.lazy that survives a stale or missing chunk (usually after an update). The first failure reloads the page once
 * so the new files are fetched; if it fails again the error goes to the error boundary instead of looping.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(async () => {
    try {
      const m = await load();
      // Forget the reload only after a while, so one broken chunk cannot loop the page when other chunks load fine.
      setTimeout(() => {
        try {
          sessionStorage.removeItem(FLAG);
        } catch {
          /* private mode */
        }
      }, 10_000);
      return m;
    } catch (e) {
      let already = true;
      try {
        already = sessionStorage.getItem(FLAG) === '1';
        if (!already && isChunkError(e)) sessionStorage.setItem(FLAG, '1');
      } catch {
        /* private mode: do not reload, to be safe from loops */
      }
      if (!already && isChunkError(e)) {
        window.location.reload();
        // Never resolves: the page is going away.
        return new Promise<never>(() => undefined);
      }
      throw e;
    }
  });
}
