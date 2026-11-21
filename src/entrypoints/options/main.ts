import { createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/ui/app.css';
import { watchForGistDebounce } from '@/features/gist-sync/gist-debounce';
import { OptionsApp } from '@/features/settings/OptionsApp';

// T2.19: the options page shows the settings (src/features/settings), themed like the dashboard.
const container = document.getElementById('root');
if (container === null) {
  throw new Error('The options page has no #root element.');
}

// Phase 8 (PRD 3.7): a write of user data here sets the Gist sync debounce alarm.
watchForGistDebounce();

createRoot(container).render(createElement(StrictMode, null, createElement(OptionsApp)));
