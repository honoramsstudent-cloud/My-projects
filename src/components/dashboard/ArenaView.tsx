import { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeftRight, Play, Square } from 'lucide-react';
import {
  GENERATION_EFFORT_LEVELS,
  resolveEffortSpec,
  type AIModelDescriptor,
  type GenerationEffortId,
} from '../../shared/models';
import { resolveModelTheme } from '../../shared/modelThemes';
import { recordArenaUsage, streamChatCompletion } from '../../lib/workspaceService';
import { MarkdownContent } from '../MarkdownContent';
import { ProviderBrandIcon } from '../studio/ProviderBrandIcon';

interface ArenaViewProps {
  models: AIModelDescriptor[];
  user: User | null;
  onRequireAuth: () => void;
}

interface PaneState {
  modelId: string;
  content: string;
  loading: boolean;
  error: string | null;
  latencyMs: number | null;
  tokens: number | null;
}

export function ArenaView({ models, user, onRequireAuth }: ArenaViewProps) {
  const defaultA = models[0]?.id || 'claude-opus-5.5';
  const defaultB = models[2]?.id || models[1]?.id || 'gpt-6.3-astra';

  const [prompt, setPrompt] = useState('');
  const [effortId, setEffortId] = useState<GenerationEffortId>('moyen');
  const [paneA, setPaneA] = useState<PaneState>({
    modelId: defaultA,
    content: '',
    loading: false,
    error: null,
    latencyMs: null,
    tokens: null,
  });
  const [paneB, setPaneB] = useState<PaneState>({
    modelId: defaultB,
    content: '',
    loading: false,
    error: null,
    latencyMs: null,
    tokens: null,
  });

  const abortRef = useRef<AbortController | null>(null);
  const isRunning = paneA.loading || paneB.loading;

  const runSide = async (
    side: 'A' | 'B',
    modelId: string,
    idToken: string,
    userPrompt: string,
    signal: AbortSignal,
  ) => {
    const setter = side === 'A' ? setPaneA : setPaneB;
    setter((prev) => ({
      ...prev,
      content: '',
      loading: true,
      error: null,
      latencyMs: null,
      tokens: null,
    }));

    try {
      const effortSpec = resolveEffortSpec(effortId);
      const result = await streamChatCompletion({
        idToken,
        model: modelId,
        messages: [
          { role: 'system', content: effortSpec.directive },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        maxTokens: effortSpec.recommendedMaxTokens,
        reasoningEffort: effortSpec.upstreamEffort,
        signal,
        onToken: (acc) => {
          setter((prev) => ({ ...prev, content: acc }));
        },
      });

      const totalTokens = result.promptTokens + result.completionTokens;
      setter((prev) => ({
        ...prev,
        content: result.content,
        loading: false,
        latencyMs: result.latencyMs,
        tokens: totalTokens,
      }));

      if (user) {
        await recordArenaUsage({
          uid: user.uid,
          modelId,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          latencyMs: result.latencyMs,
        });
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setter((prev) => ({ ...prev, loading: false }));
        return;
      }
      setter((prev) => ({
        ...prev,
        loading: false,
        error: err instanceof Error ? err.message : 'Échec de génération.',
      }));
    }
  };

  const handleRunComparison = async () => {
    const clean = prompt.trim();
    if (!clean) return;
    if (!user) {
      onRequireAuth();
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const idToken = await user.getIdToken();
    await Promise.all([
      runSide('A', paneA.modelId, idToken, clean, controller.signal),
      runSide('B', paneB.modelId, idToken, clean, controller.signal),
    ]);
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  return (
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Comparaison Arena côte à côte
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Envoyez une même consigne à deux modèles simultanément et comparez réponse, latence
              et consommation.
            </p>
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Double flux parallèle</span>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="arena-prompt-input" className="sr-only">
            Prompt de comparaison
          </label>
          <input
            id="arena-prompt-input"
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isRunning) {
                e.preventDefault();
                void handleRunComparison();
              }
            }}
            placeholder="Ex : Compare les compromis entre REST et gRPC pour une passerelle IA…"
            className="glass-subtle h-11 flex-1 rounded-xl px-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />

          <select
            aria-label="Effort de génération Arena"
            value={effortId}
            onChange={(e) => setEffortId(e.target.value as GenerationEffortId)}
            className="glass-subtle h-11 rounded-xl px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {GENERATION_EFFORT_LEVELS.map((lvl) => (
              <option key={lvl.id} value={lvl.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                Effort : {lvl.label}
              </option>
            ))}
          </select>

          {isRunning ? (
            <button
              type="button"
              onClick={handleStop}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white dark:bg-white dark:text-slate-950 cursor-pointer whitespace-nowrap"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Arrêter</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleRunComparison()}
              disabled={!prompt.trim()}
              className="btn-primary-accent inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Comparer</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-2 min-h-[360px]">
        {[
          { label: 'Modèle A', state: paneA, setState: setPaneA, selectId: 'arena-model-a' },
          { label: 'Modèle B', state: paneB, setState: setPaneB, selectId: 'arena-model-b' },
        ].map(({ label, state, setState, selectId }) => {
          const paneTheme = resolveModelTheme(state.modelId);
          return (
            <section key={selectId} className="glass-panel flex flex-col rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/70 dark:border-white/10 pb-4">
                <div className="flex items-center gap-2.5">
                  <ProviderBrandIcon brandKey={paneTheme.brandKey} className="h-4 w-4 shrink-0" />
                  <label htmlFor={selectId} className="sr-only">
                    {label}
                  </label>
                  <select
                    id={selectId}
                    value={state.modelId}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        modelId: e.target.value,
                      }))
                    }
                    className="glass-subtle h-9 rounded-xl px-3 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    {models.map((m) => (
                      <option key={m.id} value={m.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {m.name} ({m.provider})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {state.loading
                    ? 'Diffusion en cours…'
                    : state.latencyMs !== null
                      ? `${(state.latencyMs / 1000).toFixed(2)} s · ${state.tokens ?? 0} tokens`
                      : paneTheme.interfaceName}
                </div>
              </div>

              <div className="mt-4 flex-1 overflow-y-auto">
                {state.error ? (
                  <p className="rounded-xl border border-red-500/25 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300">
                    {state.error}
                  </p>
                ) : state.content ? (
                  <MarkdownContent
                    content={state.content}
                    proseStyle={paneTheme.proseStyle}
                    accentHex={paneTheme.accentHex}
                  />
                ) : (
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    Saisissez une consigne ci-dessus pour observer la réponse en streaming de{' '}
                    <span className="font-mono text-xs">{state.modelId}</span>.
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
