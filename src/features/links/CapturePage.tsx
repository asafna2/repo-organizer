// The dashboard route `#/capture` (T7.18, D40, PRD 3.1): where the context menu's "Save as a link
// to a repository…" leads. It shows the capture form for the pending capture and finishes after a
// save that every destination took: the tab closes, or goes back when it was an open dashboard
// moved here (capture-finish.ts). "Open in dashboard" stays in this tab and moves to the route.
import type { ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { finishCapturePage } from './capture-finish';
import { CaptureScreen } from './CaptureScreen';

export interface CapturePageProps {
  /** Goes to a dashboard route, such as `/repo/<owner>/<name>`. */
  readonly onNavigate: (route: string) => void;
  /** How the page finishes after a save; closing the tab or going back by default. */
  readonly onDone?: () => void;
}

function finish(): void {
  void finishCapturePage();
}

export function CapturePage({ onNavigate, onDone = finish }: CapturePageProps): ReactElement {
  const { t } = useT();
  const open = (route?: DashboardRoute): void => {
    onNavigate(route === undefined ? '/' : route.slice(1));
  };
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-col gap-4 px-4 py-8">
      <h1 className="font-display text-[34px] leading-tight font-normal">{t('capture.dialog')}</h1>
      <CaptureScreen mode="page" onOpenDashboard={open} onDone={onDone} />
    </main>
  );
}
