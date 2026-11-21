import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/ui/app.css';
import { watchForGistDebounce } from '@/features/gist-sync/gist-debounce';
import { App } from './App';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('The dashboard page has no #root element.');
}

// Phase 8 (PRD 3.7): the dashboard writes user data itself, so it sets the Gist sync debounce
// alarm (only while the sync is on): an alarm wakes a stopped service worker.
watchForGistDebounce();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
