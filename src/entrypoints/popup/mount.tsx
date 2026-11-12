import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { EarlyAnswer } from '@/shared/messaging/early-request';
import { answerOfEarly } from '@/shared/messaging/client';
import { Popup } from './Popup';

// The popup's main part, loaded by main.tsx after it asked for the tab. React replaces the frame
// skeleton of popup.html on its first render; the tab's answer is checked here, with the
// protocol's schemas that come with this part.
export function mountPopup(tab: Promise<EarlyAnswer>): void {
  const container = document.getElementById('root');
  if (container === null) {
    throw new Error('The popup page has no #root element.');
  }
  createRoot(container).render(
    <StrictMode>
      <Popup readTab={() => answerOfEarly('capture/activeTab', tab)} />
    </StrictMode>,
  );
}
