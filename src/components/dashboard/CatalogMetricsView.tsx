import { useMemo, useState } from 'react';
import { ArrowRight, RefreshCw, Search } from 'lucide-react';
import { filterModels, type AIModelDescriptor } from '../../shared/models';
import { resolveModelTheme } from '../../shared/modelThemes';
import type { UsageLogRecord, UserProfileRecord } from '../../lib/workspaceService';
import { ProviderBrandIcon } from '../studio/ProviderBrandIcon';

interface CatalogMetricsViewProps {
  models: AIModelDescriptor[];
  modelsLoading: boolean;
  liveSync: boolean;
  profile: UserProfileRecord | null;
  usageLogs: UsageLogRecord[];
  onRefreshModels: () => void;
  onLaunchModelInChat: (modelId: string) => void;
}

export function CatalogMetricsView({
  models,
  modelsLoading,
  liveSync,
  profile,
  usageLogs,
  onRefreshModels,
  onLaunchModelInChat,
}: CatalogMetricsViewProps) {
  const [queryText, setQueryText] = useState('');
  const [family, setFamily] = useState('Tous');

  const filtered = useMemo(
    () => filterModels(models, family, queryText),
    [models, family, queryText],
  );

  const avgLatencyMs = useMemo(() => {
    if (usageLogs.length === 0) return 0;
    const sum = usageLogs.reduce((acc, row) => acc + (row.latencyMs || 0), 0);
    return Math.round(sum / usageLogs.length);
  }, [usageLogs]);

  const families = useMemo(
    () => ['Tous', ...Array.from(new Set(models.map((m) => m.family)))],
    [models],
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Real User Telemetry Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Requêtes exécutées</p>
          <p className="font-display mt-2 text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {(profile?.totalRequests ?? 0).toLocaleString('fr-FR')}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Jetons cumulés</p>
          <p className="font-display mt-2 text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {(profile?.totalTokens ?? 0).toLocaleString('fr-FR')}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Modèles disponibles</p>
          <p className="font-display mt-2 text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {models.length}
          </p>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Latence moyenne</p>
          <p className="font-display mt-2 text-2xl font-bold text-slate-950 dark:text-white tabular-nums">
            {avgLatencyMs > 0 ? `${(avgLatencyMs / 1000).toFixed(2)} s` : '—'}
          </p>
        </div>
      </div>

      {/* Interactive Model Directory */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Répertoire complet des modèles
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {liveSync
                ? 'Synchronisé en direct avec la passerelle API.'
                : 'Catalogue de référence actif.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Rechercher…"
                aria-label="Rechercher un modèle dans le répertoire"
                className="glass-subtle h-10 rounded-xl pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>

            <button
              type="button"
              onClick={onRefreshModels}
              className="glass-subtle inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${modelsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Synchroniser</span>
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {families.map((fam) => {
            const active = family === fam;
            return (
              <button
                key={fam}
                type="button"
                onClick={() => setFamily(fam)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'glass-subtle text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {fam}
              </button>
            );
          })}
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="pb-3 pr-4">Modèle</th>
                <th className="pb-3 pr-4">Interface & Fournisseur</th>
                <th className="pb-3 pr-4">Fonctionnalités clés</th>
                <th className="pb-3 pr-4 text-right">Contexte</th>
                <th className="pb-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/8">
              {filtered.map((model) => {
                const theme = resolveModelTheme(model.id);
                return (
                  <tr key={model.id} className="hover:bg-white/35 dark:hover:bg-white/4 transition-colors">
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-2.5">
                        <ProviderBrandIcon brandKey={theme.brandKey} className="h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-semibold text-slate-950 dark:text-white">{model.name}</div>
                          <div className="font-mono text-xs text-slate-500 dark:text-slate-400">{model.id}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300">
                      {theme.interfaceName} · {model.provider}
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-300">
                      {theme.modes.map((m) => m.label).join(' · ')}
                    </td>
                    <td className="py-3.5 pr-4 text-right font-mono text-xs text-slate-700 dark:text-slate-200 tabular-nums">
                      {model.contextWindow}
                    </td>
                    <td className="py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => onLaunchModelInChat(model.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span>Ouvrir {theme.interfaceName}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Real Firestore Usage History */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Journal des exécutions récentes
        </h3>

        {usageLogs.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            Aucune exécution enregistrée pour l’instant. Lancez une conversation ou une comparaison
            Arena pour voir vos statistiques ici.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/10 font-semibold text-slate-500 dark:text-slate-400">
                  <th className="pb-2.5 pr-4">Modèle</th>
                  <th className="pb-2.5 pr-4">Mode</th>
                  <th className="pb-2.5 pr-4 text-right">Jetons</th>
                  <th className="pb-2.5 text-right">Latence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/8">
                {usageLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pr-4 font-mono text-slate-800 dark:text-slate-200">
                      {log.modelId}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-300">
                      {log.mode === 'arena' ? 'Arena' : 'Chat Studio'}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                      {log.totalTokens.toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2.5 text-right font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                      {(log.latencyMs / 1000).toFixed(2)} s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
