import '@/shared/ui/app.css';
import { askTabEarly } from '@/features/links/early-tab';

// T7.17 (D12): the popup of the toolbar icon, themed like the dashboard (theme-boot.js in the head).
// Perf (2026-11-12, the user's report of a slow popup, often with an inactive service worker):
// Chrome shows a popup at its load event, and this first script is all that event waits for. It
// asks for the tab at once, so a stopped service worker starts while the rest loads, and popup.html
// shows a frame skeleton meanwhile; the main part (mount.tsx) loads next and checks the answer.
const tab = askTabEarly();

void import('./mount').then(({ mountPopup }) => {
  mountPopup(tab);
});
