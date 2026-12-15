import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  FileCode2,
  FolderOpen,
  Globe,
  Link2,
  PackagePlus,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type { AIModelDescriptor, CustomConnectorSpec } from '../../shared/models';
import {
  fetchAgentWorkspaceFiles,
  proposeSkillInstallTurn,
  readAgentWorkspaceFile,
  startAgentTerminalTurn,
  submitAgentToolDecisions,
  type AgentExecutedToolLog,
  type InstalledSkillInfo,
  type PendingAgentTool,
  type WebSearchCitation,
  type WorkspaceFileEntry,
} from '../../lib/workspaceService';
import { MarkdownContent } from '../MarkdownContent';

interface TerminalAgentViewProps {
  models: AIModelDescriptor[];
  activeModelId: string;
  user: User | null;
  onRequireAuth: () => void;
  customConnectors?: CustomConnectorSpec[];
  onToggleCustomConnector?: (id: string) => void;
  onAddCustomConnector?: (item: Omit<CustomConnectorSpec, 'id' | 'enabled'>) => void;
  onDeleteCustomConnector?: (id: string) => void;
}

type TimelineItem =
  | { id: string; kind: 'user'; text: string }
  | {
      id: string;
      kind: 'assistant';
      text: string;
      modelId: string;
      citations: WebSearchCitation[];
      turnCount: number;
    }
  | { id: string; kind: 'tool_log'; log: AgentExecutedToolLog };

const TERMINAL_STARTERS = [
  {
    label: 'Créer et tester un script Node.js',
    prompt:
      'Crée un petit module calc.mjs dans workspace/ avec des fonctions d’addition/division sécurisées, écris un test node:test et exécute-le.',
  },
  {
    label: 'Installer un skill GitHub dans workspace/',
    prompt:
      'Installe le skill https://github.com/nextlevelbuilder/ui-ux-pro-max-skill dans workspace/.claude/skills/ et résume son contenu.',
  },
  {
    label: 'Installer un package npm et l’utiliser',
    prompt:
      'Initialise un package.json dans workspace/, installe nanoid et écris un script index.mjs qui génère 3 identifiants.',
  },
  {
    label: 'Déboguer et corriger un fichier',
    prompt:
      'Crée un fichier buggy.js dans workspace/ contenant une erreur asynchrone, exécute-le pour observer l’échec, puis corrige-le avec str_replace_based_edit_tool.',
  },
];

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function TerminalAgentView({
  models,
  activeModelId,
  user,
  onRequireAuth,
  customConnectors = [],
  onToggleCustomConnector,
  onAddCustomConnector,
  onDeleteCustomConnector,
}: TerminalAgentViewProps) {
  const [selectedAgentModel, setSelectedAgentModel] = useState<string>(
    activeModelId || models[0]?.id || 'claude-opus-5.5',
  );
  const [effort, setEffort] = useState<'low' | 'medium' | 'high'>('low');
  const [anthropicConfigured, setAnthropicConfigured] = useState(false);
  const [sessionId, setSessionId] = useState<string | undefined>(undefined);
  const [turnCount, setTurnCount] = useState(0);
  const [maxTurns, setMaxTurns] = useState(15);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [pendingTools, setPendingTools] = useState<PendingAgentTool[]>([]);
  const [stagedDecisions, setStagedDecisions] = useState<Record<string, 'approve' | 'deny'>>({});
  const [files, setFiles] = useState<WorkspaceFileEntry[]>([]);
  const [installedSkills, setInstalledSkills] = useState<InstalledSkillInfo[]>([]);
  const [selectedFilePreview, setSelectedFilePreview] = useState<{
    path: string;
    content: string;
  } | null>(null);

  const [skillDrawerOpen, setSkillDrawerOpen] = useState(false);
  const [connectorsDrawerOpen, setConnectorsDrawerOpen] = useState(false);
  const [newConnName, setNewConnName] = useState('');
  const [newConnKind, setNewConnKind] = useState<'url' | 'context'>('url');
  const [newConnValue, setNewConnValue] = useState('');
  const [skillUrlInput, setSkillUrlInput] = useState('');
  const [promptDraft, setPromptDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeCustomCount = customConnectors.filter((c) => c.enabled).length;

  useEffect(() => {
    if (!sessionId && activeModelId) {
      setSelectedAgentModel(activeModelId);
    }
  }, [activeModelId, sessionId]);

  const availableAgentModels = useMemo(() => {
    const list = models.map((m) => ({
      id: m.id,
      label: `${m.name} (${m.provider})`,
    }));
    if (anthropicConfigured && !list.some((m) => m.id === 'claude-fable-5-2')) {
      list.unshift({
        id: 'claude-fable-5-2',
        label: 'Claude Fable 5.2 (Anthropic Direct)',
      });
    }
    return list;
  }, [models, anthropicConfigured]);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    try {
      const idToken = await user.getIdToken();
      const res = await fetchAgentWorkspaceFiles(idToken);
      setFiles(res.files);
      setInstalledSkills(res.installedSkills || []);
      setAnthropicConfigured(res.anthropicConfigured);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur d’accès au workspace.');
    }
  }, [user]);

  useEffect(() => {
    void refreshWorkspace();
  }, [refreshWorkspace]);

  const appendTurnResponse = (res: {
    sessionId: string;
    model: string;
    turnCount: number;
    maxTurns: number;
    assistantText: string;
    webCitations: WebSearchCitation[];
    pendingTools: PendingAgentTool[];
    executedTools: AgentExecutedToolLog[];
    files: WorkspaceFileEntry[];
    installedSkills: InstalledSkillInfo[];
  }) => {
    setSessionId(res.sessionId);
    setTurnCount(res.turnCount);
    setMaxTurns(res.maxTurns);
    setFiles(res.files);
    setInstalledSkills(res.installedSkills || []);
    setPendingTools(res.pendingTools);
    setStagedDecisions({});

    const nextItems: TimelineItem[] = [];
    for (const log of res.executedTools) {
      nextItems.push({
        id: `log_${log.id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'tool_log',
        log,
      });
    }
    if (res.assistantText.trim() || res.webCitations.length > 0) {
      nextItems.push({
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'assistant',
        text: res.assistantText,
        modelId: res.model,
        citations: res.webCitations,
        turnCount: res.turnCount,
      });
    }
    if (nextItems.length > 0) {
      setTimeline((prev) => [...prev, ...nextItems]);
    }
  };

  const handleSendTask = async (overridePrompt?: string) => {
    const clean = (overridePrompt ?? promptDraft).trim();
    if (!clean || loading || pendingTools.length > 0) return;

    if (!user) {
      if (overridePrompt) setPromptDraft(overridePrompt);
      onRequireAuth();
      return;
    }

    setErrorMsg(null);
    if (!overridePrompt) setPromptDraft('');
    setTimeline((prev) => [
      ...prev,
      { id: `usr_${Date.now()}`, kind: 'user', text: clean },
    ]);
    setLoading(true);

    try {
      const idToken = await user.getIdToken();
      const res = await startAgentTerminalTurn({
        idToken,
        prompt: clean,
        model: selectedAgentModel,
        sessionId,
        effort,
        customConnectors,
      });
      appendTurnResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur du Terminal Agent.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveTerminalConnector = () => {
    if (!onAddCustomConnector) return;
    const name = newConnName.trim();
    const val = newConnValue.trim();
    if (!name || !val) return;
    onAddCustomConnector({
      name,
      kind: newConnKind,
      targetUrl: newConnKind === 'url' ? val : undefined,
      instructions: newConnKind === 'context' ? val : undefined,
    });
    setNewConnName('');
    setNewConnValue('');
  };

  const handleProposeSkillInstall = async () => {
    const clean = skillUrlInput.trim();
    if (!clean || loading || pendingTools.length > 0) return;

    if (!user) {
      onRequireAuth();
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const isGithubUrl = /^https:\/\/github\.com\//i.test(clean);
      setTimeline((prev) => [
        ...prev,
        {
          id: `usr_${Date.now()}`,
          kind: 'user',
          text: isGithubUrl
            ? `Installer ce skill dans le terminal : ${clean}`
            : 'Installer le skill fourni dans workspace/.claude/skills/',
        },
      ]);
      const res = await proposeSkillInstallTurn({
        idToken,
        model: selectedAgentModel,
        sourceUrl: isGithubUrl ? clean : undefined,
        skillMarkdown: isGithubUrl ? undefined : clean,
      });
      setSkillUrlInput('');
      setSkillDrawerOpen(false);
      appendTurnResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la préparation du skill.');
    } finally {
      setLoading(false);
    }
  };

  const dispatchDecisions = async (finalDecisions: Record<string, 'approve' | 'deny'>) => {
    if (!user || !sessionId || loading) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const idToken = await user.getIdToken();
      const res = await submitAgentToolDecisions({
        idToken,
        sessionId,
        model: selectedAgentModel,
        decisions: finalDecisions,
      });
      appendTurnResponse(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la validation.');
    } finally {
      setLoading(false);
    }
  };

  const handleToolDecisionClick = (toolId: string, decision: 'approve' | 'deny') => {
    if (loading) return;
    const updated = { ...stagedDecisions, [toolId]: decision };
    setStagedDecisions(updated);

    const allDecided = pendingTools.every(
      (t) => updated[t.id] === 'approve' || updated[t.id] === 'deny',
    );
    if (allDecided) {
      void dispatchDecisions(updated);
    }
  };

  const handleOpenFilePreview = async (relPath: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      const idToken = await user.getIdToken();
      const file = await readAgentWorkspaceFile(idToken, relPath);
      setSelectedFilePreview(file);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Impossible de lire le fichier.');
    }
  };

  const handleResetSession = () => {
    setSessionId(undefined);
    setTurnCount(0);
    setTimeline([]);
    setPendingTools([]);
    setStagedDecisions({});
    setErrorMsg(null);
  };

  return (
    <div className="mx-auto flex min-h-full lg:h-full w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      {/* Header */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white dark:bg-white dark:text-slate-950">
            <Terminal className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Terminal Agent Multi-Modèles
              </h2>
              <label htmlFor="terminal-model-select" className="sr-only">
                Modèle IA du Terminal
              </label>
              <select
                id="terminal-model-select"
                value={selectedAgentModel}
                disabled={Boolean(sessionId)}
                onChange={(e) => setSelectedAgentModel(e.target.value)}
                className="h-7 max-w-[210px] rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-2 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer disabled:opacity-65 focus:outline-none"
              >
                {availableAgentModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <label htmlFor="terminal-effort-select" className="sr-only">
                Vitesse et effort du Terminal
              </label>
              <select
                id="terminal-effort-select"
                value={effort}
                onChange={(e) => setEffort(e.target.value as 'low' | 'medium' | 'high')}
                className="h-7 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-2 text-[11px] font-semibold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none"
              >
                <option value="low">Rapide</option>
                <option value="medium">Équilibré</option>
                <option value="high">Approfondi</option>
              </select>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
              Lire, exécuter, installer packages & skills, connecteurs GitHub/API/Web dans{' '}
              <span className="font-mono">workspace/</span> (timeout 30 s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/25 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tour {turnCount}/{maxTurns}</span>
          </span>

          <button
            type="button"
            onClick={() => setConnectorsDrawerOpen((prev) => !prev)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold cursor-pointer transition-colors ${
              connectorsDrawerOpen || activeCustomCount > 0
                ? 'border-blue-600/40 bg-blue-600/12 text-blue-700 dark:text-blue-300'
                : 'border-slate-200/80 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/8'
            }`}
          >
            <Plug className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Connecteurs{activeCustomCount > 0 ? ` (${activeCustomCount})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setSkillDrawerOpen((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-600/30 bg-blue-600/10 px-3 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-600/15 cursor-pointer"
          >
            <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Installer un skill</span>
          </button>

          <button
            type="button"
            onClick={handleResetSession}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200/80 dark:border-white/12 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nouvelle session</span>
          </button>
        </div>
      </div>

      {/* Built-in & Custom Connectors Drawer */}
      {connectorsDrawerOpen && (
        <div className="glass-panel rounded-2xl border border-blue-500/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-950 dark:text-white">
                Connecteurs actifs pour tous les modèles du Terminal
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Outils intégrés (Internet, GitHub API, API REST, Workspace) + vos connecteurs
                personnalisés.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConnectorsDrawerOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Fermer
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            {[
              { title: 'Internet & Web', desc: 'web_search + fetch_url temps réel' },
              { title: 'GitHub API', desc: 'Lecture dépôts, fichiers et README' },
              { title: 'API REST JSON', desc: 'Appels GET publics sécurisés' },
              { title: 'Workspace local', desc: 'Lecture directe fichiers & skills' },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2"
              >
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                  {item.title} · Actif
                </p>
                <p className="text-[10px] text-slate-600 dark:text-slate-400">{item.desc}</p>
              </div>
            ))}
          </div>

          {customConnectors.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {customConnectors.map((conn) => (
                <div
                  key={conn.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {conn.name}
                      </p>
                      <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {conn.kind === 'url' ? conn.targetUrl : conn.instructions}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onToggleCustomConnector && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={conn.enabled}
                        aria-label={`Activer ${conn.name}`}
                        onClick={() => onToggleCustomConnector(conn.id)}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer ${
                          conn.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-white/20'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            conn.enabled ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    )}
                    {onDeleteCustomConnector && (
                      <button
                        type="button"
                        onClick={() => onDeleteCustomConnector(conn.id)}
                        aria-label={`Supprimer ${conn.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/12 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {onAddCustomConnector && (
            <div className="flex flex-col gap-2 border-t border-slate-200/70 dark:border-white/10 pt-3 sm:flex-row">
              <input
                type="text"
                value={newConnName}
                onChange={(e) => setNewConnName(e.target.value)}
                placeholder="Nom du connecteur"
                aria-label="Nom du connecteur Terminal"
                className="h-9 rounded-xl border border-slate-300/80 dark:border-white/12 bg-white dark:bg-slate-950 px-3 text-xs text-slate-950 dark:text-white sm:w-44 focus:outline-none"
              />
              <select
                value={newConnKind}
                onChange={(e) => setNewConnKind(e.target.value as 'url' | 'context')}
                aria-label="Type du connecteur Terminal"
                className="h-9 rounded-xl border border-slate-300/80 dark:border-white/12 bg-white dark:bg-slate-950 px-2.5 text-xs text-slate-950 dark:text-white focus:outline-none"
              >
                <option value="url">URL / GitHub / API</option>
                <option value="context">Contexte / Règles</option>
              </select>
              <input
                type="text"
                value={newConnValue}
                onChange={(e) => setNewConnValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveTerminalConnector();
                  }
                }}
                placeholder={
                  newConnKind === 'url'
                    ? 'https://github.com/... ou https://api...'
                    : 'Contexte ou règles métier à injecter…'
                }
                aria-label="Cible ou instructions du connecteur Terminal"
                className="h-9 flex-1 rounded-xl border border-slate-300/80 dark:border-white/12 bg-white dark:bg-slate-950 px-3 text-xs text-slate-950 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                disabled={!newConnName.trim() || !newConnValue.trim()}
                onClick={handleSaveTerminalConnector}
                className="btn-primary-accent inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ajouter</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Quick Skill Installer Bar */}
      {skillDrawerOpen && (
        <div className="glass-panel rounded-2xl border border-blue-500/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-950 dark:text-white">
                Installer un skill dans le terminal (workspace/.claude/skills/)
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                Collez une URL GitHub de skill ou le contenu SKILL.md — une confirmation Autoriser /
                Refuser sera demandée avant l’installation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSkillDrawerOpen(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Fermer
            </button>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={skillUrlInput}
              onChange={(e) => setSkillUrlInput(e.target.value)}
              placeholder="https://github.com/nextlevelbuilder/ui-ux-pro-max-skill"
              aria-label="URL GitHub ou contenu du skill"
              className="h-10 flex-1 rounded-xl border border-slate-300/80 dark:border-white/12 bg-white dark:bg-slate-950 px-3 text-xs text-slate-950 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            />
            <button
              type="button"
              disabled={!skillUrlInput.trim() || loading || pendingTools.length > 0}
              onClick={() => void handleProposeSkillInstall()}
              className="btn-primary-accent inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Préparer l’installation</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Split Area */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Agent Terminal Stream & Approval Queue */}
        <section className="glass-panel flex min-h-[420px] lg:min-h-0 flex-col rounded-2xl p-4 sm:p-5 lg:col-span-8">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {timeline.length === 0 && pendingTools.length === 0 ? (
              <div className="flex min-h-full flex-col justify-start sm:justify-center py-2 sm:py-6">
                <p className="text-center text-sm font-semibold text-slate-900 dark:text-white">
                  Tous les modèles peuvent lire, exécuter, installer packages/skills, chercher sur
                  Internet et déboguer
                </p>
                <p className="mt-1 text-center text-xs text-slate-500 dark:text-slate-400">
                  Chaque action (<span className="font-mono">bash</span>,{' '}
                  <span className="font-mono">str_replace_based_edit_tool</span>,{' '}
                  <span className="font-mono">install_skill</span>) demande votre clic sur{' '}
                  <strong>Autoriser</strong> ou <strong>Refuser</strong>.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {TERMINAL_STARTERS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void handleSendTask(item.prompt)}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] p-3 text-left hover:border-slate-400/50 transition-colors cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {item.label}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {timeline.map((item) => {
                  if (item.kind === 'user') {
                    return (
                      <div key={item.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl bg-slate-950 px-4 py-2.5 text-xs leading-relaxed text-white dark:bg-blue-600">
                          <p className="whitespace-pre-wrap">{item.text}</p>
                        </div>
                      </div>
                    );
                  }

                  if (item.kind === 'tool_log') {
                    const log = item.log;
                    const badgeStyle =
                      log.decision === 'approved' && log.ok
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : log.decision === 'denied'
                          ? 'border-slate-400/30 bg-slate-500/10 text-slate-600 dark:text-slate-300'
                          : 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300';

                    const badgeText =
                      log.decision === 'denied'
                        ? 'Refusée'
                        : log.decision === 'blocked'
                          ? 'Bloquée'
                          : log.ok
                            ? 'Exécutée'
                            : 'Erreur';

                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-950/[0.03] dark:bg-black/35 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {log.name === 'bash' ? (
                              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : log.name === 'install_skill' ? (
                              <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span className="break-all">{log.summary}</span>
                          </div>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`}
                          >
                            {badgeText}
                          </span>
                        </div>
                        <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[11px] leading-relaxed text-slate-100">
                          {log.output}
                        </pre>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-white/[0.04] p-4"
                    >
                      <div className="mb-2 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        <span>
                          {item.modelId} · Tour {item.turnCount}
                        </span>
                      </div>
                      {item.text && <MarkdownContent content={item.text} proseStyle="sans" />}
                      {item.citations.length > 0 && (
                        <div className="mt-3 border-t border-slate-200/70 dark:border-white/10 pt-2.5">
                          <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sources Web</span>
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {item.citations
                              .filter((c) => isSafeHttpUrl(c.url))
                              .map((c) => (
                                <a
                                  key={c.url}
                                  href={c.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-lg border border-slate-200 dark:border-white/12 px-2 py-1 text-[11px] text-blue-700 dark:text-blue-300 hover:underline truncate max-w-[260px]"
                                >
                                  {c.title}
                                </a>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Pending Approval Cards — Nothing runs without clicking Autoriser! */}
                {pendingTools.length > 0 && (
                  <div className="space-y-3 rounded-2xl border-2 border-amber-500/40 bg-amber-500/[0.06] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        Autorisation requise avant exécution ({pendingTools.length})
                      </p>
                      <span className="font-mono text-[11px] text-amber-800 dark:text-amber-300">
                        Sandbox workspace/
                      </span>
                    </div>

                    {pendingTools.map((tool) => {
                      const decision = stagedDecisions[tool.id];
                      const isBash = tool.name === 'bash';
                      const isSkill = tool.name === 'install_skill';
                      return (
                        <div
                          key={tool.id}
                          className="rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-slate-950 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {isBash ? (
                                <Terminal
                                  className="h-4 w-4 text-slate-700 dark:text-slate-200"
                                  aria-hidden="true"
                                />
                              ) : isSkill ? (
                                <PackagePlus
                                  className="h-4 w-4 text-blue-600 dark:text-blue-400"
                                  aria-hidden="true"
                                />
                              ) : (
                                <FileCode2
                                  className="h-4 w-4 text-slate-700 dark:text-slate-200"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="font-mono text-xs font-bold text-slate-950 dark:text-white">
                                {tool.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={loading || Boolean(tool.safetyViolation)}
                                onClick={() => handleToolDecisionClick(tool.id, 'approve')}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                                  decision === 'approve'
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-600/15 text-emerald-700 hover:bg-emerald-600 hover:text-white dark:text-emerald-300'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Autoriser</span>
                              </button>

                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => handleToolDecisionClick(tool.id, 'deny')}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 ${
                                  decision === 'deny'
                                    ? 'bg-red-600 text-white'
                                    : 'bg-red-600/12 text-red-700 hover:bg-red-600 hover:text-white dark:text-red-300'
                                }`}
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Refuser</span>
                              </button>
                            </div>
                          </div>

                          <pre className="mt-2.5 max-h-48 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-300">
                            {isBash
                              ? `$ ${typeof tool.input.command === 'string' ? tool.input.command : ''}`
                              : JSON.stringify(tool.input, null, 2)}
                          </pre>

                          {tool.safetyViolation && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{tool.safetyViolation}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {loading && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                    {selectedAgentModel} analyse et prépare la prochaine étape…
                  </div>
                )}
              </>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs text-red-700 dark:text-red-300"
            >
              {errorMsg}
            </div>
          )}

          {/* Prompt Bar */}
          <div className="mt-3 flex items-end gap-2 rounded-2xl border border-slate-300/80 dark:border-white/12 bg-white/80 dark:bg-black/25 p-2.5">
            <label htmlFor="terminal-agent-input" className="sr-only">
              Instruction pour le Terminal Agent
            </label>
            <textarea
              id="terminal-agent-input"
              rows={2}
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendTask();
                }
              }}
              disabled={pendingTools.length > 0}
              placeholder={
                pendingTools.length > 0
                  ? 'Cliquez sur Autoriser ou Refuser ci-dessus pour continuer…'
                  : 'Instruction terminal ou lien GitHub d’un skill à installer…'
              }
              className="max-h-36 min-h-[44px] flex-1 resize-none bg-transparent px-1.5 py-1 text-sm text-slate-950 dark:text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              onClick={() => void handleSendTask()}
              disabled={!promptDraft.trim() || loading || pendingTools.length > 0}
              aria-label="Lancer l’agent Terminal"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white dark:bg-white dark:text-slate-950 transition-opacity cursor-pointer disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Right: Installed Skills + Isolated workspace/ Explorer */}
        <aside className="glass-panel flex min-h-0 flex-col rounded-2xl p-4 lg:col-span-4">
          {/* Installed Skills Section */}
          <div className="border-b border-slate-200/70 dark:border-white/10 pb-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                <h3 className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                  Skills installés ({installedSkills.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSkillDrawerOpen(true)}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                + Ajouter
              </button>
            </div>

            {installedSkills.length === 0 ? (
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Aucun skill installé dans <span className="font-mono">workspace/.claude/skills/</span>.
              </p>
            ) : (
              <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto pr-1">
                {installedSkills.map((sk) => (
                  <button
                    key={sk.slug}
                    type="button"
                    onClick={() => void handleOpenFilePreview(sk.path)}
                    className="w-full rounded-lg border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] px-2.5 py-1.5 text-left hover:border-blue-500/40 transition-colors cursor-pointer"
                  >
                    <p className="truncate font-mono text-[11px] font-semibold text-slate-900 dark:text-white">
                      {sk.name}
                    </p>
                    <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                      {sk.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Workspace Explorer */}
          <div className="mt-3 flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-2.5">
            <div className="flex items-center gap-2">
              <FolderOpen className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
              <h3 className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                workspace/ ({files.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void refreshWorkspace()}
              aria-label="Actualiser les fichiers du workspace"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2.5 max-h-48 space-y-1 overflow-y-auto pr-1">
            {!user ? (
              <p className="py-3 text-xs text-slate-500 dark:text-slate-400">
                Connectez-vous pour explorer <span className="font-mono">workspace/</span> et
                installer des skills.
              </p>
            ) : files.length === 0 ? (
              <p className="py-3 text-xs text-slate-500 dark:text-slate-400">
                Aucun fichier dans <span className="font-mono">workspace/</span> pour le moment.
              </p>
            ) : (
              files.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => void handleOpenFilePreview(file.path)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                    selectedFilePreview?.path === file.path
                      ? 'bg-slate-900/10 text-slate-950 dark:bg-white/15 dark:text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="truncate">{file.path}</span>
                  <span className="shrink-0 text-[10px] opacity-65">{file.size} o</span>
                </button>
              ))
            )}
          </div>

          {selectedFilePreview && (
            <div className="mt-3 flex min-h-0 flex-1 flex-col border-t border-slate-200/70 dark:border-white/10 pt-3">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  {selectedFilePreview.path}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedFilePreview(null)}
                  className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  Fermer
                </button>
              </div>
              <pre className="min-h-0 flex-1 overflow-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                {selectedFilePreview.content}
              </pre>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
