import { X } from 'lucide-react';
import { resolveModelTheme } from '../../shared/modelThemes';
import { ProviderBrandIcon } from './ProviderBrandIcon';

interface SwitchModelModalProps {
  open: boolean;
  currentModelId: string;
  targetModelId: string;
  targetModelName: string;
  onContinueSession: () => void;
  onStartNewSession: () => void;
  onCancel: () => void;
}

export function SwitchModelModal({
  open,
  currentModelId,
  targetModelId,
  targetModelName,
  onContinueSession,
  onStartNewSession,
  onCancel,
}: SwitchModelModalProps) {
  if (!open) return null;

  const currentTheme = resolveModelTheme(currentModelId);
  const targetTheme = resolveModelTheme(targetModelId);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="switch-model-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm"
    >
      <div className="glass-elevated relative w-full max-w-md rounded-2xl p-6">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Annuler le changement de modèle"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-900">
            <ProviderBrandIcon brandKey={currentTheme.brandKey} className="h-4 w-4" />
          </div>
          <span className="text-xs font-medium text-slate-400" aria-hidden="true">
            →
          </span>
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-slate-900">
            <ProviderBrandIcon brandKey={targetTheme.brandKey} className="h-4 w-4" />
          </div>
        </div>

        <h2
          id="switch-model-title"
          className="font-display mt-4 text-lg font-bold text-slate-950 dark:text-white"
        >
          Passer vers {targetTheme.interfaceName} ({targetModelName})
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Une discussion est déjà en cours avec{' '}
          <span className="font-semibold text-slate-900 dark:text-white">
            {currentTheme.interfaceName}
          </span>
          . Comment souhaitez-vous ouvrir ce modèle ?
        </p>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onContinueSession}
            style={{ backgroundColor: targetTheme.accentHex }}
            className="flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-semibold text-white hover:opacity-95 transition-opacity cursor-pointer"
          >
            Continuer la session avec ce modèle
          </button>

          <button
            type="button"
            onClick={onStartNewSession}
            className="glass-subtle flex h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-semibold text-slate-900 dark:text-white hover:bg-white/85 dark:hover:bg-slate-800/75 transition-colors cursor-pointer"
          >
            Commencer une nouvelle session
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="flex h-9 w-full items-center justify-center rounded-xl px-4 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
