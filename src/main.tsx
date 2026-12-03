import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && location.protocol !== 'file:' && window.isSecureContext && 'serviceWorker' in navigator) {
  // A blocked cache must not prevent the already-loaded game from starting.
  void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
}
