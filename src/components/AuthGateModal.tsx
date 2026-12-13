import { useState, type FormEvent } from 'react';
import {
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { ArrowRight, CheckCircle2, Eye, Mail, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { auth, browserPopupRedirectResolver, googleProvider } from '../lib/firebase';
import { GoogleOfficialLogo } from './studio/ProviderBrandIcon';

export const EMAIL_SIGNIN_STORAGE_KEY = 'aetheris_email_for_signin';

interface AuthGateModalProps {
  open: boolean;
  emailConfirmRequired?: boolean;
  initialError?: string | null;
  onClose: () => void;
  onSuccess: () => void;
  onEnterPreview: () => void;
}

export function AuthGateModal({
  open,
  emailConfirmRequired = false,
  initialError = null,
  onClose,
  onSuccess,
  onEnterPreview,
}: AuthGateModalProps) {
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [showRedirectFallback, setShowRedirectFallback] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [sendingEmailLink, setSendingEmailLink] = useState(false);
  const [sentToEmail, setSentToEmail] = useState<string | null>(null);
  const [confirmingEmailLink, setConfirmingEmailLink] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);

  if (!open) return null;

  const activeError = errorMsg ?? initialError;

  const formatFirebaseAuthError = (err: unknown): { message: string; allowRedirect: boolean } => {
    const code = (err as { code?: string })?.code || '';
    const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
    switch (code) {
      case 'auth/popup-closed-by-user':
        return {
          message: 'Fenêtre Google fermée avant la fin de l’authentification.',
          allowRedirect: false,
        };
      case 'auth/popup-blocked':
        return {
          message:
            'La fenêtre contextuelle Google a été bloquée par votre navigateur. Autorisez les fenêtres ou utilisez la redirection.',
          allowRedirect: true,
        };
      case 'auth/operation-not-supported-in-this-environment':
        return {
          message:
            'La fenêtre popup n’est pas prise en charge dans ce contexte. Utilisez la redirection Google ci-dessous.',
          allowRedirect: true,
        };
      case 'auth/unauthorized-domain':
        return {
          message: `Le domaine « ${hostname} » n’est pas encore autorisé dans Firebase Authentication → Paramètres → Domaines autorisés.`,
          allowRedirect: false,
        };
      case 'auth/operation-not-allowed':
        return {
          message:
            'Ce mode de connexion n’est pas activé dans la console Firebase Authentication (Fournisseurs de connexion).',
          allowRedirect: false,
        };
      case 'auth/invalid-email':
        return {
          message: 'Adresse e-mail invalide. Vérifiez le format saisi.',
          allowRedirect: false,
        };
      case 'auth/expired-action-code':
      case 'auth/invalid-action-code':
        return {
          message: 'Ce lien de validation a expiré ou a déjà été utilisé. Demandez un nouveau lien.',
          allowRedirect: false,
        };
      default:
        return {
          message: code
            ? `Échec d’authentification (${code}). Vérifiez la configuration Firebase ou réessayez.`
            : 'Connexion impossible pour le moment. Réessayez.',
          allowRedirect: true,
        };
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningInGoogle(true);
    setErrorMsg(null);
    setShowRedirectFallback(false);
    try {
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      onSuccess();
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
      setShowRedirectFallback(formatted.allowRedirect);
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleGoogleRedirect = async () => {
    setSigningInGoogle(true);
    setErrorMsg(null);
    try {
      await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
      setSigningInGoogle(false);
    }
  };

  const handleSendEmailLink = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Saisissez une adresse e-mail valide pour recevoir votre lien de validation.');
      return;
    }

    setSendingEmailLink(true);
    setErrorMsg(null);
    try {
      const actionCodeSettings = {
        url: `${window.location.origin}/?emailAuth=1`,
        handleCodeInApp: true,
      };
      await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);
      window.localStorage.setItem(EMAIL_SIGNIN_STORAGE_KEY, cleanEmail);
      setSentToEmail(cleanEmail);
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
    } finally {
      setSendingEmailLink(false);
    }
  };

  const handleConfirmEmailLink = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim();
    if (!cleanEmail) {
      setErrorMsg('Confirmez l’adresse e-mail utilisée pour ouvrir ce lien.');
      return;
    }
    setConfirmingEmailLink(true);
    setErrorMsg(null);
    try {
      await signInWithEmailLink(auth, cleanEmail, window.location.href);
      window.localStorage.removeItem(EMAIL_SIGNIN_STORAGE_KEY);
      window.history.replaceState({}, document.title, window.location.pathname);
      onSuccess();
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setErrorMsg(formatted.message);
    } finally {
      setConfirmingEmailLink(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm"
    >
      <div className="glass-elevated relative w-full max-w-md rounded-2xl p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer la fenêtre de connexion"
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/12 text-blue-700 dark:text-blue-400">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </div>

        <h2
          id="auth-modal-title"
          className="font-display mt-3.5 text-xl font-bold tracking-tight text-slate-950 dark:text-white"
        >
          {emailConfirmRequired
            ? 'Confirmez votre adresse e-mail'
            : 'Accès sécurisé à Aetheris'}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {emailConfirmRequired
            ? 'Saisissez l’adresse e-mail sur laquelle vous avez reçu le lien de validation pour finaliser la connexion.'
            : 'Connectez-vous avec Google ou par lien de validation envoyé à votre adresse e-mail pour accéder aux 10 modèles.'}
        </p>

        {activeError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:text-red-300"
          >
            {activeError}
          </div>
        )}

        {emailConfirmRequired ? (
          <form onSubmit={(e) => void handleConfirmEmailLink(e)} className="mt-5 space-y-3">
            <div>
              <label
                htmlFor="confirm-email-input"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Adresse e-mail
              </label>
              <input
                id="confirm-email-input"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="nom@entreprise.com"
                className="glass-subtle mt-1.5 h-11 w-full rounded-xl px-3.5 text-sm text-slate-950 dark:text-white placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={confirmingEmailLink}
              className="btn-primary-accent flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              <span>{confirmingEmailLink ? 'Validation…' : 'Valider et ouvrir le Studio'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        ) : (
          <>
            {/* Official Google Sign-In Button with authentic 4-color logo */}
            <button
              type="button"
              onClick={() => void handleGoogleSignIn()}
              disabled={signingInGoogle}
              className="mt-5 flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-300/90 bg-white px-4 text-sm font-semibold text-slate-900 shadow-xs hover:bg-slate-50 dark:border-white/15 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-60"
            >
              <GoogleOfficialLogo className="h-4 w-4 shrink-0" />
              <span>{signingInGoogle ? 'Connexion Google en cours…' : 'Continuer avec Google'}</span>
            </button>

            {showRedirectFallback && (
              <button
                type="button"
                onClick={() => void handleGoogleRedirect()}
                disabled={signingInGoogle}
                className="glass-subtle mt-2.5 flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <span>Utiliser la redirection Google</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200/80 dark:bg-white/10" />
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                ou par lien e-mail sécurisé
              </span>
              <div className="h-px flex-1 bg-slate-200/80 dark:bg-white/10" />
            </div>

            {sentToEmail ? (
              <div className="glass-subtle rounded-xl p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-950 dark:text-white">
                      Lien de validation envoyé
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Consultez la boîte de réception de{' '}
                      <span className="font-mono font-medium text-slate-900 dark:text-white">
                        {sentToEmail}
                      </span>{' '}
                      et cliquez sur le lien pour vous connecter instantanément.
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSentToEmail(null);
                          setErrorMsg(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>Modifier ou renvoyer</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSendEmailLink(e)} className="space-y-2.5">
                <label htmlFor="auth-email-link-input" className="sr-only">
                  Adresse e-mail pour recevoir un lien de validation
                </label>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-email-link-input"
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="votre@adresse-email.com"
                    className="glass-subtle h-11 w-full rounded-xl pl-10 pr-3.5 text-sm text-slate-950 dark:text-white placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingEmailLink}
                  className="btn-primary-accent flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  <span>
                    {sendingEmailLink
                      ? 'Envoi du lien en cours…'
                      : 'Envoyer le lien de validation'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>
            )}
          </>
        )}

        <div className="mt-5 border-t border-slate-200/70 dark:border-white/10 pt-4">
          <button
            type="button"
            onClick={onEnterPreview}
            className="glass-subtle flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Explorer l’interface du tableau de bord</span>
          </button>
          <p className="mt-2.5 text-center text-[11px] text-slate-500 dark:text-slate-400">
            L’exécution en direct des modèles et le suivi des métriques nécessitent une session vérifiée.
          </p>
        </div>
      </div>
    </div>
  );
}
