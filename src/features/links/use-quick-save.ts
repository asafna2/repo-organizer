// Try-out 2026-11-12 (D58): the state of the popup's quick save. A save that worked opens the
// repository's details in the dashboard (and the popup closes); one that failed says why.
import { useState } from 'react';
import type { SaveByNameDeps } from '@/features/saved/save-by-name';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import { quickSaveRepo, savedRouteOf, type QuickSaveFailure } from './quick-save';

export type QuickSaveState =
  | { readonly kind: 'idle' }
  | { readonly kind: 'busy' }
  /** Saved: the dashboard opens and the popup closes. */
  | { readonly kind: 'saved' }
  | { readonly kind: 'failed'; readonly failure: QuickSaveFailure };

export interface QuickSave {
  readonly state: QuickSaveState;
  readonly save: () => void;
}

export function useQuickSave(
  deps: SaveByNameDeps,
  fullName: string,
  onSaved: (route: DashboardRoute) => void,
): QuickSave {
  const [state, setState] = useState<QuickSaveState>({ kind: 'idle' });
  const save = (): void => {
    setState({ kind: 'busy' });
    void quickSaveRepo(deps, fullName).then((result) => {
      if (result.success) {
        setState({ kind: 'saved' });
        onSaved(savedRouteOf(result.data));
      } else {
        setState({ kind: 'failed', failure: result.error });
      }
    });
  };
  return { state, save };
}
