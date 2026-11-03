// The panel of a repository page (T7.08, T7.16, T7.24). Specified in RepoPagePanel.test.tsx.
import type { ReactElement } from 'react';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';
import type { PageAction } from './InjectToolbar';

export interface RepoPagePanelProps {
  readonly fullName: string;
  readonly summary: AnnotationSummary | null;
  readonly onHide: PageAction;
  readonly onChanged: () => void;
}

export function RepoPagePanel(props: RepoPagePanelProps): ReactElement | null {
  return props.fullName === '' ? <section /> : null;
}
