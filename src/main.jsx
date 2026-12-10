import React from 'react';
import { createRoot } from 'react-dom/client';
import { Capacitor } from '@capacitor/core';
import App from './App.jsx';
import './styles/app.css';

createRoot(document.getElementById('root')).render(<App />);

if (!Capacitor.isNativePlatform() && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const workerUrl = new URL(`${import.meta.env.BASE_URL}service-worker.js`, window.location.href);
    navigator.serviceWorker.register(workerUrl, { updateViaCache: 'none' })
      .catch((error) => console.error('Service worker registration failed:', error));
  });
}
