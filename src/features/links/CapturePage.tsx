// The dashboard route `#/capture` (T7.18, D40, PRD 3.1): where the context menu's "Save as a link
// to a repository…" leads. It shows the capture form for the pending capture and finishes after a
// save that every destination took: the tab closes, or goes back when it was an open dashboard
// moved here (capture-finish.ts). "Open in dashboard" stays in this tab and moves to the route.
// Code review M-B: going back may land on an earlier capture's mark, which this tab read already;
// that route reads nothing, and the library takes its history entry.
import { useEffect, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { finishCapturePage } from './capture-finish';
import { rememberCaptureRead, wasCaptureRead } from './capture-visits';
import { CaptureScreen } from './CaptureScreen';

export interface CapturePageProps {
  /** Goes to a dashboard route, such as `/repo/<owner>/<name>`. */
  readonly onNavigate: (route: string) => void;
  /** How the page finishes after a save; closing the tab or going back by default. */
  readonly onDone?: () => void;
  /** D63: the fork tags setting, for the views of the library; off when left out. */
  readonly forkTags?: boolean;
}

function finish(): void {
  void finishCapturePage();
}

export function CapturePage({
  onNavigate,
  onDone = finish,
  forkTags = false,
}: CapturePageProps): ReactElement {
  const { t } = useT();
  const open = (route?: DashboardRoute): void => {
    onNavigate(route === undefined ? '/' : route.slice(1));
  };
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-4 py-8">
      <h1 className="font-display text-[34px] leading-tight font-normal">{t('capture.dialog')}</h1>
      <CaptureScreen mode="page" onOpenDashboard={open} onDone={onDone} forkTags={forkTags} />
    </main>
  );
}

export interface CaptureRouteProps {
  /** The visit mark of the route (code review M5), or null. */
  readonly visit: string | null;
  readonly navigate: (route: string, options?: { readonly replace?: boolean }) => void;
  /** D63: the fork tags setting, for the views of the library. */
  readonly forkTags?: boolean;
}

/**
 * `#/capture` for one visit mark: the dashboard keys it on the mark, so this decides once, before
 * the capture page could read anything, whether the tab read that mark already (M-B).
 */
export function CaptureRoute({
  visit,
  navigate,
  forkTags = false,
}: CaptureRouteProps): ReactElement | null {
  const [read] = useState(() => wasCaptureRead(visit));
  useEffect(() => {
    if (read) {
      navigate('/', { replace: true });
    } else {
      rememberCaptureRead(visit);
    }
  }, [read, visit, navigate]);
  return read ? null : <CapturePage onNavigate={navigate} forkTags={forkTags} />;
}
