// Whether the injection may show anything on a page (T7.09, D26): the global switch, the switch of
// the page's surface, and the per-page hide. A pure module, so the content script gates its mounts
// with it without the storage code of inject-settings.ts (security review L1: no module of the
// content script touches browser storage). The content script knows only whether its own page is
// hidden (`hiddenHere`, review L3), so it passes that page's key alone as `hiddenPages`.
import {
  INJECT_SURFACES,
  type InjectSettings,
  type InjectSurface,
} from '@/shared/messaging/protocol-inject';
import { pageKeyOf, type GitHubPage } from './page-detect';

export type InjectGate = Pick<InjectSettings, 'enabled' | 'surfaces' | 'hiddenPages'>;

function isSurface(kind: GitHubPage['kind']): kind is InjectSurface {
  return INJECT_SURFACES.some((surface) => surface === kind);
}

/** Whether anything may be injected on `page` under `settings`. */
export function isInjectionShown(settings: InjectGate, page: GitHubPage): boolean {
  const key = pageKeyOf(page);
  return (
    settings.enabled &&
    isSurface(page.kind) &&
    settings.surfaces[page.kind] &&
    key !== null &&
    !settings.hiddenPages.includes(key)
  );
}
