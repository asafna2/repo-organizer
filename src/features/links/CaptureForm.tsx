// The tab capture form (T7.17, T7.18). Specified in CaptureForm.test.tsx.
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import type { CapturedTab } from '@/shared/messaging/protocol-library';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import type { LinkStore } from './link-store';

export interface CaptureFormProps {
  readonly tab: CapturedTab;
  readonly library: readonly RepoView[];
  readonly store: LinkStore;
  readonly mode: 'popup' | 'page';
  readonly onOpenDashboard: (route?: DashboardRoute) => void;
  readonly onDone?: () => void;
  readonly finishDelayMs?: number;
}

export function CaptureForm(props: CaptureFormProps): ReactElement {
  return <form aria-label={props.tab.title} />;
}
