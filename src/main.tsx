import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TestModeBanner } from './components/TestModeBanner';
import {
  formatEnvironmentDocumentTitle,
  resolveFirebaseEnvironmentName,
} from './utils/firebaseEnvironment';
import { isAdminPortalPathname } from './utils/authSecurityLogic';
import './index.css';

if (typeof document !== 'undefined') {
  document.title = formatEnvironmentDocumentTitle(
    document.title,
    resolveFirebaseEnvironmentName()
  );
}

function isResetPasswordPathname(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.replace(/\/+$/, '') === '/reset-password';
}

const initialIsResetRoute = isResetPasswordPathname();
const initialIsAdminRoute =
  typeof window !== 'undefined' && isAdminPortalPathname(window.location.pathname);

const isDynamicImportError = (err: unknown): boolean => {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Loading chunk')
  );
};

async function loadAppWithRetry(attempt = 0): Promise<typeof import('./App.tsx')> {
  try {
    if (attempt > 0 && import.meta.env.DEV) {
      return (await import(/* @vite-ignore */ `/src/App.tsx?retry=${Date.now()}`)) as typeof import('./App.tsx');
    }
    return await import('./App.tsx');
  } catch (err) {
    if (isDynamicImportError(err) && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      return loadAppWithRetry(attempt + 1);
    }
    throw err;
  }
}

// Start loading the main App module immediately on normal routes (no waterfall)
// without leaving an unhandled rejection or permanently poisoned promise if a
// transient fetch failure occurs (e.g. during a dev server restart).
let prefetchedAppPromise: Promise<typeof import('./App.tsx') | null> | null =
  initialIsResetRoute || initialIsAdminRoute
    ? null
    : loadAppWithRetry().catch(() => null);

const LazyApp = lazy(async () => {
  if (prefetchedAppPromise) {
    const prefetched = await prefetchedAppPromise;
    prefetchedAppPromise = null;
    if (prefetched) return prefetched;
  }
  return loadAppWithRetry();
});
const LazyResetPasswordView = lazy(() =>
  import('./components/ResetPasswordView').then((m) => ({
    default: m.ResetPasswordView,
  }))
);
const LazyAdminPortal = lazy(() =>
  Promise.all([
    import('./context/DataContext'),
    import('./components/AdminLoginGateView'),
  ]).then(([ctxMod, gateMod]) => ({
    default: ({ onReturnToUserApp }: { onReturnToUserApp: () => void }) => (
      <ctxMod.DataProvider>
        <gateMod.AdminLoginGateView onReturnToUserApp={onReturnToUserApp} />
      </ctxMod.DataProvider>
    ),
  }))
);

if (typeof window !== 'undefined') {
  if ('caches' in window) {
    window.caches
      .keys()
      .then((keys) => {
        for (const key of keys) {
          if (key.startsWith('shromik-sathi-static-assets-')) {
            void window.caches.delete(key);
          }
        }
      })
      .catch(() => {
        // Ignore cache cleanup errors
      });
  }

  if ('serviceWorker' in navigator) {
    if (import.meta.env.PROD) {
      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, registration) {
          if (registration) {
            void registration.update();
          }
        },
      });
    } else {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          for (const reg of regs) {
            void reg.unregister();
          }
        })
        .catch(() => {
          // Ignore SW cleanup errors in dev
        });
    }
  }
}

const RootRouter: React.FC = () => {
  const [isResetRoute, setIsResetRoute] = useState<boolean>(() => initialIsResetRoute);
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() => initialIsAdminRoute);
  const [openForgotPasswordOnAuth, setOpenForgotPasswordOnAuth] = useState(false);
  const [signOutAfterReset, setSignOutAfterReset] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setIsResetRoute(isResetPasswordPathname());
      setIsAdminRoute(isAdminPortalPathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const leaveResetRoute = useCallback((openForgotPassword: boolean) => {
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // Ignore history errors in restricted preview sandboxes
      }
    }
    setOpenForgotPasswordOnAuth(openForgotPassword);
    setSignOutAfterReset(true);
    setIsResetRoute(false);
    setIsAdminRoute(false);
  }, []);

  const leaveAdminRoute = useCallback(() => {
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', '/');
      } catch {
        // Ignore history errors
      }
    }
    setIsAdminRoute(false);
  }, []);

  const handleGoToLogin = useCallback(() => leaveResetRoute(false), [leaveResetRoute]);
  const handleGoToForgotPassword = useCallback(() => leaveResetRoute(true), [leaveResetRoute]);
  const handleForgotPasswordHandled = useCallback(() => setOpenForgotPasswordOnAuth(false), []);
  const handleSignOutAfterResetHandled = useCallback(() => setSignOutAfterReset(false), []);

  const fallback = (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-slate-950">
      <div className="w-6 h-6 rounded-full border-2 border-[#047857] border-t-transparent animate-spin" />
    </div>
  );

  if (isResetRoute) {
    return (
      <>
        <TestModeBanner />
        <ErrorBoundary>
          <Suspense fallback={fallback}>
            <LazyResetPasswordView
              onGoToLogin={handleGoToLogin}
              onGoToForgotPassword={handleGoToForgotPassword}
            />
          </Suspense>
        </ErrorBoundary>
      </>
    );
  }

  if (isAdminRoute) {
    return (
      <>
        <TestModeBanner />
        <ErrorBoundary>
          <Suspense fallback={<div className="min-h-screen bg-[#FFFBF2] dark:bg-slate-950 flex items-center justify-center"><div className="w-6 h-6 rounded-full border-2 border-[#059669] border-t-transparent animate-spin" /></div>}>
            <LazyAdminPortal onReturnToUserApp={leaveAdminRoute} />
          </Suspense>
        </ErrorBoundary>
      </>
    );
  }

  return (
    <>
      <TestModeBanner />
      <ErrorBoundary>
        <Suspense fallback={fallback}>
          <LazyApp
            openForgotPasswordOnAuth={openForgotPasswordOnAuth}
            onForgotPasswordHandled={handleForgotPasswordHandled}
            signOutAfterReset={signOutAfterReset}
            onSignOutAfterResetHandled={handleSignOutAfterResetHandled}
          />
        </Suspense>
      </ErrorBoundary>
    </>
  );
};

createRoot(document.getElementById('root')!).render(<RootRouter />);
