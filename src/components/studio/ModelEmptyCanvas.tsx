import type { ReactNode } from 'react';
import {
  AlertTriangle,
  Code2,
  Compass,
  FileText,
  Lightbulb,
  Sun,
  Zap,
} from 'lucide-react';
import type { AIModelDescriptor } from '../../shared/models';
import type { ModelWorkspaceTheme } from '../../shared/modelThemes';
import { ProviderBrandIcon } from './ProviderBrandIcon';

interface ModelEmptyCanvasProps {
  modelTheme: ModelWorkspaceTheme;
  activeModel?: AIModelDescriptor;
  userFirstName?: string;
  isDark: boolean;
  onUsePrompt: (prompt: string) => void;
  inlineComposer?: ReactNode;
}

const GEMINI_CARD_ICONS = [Code2, Lightbulb, FileText, Compass];

export function ModelEmptyCanvas({
  modelTheme,
  activeModel,
  userFirstName,
  isDark,
  onUsePrompt,
  inlineComposer,
}: ModelEmptyCanvasProps) {
  const variant = modelTheme.layoutVariant;
  const surfaceBg = isDark ? modelTheme.darkSurface : modelTheme.lightSurface;

  // 1. CHATGPT REFERENCE LAYOUT: Centered "ChatGPT" title + 3-column grid (Exemples / Capacités / Limitations)
  if (variant === 'chatgpt') {
    const examples = modelTheme.starters.slice(0, 3);
    const capabilities = modelTheme.capabilities || [];
    const limitations = modelTheme.limitations || [];

    return (
      <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center py-6 px-2">
        <div className="text-center">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
            ChatGPT
          </h1>
          <p className="mt-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
            {activeModel?.name || 'GPT'} · {activeModel?.id}
          </p>
        </div>

        <div className="mt-10 grid w-full grid-cols-1 gap-4 md:grid-cols-3">
          {/* Column 1: Exemples */}
          <div className="space-y-3">
            <div className="flex flex-col items-center gap-1.5 text-center">
              <Sun className="h-5 w-5 text-slate-700 dark:text-slate-200" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Exemples</h2>
            </div>
            <div className="space-y-2.5">
              {examples.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onUsePrompt(item.prompt)}
                  style={{ backgroundColor: surfaceBg }}
                  className="w-full rounded-lg border border-slate-200/80 dark:border-white/8 px-3.5 py-3 text-center text-xs leading-relaxed text-slate-800 dark:text-slate-100 hover:brightness-95 dark:hover:brightness-110 transition-all cursor-pointer"
                >
                  « {item.prompt} » →
                </button>
              ))}
            </div>
          </div>

          {/* Column 2: Capacités */}
          <div className="space-y-3">
            <div className="flex flex-col items-center gap-1.5 text-center">
              <Zap className="h-5 w-5 text-slate-700 dark:text-slate-200" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Capacités</h2>
            </div>
            <div className="space-y-2.5">
              {capabilities.map((cap) => (
                <div
                  key={cap}
                  style={{ backgroundColor: surfaceBg }}
                  className="rounded-lg border border-slate-200/80 dark:border-white/8 px-3.5 py-3 text-center text-xs leading-relaxed text-slate-700 dark:text-slate-200"
                >
                  {cap}
                </div>
              ))}
            </div>
          </div>

          {/* Column 3: Limitations */}
          <div className="space-y-3">
            <div className="flex flex-col items-center gap-1.5 text-center">
              <AlertTriangle className="h-5 w-5 text-slate-700 dark:text-slate-200" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Limitations</h2>
            </div>
            <div className="space-y-2.5">
              {limitations.map((lim) => (
                <div
                  key={lim}
                  style={{ backgroundColor: surfaceBg }}
                  className="rounded-lg border border-slate-200/80 dark:border-white/8 px-3.5 py-3 text-center text-xs leading-relaxed text-slate-700 dark:text-slate-200"
                >
                  {lim}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. DEEPSEEK REFERENCE LAYOUT: Centered Whale + "Bonjour, je suis DeepSeek." + subtitle + centered composer directly underneath
  if (variant === 'deepseek') {
    return (
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center py-6 px-2">
        <div className="flex items-center justify-center gap-3">
          <ProviderBrandIcon brandKey="deepseek" className="h-9 w-9 shrink-0" />
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            {modelTheme.greetingTitle}
          </h1>
        </div>
        <p className="mt-2.5 text-center text-sm text-slate-600 dark:text-slate-300">
          {modelTheme.greetingSubtitle}
        </p>

        {inlineComposer && <div className="mt-7 w-full">{inlineComposer}</div>}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {modelTheme.starters.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onUsePrompt(item.prompt)}
              style={{ backgroundColor: surfaceBg }}
              className="rounded-xl border border-slate-200/80 dark:border-white/10 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:border-[#4D6BFE]/50 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 3. CLAUDE REFERENCE LAYOUT: Centered Terracotta Starburst + Source Serif 4 Greeting + centered composer card + quiet starter chips
  if (variant === 'claude') {
    return (
      <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center py-6 px-2">
        <div className="flex flex-col items-center text-center">
          <div className="flex items-center justify-center gap-3">
            <ProviderBrandIcon brandKey="claude" className="h-8 w-8 shrink-0" />
            <h1 className="font-editorial text-3xl font-normal tracking-tight text-slate-950 dark:text-stone-100 sm:text-4xl">
              {modelTheme.greetingTitle}
            </h1>
          </div>
          <p className="mt-2 font-mono text-xs text-slate-500 dark:text-stone-400">
            {activeModel?.name || 'Claude'} · {modelTheme.contextLimitLabel}
          </p>
        </div>

        {inlineComposer && <div className="mt-7 w-full">{inlineComposer}</div>}

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {modelTheme.starters.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onUsePrompt(item.prompt)}
              style={{ backgroundColor: surfaceBg }}
              className="rounded-xl border border-slate-300/70 dark:border-white/10 px-3 py-1.5 text-xs text-slate-700 dark:text-stone-200 hover:border-[#C96442]/60 transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 4. GEMINI REFERENCE LAYOUT: Large gradient "Bonjour [Nom], De quoi avez-vous besoin aujourd’hui ?" + 4 vertical cards with bottom-right icons
  if (variant === 'gemini') {
    return (
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col justify-center py-6 px-2">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl leading-tight">
            <span className="bg-gradient-to-r from-[#4285F4] via-[#8E75B2] to-[#D96570] bg-clip-text text-transparent">
              Bonjour{userFirstName ? ` ${userFirstName}` : ''}
            </span>
            <span className="mt-1 block text-slate-400 dark:text-slate-500">
              {modelTheme.greetingTitle}
            </span>
          </h1>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {modelTheme.starters.map((item, idx) => {
            const CardIcon = GEMINI_CARD_ICONS[idx % GEMINI_CARD_ICONS.length];
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => onUsePrompt(item.prompt)}
                style={{ backgroundColor: surfaceBg }}
                className="flex min-h-[155px] flex-col justify-between rounded-2xl border border-slate-200/70 dark:border-white/8 p-4 text-left hover:brightness-95 dark:hover:brightness-110 transition-all cursor-pointer"
              >
                <span className="text-sm leading-snug text-slate-800 dark:text-slate-100">
                  {item.label}
                </span>
                <span className="self-end inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <CardIcon className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. QWEN / GLM / KIMI / MINIMAX CENTERED NATIVE LAYOUT
  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col items-center justify-center py-6 px-2">
      <div className="flex items-center justify-center gap-3">
        <ProviderBrandIcon brandKey={modelTheme.brandKey} className="h-8 w-8 shrink-0" />
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
          {modelTheme.greetingTitle}
        </h1>
      </div>
      <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-300">
        {modelTheme.greetingSubtitle}
      </p>

      {inlineComposer && <div className="mt-7 w-full">{inlineComposer}</div>}

      <div className="mt-6 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
        {modelTheme.starters.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onUsePrompt(item.prompt)}
            style={{ backgroundColor: surfaceBg }}
            className="flex flex-col items-start rounded-xl border border-slate-200/80 dark:border-white/10 p-3.5 text-left hover:border-slate-400/50 transition-colors cursor-pointer"
          >
            <span className="font-display text-xs font-bold text-slate-950 dark:text-white">
              {item.label}
            </span>
            <span className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
              {item.prompt}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
