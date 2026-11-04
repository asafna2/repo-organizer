// The page on screen, as the injection's controller follows it (code review H1, M1). It knows the
// key of the page (an answer for another page renders nothing, M1), whether the latest render
// missed its anchor (the observer then renders again on the next settle), and whether a miss may
// be reported yet: right after a navigation a miss is often GitHub's content still on its way, so
// it is reported only from REPORT_AFTER_MS on, when a recheck runs if the miss is still there.
import { pageKeyOf, type GitHubPage } from './page-detect';

/** How long after a navigation a still missing anchor is reported (code review H1). */
export const REPORT_AFTER_MS = 2000;

export interface PageWatch {
  /** A new page on screen; `recheck` renders it again once a miss may be reported. */
  readonly start: (page: GitHubPage, recheck: () => void) => void;
  /** No page with a surface on screen. */
  readonly stop: () => void;
  readonly isShown: (page: GitHubPage) => boolean;
  /** Render `mine` missed its anchor; true when the miss may be reported now. */
  readonly miss: (mine: number) => boolean;
  /** Render `mine` finished: a miss of an older render is over. */
  readonly rendered: (mine: number) => void;
  readonly missing: () => boolean;
}

export function createPageWatch(): PageWatch {
  let key: string | null = null;
  let missedBy: number | null = null;
  let reportable = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const reset = (next: string | null): void => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = null;
    key = next;
    missedBy = null;
    reportable = false;
  };
  return {
    start: (page, recheck) => {
      reset(pageKeyOf(page));
      timer = setTimeout(() => {
        timer = null;
        reportable = true;
        if (missedBy !== null) {
          recheck();
        }
      }, REPORT_AFTER_MS);
    },
    stop: () => {
      reset(null);
    },
    isShown: (page) => key !== null && pageKeyOf(page) === key,
    miss: (mine) => {
      missedBy = mine;
      return reportable;
    },
    rendered: (mine) => {
      if (missedBy !== null && missedBy !== mine) {
        missedBy = null;
      }
    },
    missing: () => missedBy !== null,
  };
}
