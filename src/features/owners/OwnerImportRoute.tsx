// The owner import in the dashboard, `#/owner-import/<login>` (T7.22). Specified in
// OwnerImportRoute.test.tsx.
import type { ReactElement } from 'react';

export interface OwnerImportRouteProps {
  readonly login: string;
  readonly onNavigate: (route: string) => void;
}

export function OwnerImportRoute(props: OwnerImportRouteProps): ReactElement {
  return <main aria-label={props.login} />;
}
