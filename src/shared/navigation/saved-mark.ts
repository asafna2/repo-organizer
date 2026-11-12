import type { DashboardRoute } from './open-dashboard';

export type SavedMark = 'new' | 'exists';

export function savedRepoRoute(fullName: string, mark: SavedMark): DashboardRoute {
  return `#/repo/${fullName}?${mark}`;
}

export function savedMarkOf(hash: string): SavedMark | null {
  return hash === '' ? null : null;
}
