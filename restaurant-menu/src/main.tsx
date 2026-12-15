import { createRoot } from 'react-dom/client';
import App from './App';
import { inClaude } from './lib/claude';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Offline cache for the iPad when the app is self-hosted. Claude's artifact
// pages refuse service workers, and sandboxed previews have none: skip both.
if (!inClaude() && 'serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
