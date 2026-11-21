import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { watchForGistDebounce } from '@/features/gist-sync/gist-debounce';
import { popupRootOptions } from '@/features/links/popup-start';
import type { EarlyRequest } from '@/shared/messaging/early-request';
import { answerOfEarly, checkEarly } from '@/shared/messaging/client';
import { Popup } from './Popup';

// The popup's main part, loaded by main.tsx after it asked for the tab. React replaces the frame
// skeleton of popup.html on its first render; the tab's answer is checked here, with the
// protocol's schemas that come with this part, at once if it came while this part loaded (code
// review P-M2). A throw here, and an error while the popup draws (code review P2-L1: the root's
// options), are said in the page (popup-start.ts).
export function mountPopup(tab: EarlyRequest): void {
  const container = document.getElementById('root');
  if (container === null) {
    throw new Error('The popup page has no #root element.');
  }
  const peekTab = () => {
    const landed = tab.settled();
    return landed === undefined ? undefined : checkEarly('capture/activeTab', landed);
  };
  createRoot(container, popupRootOptions()).render(
    <StrictMode>
      <Popup readTab={() => answerOfEarly('capture/activeTab', tab.answer)} peekTab={peekTab} />
    </StrictMode>,
  );
  // Phase 8 (PRD 3.7): a save the popup writes itself sets the Gist sync debounce alarm.
  watchForGistDebounce();
}
