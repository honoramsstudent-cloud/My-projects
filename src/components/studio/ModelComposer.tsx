import { useEffect, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import {
  ArrowUp,
  Check,
  Code2,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  Link2,
  Paperclip,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  GENERATION_EFFORT_LEVELS,
  STUDIO_CONNECTORS,
  type AIModelDescriptor,
  type ConnectorId,
  type CustomConnectorSpec,
  type GenerationEffortId,
} from '../../shared/models';
import {
  STUDIO_RESPONSE_STYLES,
  type ModelWorkspaceTheme,
} from '../../shared/modelThemes';

interface ModelComposerProps {
  modelTheme: ModelWorkspaceTheme;
  activeModel?: AIModelDescriptor;
  isDark: boolean;
  draftInput: string;
  onChangeDraft: (val: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  selectedEffortId: GenerationEffortId;
  onSelectEffort: (effortId: GenerationEffortId) => void;
  activeConnectorIds: ConnectorId[];
  onToggleConnector: (connectorId: ConnectorId) => void;
  customConnectors: CustomConnectorSpec[];
  onToggleCustomConnector: (id: string) => void;
  onAddCustomConnector: (item: Omit<CustomConnectorSpec, 'id' | 'enabled'>) => void;
  onDeleteCustomConnector: (id: string) => void;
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
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  fileInputRef: RefObject<HTMLInputElement | null>;
  centeredHeroMode?: boolean;
}

const CONNECTOR_ICONS: Record<ConnectorId, typeof Sparkles> = {
  web_search: Globe,
  workspace_ctx: FolderOpen,
  artifacts: Layers,
  code_audit: Code2,
  tables: Table2,
  research: Search,
  json_strict: SlidersHorizontal,
};

export function ModelComposer({
  modelTheme,
  activeModel,
  isDark,
  draftInput,
  onChangeDraft,
  onSend,
  onStop,
  isStreaming,
  selectedEffortId,
  onSelectEffort,
  activeConnectorIds,
  onToggleConnector,
  customConnectors,
  onToggleCustomConnector,
  onAddCustomConnector,
  onDeleteCustomConnector,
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
  textareaRef,
  fileInputRef,
  centeredHeroMode = false,
}: ModelComposerProps) {
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [showDocPaste, setShowDocPaste] = useState(false);
  const [showWebInput, setShowWebInput] = useState(false);
  const [webUrlDraft, setWebUrlDraft] = useState('');
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customKind, setCustomKind] = useState<'url' | 'context'>('url');
  const [customValue, setCustomValue] = useState('');

  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlusMenuOpen(false);
      }
    };
    if (plusMenuOpen) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [plusMenuOpen]);

  const variant = modelTheme.layoutVariant;
  const surfaceBg = isDark ? modelTheme.darkSurface : modelTheme.lightSurface;
  const activeEffort =
    GENERATION_EFFORT_LEVELS.find((e) => e.id === selectedEffortId) || GENERATION_EFFORT_LEVELS[4];

  const enabledCustomCount = customConnectors.filter((c) => c.enabled).length;
  const hasAttachments = Boolean(attachedDocument.trim() || fetchedWebContext.trim());
  const connectorActiveCount =
    activeConnectorIds.length +
    enabledCustomCount +
    (fetchedWebContext.trim() ? 1 : 0) +
    (attachedDocument.trim() ? 1 : 0);

  const handleSaveCustomConnector = () => {
    const name = customName.trim();
    const val = customValue.trim();
    if (!name || !val) return;
    onAddCustomConnector({
      name,
      kind: customKind,
      targetUrl: customKind === 'url' ? val : undefined,
      instructions: customKind === 'context' ? val : undefined,
    });
    setCustomName('');
    setCustomValue('');
    setShowAddCustom(false);
  };

  const handleTriggerWebFetch = async () => {
    const clean = webUrlDraft.trim();
    if (!clean || isFetchingUrl) return;
    await onFetchWebUrl(clean);
  };

  const containerBorderClass =
    variant === 'claude'
      ? 'rounded-2xl border border-slate-300/80 dark:border-white/12 p-3.5 shadow-sm'
      : variant === 'deepseek'
        ? 'rounded-3xl border border-slate-300/80 dark:border-white/10 p-4 shadow-sm'
        : variant === 'gemini'
          ? 'rounded-3xl border border-slate-300/75 dark:border-white/10 p-3.5 shadow-sm'
          : 'rounded-2xl border border-slate-300/80 dark:border-white/12 p-3.5 shadow-sm';

  return (
    <div className="relative w-full" ref={menuContainerRef}>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.sql,.xml,.yaml,.yml,.log"
        onChange={onFileUpload}
        className="hidden"
      />

      {/* Popover "+" Menu (Efforts, Connecteurs, Fichiers, Web URL, Style) */}
      {plusMenuOpen && (
        <div
          role="dialog"
          aria-label="Efforts, connecteurs et fichiers"
          className={`glass-elevated z-50 overflow-y-auto rounded-2xl p-3.5 shadow-2xl max-sm:fixed max-sm:inset-x-3 max-sm:bottom-36 max-sm:max-h-[56vh] sm:absolute sm:left-0 sm:w-[410px] ${
            centeredHeroMode
              ? 'sm:top-full sm:mt-2 sm:max-h-[min(305px,34vh)]'
              : 'sm:bottom-full sm:mb-2.5 sm:max-h-[min(460px,56vh)]'
          }`}
        >
          {/* 1. Lignée d'efforts (Faible -> Ultra) */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Effort de raisonnement
              </span>
              <span
                style={{ color: modelTheme.accentHex }}
                className="font-mono text-[11px] font-semibold"
              >
                {activeEffort.label}
              </span>
            </div>
            <div
              role="radiogroup"
              aria-label="Effort de génération"
              className="mt-2 grid grid-cols-5 gap-1 rounded-xl border border-slate-200/80 bg-black/[0.03] p-1 dark:border-white/10 dark:bg-white/[0.04]"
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
                        ? { backgroundColor: modelTheme.accentHex, color: '#ffffff' }
                        : undefined
                    }
                    className={`rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                      selected
                        ? 'shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/8'
                    }`}
                  >
                    {lvl.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {activeEffort.shortDesc} · {activeEffort.recommendedMaxTokens} tokens max
            </p>
          </div>

          {/* 2. Téléversement & Contexte */}
          <div className="mt-3.5 border-t border-slate-200/70 dark:border-white/10 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Fichiers & Contexte ({modelTheme.contextLimitLabel})
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                  setPlusMenuOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/5 px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Téléverser un fichier</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowDocPaste((prev) => !prev);
                  setPlusMenuOpen(false);
                }}
                className="flex items-center gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/5 px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Coller texte / code</span>
              </button>
            </div>
          </div>

          {/* 3. Connecteurs façon Claude */}
          <div className="mt-3.5 border-t border-slate-200/70 dark:border-white/10 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Connecteurs
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {connectorActiveCount} actif{connectorActiveCount > 1 ? 's' : ''}
              </span>
            </div>

            <div className="mt-2 space-y-1.5">
              {/* Web / URL Connector */}
              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] p-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Globe className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        Connecteur Web / URL
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {fetchedWebContext ? fetchedWebTitle : 'Importer le contenu d’une page publique'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showWebInput || Boolean(fetchedWebContext)}
                    aria-label="Connecteur Web / URL"
                    onClick={() => {
                      if (fetchedWebContext && !showWebInput) {
                        onClearWebContext();
                      } else {
                        setShowWebInput((prev) => !prev);
                      }
                    }}
                    style={
                      showWebInput || fetchedWebContext
                        ? { backgroundColor: modelTheme.accentHex }
                        : undefined
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      showWebInput || fetchedWebContext
                        ? ''
                        : 'bg-slate-300 dark:bg-white/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        showWebInput || fetchedWebContext ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {showWebInput && (
                  <div className="mt-2 space-y-1.5 border-t border-slate-200/70 dark:border-white/10 pt-2">
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={webUrlDraft}
                        onChange={(e) => setWebUrlDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleTriggerWebFetch();
                          }
                        }}
                        placeholder="https://exemple.com/article"
                        aria-label="Adresse URL à importer"
                        className="h-8 flex-1 rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      />
                      <button
                        type="button"
                        onClick={() => void handleTriggerWebFetch()}
                        disabled={isFetchingUrl || !webUrlDraft.trim()}
                        className="rounded-lg bg-slate-950 px-2.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        {isFetchingUrl ? 'Lecture…' : 'Lire'}
                      </button>
                    </div>
                    {urlFetchError && (
                      <p className="text-[11px] text-red-600 dark:text-red-400">{urlFetchError}</p>
                    )}
                  </div>
                )}
              </div>

              {STUDIO_CONNECTORS.map((connector) => {
                const enabled = activeConnectorIds.includes(connector.id);
                const Icon = CONNECTOR_ICONS[connector.id];
                return (
                  <button
                    key={connector.id}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => onToggleConnector(connector.id)}
                    className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2.5 py-2 text-left hover:bg-slate-100/80 dark:hover:bg-white/8 transition-colors cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                          {connector.label}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {connector.description}
                        </p>
                      </div>
                    </div>
                    <span
                      style={enabled ? { backgroundColor: modelTheme.accentHex } : undefined}
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        enabled ? '' : 'bg-slate-300 dark:bg-white/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          enabled ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}

              {customConnectors.map((conn) => (
                <div
                  key={conn.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2.5 py-2"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Link2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {conn.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {conn.kind === 'url' ? conn.targetUrl : conn.instructions}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={conn.enabled}
                      aria-label={`Activer le connecteur ${conn.name}`}
                      onClick={() => onToggleCustomConnector(conn.id)}
                      style={conn.enabled ? { backgroundColor: modelTheme.accentHex } : undefined}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                        conn.enabled ? '' : 'bg-slate-300 dark:bg-white/20'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          conn.enabled ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomConnector(conn.id)}
                      aria-label={`Supprimer le connecteur ${conn.name}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/12 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}

              {!showAddCustom ? (
                <button
                  type="button"
                  onClick={() => setShowAddCustom(true)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ajouter un connecteur</span>
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-blue-500/30 bg-white/90 dark:bg-slate-950/90 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">
                      Nouveau connecteur personnalisé
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowAddCustom(false)}
                      className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      placeholder="Nom (ex: Mon GitHub)"
                      aria-label="Nom du connecteur"
                      className="h-8 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                    <select
                      value={customKind}
                      onChange={(e) => setCustomKind(e.target.value as 'url' | 'context')}
                      aria-label="Type de connecteur"
                      className="h-8 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                    >
                      <option value="url">URL / GitHub / API</option>
                      <option value="context">Contexte / Règles</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={customValue}
                    onChange={(e) => setCustomValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveCustomConnector();
                      }
                    }}
                    placeholder={
                      customKind === 'url'
                        ? 'https://github.com/... ou https://api...'
                        : 'Ex: Utilise notre architecture Next.js + Prisma...'
                    }
                    aria-label={customKind === 'url' ? 'URL du connecteur' : 'Instructions du connecteur'}
                    className="h-8 w-full rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-slate-900 px-2 text-xs text-slate-900 dark:text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!customName.trim() || !customValue.trim()}
                    onClick={handleSaveCustomConnector}
                    className="w-full rounded-lg bg-slate-950 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-slate-950 disabled:opacity-45 cursor-pointer"
                  >
                    Enregistrer le connecteur
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* 4. Style de réponse & Température (sans instruction système) */}
          <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-slate-200/70 dark:border-white/10 pt-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="studio-style-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Style de réponse
              </label>
              <select
                id="studio-style-select"
                value={selectedStyleId}
                onChange={(e) => onSelectStyle(e.target.value)}
                className="mt-1.5 h-8 w-full rounded-lg border border-slate-200/80 dark:border-white/12 bg-white dark:bg-slate-900 px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none"
              >
                {STUDIO_RESPONSE_STYLES.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="param-temperature"
                className="flex justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 tabular-nums"
              >
                <span>Température</span>
                <span className="font-mono text-slate-700 dark:text-slate-200">
                  {temperature.toFixed(1)}
                </span>
              </label>
              <input
                id="param-temperature"
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={temperature}
                onChange={(e) => onChangeTemperature(Number(e.target.value))}
                className="mt-2.5 w-full accent-blue-600"
              />
            </div>
          </div>
        </div>
      )}

      {/* Main Clean Writing Card */}
      <div
        style={{ backgroundColor: surfaceBg }}
        className={`${containerBorderClass} transition-colors`}
      >
        {/* Optional Paste / Attached Document Area */}
        {showDocPaste && (
          <div className="mb-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/60 p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                {attachedDocName || 'Texte, document ou extrait de code joint'}
              </span>
              <div className="flex items-center gap-2">
                {attachedDocument && (
                  <button
                    type="button"
                    onClick={onClearAttachedDocument}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                  >
                    Effacer
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowDocPaste(false)}
                  aria-label="Fermer la zone de texte joint"
                  className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={attachedDocument}
              onChange={(e) => onChangeAttachedDocument(e.target.value)}
              placeholder="Collez ici un fichier, des logs ou du code à analyser…"
              aria-label="Contenu du fichier ou document joint"
              className="w-full resize-y rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-950 p-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          </div>
        )}

        {/* Active Context Badges (only visible when file or URL is attached) */}
        {hasAttachments && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            {attachedDocument.trim() && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/8 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                <FileText className="h-3 w-3" aria-hidden="true" />
                <span className="max-w-[180px] truncate">
                  {attachedDocName || `Document (${attachedDocument.length} car.)`}
                </span>
                <button
                  type="button"
                  onClick={onClearAttachedDocument}
                  aria-label="Retirer le document joint"
                  className="hover:text-red-600 cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            )}
            {fetchedWebContext.trim() && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/8 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                <Globe className="h-3 w-3" aria-hidden="true" />
                <span className="max-w-[180px] truncate">{fetchedWebTitle}</span>
                <button
                  type="button"
                  onClick={onClearWebContext}
                  aria-label="Retirer la page Web jointe"
                  className="hover:text-red-600 cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            )}
          </div>
        )}

        {/* Pure Writing Area */}
        <label htmlFor="studio-prompt-textarea" className="sr-only">
          Message à envoyer à {modelTheme.interfaceName}
        </label>
        <textarea
          ref={textareaRef}
          id="studio-prompt-textarea"
          rows={centeredHeroMode ? 2 : 1}
          value={draftInput}
          onChange={(e) => onChangeDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={modelTheme.composerPlaceholder}
          className="max-h-44 min-h-[42px] w-full resize-none bg-transparent px-1 py-1 text-sm text-slate-950 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none"
        />

        {/* Minimal Footer Row: ONLY "+" button on left, Model/Effort status text + Send on right */}
        <div className="mt-2 flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              id="composer-plus-btn"
              onClick={() => setPlusMenuOpen((prev) => !prev)}
              aria-expanded={plusMenuOpen}
              aria-label="Ouvrir le menu Efforts, Connecteurs et Fichiers"
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                plusMenuOpen || connectorActiveCount > 0
                  ? 'border-slate-300 bg-slate-900/6 text-slate-900 dark:border-white/20 dark:bg-white/12 dark:text-white'
                  : 'border-slate-300/70 dark:border-white/12 text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/8'
              }`}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Effort {activeEffort.label}
              {connectorActiveCount > 0 && (
                <> · {connectorActiveCount} connecteur{connectorActiveCount > 1 ? 's' : ''}</>
              )}
              {selectedStyleId !== 'normal' && (
                <> · <Check className="inline h-3 w-3" aria-hidden="true" /> {STUDIO_RESPONSE_STYLES.find((s) => s.id === selectedStyleId)?.label}</>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-slate-400">
              {activeModel?.name || modelTheme.interfaceName}
            </span>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Interrompre la génération"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-950 text-white dark:bg-white dark:text-slate-950 cursor-pointer"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSend}
                disabled={!draftInput.trim()}
                aria-label="Envoyer le message"
                style={{ backgroundColor: modelTheme.accentHex }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white transition-opacity cursor-pointer disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
