import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import App from './App';
import { setupPwa } from './lib/pwa';
import './index.css';
import { initAnalytics, isAnalyticsLoaded, trackPageView } from './lib/analytics';
import { getConsent, onConsentChange } from './lib/consent';
import { startDomTranslation } from './lib/domTranslate';

// Google Analytics n'est chargé qu'avec le consentement de l'utilisateur (bandeau cookies).
if (getConsent()?.analytics) initAnalytics();
onConsentChange((consent) => {
  if (consent?.analytics) {
    initAnalytics();
    trackPageView(window.location.pathname + window.location.search);
  } else if (consent && !consent.analytics) {
    // Retrait du consentement : on recharge pour décharger Google Analytics.
    if (isAnalyticsLoaded()) window.location.reload();
  }
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false
    }
  }
});

setupPwa();
// Anglais / arabe : traduit toute l'interface affichée à partir des dictionnaires de src/locales.
startDomTranslation();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <MotionConfig reducedMotion="user">
          <App />
        </MotionConfig>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
