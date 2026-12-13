import { useCallback, useEffect, useState } from 'react';
import {
  getRedirectResult,
  isSignInWithEmailLink,
  onAuthStateChanged,
  signInWithEmailLink,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, browserPopupRedirectResolver } from './lib/firebase';
import { ensureUserProfile, fetchModelsCatalog } from './lib/workspaceService';
import { FALLBACK_MODEL_IDS, mergeLiveModels, type AIModelDescriptor } from './shared/models';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { AuthGateModal, EMAIL_SIGNIN_STORAGE_KEY } from './components/AuthGateModal';
import { Dashboard } from './components/Dashboard';

type AppView = 'landing' | 'studio';

export default function App() {
  const [view, setView] = useState<AppView>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1' || params.get('view') === 'studio') {
        return 'studio';
      }
    }
    return 'landing';
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('aetheris_theme') === 'dark';
  });

  const [models, setModels] = useState<AIModelDescriptor[]>(() =>
    mergeLiveModels(FALLBACK_MODEL_IDS),
  );
  const [modelsLoading, setModelsLoading] = useState(false);
  const [liveSync, setLiveSync] = useState(false);
  const [selectedModelId, setSelectedModelId] = useState<string>('claude-opus-5.5');

  const [user, setUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [emailConfirmRequired, setEmailConfirmRequired] = useState(false);
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      window.localStorage.setItem('aetheris_theme', 'dark');
    } else {
      root.classList.remove('dark');
      window.localStorage.setItem('aetheris_theme', 'light');
    }
  }, [isDark]);

  const loadModels = useCallback(async (refresh = false) => {
    setModelsLoading(true);
    try {
      const res = await fetchModelsCatalog(refresh);
      if (res.models.length > 0) {
        setModels(res.models);
        setLiveSync(res.liveSync);
      }
    } catch {
      // retain fallback catalog
    } finally {
      setModelsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModels(false);
  }, [loadModels]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        void ensureUserProfile(firebaseUser, selectedModelId);
      }
    });

    // Complete Google redirect flow if returning from redirect
    void getRedirectResult(auth, browserPopupRedirectResolver)
      .then((result) => {
        if (result?.user) {
          setAuthModalOpen(false);
          setView('studio');
        }
      })
      .catch((err) => {
        const code = (err as { code?: string })?.code || '';
        if (code) {
          setAuthCallbackError(`Erreur de redirection Google (${code}).`);
          setAuthModalOpen(true);
        }
      });

    // Complete Firebase Email Link sign-in if opened from validation link
    if (typeof window !== 'undefined' && isSignInWithEmailLink(auth, window.location.href)) {
      const storedEmail = window.localStorage.getItem(EMAIL_SIGNIN_STORAGE_KEY);
      if (storedEmail) {
        void signInWithEmailLink(auth, storedEmail, window.location.href)
          .then(() => {
            window.localStorage.removeItem(EMAIL_SIGNIN_STORAGE_KEY);
            window.history.replaceState({}, document.title, window.location.pathname);
            setAuthModalOpen(false);
            setEmailConfirmRequired(false);
            setView('studio');
          })
          .catch(() => {
            setAuthCallbackError('Lien de validation expiré ou invalide. Demandez un nouveau lien.');
            setAuthModalOpen(true);
          });
      } else {
        setEmailConfirmRequired(true);
        setAuthModalOpen(true);
      }
    }

    return () => unsub();
  }, []);

  const handleSelectModelAndLaunch = (modelId: string) => {
    setSelectedModelId(modelId);
    if (user) {
      setView('studio');
    } else {
      setAuthModalOpen(true);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setView('landing');
  };

  return (
    <ErrorBoundary>
      {view === 'landing' ? (
        <LandingPage
          models={models}
          modelsLoading={modelsLoading}
          liveSync={liveSync}
          isAuthenticated={Boolean(user)}
          userDisplayName={user?.displayName || undefined}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onRefreshModels={() => void loadModels(true)}
          onSelectModelAndLaunch={handleSelectModelAndLaunch}
          onOpenAuth={() => setAuthModalOpen(true)}
          onOpenStudio={() => setView('studio')}
        />
      ) : (
        <Dashboard
          models={models}
          modelsLoading={modelsLoading}
          liveSync={liveSync}
          initialModelId={selectedModelId}
          user={user}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          onRefreshModels={() => void loadModels(true)}
          onBackToLanding={() => setView('landing')}
          onRequireAuth={() => setAuthModalOpen(true)}
          onSignOut={() => void handleSignOut()}
        />
      )}

      <AuthGateModal
        open={authModalOpen}
        emailConfirmRequired={emailConfirmRequired}
        initialError={authCallbackError}
        onClose={() => {
          setAuthModalOpen(false);
          setEmailConfirmRequired(false);
          setAuthCallbackError(null);
        }}
        onSuccess={() => {
          setAuthModalOpen(false);
          setEmailConfirmRequired(false);
          setAuthCallbackError(null);
          setView('studio');
        }}
        onEnterPreview={() => {
          setAuthModalOpen(false);
          setEmailConfirmRequired(false);
          setAuthCallbackError(null);
          setView('studio');
        }}
      />
    </ErrorBoundary>
  );
}
