// The capture page of the popup and of `#/capture` (T7.17, T7.18). Specified in
// CaptureScreen.test.tsx.
import type { ReactElement } from 'react';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import type { ReadCapturedTab } from './use-captured-tab';

export interface CaptureScreenProps {
  readonly mode: 'popup' | 'page';
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  readonly onDone?: () => void;
  readonly readTab?: ReadCapturedTab;
  readonly db?: RepoOrganizerDb;
}

export function CaptureScreen(props: CaptureScreenProps): ReactElement {
  return <div data-mode={props.mode} />;
}
