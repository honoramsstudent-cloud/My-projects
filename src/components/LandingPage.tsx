import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Lock,
  MailCheck,
  Moon,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { filterModels, type AIModelDescriptor } from '../shared/models';
import { resolveModelTheme, type BrandInterfaceKey } from '../shared/modelThemes';
import { GoogleOfficialLogo, ProviderBrandIcon } from './studio/ProviderBrandIcon';

interface LandingPageProps {
  models: AIModelDescriptor[];
  modelsLoading: boolean;
  liveSync: boolean;
  isAuthenticated: boolean;
  userDisplayName?: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefreshModels: () => void;
  onSelectModelAndLaunch: (modelId: string) => void;
  onOpenAuth: () => void;
  onOpenStudio: () => void;
}

const FAMILIES = [
  'Tous',
  'Anthropic',
  'OpenAI',
  'Google',
  'DeepSeek',
  'Qwen',
  'Zhipu',
  'Moonshot',
  'MiniMax',
];

const HERO_PREVIEW_MODELS: Array<{
  brandKey: BrandInterfaceKey;
  modelId: string;
  title: string;
  subtitle: string;
  samplePrompt: string;
  features: string[];
}> = [
  {
    brandKey: 'openai',
    modelId: 'gpt-6.3-astra',
    title: 'ChatGPT',
    subtitle: 'Exemples, Capacités, Limitations & Canvas',
    samplePrompt: 'Établis un plan d’architecture API REST en 4 étapes…',
    features: ['Standard', 'Canvas', 'Raisonnement', 'JSON Structuré'],
  },
  {
    brandKey: 'deepseek',
    modelId: 'deepseek-v4.1-flash-1017',
    title: 'DeepSeek',
    subtitle: 'Bonjour, je suis DeepSeek · DeepThink (R1)',
    samplePrompt: 'Implémente un algorithme Token Bucket en TypeScript…',
    features: ['DeepThink (R1)', 'Code & Complexité', 'Réponse directe'],
  },
  {
    brandKey: 'claude',
    modelId: 'claude-opus-5.5',
    title: 'Claude',
    subtitle: 'Éditorial serif, Chat / Artifact & Réflexion',
    samplePrompt: 'Crée un composant HTML autonome prêt à prévisualiser…',
    features: ['Chat', 'Artifact Code / HTML', 'Réflexion'],
  },
  {
    brandKey: 'gemini',
    modelId: 'gemini-4-carbon',
    title: 'Gemini',
    subtitle: 'Fenêtre contextuelle 1M & Synthèse rapide',
    samplePrompt: 'Résume ce cahier des charges en décisions clés…',
    features: ['Standard', 'Synthèse 1M', 'Canvas'],
  },
];

export function LandingPage({
  models,
  modelsLoading,
  liveSync,
  isAuthenticated,
  userDisplayName,
  isDark,
  onToggleTheme,
  onRefreshModels,
  onSelectModelAndLaunch,
  onOpenAuth,
  onOpenStudio,
}: LandingPageProps) {
  const [selectedFamily, setSelectedFamily] = useState('Tous');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewIdx, setPreviewIdx] = useState(0);

  const visibleModels = useMemo(
    () => filterModels(models, selectedFamily, searchQuery),
    [models, selectedFamily, searchQuery],
  );

  const primaryCtaAction = isAuthenticated ? onOpenStudio : onOpenAuth;
  const activePreview = HERO_PREVIEW_MODELS[previewIdx] ?? HERO_PREVIEW_MODELS[0];
  const activePreviewTheme = resolveModelTheme(activePreview.modelId);

  return (
    <div className="studio-canvas min-h-screen transition-colors duration-200">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 px-4 pt-3 sm:px-8">
        <div className="glass-elevated mx-auto flex max-w-6xl items-center justify-between gap-8 rounded-2xl px-5 py-3">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0"
          >
            Aetheris
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            <a
              href="#models"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Modèles
            </a>
            <a
              href="#capabilities"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Architecture
            </a>
            <a
              href="#security"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sécurité
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-950 dark:hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Offres
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={primaryCtaAction}
              className="btn-primary-accent inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Ouvrir le Studio</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-8 sm:pt-14">
        {/* Hero Split */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
          <div className="glass-panel flex flex-col justify-between rounded-2xl p-7 sm:p-10 lg:col-span-7">
            <div>
              <p className="text-xs font-medium tracking-wide text-blue-700 dark:text-blue-400">
                Studio multi-modèles · Passerelle serveur chiffrée
              </p>
              <h1
                className="font-display mt-4 font-extrabold tracking-tight text-slate-950 dark:text-white"
                style={{ fontSize: 'clamp(2.15rem, 3.6vw, 3.2rem)', lineHeight: 1.1, textWrap: 'balance' }}
              >
                Chaque modèle s’ouvre dans son véritable espace de travail.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Interagissez en streaming temps réel avec les {models.length} modèles de la
                passerelle — Claude et ses Artifacts, ChatGPT et Canvas, Gemini 1M, DeepSeek
                DeepThink, Qwen, GLM, Kimi et MiniMax — sans exposer aucune clé API dans le navigateur.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={onOpenStudio}
                  className="btn-primary-accent inline-flex h-11 items-center gap-2.5 rounded-xl px-5 text-sm font-semibold cursor-pointer whitespace-nowrap"
                >
                  <span>Continuer en tant que {userDisplayName || 'membre'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="inline-flex h-11 items-center gap-3 rounded-xl border border-slate-300/90 bg-white px-5 text-sm font-semibold text-slate-900 shadow-xs hover:bg-slate-50 dark:border-white/15 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <GoogleOfficialLogo className="h-4 w-4 shrink-0" />
                  <span>Continuer avec Google</span>
                  <ArrowRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                </button>
              )}

              <a
                href="#models"
                className="glass-subtle inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
              >
                <span>Explorer les {models.length} modèles</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
                className="glass-subtle inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {/* Interactive Native Interface Preview Card (replaces static image) */}
          <div className="glass-panel flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-5">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                {HERO_PREVIEW_MODELS.map((item, idx) => {
                  const selected = idx === previewIdx;
                  return (
                    <button
                      key={item.modelId}
                      type="button"
                      onClick={() => setPreviewIdx(idx)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                          : 'glass-subtle text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <ProviderBrandIcon brandKey={item.brandKey} className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.title}</span>
                    </button>
                  );
                })}
              </div>

              <div
                className="mt-4 rounded-xl border border-slate-200/80 dark:border-white/10 p-5 transition-colors"
                style={{
                  backgroundColor: isDark ? activePreviewTheme.darkBg : activePreviewTheme.lightBg,
                }}
              >
                <div className="flex items-center gap-2.5">
                  <ProviderBrandIcon brandKey={activePreview.brandKey} className="h-5 w-5 shrink-0" />
                  <span className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    {activePreview.title}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {activePreviewTheme.contextLimitLabel}
                  </span>
                </div>

                <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  {activePreviewTheme.greetingTitle}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {activePreview.subtitle}
                </p>

                <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/85 p-3 dark:border-white/10 dark:bg-slate-900/80">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activePreview.samplePrompt}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {activePreview.features.map((feat) => (
                      <span
                        key={feat}
                        className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between pt-2">
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                {activePreview.modelId}
              </span>
              <button
                type="button"
                onClick={() => onSelectModelAndLaunch(activePreview.modelId)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                <span>Lancer {activePreview.title}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Factual KPI Strip */}
        <section
          aria-label="Garanties techniques"
          className="glass-panel mt-6 grid grid-cols-2 gap-6 rounded-2xl px-6 py-5 lg:grid-cols-4"
        >
          <div>
            <p className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              {models.length}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Modèles synchronisés avec interface dédiée
            </p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              0
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Clé secrète exposée côté client ou HTML
            </p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              SSE
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Streaming fluide jeton par jeton
            </p>
          </div>
          <div>
            <p className="font-display text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
              2 modes
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Connexion Google et lien de validation e-mail
            </p>
          </div>
        </section>

        {/* Section 01: Live Model Matrix */}
        <section id="models" className="mt-20">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                01. Catalogue unifié · {liveSync ? 'Synchronisé avec la passerelle' : 'Catalogue actif'}
              </p>
              <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                Choisissez un modèle, ouvrez son interface native.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer un modèle…"
                  aria-label="Filtrer les modèles disponibles"
                  className="glass-subtle h-10 rounded-xl pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                />
              </div>

              <button
                type="button"
                onClick={onRefreshModels}
                aria-label="Actualiser la liste des modèles"
                className="glass-subtle inline-flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${modelsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Actualiser</span>
              </button>
            </div>
          </div>

          {/* Interactive Filter Controls */}
          <div
            role="tablist"
            aria-label="Filtrer par fournisseur"
            className="glass-subtle mt-6 flex flex-wrap items-center gap-1.5 rounded-xl p-1.5 w-fit max-w-full"
          >
            {FAMILIES.map((family) => {
              const active = selectedFamily === family;
              return (
                <button
                  key={family}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedFamily(family)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {family}
                </button>
              );
            })}
          </div>

          {visibleModels.length === 0 ? (
            <div className="glass-panel mt-6 rounded-2xl p-10 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Aucun modèle ne correspond à « {searchQuery} ».
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedFamily('Tous');
                  setSearchQuery('');
                }}
                className="mt-4 rounded-xl px-4 py-2 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {visibleModels.map((model) => {
                const theme = resolveModelTheme(model.id);
                return (
                  <div
                    key={model.id}
                    className="glass-panel flex flex-col justify-between rounded-2xl p-6 transition-colors hover:border-slate-300 dark:hover:border-white/20"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                          <ProviderBrandIcon brandKey={theme.brandKey} className="h-4 w-4 shrink-0" />
                          <span>{theme.interfaceName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{model.contextWindow}</span>
                        </div>
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                          {model.tier}
                        </span>
                      </div>

                      <h3 className="font-display mt-3.5 text-lg font-bold text-slate-950 dark:text-white">
                        {model.name}
                      </h3>
                      <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                        {model.id}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {model.summary}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-200/70 dark:border-white/10 pt-4">
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate pr-2">
                        {theme.modes.map((m) => m.label).slice(0, 2).join(' · ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectModelAndLaunch(model.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Ouvrir {theme.interfaceName}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 02: Bento Architecture (Clean Code/Interface Architecture — No Glass Photos) */}
        <section id="capabilities" className="mt-24">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            02. Architecture produit
          </p>
          <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Des fenêtres adaptées aux fonctionnalités propres à chaque IA.
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="glass-panel flex flex-col justify-between rounded-2xl p-7 lg:col-span-2">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-center">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    01. Artifacts, Canvas & DeepThink intégrés
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Claude ouvre ses aperçus Artifacts isolés, ChatGPT et Gemini activent le panneau
                    Canvas et l’analyse documentaire, tandis que DeepSeek déplie son raisonnement
                    étape par étape en direct.
                  </p>
                  <div className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                    Routage instantané · Comparateur Arena double flux
                  </div>
                </div>

                <div className="glass-subtle rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">Arena double flux</span>
                    <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-lg border border-slate-200/80 bg-white/80 p-3 dark:border-white/10 dark:bg-slate-900/70">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <ProviderBrandIcon brandKey="claude" className="h-3.5 w-3.5" />
                        <span>Claude</span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        Artifacts HTML
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200/80 bg-white/80 p-3 dark:border-white/10 dark:bg-slate-900/70">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <ProviderBrandIcon brandKey="deepseek" className="h-3.5 w-3.5" />
                        <span>DeepSeek</span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        DeepThink (R1)
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="glass-panel flex flex-col justify-between rounded-2xl p-7">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                  02. Espace épuré sans surcharge
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Chaque session s’ouvre dans une fenêtre claire dédiée au modèle actif, sans
                  colonnes d’historique encombrantes.
                </p>
              </div>
              <div className="mt-6 border-t border-slate-200/70 dark:border-white/10 pt-4 text-xs text-slate-500 dark:text-slate-400">
                Interface directe · Bascule en un clic
              </div>
            </div>

            <div className="glass-panel flex flex-col justify-between rounded-2xl p-7">
              <div>
                <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                  03. Télémétrie authentique par jeton
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Chaque réponse mesure la latence exacte en millisecondes et les jetons
                  consommés, visibles en direct dans le tableau de bord.
                </p>
              </div>
              <div className="mt-6 border-t border-slate-200/70 dark:border-white/10 pt-4 text-xs text-slate-500 dark:text-slate-400">
                Chiffres tabulaires · Journal auditable
              </div>
            </div>

            <div className="glass-panel flex flex-col justify-between rounded-2xl p-7 lg:col-span-2">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 md:items-center">
                <div className="glass-subtle rounded-xl p-4 font-mono text-xs text-slate-700 dark:text-slate-200 space-y-1.5">
                  <p className="text-slate-500 dark:text-slate-400">Flux sécurisé :</p>
                  <p>Navigateur → /api/chat (Jeton Firebase)</p>
                  <p>Serveur → Passerelle IA (Clé isolée)</p>
                  <p className="text-emerald-600 dark:text-emerald-400">Stream SSE → Réponse temps réel</p>
                </div>

                <div>
                  <h3 className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    04. Surface claire et sombre maîtrisée
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Une architecture visuelle sobre à transparence optique contrôlée : hiérarchie
                    typographique nette, bordures fines et contraste élevé sur mobile comme sur
                    grand écran.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 03: Security */}
        <section id="security" className="mt-24">
          <div className="glass-panel rounded-2xl p-8 sm:p-10">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600/12 text-blue-700 dark:text-blue-400">
                  <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="font-display mt-4 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                  Sécurité serveur et double authentification vérifiée.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  Votre clé API reste isolée sur le serveur Node.js. Chaque session utilisateur est
                  vérifiée soit par compte Google, soit par lien de validation envoyé à votre
                  adresse e-mail.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
                <div className="glass-subtle rounded-xl p-5">
                  <Lock className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                  <h3 className="font-display mt-3 text-base font-bold text-slate-950 dark:text-white">
                    Proxy API 100 % côté serveur
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Aucune clé n’apparaît dans le DOM, le XML ou les paquets JavaScript envoyés au
                    navigateur.
                  </p>
                </div>

                <div className="glass-subtle rounded-xl p-5">
                  <MailCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" aria-hidden="true" />
                  <h3 className="font-display mt-3 text-base font-bold text-slate-950 dark:text-white">
                    Google & lien e-mail vérifié
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    Connectez-vous en un clic avec Google ou recevez un lien de validation unique
                    directement dans votre boîte e-mail.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 04: Pricing / Access Tiers */}
        <section id="pricing" className="mt-24">
          <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
            03. Accès à la plateforme
          </p>
          <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Un accès transparent selon votre rythme d’utilisation.
          </h2>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="glass-panel flex flex-col justify-between rounded-2xl p-7">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Pour découvrir
                </p>
                <h3 className="font-display mt-2 text-xl font-bold text-slate-950 dark:text-white">
                  Découverte
                </h3>
                <p className="font-display mt-4 text-3xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  0 €<span className="text-sm font-normal text-slate-500"> / mois</span>
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <li>Accès aux {models.length} modèles de la passerelle</li>
                  <li>Connexion Google et lien e-mail vérifié</li>
                  <li>Suivi des requêtes et latences</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={primaryCtaAction}
                className="glass-subtle mt-8 h-11 w-full rounded-xl px-4 text-sm font-semibold text-slate-900 dark:text-white hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                Démarrer gratuitement
              </button>
            </div>

            <div className="glass-elevated flex flex-col justify-between rounded-2xl p-7 ring-1 ring-blue-600/35">
              <div>
                <p className="text-xs font-medium text-blue-700 dark:text-blue-400">
                  Pour les créateurs & développeurs
                </p>
                <h3 className="font-display mt-2 text-xl font-bold text-slate-950 dark:text-white">
                  Studio Pro
                </h3>
                <p className="font-display mt-4 text-3xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  29 €<span className="text-sm font-normal text-slate-500"> / mois</span>
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <li>Artifacts HTML, Canvas & DeepThink</li>
                  <li>Comparateur Arena double flux</li>
                  <li>Journal détaillé des jetons et latences</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={primaryCtaAction}
                className="btn-primary-accent mt-8 h-11 w-full rounded-xl px-4 text-sm font-semibold cursor-pointer"
              >
                Activer Studio Pro
              </button>
            </div>

            <div className="glass-panel flex flex-col justify-between rounded-2xl p-7">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Pour les équipes produit
                </p>
                <h3 className="font-display mt-2 text-xl font-bold text-slate-950 dark:text-white">
                  Organisation
                </h3>
                <p className="font-display mt-4 text-3xl font-extrabold text-slate-950 dark:text-white tabular-nums">
                  79 €<span className="text-sm font-normal text-slate-500"> / mois</span>
                </p>
                <ul className="mt-6 space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                  <li>Passerelle serveur dédiée</li>
                  <li>Règles d’accès Firestore vérifiées</li>
                  <li>Support prioritaire des nouveaux modèles</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={primaryCtaAction}
                className="glass-subtle mt-8 h-11 w-full rounded-xl px-4 text-sm font-semibold text-slate-900 dark:text-white hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                Ouvrir un espace
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200/70 dark:border-white/10 px-4 py-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
            <span className="font-display font-bold text-slate-950 dark:text-white">Aetheris</span>
            <span aria-hidden="true">·</span>
            <span>Studio multi-modèles sécurisé</span>
          </div>
          <div className="flex items-center gap-6 text-xs text-slate-500 dark:text-slate-400">
            <a href="#models" className="hover:text-slate-900 dark:hover:text-white">Modèles</a>
            <a href="#security" className="hover:text-slate-900 dark:hover:text-white">Sécurité</a>
            <button
              type="button"
              onClick={primaryCtaAction}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Tableau de bord
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
