import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import {
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  FolderOpen,
  Globe,
  Lightbulb,
  Mic,
  Paperclip,
  PenLine,
  Plug,
  Plus,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import {
  GENERATION_EFFORT_LEVELS,
  type AIModelDescriptor,
  type ConnectorId,
  type CustomConnectorSpec,
  type GenerationEffortId,
} from '../../shared/models';
import { CLAUDE_RESPONSE_STYLES } from '../../shared/claudeData';

interface ClaudeComposerProps {
  claudeModels: AIModelDescriptor[];
  activeModel?: AIModelDescriptor;
  onSelectClaudeModel: (modelId: string) => void;
  draftInput: string;
  onChangeDraft: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  selectedEffortId: GenerationEffortId;
  onSelectEffort: (effortId: GenerationEffortId) => void;
  activeConnectorIds: ConnectorId[];
  onToggleConnector: (connectorId: ConnectorId) => void;
  directoryConnectedCount: number;
  customConnectors: CustomConnectorSpec[];
  onOpenConnectorsModal: () => void;
  selectedStyleId: string;
  onSelectStyle: (styleId: string) => void;
  temperature: number;
  onChangeTemperature: (val: number) => void;
  attachedDocument: string;
  attachedDocName: string;
  onChangeAttachedDocument: (val: string) => void;
  onClearAttachedDocument: () => void;
  fetchedWebTitle: string;
  fetchedWebContext: string;
  onFetchWebUrl: (url: string) => Promise<void>;
  onClearWebContext: () => void;
  isFetchingUrl: boolean;
  urlFetchError: string | null;
  onFileUpload: (e: ChangeEvent<HTMLInputElement>) => void;
  onNotify: (msg: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  isHomeView?: boolean;
}

type SpeechRecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function ClaudeComposer({
  claudeModels,
  activeModel,
  onSelectClaudeModel,
  draftInput,
  onChangeDraft,
  onSend,
  onStop,
  isStreaming,
  selectedEffortId,
  onSelectEffort,
  activeConnectorIds,
  onToggleConnector,
  directoryConnectedCount,
  customConnectors,
  onOpenConnectorsModal,
  selectedStyleId,
  onSelectStyle,
  temperature,
  onChangeTemperature,
  attachedDocument,
  attachedDocName,
  onChangeAttachedDocument,
  onClearAttachedDocument,
  fetchedWebTitle,
  fetchedWebContext,
  onFetchWebUrl,
  onClearWebContext,
  isFetchingUrl,
  urlFetchError,
  onFileUpload,
  onNotify,
  textareaRef,
  fileInputRef,
  isHomeView = true,
}: ClaudeComposerProps) {
  const [openMenu, setOpenMenu] = useState<'plus' | 'tune' | 'model' | null>(null);
  const [showCapturePaste, setShowCapturePaste] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [isRecording, setIsRecording] = useState(false);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const isWebOn = activeConnectorIds.includes('web_search');
  const isWorkspaceOn = activeConnectorIds.includes('workspace_ctx');
  const isThinkOn =
    selectedEffortId === 'eleve' || selectedEffortId === 'extra' || selectedEffortId === 'ultra';

  const activeStyle =
    CLAUDE_RESPONSE_STYLES.find((s) => s.id === selectedStyleId) || CLAUDE_RESPONSE_STYLES[0];
  const activeEffort =
    GENERATION_EFFORT_LEVELS.find((e) => e.id === selectedEffortId) || GENERATION_EFFORT_LEVELS[1];

  const enabledCustomCount = customConnectors.filter((c) => c.enabled).length;
  const totalConnectorsCount =
    directoryConnectedCount + enabledCustomCount + activeConnectorIds.length;

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
      }
    };
    if (openMenu) {
      document.addEventListener('mousedown', onDocClick);
      document.addEventListener('keydown', onKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  useEffect(() => {
    const resizeTextarea = () => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
    };
    resizeTextarea();
    window.addEventListener('resize', resizeTextarea);
    return () => window.removeEventListener('resize', resizeTextarea);
  }, [draftInput, textareaRef]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore cleanup error
      }
    };
  }, []);

  const handleCycleStyle = () => {
    const idx = CLAUDE_RESPONSE_STYLES.findIndex((s) => s.id === selectedStyleId);
    const next = CLAUDE_RESPONSE_STYLES[(idx + 1) % CLAUDE_RESPONSE_STYLES.length];
    onSelectStyle(next.id);
    onNotify(`Style : ${next.label}`);
  };

  const handleToggleThinking = () => {
    if (isThinkOn) {
      onSelectEffort('moyen');
      onNotify('Réflexion étendue désactivée');
    } else {
      onSelectEffort('ultra');
      onNotify('Réflexion étendue activée (Ultra)');
    }
  };

  const handleCaptureAction = async () => {
    setOpenMenu(null);
    setShowCapturePaste(true);
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      try {
        const clip = await navigator.clipboard.readText();
        if (clip.trim() && !attachedDocument.trim()) {
          onChangeAttachedDocument(clip.slice(0, 22000));
          onNotify('Contenu du presse-papiers collé');
          return;
        }
      } catch {
        // Clipboard permission denied — manual paste box opens seamlessly
      }
    }
    onNotify('Zone de capture texte / URL ouverte');
  };

  const handleToggleMic = () => {
    if (isRecording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsRecording(false);
      return;
    }

    const SpeechCtor =
      typeof window !== 'undefined'
        ? ((window as unknown as Record<string, unknown>).SpeechRecognition ||
            (window as unknown as Record<string, unknown>).webkitSpeechRecognition)
        : undefined;

    if (typeof SpeechCtor !== 'function') {
      onNotify('Dictée vocale non supportée sur ce navigateur');
      textareaRef.current?.focus();
      return;
    }

    try {
      const rec = new (SpeechCtor as new () => SpeechRecognitionInstance)();
      rec.lang = 'fr-FR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onChangeDraft(draftInput ? `${draftInput} ${transcript}` : transcript);
          onNotify('Dictée ajoutée');
        }
      };
      rec.onerror = () => {
        setIsRecording(false);
        onNotify('Dictée interrompue');
      };
      rec.onend = () => {
        setIsRecording(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setIsRecording(true);
      onNotify('Écoute vocale active…');
    } catch {
      setIsRecording(false);
      onNotify('Impossible de démarrer le micro');
    }
  };

  const canSend =
    Boolean(draftInput.trim()) || Boolean(attachedDocument.trim()) || Boolean(fetchedWebContext.trim());

  const popoverPlacement = isHomeView ? 'top-full mt-2' : 'bottom-full mb-2';

  return (
    <div ref={wrapRef} className="relative w-full max-w-[700px]">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.sql,.xml,.yaml,.yml,.log"
        onChange={onFileUpload}
        className="hidden"
      />

      {/* Popover "+" (#am) */}
      {openMenu === 'plus' && (
        <div
          role="dialog"
          aria-label="Ajouter des éléments"
          style={{
            backgroundColor: 'var(--cl-card)',
            borderColor: 'var(--cl-line)',
            color: 'var(--cl-text)',
          }}
          className={`absolute left-0 z-30 min-w-[260px] rounded-[14px] border p-1.5 shadow-xl ${popoverPlacement}`}
        >
          <button
            type="button"
            onClick={() => {
              fileInputRef.current?.click();
              setOpenMenu(null);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <Paperclip className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>Ajouter des fichiers</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCaptureAction()}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <Camera className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            <span>Prendre une capture / Coller</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setOpenMenu(null);
              onOpenConnectorsModal();
            }}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Plug className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Ajouter des connecteurs</span>
            </span>
            <span className="text-xs font-medium" style={{ color: 'var(--cl-muted)' }}>
              {totalConnectorsCount}
            </span>
          </button>

          <hr className="my-1 border-0 border-t" style={{ borderColor: 'var(--cl-line)' }} />

          <button
            type="button"
            role="switch"
            aria-checked={isWebOn}
            onClick={() => {
              onToggleConnector('web_search');
              onNotify(isWebOn ? 'Recherche web désactivée' : 'Recherche web activée');
            }}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Globe className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Recherche web</span>
            </span>
            <span
              style={{ backgroundColor: isWebOn ? 'var(--cl-accent)' : 'var(--cl-line)' }}
              className="relative h-[18px] w-8 shrink-0 rounded-full transition-colors"
            >
              <span
                className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-all ${
                  isWebOn ? 'left-4' : 'left-0.5'
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={isWorkspaceOn}
            onClick={() => {
              onToggleConnector('workspace_ctx');
              onNotify(
                isWorkspaceOn
                  ? 'Workspace & Skills désactivés'
                  : 'Workspace & Skills locaux activés',
              );
            }}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <FolderOpen className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Workspace & Skills</span>
            </span>
            <span
              style={{ backgroundColor: isWorkspaceOn ? 'var(--cl-accent)' : 'var(--cl-line)' }}
              className="relative h-[18px] w-8 shrink-0 rounded-full transition-colors"
            >
              <span
                className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-all ${
                  isWorkspaceOn ? 'left-4' : 'left-0.5'
                }`}
              />
            </span>
          </button>
        </div>
      )}

      {/* Popover Options (#tm) */}
      {openMenu === 'tune' && (
        <div
          role="dialog"
          aria-label="Options de génération"
          style={{
            backgroundColor: 'var(--cl-card)',
            borderColor: 'var(--cl-line)',
            color: 'var(--cl-text)',
          }}
          className={`absolute left-0 z-30 min-w-[280px] rounded-[14px] border p-2 shadow-xl ${popoverPlacement}`}
        >
          <button
            type="button"
            role="switch"
            aria-checked={isThinkOn}
            onClick={handleToggleThinking}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <Lightbulb className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Réflexion étendue</span>
            </span>
            <span
              style={{ backgroundColor: isThinkOn ? 'var(--cl-accent)' : 'var(--cl-line)' }}
              className="relative h-[18px] w-8 shrink-0 rounded-full transition-colors"
            >
              <span
                className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-all ${
                  isThinkOn ? 'left-4' : 'left-0.5'
                }`}
              />
            </span>
          </button>

          <div className="px-2.5 py-2">
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span style={{ color: 'var(--cl-muted)' }}>Effort</span>
              <span className="font-semibold" style={{ color: 'var(--cl-accent)' }}>
                {activeEffort.label}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Effort de génération"
              style={{ borderColor: 'var(--cl-line)', backgroundColor: 'var(--cl-bg)' }}
              className="grid grid-cols-5 gap-1 rounded-lg border p-1"
            >
              {GENERATION_EFFORT_LEVELS.map((lvl) => {
                const selected = lvl.id === selectedEffortId;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onSelectEffort(lvl.id)}
                    style={
                      selected
                        ? { backgroundColor: 'var(--cl-accent)', color: '#ffffff' }
                        : { color: 'var(--cl-muted)' }
                    }
                    className="rounded-md px-1 py-1 text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleCycleStyle}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <PenLine className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Style</span>
            </span>
            <small className="text-xs font-medium" style={{ color: 'var(--cl-muted)' }}>
              {activeStyle.label}
            </small>
          </button>

          <div className="px-2.5 py-1.5">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--cl-muted)' }}>Température</span>
              <span className="font-mono tabular-nums">{temperature.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              aria-label="Température"
              onChange={(e) => onChangeTemperature(Number(e.target.value))}
              style={{ accentColor: 'var(--cl-accent)' }}
              className="mt-1 w-full"
            />
          </div>
        </div>
      )}

      {/* Popover Modèles Claude (#mm) */}
      {openMenu === 'model' && (
        <div
          role="listbox"
          aria-label="Modèles Claude"
          style={{
            backgroundColor: 'var(--cl-card)',
            borderColor: 'var(--cl-line)',
            color: 'var(--cl-text)',
          }}
          className={`absolute right-0 z-30 min-w-[250px] rounded-[14px] border p-1.5 shadow-xl ${popoverPlacement}`}
        >
          {claudeModels.map((m) => {
            const selected = m.id === activeModel?.id;
            return (
              <button
                key={m.id}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onSelectClaudeModel(m.id);
                  setOpenMenu(null);
                  onNotify(`Modèle : ${m.name}`);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <span className="font-medium">{m.name}</span>
                  <small className="text-xs" style={{ color: 'var(--cl-muted)' }}>
                    {m.tier.split(' ')[0]}
                  </small>
                </span>
                {selected && (
                  <Check
                    className="h-4 w-4 shrink-0"
                    style={{ color: 'var(--cl-accent)' }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Composer Card (.box) */}
      <div
        style={{
          backgroundColor: 'var(--cl-card)',
          borderColor: 'var(--cl-line)',
        }}
        className="rounded-[22px] border px-3.5 pt-3.5 pb-2.5 shadow-[0_2px_14px_rgba(0,0,0,0.06)] focus-within:shadow-[0_4px_22px_rgba(0,0,0,0.12)] transition-shadow"
      >
        {/* Optional Capture / URL / Paste Panel */}
        {showCapturePaste && (
          <div
            style={{ borderColor: 'var(--cl-line)', backgroundColor: 'var(--cl-bg)' }}
            className="mb-2.5 space-y-2 rounded-xl border p-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Capture / Texte / Lien Web</span>
              <button
                type="button"
                onClick={() => setShowCapturePaste(false)}
                aria-label="Fermer la zone de capture"
                style={{ color: 'var(--cl-muted)' }}
                className="cursor-pointer hover:text-[var(--cl-text)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex gap-1.5">
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && urlDraft.trim()) {
                    e.preventDefault();
                    void onFetchWebUrl(urlDraft.trim());
                  }
                }}
                placeholder="https://exemple.com/page"
                aria-label="Importer une URL publique"
                style={{
                  borderColor: 'var(--cl-line)',
                  backgroundColor: 'var(--cl-card)',
                  color: 'var(--cl-text)',
                }}
                className="h-8 flex-1 rounded-lg border px-2.5 text-xs focus:outline-none"
              />
              <button
                type="button"
                disabled={isFetchingUrl || !urlDraft.trim()}
                onClick={() => void onFetchWebUrl(urlDraft.trim())}
                style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                className="rounded-lg px-3 text-xs font-semibold disabled:opacity-45 cursor-pointer"
              >
                {isFetchingUrl ? 'Lecture…' : 'Lire URL'}
              </button>
            </div>
            {urlFetchError && <p className="text-[11px] text-red-600">{urlFetchError}</p>}
            <textarea
              rows={2}
              value={attachedDocument}
              onChange={(e) => onChangeAttachedDocument(e.target.value)}
              placeholder="Collez ici du texte, du code ou une capture…"
              aria-label="Texte ou capture jointe"
              style={{
                borderColor: 'var(--cl-line)',
                backgroundColor: 'var(--cl-card)',
                color: 'var(--cl-text)',
              }}
              className="w-full resize-y rounded-lg border p-2 font-mono text-xs focus:outline-none"
            />
          </div>
        )}

        {/* Attached Files / URL Chips (.files) */}
        {(attachedDocument.trim() || fetchedWebContext.trim()) && (
          <div className="flex flex-wrap gap-1.5 px-1 pb-2">
            {attachedDocument.trim() && (
              <span
                style={{ borderColor: 'var(--cl-line)', color: 'var(--cl-text)' }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[13px]"
              >
                <span>📎 {attachedDocName || `Texte (${attachedDocument.length} car.)`}</span>
                <button
                  type="button"
                  onClick={onClearAttachedDocument}
                  aria-label="Retirer"
                  style={{ color: 'var(--cl-muted)' }}
                  className="hover:text-red-600 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}
            {fetchedWebContext.trim() && (
              <span
                style={{ borderColor: 'var(--cl-line)', color: 'var(--cl-text)' }}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[13px]"
              >
                <span>🌐 {fetchedWebTitle}</span>
                <button
                  type="button"
                  onClick={onClearWebContext}
                  aria-label="Retirer la page web"
                  style={{ color: 'var(--cl-muted)' }}
                  className="hover:text-red-600 cursor-pointer"
                >
                  ✕
                </button>
              </span>
            )}
          </div>
        )}

        {/* Input Textarea (#in) */}
        <label htmlFor="claude-prompt-input" className="sr-only">
          Votre message
        </label>
        <textarea
          ref={textareaRef}
          id="claude-prompt-input"
          rows={1}
          value={draftInput}
          onChange={(e) => onChangeDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder="Comment puis-je vous aider aujourd’hui ?"
          aria-label="Votre message"
          className="max-h-[180px] min-h-[44px] w-full resize-none overflow-y-auto border-0 bg-transparent px-1.5 py-1.5 text-base leading-normal focus:outline-none placeholder:text-[var(--cl-muted)]"
        />

        {/* Bottom Action Bar (.bar) */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <button
              type="button"
              id="claude-plus-btn"
              onClick={() => setOpenMenu((prev) => (prev === 'plus' ? null : 'plus'))}
              aria-expanded={openMenu === 'plus'}
              aria-label="Ajouter"
              style={{ color: 'var(--cl-muted)' }}
              className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg transition-colors hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
            >
              <Plus className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              id="claude-tune-btn"
              onClick={() => setOpenMenu((prev) => (prev === 'tune' ? null : 'tune'))}
              aria-expanded={openMenu === 'tune'}
              aria-label="Options"
              style={{ color: 'var(--cl-muted)' }}
              className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg transition-colors hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
            >
              <SlidersHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {isWebOn && (
              <button
                type="button"
                onClick={() => onToggleConnector('web_search')}
                style={{ borderColor: 'var(--cl-accent)', color: 'var(--cl-accent)' }}
                className="rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-pointer"
              >
                Web
              </button>
            )}
            {isThinkOn && (
              <button
                type="button"
                onClick={handleToggleThinking}
                style={{ borderColor: 'var(--cl-accent)', color: 'var(--cl-accent)' }}
                className="rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-pointer"
              >
                Réflexion
              </button>
            )}
            {isWorkspaceOn && (
              <button
                type="button"
                onClick={() => onToggleConnector('workspace_ctx')}
                style={{ borderColor: 'var(--cl-accent)', color: 'var(--cl-accent)' }}
                className="hidden sm:inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium cursor-pointer"
              >
                Workspace
              </button>
            )}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              id="claude-model-btn"
              onClick={() => setOpenMenu((prev) => (prev === 'model' ? null : 'model'))}
              aria-expanded={openMenu === 'model'}
              style={{ color: 'var(--cl-muted)' }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer whitespace-nowrap"
            >
              <span>{activeModel?.name || 'Claude Sonnet 5.5'}</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              id="claude-mic-btn"
              onClick={handleToggleMic}
              aria-label="Dictée vocale"
              aria-pressed={isRecording}
              style={
                isRecording
                  ? { backgroundColor: '#d33', color: '#ffffff' }
                  : { color: 'var(--cl-muted)' }
              }
              className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg transition-colors cursor-pointer ${
                isRecording ? 'claude-mic-rec' : 'hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)]'
              }`}
            >
              <Mic className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Arrêter"
                style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] transition-opacity hover:opacity-90 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                id="claude-send-btn"
                onClick={onSend}
                disabled={!canSend}
                aria-label="Envoyer"
                style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] transition-all cursor-pointer ${
                  canSend
                    ? 'opacity-100 hover:bg-[var(--cl-accent-h)]'
                    : 'opacity-40 cursor-not-allowed'
                }`}
              >
                <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.4} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
