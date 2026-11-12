import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { EarlyRequest } from '@/shared/messaging/early-request';
import { answerOfEarly } from '@/shared/messaging/client';
import { Popup } from './Popup';

// The popup's main part, loaded by main.tsx after it asked for the tab. React replaces the frame
// skeleton of popup.html on its first render; the tab's answer is checked here, with the
// protocol's schemas that come with this part. A throw here is said in the page (popup-start.ts).
export function mountPopup(tab: EarlyRequest): void {
  const container = document.getElementById('root');
  if (container === null) {
    throw new Error('The popup page has no #root element.');
  }
  createRoot(container).render(
    <StrictMode>
      <Popup readTab={() => answerOfEarly('capture/activeTab', tab.answer)} />
    </StrictMode>,
  );
}
