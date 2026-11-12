import type { Logger } from '@/shared/logger';
import { trackEarly, type EarlyAnswer, type EarlyRequest } from '@/shared/messaging/early-request';

export interface PopupMain {
  readonly mountPopup: (tab: EarlyRequest) => void;
}

export interface PopupStartDeps {
  readonly ask: () => Promise<EarlyAnswer>;
  readonly loadMain: () => Promise<PopupMain>;
  readonly logger?: Logger;
}

export async function startPopup(deps: PopupStartDeps): Promise<void> {
  const tab = trackEarly(deps.ask());
  const main = await deps.loadMain();
  main.mountPopup(tab);
}
