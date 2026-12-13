import { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, Eye, Sparkles, X } from 'lucide-react';
import type { ExtractedArtifact } from '../../shared/modelThemes';

interface ArtifactCanvasPanelProps {
  artifact: ExtractedArtifact | null;
  panelTitle: string;
  accentHex: string;
  isStreaming?: boolean;
  onRefineCanvas?: (instruction: string, currentContent: string) => void;
  onClose: () => void;
}

const CANVAS_ACTIONS = [
  {
    label: 'Raccourcir',
    prompt: 'Raccourcis et condense ce contenu du panneau tout en gardant les éléments essentiels :',
  },
  {
    label: 'Améliorer',
    prompt: 'Améliore la clarté, la structure et la qualité technique du contenu ci-dessous :',
  },
  {
    label: 'Documenter',
    prompt: 'Ajoute des commentaires ou explications claires au contenu ci-dessous :',
  },
  {
    label: 'Traduire EN',
    prompt: 'Traduis proprement en anglais technique le contenu ci-dessous :',
  },
];

export function ArtifactCanvasPanel({
  artifact,
  panelTitle,
  accentHex,
  isStreaming = false,
  onRefineCanvas,
  onClose,
}: ArtifactCanvasPanelProps) {
  const [tab, setTab] = useState<'preview' | 'editor'>('editor');
  const [draftCode, setDraftCode] = useState(artifact?.code ?? '');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (artifact) {
      setDraftCode(artifact.code);
      setTab(artifact.isPreviewableHtml ? 'preview' : 'editor');
    } else {
      setDraftCode('');
      setTab('editor');
    }
  }, [artifact]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard denied
    }
  };

  const handleDownload = () => {
    const ext = artifact?.language === 'html' ? 'html' : artifact?.language || 'txt';
    const blob = new Blob([draftCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `aetheris-${panelTitle.toLowerCase().replace(/\s+/g, '-')}.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      aria-label={panelTitle}
      className="glass-elevated flex h-full flex-col overflow-hidden rounded-2xl"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-white/10 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: accentHex }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-display truncate text-sm font-bold text-slate-950 dark:text-white">
              {artifact?.title || panelTitle}
            </h2>
            <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {panelTitle} · {artifact?.language || 'texte'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {artifact?.isPreviewableHtml && (
            <div className="glass-subtle flex items-center rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  tab === 'preview'
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Aperçu</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('editor')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  tab === 'editor'
                    ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Code</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copier le contenu du panneau"
            className="glass-subtle inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/70 cursor-pointer"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!draftCode}
            aria-label="Télécharger le fichier"
            className="glass-subtle inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-800/70 cursor-pointer disabled:opacity-40"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={`Fermer ${panelTitle}`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Interactive Canvas / Artifact AI Actions */}
      {draftCode && onRefineCanvas && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200/70 dark:border-white/10 px-3 py-2 bg-slate-50/70 dark:bg-slate-900/50">
          <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: accentHex }} aria-hidden="true" />
          {CANVAS_ACTIONS.map((action) => (
            <button
              key={action.label}
              type="button"
              disabled={isStreaming}
              onClick={() => onRefineCanvas(action.prompt, draftCode)}
              className="rounded-md border border-slate-200/80 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-45"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden bg-white/70 dark:bg-slate-950/60">
        {!draftCode && !artifact ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <Code2 className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
              Panneau {panelTitle} prêt
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Demandez du code, une page HTML ou un document structuré au modèle pour l’inspecter
              et l’éditer ici côte à côte.
            </p>
          </div>
        ) : tab === 'preview' && artifact?.isPreviewableHtml ? (
          <iframe
            sandbox=""
            srcDoc={draftCode}
            title={artifact.title}
            className="h-full w-full border-0 bg-white"
          />
        ) : (
          <textarea
            aria-label={`Éditeur ${panelTitle}`}
            value={draftCode}
            onChange={(e) => setDraftCode(e.target.value)}
            spellCheck={false}
            className="h-full w-full resize-none bg-transparent p-4 font-mono text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none"
          />
        )}
      </div>
    </aside>
  );
}
