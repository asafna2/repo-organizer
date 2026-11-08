import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/ui/app.css';
import { Popup } from './Popup';

// T7.17 (D12): the popup of the toolbar icon, themed like the dashboard (theme-boot.js in the head).
const container = document.getElementById('root');
if (container === null) {
  throw new Error('The popup page has no #root element.');
}

createRoot(container).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
