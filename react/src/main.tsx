import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { initNative, isNative } from './native';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode><App /></React.StrictMode>,
);

// Service worker: network-first shell, auto-reload once when a new
// version takes over (same behaviour as the vanilla PWA).
initNative();

// Service worker is PWA-only: in the native app, Capgo OTA handles updates
// and a service worker would fight it for control of the bundle.
if (!isNative() && 'serviceWorker' in navigator) {
  let reloaded = false;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloaded || !hadController) return;
    reloaded = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(reg => {
        const check = () => { reg.update().catch(() => {}); };
        check();
        // iOS installed PWAs resume without a fresh load, so also check
        // whenever the app comes back to the foreground.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
        window.addEventListener('focus', check);
      })
      .catch(err => console.warn('SW registration failed', err));
  });
}
