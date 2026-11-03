import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/shared/ui/app.css';
import { App } from './App';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('The dashboard page has no #root element.');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
