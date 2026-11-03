// T6.13 (UI): the run of an unstar on GitHub and of its undo; stub until the implementation.
import type { ReactElement } from 'react';
import type { Result } from '@/shared/result';
import type { RestarReport, UnstarError, UnstarReport } from './unstar-runner';

export type StarRunMode = 'unstar' | 'restar';

export interface StarRunReportProps {
  readonly mode: StarRunMode;
  readonly result: Result<UnstarReport | RestarReport, UnstarError>;
  readonly nameOf: (repoId: number) => string;
}

export function StarRunReport(props: StarRunReportProps): ReactElement {
  throw new Error(`not implemented: ${props.mode}`);
}
