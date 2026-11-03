import { createElement, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/ui/app.css';
import { OptionsApp } from '@/features/settings/OptionsApp';

// T2.19: the options page shows the settings (src/features/settings), themed like the dashboard.
const container = document.getElementById('root');
if (container === null) {
  throw new Error('The options page has no #root element.');
}

createRoot(container).render(createElement(StrictMode, null, createElement(OptionsApp)));
