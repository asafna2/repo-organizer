import '@/shared/ui/app.css';
import { askTabEarly } from '@/features/links/early-tab';
import { startPopup } from '@/features/links/popup-start';

// T7.17 (D12): the popup of the toolbar icon, themed like the dashboard (theme-boot.js in the head).
// Perf (2026-11-12, the user's report of a slow popup, often with an inactive service worker):
// Chrome shows a popup at its load event, and this first script is all that event waits for. It
// asks for the tab at once, so a stopped service worker starts while the rest loads, and popup.html
// shows a frame skeleton meanwhile; the main part (mount.tsx) loads next and checks the answer.
// Code review P-M1: a main part that does not load or start is said in the page (popup-start.ts).
void startPopup({ ask: askTabEarly, loadMain: () => import('./mount') });
