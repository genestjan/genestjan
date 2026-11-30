import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import { ErrorBoundary } from './app/ErrorBoundary';
import './index.css';

document.documentElement.dataset.theme = (() => {
  try {
    return localStorage.getItem('bm.theme') ?? 'dark';
  } catch {
    return 'dark';
  }
})();

// Ask the browser not to wipe the local database when the disk is low. The shop's data lives only here until it syncs.
try {
  void navigator.storage?.persist?.();
} catch {
  /* not supported */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
