import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import App from './App.js';
import { isDemo } from './api.js';
import './index.css';
import { PreferencesProvider } from './lib/PreferencesProvider.js';

const isGuidePage = window.location.pathname.replace(/\/+$/, '') === '/huong-dan';
const isAuthCallback = window.location.pathname.replace(/\/+$/, '') === '/auth/callback';
const UserGuide = lazy(() => import('./pages/UserGuide.js'));
const AuthCallback = lazy(() => import('./pages/AuthCallback.js'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PreferencesProvider><Suspense fallback={<main className="grid min-h-screen place-items-center bg-paper text-ink" role="status">HCMUT Planner…</main>}>
      {isAuthCallback ? <AuthCallback /> : isGuidePage ? <UserGuide preview={isDemo} /> : <App />}
    </Suspense></PreferencesProvider>
  </StrictMode>,
);
