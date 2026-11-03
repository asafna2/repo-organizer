// The popup of the extension icon (T7.17, D12). Specified in PopupApp.test.tsx.
import type { ReactElement } from 'react';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import type { ReadCapturedTab } from './use-captured-tab';

export interface PopupAppProps {
  readonly readTab?: ReadCapturedTab;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
  readonly close?: () => void;
}

export function PopupApp(props: PopupAppProps): ReactElement {
  return <div hidden={props.close === undefined} />;
}
