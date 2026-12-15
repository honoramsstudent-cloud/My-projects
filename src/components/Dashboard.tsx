import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  LogOut,
  Menu,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import {
  STUDIO_CONNECTORS,
  resolveEffortSpec,
  sanitizeConversationTitle,
  type AIModelDescriptor,
  type ConnectorId,
  type CustomConnectorSpec,
  type GenerationEffortId,
} from '../shared/models';
import {
  STUDIO_RESPONSE_STYLES,
  buildConditionedMessages,
  extractPrimaryArtifact,
  resolveModelTheme,
  type ExtractedArtifact,
} from '../shared/modelThemes';
import {
  deleteConversation,
  fetchUrlConnector,
  loadCustomConnectors,
  persistChatTurn,
  saveCustomConnectors,
  streamChatCompletion,
  subscribeConversations,
  subscribeMessages,
  subscribeUsageLogs,
  subscribeUserProfile,
  updateConversationSettings,
  type ConversationRecord,
  type UsageLogRecord,
  type UserProfileRecord,
} from '../lib/workspaceService';
import { MarkdownContent } from './MarkdownContent';
import { ArenaView } from './dashboard/ArenaView';
import { CatalogMetricsView } from './dashboard/CatalogMetricsView';
import { TerminalAgentView } from './dashboard/TerminalAgentView';
import { ProviderBrandIcon } from './studio/ProviderBrandIcon';
import { ArtifactCanvasPanel } from './studio/ArtifactCanvasPanel';
import { ModelComposer } from './studio/ModelComposer';
import { ModelEmptyCanvas } from './studio/ModelEmptyCanvas';
import { SwitchModelModal } from './studio/SwitchModelModal';
import { ClaudeWorkspaceView } from './studio/ClaudeWorkspaceView';
import {
  CLAUDE_DIRECTORY_CONNECTORS,
  CLAUDE_RESPONSE_STYLES,
  loadClaudeDirectoryState,
  saveClaudeDirectoryState,
} from '../shared/claudeData';

export type WorkspaceTab = 'chat' | 'arena' | 'terminal' | 'catalog';

interface SessionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}

interface DashboardProps {
  models: AIModelDescriptor[];
  modelsLoading: boolean;
  liveSync: boolean;
  initialModelId: string;
  user: User | null;
  isDark: boolean;
  onToggleTheme: () => void;
  onRefreshModels: () => void;
  onBackToLanding: () => void;
  onRequireAuth: () => void;
  onSignOut: () => void;
}

function createClientConvId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `conv_${rand}`.slice(0, 64);
}

export function Dashboard({
  models,
  modelsLoading,
  liveSync,
  initialModelId,
  user,
  isDark,
  onToggleTheme,
  onRefreshModels,
  onBackToLanding,
  onRequireAuth,
  onSignOut,
}: DashboardProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [historyScope, setHistoryScope] = useState<'current_ai' | 'all'>('current_ai');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [usageLogs, setUsageLogs] = useState<UsageLogRecord[]>([]);
  const [messages, setMessages] = useState<SessionMessage[]>([]);

  const [selectedModelId, setSelectedModelId] = useState<string>(
    initialModelId || models[0]?.id || 'claude-opus-5.5',
  );
  const [pendingSwitchModelId, setPendingSwitchModelId] = useState<string | null>(null);

  const [temperature, setTemperature] = useState<number>(0.7);
  const [selectedEffortId, setSelectedEffortId] = useState<GenerationEffortId>('moyen');
  const [activeConnectorIds, setActiveConnectorIds] = useState<ConnectorId[]>(['web_search']);
  const [customConnectors, setCustomConnectors] = useState<CustomConnectorSpec[]>(() =>
    loadCustomConnectors(user?.uid),
  );
  const [claudeDirectoryState, setClaudeDirectoryState] = useState<Record<string, boolean>>(() =>
    loadClaudeDirectoryState(user?.uid),
  );
  const [selectedStyleId, setSelectedStyleId] = useState<string>('normal');

  const modelTheme = useMemo(() => resolveModelTheme(selectedModelId), [selectedModelId]);

  const [attachedDocument, setAttachedDocument] = useState<string>('');
  const [attachedDocName, setAttachedDocName] = useState<string>('');
  const [fetchedWebTitle, setFetchedWebTitle] = useState<string>('');
  const [fetchedWebContext, setFetchedWebContext] = useState<string>('');
  const [isFetchingUrl, setIsFetchingUrl] = useState(false);
  const [urlFetchError, setUrlFetchError] = useState<string | null>(null);

  const [splitPanelOpen, setSplitPanelOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<ExtractedArtifact | null>(null);

  const [draftInput, setDraftInput] = useState('');
  const [streamingContent, setStreamingContent] = useState('');
  const [pendingUserPrompt, setPendingUserPrompt] = useState<string | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const activeConvIdRef = useRef<string | null>(null);
  const skipNextRemoteEmptyRef = useRef<boolean>(false);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    if (initialModelId) {
      setSelectedModelId(initialModelId);
    }
  }, [initialModelId]);

  useEffect(() => {
    if (!modelTheme.supportsArtifacts && !modelTheme.supportsCanvas) {
      setSplitPanelOpen(false);
    }
  }, [modelTheme]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(event.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    if (modelMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [modelMenuOpen]);

  useEffect(() => {
    setCustomConnectors(loadCustomConnectors(user?.uid));
    setClaudeDirectoryState(loadClaudeDirectoryState(user?.uid));
  }, [user?.uid]);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setConversations([]);
      setUsageLogs([]);
      return;
    }

    const unsubProfile = subscribeUserProfile(user.uid, setProfile);
    const unsubConvs = subscribeConversations(user.uid, setConversations);
    const unsubLogs = subscribeUsageLogs(user.uid, setUsageLogs);

    return () => {
      unsubProfile();
      unsubConvs();
      unsubLogs();
    };
  }, [user]);

  useEffect(() => {
    if (!user || !activeConvId) return;
    const subscribedConvId = activeConvId;
    const unsubMsgs = subscribeMessages(user.uid, subscribedConvId, (rows) => {
      if (activeConvIdRef.current !== subscribedConvId) return;
      if (rows.length === 0 && skipNextRemoteEmptyRef.current) {
        return;
      }
      if (rows.length > 0) {
        skipNextRemoteEmptyRef.current = false;
        setMessages(
          rows.map((r) => ({
            id: r.id,
            role: r.role,
            content: r.content,
            modelId: r.modelId,
            promptTokens: r.promptTokens,
            completionTokens: r.completionTokens,
            latencyMs: r.latencyMs,
          })),
        );
      }
    });
    return () => unsubMsgs();
  }, [user, activeConvId]);

  useEffect(() => {
    if (messages.length > 0 || pendingUserPrompt || streamingContent) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, streamingContent, pendingUserPrompt]);

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) || models[0],
    [models, selectedModelId],
  );

  const pendingTargetModel = useMemo(
    () => models.find((m) => m.id === pendingSwitchModelId) || null,
    [models, pendingSwitchModelId],
  );

  const activeEffortSpec = useMemo(
    () => resolveEffortSpec(selectedEffortId),
    [selectedEffortId],
  );

  const activeStyle = useMemo(() => {
    const stylePool =
      modelTheme.brandKey === 'claude' ? CLAUDE_RESPONSE_STYLES : STUDIO_RESPONSE_STYLES;
    return stylePool.find((s) => s.id === selectedStyleId) || stylePool[0];
  }, [modelTheme.brandKey, selectedStyleId]);

  const userFirstName = useMemo(() => {
    const raw = user?.displayName || profile?.displayName || '';
    return raw.trim().split(/\s+/)[0] || '';
  }, [user?.displayName, profile?.displayName]);

  const visibleConversations = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (historyScope === 'current_ai') {
        if (resolveModelTheme(conv.modelId).brandKey !== modelTheme.brandKey) {
          return false;
        }
      }
      if (!q) return true;
      return (
        conv.title.toLowerCase().includes(q) ||
        conv.modelId.toLowerCase().includes(q) ||
        resolveModelTheme(conv.modelId).interfaceName.toLowerCase().includes(q)
      );
    });
  }, [conversations, historyScope, modelTheme.brandKey, sidebarSearch]);

  const supportsSplitPanel = modelTheme.supportsArtifacts || modelTheme.supportsCanvas;
  const splitPanelTitle = modelTheme.supportsArtifacts ? 'Artifacts' : 'Canvas';
  const isHeroCenteredLayout =
    modelTheme.layoutVariant === 'deepseek' ||
    modelTheme.layoutVariant === 'claude' ||
    modelTheme.layoutVariant === 'centered';
  const isEmptySession = messages.length === 0 && !pendingUserPrompt && !isStreaming;

  const requestModelSwitch = (targetModelId: string) => {
    setModelMenuOpen(false);
    setMobileMenuOpen(false);
    if (targetModelId === selectedModelId) {
      setActiveTab('chat');
      return;
    }

    if (messages.length > 0 && !isStreaming) {
      setPendingSwitchModelId(targetModelId);
      return;
    }

    if (isStreaming) {
      abortRef.current?.abort();
    }
    setSelectedModelId(targetModelId);
    setChatError(null);
    setActiveTab('chat');
  };

  const handleContinueSessionWithModel = () => {
    if (!pendingSwitchModelId) return;
    const nextId = pendingSwitchModelId;
    setPendingSwitchModelId(null);
    setSelectedModelId(nextId);
    setChatError(null);
    setActiveTab('chat');

    if (user && activeConvId) {
      void updateConversationSettings({
        uid: user.uid,
        conversationId: activeConvId,
        modelId: nextId,
        systemPrompt: '',
        temperature,
      });
    }
  };

  const handleStartNewSessionWithModel = () => {
    if (!pendingSwitchModelId) return;
    const nextId = pendingSwitchModelId;
    setPendingSwitchModelId(null);
    skipNextRemoteEmptyRef.current = false;
    setActiveConvId(null);
    setMessages([]);
    setPendingUserPrompt(null);
    setStreamingContent('');
    setActiveArtifact(null);
    setSplitPanelOpen(false);
    setChatError(null);
    setSelectedModelId(nextId);
    setActiveTab('chat');
  };

  const handleNewConversation = () => {
    if (isStreaming) {
      abortRef.current?.abort();
    }
    skipNextRemoteEmptyRef.current = false;
    setActiveConvId(null);
    setMessages([]);
    setChatError(null);
    setPendingUserPrompt(null);
    setStreamingContent('');
    setActiveArtifact(null);
    setSplitPanelOpen(false);
    setActiveTab('chat');
    setMobileMenuOpen(false);
  };

  const handleSelectSavedConversation = (conv: ConversationRecord) => {
    if (isStreaming) {
      abortRef.current?.abort();
    }
    skipNextRemoteEmptyRef.current = false;
    setActiveConvId(conv.id);
    setSelectedModelId(conv.modelId);
    setTemperature(conv.temperature ?? 0.7);
    setMessages([]);
    setPendingUserPrompt(null);
    setStreamingContent('');
    setChatError(null);
    setActiveTab('chat');
    setMobileMenuOpen(false);
  };

  const handleDeleteConversation = async (convId: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    if (activeConvId === convId) {
      handleNewConversation();
    }
    if (user) {
      await deleteConversation(user.uid, convId);
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    if (files.length === 0) return;
    void Promise.all(
      files.map(async (file) => {
        const content = await file.text();
        return files.length > 1 ? `=== ${file.name} ===\n${content}` : content;
      }),
    )
      .then((parts) => {
        setAttachedDocument(parts.join('\n\n').slice(0, 22000));
        setAttachedDocName(
          files.length === 1
            ? files[0].name
            : `${files.length} fichiers (${files.map((f) => f.name).join(', ')})`,
        );
      })
      .catch(() => {
        setChatError('Impossible de lire le fichier sélectionné.');
      });
    e.target.value = '';
  };

  const handleToggleConnector = (connectorId: ConnectorId) => {
    setActiveConnectorIds((prev) =>
      prev.includes(connectorId) ? prev.filter((c) => c !== connectorId) : [...prev, connectorId],
    );
  };

  const handleToggleDirectoryConnector = (id: string, _name: string) => {
    setClaudeDirectoryState((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      saveClaudeDirectoryState(next, user?.uid);
      return next;
    });
  };

  const handleToggleCustomConnector = (id: string) => {
    setCustomConnectors((prev) => {
      const next = prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c));
      saveCustomConnectors(next, user?.uid);
      return next;
    });
  };

  const handleAddCustomConnector = (item: Omit<CustomConnectorSpec, 'id' | 'enabled'>) => {
    const newConn: CustomConnectorSpec = {
      id: `conn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: item.name,
      kind: item.kind,
      targetUrl: item.targetUrl,
      instructions: item.instructions,
      enabled: true,
    };
    setCustomConnectors((prev) => {
      const next = [newConn, ...prev].slice(0, 12);
      saveCustomConnectors(next, user?.uid);
      return next;
    });
  };

  const handleDeleteCustomConnector = (id: string) => {
    setCustomConnectors((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveCustomConnectors(next, user?.uid);
      return next;
    });
  };

  const handleFetchWebUrl = async (url: string) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setUrlFetchError(null);
    setIsFetchingUrl(true);
    try {
      const idToken = await user.getIdToken();
      const result = await fetchUrlConnector({ idToken, url });
      setFetchedWebTitle(result.title);
      setFetchedWebContext(`Source : ${result.url}\n${result.text}`);
    } catch (err) {
      setUrlFetchError(err instanceof Error ? err.message : 'Erreur lors de l’importation URL.');
    } finally {
      setIsFetchingUrl(false);
    }
  };

  const handleSendMessage = async (overridePrompt?: string, customHistory?: SessionMessage[]) => {
    const text = (overridePrompt ?? draftInput).trim();
    if (!text || isStreaming) return;

    if (!user) {
      if (overridePrompt) {
        setDraftInput(overridePrompt);
      }
      onRequireAuth();
      return;
    }

    setChatError(null);
    if (!overridePrompt) {
      setDraftInput('');
    }

    const historySource = customHistory ?? messages;
    const isNewConv = !activeConvId;
    const convId = activeConvId || createClientConvId();
    const existingCount = historySource.length;
    if (isNewConv) {
      skipNextRemoteEmptyRef.current = true;
      setActiveConvId(convId);
    }

    setPendingUserPrompt(text);
    setStreamingContent('');
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const baseConnectorInstructions = activeConnectorIds
        .map((id) => STUDIO_CONNECTORS.find((c) => c.id === id)?.instruction || '')
        .filter(Boolean);
      const directoryInstructions =
        modelTheme.brandKey === 'claude'
          ? CLAUDE_DIRECTORY_CONNECTORS.filter((d) => claudeDirectoryState[d.id]).map(
              (d) => d.instruction,
            )
          : [];
      const connectorInstructions = [...baseConnectorInstructions, ...directoryInstructions];

      const conditionedTurns = buildConditionedMessages({
        effortDirective: activeEffortSpec.directive,
        connectorInstructions,
        styleInstruction: activeStyle?.instruction || '',
        history: historySource.map((m) => ({ role: m.role, content: m.content })),
        userPrompt: text,
        attachedDocument,
        fetchedWebContext,
      });

      const idToken = await user.getIdToken();
      const result = await streamChatCompletion({
        idToken,
        model: selectedModelId,
        messages: conditionedTurns,
        temperature,
        maxTokens: activeEffortSpec.recommendedMaxTokens,
        reasoningEffort: activeEffortSpec.upstreamEffort,
        webSearch: activeConnectorIds.includes('web_search'),
        includeWorkspace: activeConnectorIds.includes('workspace_ctx'),
        customConnectors,
        signal: controller.signal,
        onToken: (acc) => setStreamingContent(acc),
      });

      const finalReply =
        result.content.trim() ||
        'Le modèle n’a pas retourné de texte exploitable sur ce tour. Réessayez ou activez un autre mode.';
      const nowSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      skipNextRemoteEmptyRef.current = true;
      setMessages(() => [
        ...historySource,
        {
          id: `u_${nowSuffix}`,
          role: 'user',
          content: text,
          modelId: selectedModelId,
          promptTokens: result.promptTokens,
          completionTokens: 0,
          latencyMs: 0,
        },
        {
          id: `a_${nowSuffix}`,
          role: 'assistant',
          content: finalReply,
          modelId: selectedModelId,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          latencyMs: result.latencyMs,
        },
      ]);

      // Optimistically update local history list immediately so sidebar feels instant
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === convId);
        const title = sanitizeConversationTitle(text);
        const preview = finalReply.replace(/\s+/g, ' ').slice(0, 140);
        if (exists) {
          return prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  modelId: selectedModelId,
                  messageCount: existingCount + 2,
                  lastPreview: preview,
                }
              : c,
          );
        }
        return [
          {
            id: convId,
            ownerId: user.uid,
            title,
            modelId: selectedModelId,
            systemPrompt: '',
            temperature,
            messageCount: 2,
            lastPreview: preview,
          },
          ...prev,
        ];
      });

      if (supportsSplitPanel) {
        const extracted = extractPrimaryArtifact(finalReply);
        if (extracted) {
          setActiveArtifact(extracted);
          setSplitPanelOpen(true);
        }
      }

      setPendingUserPrompt(null);
      setStreamingContent('');

      // Persist asynchronously in background so response stays instant
      void persistChatTurn({
        uid: user.uid,
        conversationId: convId,
        userPrompt: text,
        assistantReply: finalReply,
        modelId: selectedModelId,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        latencyMs: result.latencyMs,
        currentMessageCount: existingCount,
        shouldUpdateTitle: existingCount === 0,
        isNewConversation: isNewConv,
        systemPrompt: '',
        temperature,
      });
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') {
        setPendingUserPrompt(null);
        setStreamingContent('');
      } else {
        setChatError(err instanceof Error ? err.message : 'Erreur lors de la génération.');
        if (!overridePrompt) {
          setDraftInput(text);
        }
        setPendingUserPrompt(null);
        setStreamingContent('');
      }
    } finally {
      setIsStreaming(false);
    }
  };

  const handleRegenerateIndex = async (assistantIdx: number) => {
    if (isStreaming) return;
    let userIdx = -1;
    for (let i = assistantIdx - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'user') {
        userIdx = i;
        break;
      }
    }
    if (userIdx === -1) return;
    const promptToResend = messages[userIdx].content;
    const trimmedHistory = messages.slice(0, userIdx);
    setMessages(trimmedHistory);
    await handleSendMessage(promptToResend, trimmedHistory);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      window.setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      // clipboard denied
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 pb-4">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-950 dark:text-white hover:opacity-80 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>Aetheris</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fermer le panneau latéral"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleNewConversation}
          style={activeTab === 'chat' ? { backgroundColor: modelTheme.accentHex } : undefined}
          className="btn-primary-accent flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nouvelle discussion</span>
        </button>

        {/* Per-AI Conversation History Filter */}
        <div className="mt-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-black/[0.03] p-1 dark:border-white/10 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setHistoryScope('current_ai')}
              className={`truncate rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                historyScope === 'current_ai'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {modelTheme.interfaceName}
            </button>
            <button
              type="button"
              onClick={() => setHistoryScope('all')}
              className={`truncate rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                historyScope === 'all'
                  ? 'bg-white text-slate-950 shadow-xs dark:bg-white/15 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Toutes les IA
            </button>
          </div>

          <input
            type="search"
            value={sidebarSearch}
            onChange={(e) => setSidebarSearch(e.target.value)}
            placeholder={`Rechercher (${historyScope === 'current_ai' ? modelTheme.interfaceName : 'tout'})…`}
            aria-label="Filtrer l’historique des discussions"
            className="glass-subtle h-9 w-full rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
        </div>

        <div className="mt-3 flex-1 space-y-1 overflow-y-auto pr-1">
          {!user ? (
            <p className="px-2 py-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Connectez-vous via Google ou lien e-mail pour enregistrer l’historique de chaque IA.
            </p>
          ) : visibleConversations.length === 0 ? (
            <p className="px-2 py-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Aucune discussion enregistrée pour{' '}
              {historyScope === 'current_ai' ? modelTheme.interfaceName : 'vos modèles'}.
            </p>
          ) : (
            visibleConversations.map((conv) => {
              const selected = conv.id === activeConvId && activeTab === 'chat';
              const convTheme = resolveModelTheme(conv.modelId);
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                    selected
                      ? 'bg-slate-900/8 text-slate-950 dark:bg-white/12 dark:text-white'
                      : 'hover:bg-slate-900/5 dark:hover:bg-white/8 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectSavedConversation(conv)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                  >
                    <ProviderBrandIcon brandKey={convTheme.brandKey} className="h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{conv.title}</p>
                      <p className="truncate font-mono text-[11px] opacity-65">{conv.modelId}</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteConversation(conv.id)}
                    aria-label={`Supprimer ${conv.title}`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-70 hover:bg-red-500/12 hover:text-red-600 dark:hover:text-red-400 hover:opacity-100 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Account Footer */}
      <div className="mt-4 space-y-3 border-t border-slate-200/70 dark:border-white/10 pt-4">
        <button
          type="button"
          onClick={onToggleTheme}
          className="glass-subtle inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" aria-hidden="true" /> : <Moon className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{isDark ? 'Mode clair' : 'Mode sombre'}</span>
        </button>

        {user ? (
          <div className="glass-subtle flex items-center justify-between gap-2 rounded-xl p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profil utilisateur'}
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-xs font-bold text-white">
                  {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {user.displayName || 'Compte vérifié'}
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Se déconnecter"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-900/5 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onRequireAuth}
            className="btn-primary-accent h-10 w-full rounded-xl px-4 text-xs font-semibold cursor-pointer"
          >
            Connexion / Inscription
          </button>
        )}
      </div>
    </div>
  );

  const composerElement = (centeredHeroMode: boolean) => (
    <ModelComposer
      modelTheme={modelTheme}
      activeModel={activeModel}
      isDark={isDark}
      draftInput={draftInput}
      onChangeDraft={setDraftInput}
      onSend={() => void handleSendMessage()}
      onStop={() => abortRef.current?.abort()}
      isStreaming={isStreaming}
      selectedEffortId={selectedEffortId}
      onSelectEffort={setSelectedEffortId}
      activeConnectorIds={activeConnectorIds}
      onToggleConnector={handleToggleConnector}
      customConnectors={customConnectors}
      onToggleCustomConnector={handleToggleCustomConnector}
      onAddCustomConnector={handleAddCustomConnector}
      onDeleteCustomConnector={handleDeleteCustomConnector}
      selectedStyleId={selectedStyleId}
      onSelectStyle={setSelectedStyleId}
      temperature={temperature}
      onChangeTemperature={setTemperature}
      attachedDocument={attachedDocument}
      attachedDocName={attachedDocName}
      onChangeAttachedDocument={setAttachedDocument}
      onClearAttachedDocument={() => {
        setAttachedDocument('');
        setAttachedDocName('');
      }}
      fetchedWebTitle={fetchedWebTitle}
      fetchedWebContext={fetchedWebContext}
      onFetchWebUrl={handleFetchWebUrl}
      onClearWebContext={() => {
        setFetchedWebTitle('');
        setFetchedWebContext('');
        setUrlFetchError(null);
      }}
      isFetchingUrl={isFetchingUrl}
      urlFetchError={urlFetchError}
      onFileUpload={handleFileUpload}
      textareaRef={textareaRef}
      fileInputRef={fileInputRef}
      centeredHeroMode={centeredHeroMode}
    />
  );

  if (activeTab === 'chat' && modelTheme.brandKey === 'claude') {
    return (
      <>
        <ClaudeWorkspaceView
          models={models}
          activeModelId={selectedModelId}
          activeModel={activeModel}
          user={user}
          userFirstName={userFirstName}
          isDark={isDark}
          onToggleTheme={onToggleTheme}
          onRequireAuth={onRequireAuth}
          onSignOut={onSignOut}
          onBackToLanding={onBackToLanding}
          onSwitchWorkspaceTab={(tab) => setActiveTab(tab)}
          onRequestModelSwitch={requestModelSwitch}
          onSelectClaudeModelDirect={(modelId) => {
            setSelectedModelId(modelId);
            setChatError(null);
          }}
          conversations={conversations}
          activeConvId={activeConvId}
          onNewConversation={handleNewConversation}
          onSelectConversation={handleSelectSavedConversation}
          onDeleteConversation={(id) => void handleDeleteConversation(id)}
          messages={messages}
          pendingUserPrompt={pendingUserPrompt}
          streamingContent={streamingContent}
          isStreaming={isStreaming}
          chatError={chatError}
          draftInput={draftInput}
          onChangeDraft={setDraftInput}
          onSendMessage={(prompt) => void handleSendMessage(prompt)}
          onStopStreaming={() => abortRef.current?.abort()}
          onRegenerateIndex={(idx) => void handleRegenerateIndex(idx)}
          selectedEffortId={selectedEffortId}
          onSelectEffort={setSelectedEffortId}
          activeConnectorIds={activeConnectorIds}
          onToggleConnector={handleToggleConnector}
          directoryState={claudeDirectoryState}
          onToggleDirectoryConnector={handleToggleDirectoryConnector}
          customConnectors={customConnectors}
          onToggleCustomConnector={handleToggleCustomConnector}
          onAddCustomConnector={handleAddCustomConnector}
          onDeleteCustomConnector={handleDeleteCustomConnector}
          selectedStyleId={selectedStyleId}
          onSelectStyle={setSelectedStyleId}
          temperature={temperature}
          onChangeTemperature={setTemperature}
          attachedDocument={attachedDocument}
          attachedDocName={attachedDocName}
          onChangeAttachedDocument={setAttachedDocument}
          onClearAttachedDocument={() => {
            setAttachedDocument('');
            setAttachedDocName('');
          }}
          fetchedWebTitle={fetchedWebTitle}
          fetchedWebContext={fetchedWebContext}
          onFetchWebUrl={handleFetchWebUrl}
          onClearWebContext={() => {
            setFetchedWebTitle('');
            setFetchedWebContext('');
            setUrlFetchError(null);
          }}
          isFetchingUrl={isFetchingUrl}
          urlFetchError={urlFetchError}
          onFileUpload={handleFileUpload}
          textareaRef={textareaRef}
          fileInputRef={fileInputRef}
          splitPanelOpen={splitPanelOpen}
          onToggleSplitPanel={() => setSplitPanelOpen((prev) => !prev)}
          activeArtifact={activeArtifact}
          onOpenArtifact={(artifact) => {
            setActiveArtifact(artifact);
            setSplitPanelOpen(true);
          }}
          onCloseSplitPanel={() => setSplitPanelOpen(false)}
        />
        <SwitchModelModal
          open={Boolean(pendingSwitchModelId)}
          currentModelId={selectedModelId}
          targetModelId={pendingSwitchModelId || selectedModelId}
          targetModelName={pendingTargetModel?.name || pendingSwitchModelId || ''}
          onContinueSession={handleContinueSessionWithModel}
          onStartNewSession={handleStartNewSessionWithModel}
          onCancel={() => setPendingSwitchModelId(null)}
        />
      </>
    );
  }

  return (
    <div
      className="studio-canvas flex h-screen w-full overflow-hidden transition-colors duration-200"
      style={
        activeTab === 'chat'
          ? {
              backgroundColor: isDark ? modelTheme.darkBg : modelTheme.lightBg,
              backgroundImage: 'none',
            }
          : undefined
      }
    >
      {/* Desktop Sidebar (Historique par IA) */}
      <aside className="hidden w-[272px] shrink-0 border-r border-slate-200/70 bg-slate-100/75 dark:border-white/8 dark:bg-black/25 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/35 backdrop-blur-sm">
          <div className="glass-elevated h-full w-[280px] rounded-r-2xl">
            {sidebarContent}
          </div>
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1"
          />
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar with Left Model Switcher Button */}
        <header className="relative z-30 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/60 dark:border-white/8 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir l’historique et le menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/8 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Top-Left Model Selector Button + Rich Dropdown */}
            <div ref={modelMenuRef} className="relative">
              <button
                type="button"
                id="top-model-switcher-btn"
                aria-haspopup="listbox"
                aria-expanded={modelMenuOpen}
                onClick={() => setModelMenuOpen((prev) => !prev)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-3 text-left text-xs font-semibold text-slate-900 hover:bg-white dark:border-white/12 dark:bg-white/8 dark:text-white dark:hover:bg-white/12 transition-colors cursor-pointer"
              >
                <ProviderBrandIcon brandKey={modelTheme.brandKey} className="h-4 w-4 shrink-0" />
                <span className="max-w-[140px] truncate sm:max-w-none">
                  {modelTheme.interfaceName} · {activeModel?.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              </button>

              {modelMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Choisir un modèle IA"
                  className="glass-elevated absolute left-0 top-12 z-50 w-[300px] max-h-[70vh] overflow-y-auto rounded-2xl p-2 shadow-xl"
                >
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Modèles disponibles ({models.length})
                  </p>
                  <div className="space-y-1">
                    {models.map((m) => {
                      const t = resolveModelTheme(m.id);
                      const isCurrent = m.id === selectedModelId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          onClick={() => requestModelSwitch(m.id)}
                          className={`flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer ${
                            isCurrent
                              ? 'bg-slate-900/8 text-slate-950 dark:bg-white/12 dark:text-white'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/8'
                          }`}
                        >
                          <ProviderBrandIcon brandKey={t.brandKey} className="mt-0.5 h-4 w-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-semibold">
                                {t.interfaceName} · {m.name}
                              </span>
                              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                {m.contextWindow}
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {m.tier} · {m.strengths.slice(0, 2).join(' · ')}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Vues du Studio"
            className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-slate-200/70 bg-black/[0.03] p-1 dark:border-white/10 dark:bg-white/[0.04]"
          >
            {[
              { id: 'chat' as const, label: 'Chat Studio' },
              { id: 'arena' as const, label: 'Arena' },
              { id: 'terminal' as const, label: 'Terminal' },
              { id: 'catalog' as const, label: 'Modèles & Métriques' },
            ].map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-950 text-white dark:bg-white dark:text-slate-950'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'chat' && (
            <div className="flex items-center gap-2">
              {supportsSplitPanel && (
                <button
                  type="button"
                  onClick={() => setSplitPanelOpen((prev) => !prev)}
                  aria-label={`Afficher ou masquer le panneau ${splitPanelTitle}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/80 dark:border-white/12 px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer whitespace-nowrap"
                >
                  {splitPanelOpen ? (
                    <PanelRightClose className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">{splitPanelTitle}</span>
                </button>
              )}

              {!user && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="btn-primary-accent hidden sm:inline-flex h-9 items-center rounded-lg px-3 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Se connecter
                </button>
              )}
            </div>
          )}
        </header>

        {/* Unauthenticated Preview Banner */}
        {!user && (
          <div className="mx-3 mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-600/20 bg-blue-600/8 px-4 py-2 text-xs sm:mx-5">
            <p className="text-slate-700 dark:text-slate-200">
              Connectez-vous avec Google ou lien e-mail pour exécuter les {models.length} modèles en direct.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              Connexion rapide →
            </button>
          </div>
        )}

        {/* Active View Body */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {activeTab === 'arena' && (
            <div className="h-full overflow-y-auto">
              <ArenaView models={models} user={user} onRequireAuth={onRequireAuth} />
            </div>
          )}

          {activeTab === 'terminal' && (
            <div className="h-full overflow-y-auto">
              <TerminalAgentView
                models={models}
                activeModelId={selectedModelId}
                user={user}
                onRequireAuth={onRequireAuth}
                customConnectors={customConnectors}
                onToggleCustomConnector={handleToggleCustomConnector}
                onAddCustomConnector={handleAddCustomConnector}
                onDeleteCustomConnector={handleDeleteCustomConnector}
              />
            </div>
          )}

          {activeTab === 'catalog' && (
            <div className="h-full overflow-y-auto">
              <CatalogMetricsView
                models={models}
                modelsLoading={modelsLoading}
                liveSync={liveSync}
                profile={profile}
                usageLogs={usageLogs}
                onRefreshModels={onRefreshModels}
                onLaunchModelInChat={requestModelSwitch}
              />
            </div>
          )}

          {activeTab === 'chat' && (
            <div className="flex h-full gap-3 px-3 pb-3 sm:px-5 sm:pb-4">
              {/* Primary Chat Column */}
              <div
                className={`flex min-w-0 flex-1 flex-col justify-between ${
                  splitPanelOpen ? 'hidden lg:flex lg:w-[54%]' : 'w-full'
                }`}
              >
                <div className="flex-1 overflow-y-auto py-4">
                  {isEmptySession ? (
                    <div className="flex min-h-full flex-col justify-center">
                      {chatError && (
                        <div
                          role="alert"
                          className="mx-auto mb-4 w-full max-w-2xl rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
                        >
                          {chatError}
                        </div>
                      )}
                      <ModelEmptyCanvas
                        modelTheme={modelTheme}
                        activeModel={activeModel}
                        userFirstName={userFirstName}
                        isDark={isDark}
                        onUsePrompt={(prompt) => {
                          if (user) {
                            void handleSendMessage(prompt);
                          } else {
                            setDraftInput(prompt);
                            textareaRef.current?.focus();
                          }
                        }}
                        inlineComposer={isHeroCenteredLayout ? composerElement(true) : undefined}
                      />
                    </div>
                  ) : (
                    <div
                      className={`mx-auto w-full space-y-5 ${
                        modelTheme.layoutVariant === 'gemini' ? 'max-w-4xl' : 'max-w-3xl'
                      }`}
                    >
                      {messages.map((msg) => {
                        const msgTheme = resolveModelTheme(msg.modelId || selectedModelId);
                        const msgSurface = isDark ? msgTheme.darkSurface : msgTheme.lightSurface;
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                          >
                            {msg.role === 'user' ? (
                              <div
                                style={{ backgroundColor: modelTheme.accentHex }}
                                className="max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed text-white"
                              >
                                <p className="whitespace-pre-wrap">{msg.content}</p>
                              </div>
                            ) : (
                              <div
                                style={{ backgroundColor: msgSurface }}
                                className="w-full max-w-[95%] rounded-2xl border border-slate-200/80 dark:border-white/10 px-5 py-4"
                              >
                                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/60 dark:border-white/10 pb-2 text-xs text-slate-500 dark:text-slate-400">
                                  <div className="flex items-center gap-2 font-mono tabular-nums">
                                    <ProviderBrandIcon
                                      brandKey={msgTheme.brandKey}
                                      className="h-3.5 w-3.5 shrink-0"
                                    />
                                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                                      {msgTheme.interfaceName} · {msg.modelId}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{(msg.latencyMs / 1000).toFixed(2)} s</span>
                                    <span aria-hidden="true">·</span>
                                    <span>{msg.promptTokens + msg.completionTokens} tokens</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyMessage(msg.id, msg.content)}
                                    aria-label="Copier la réponse"
                                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                                  >
                                    {copiedMsgId === msg.id ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>{copiedMsgId === msg.id ? 'Copié' : 'Copier'}</span>
                                  </button>
                                </div>
                                <MarkdownContent
                                  content={msg.content}
                                  proseStyle={msgTheme.proseStyle}
                                  accentHex={msgTheme.accentHex}
                                  panelLabel={supportsSplitPanel ? splitPanelTitle : undefined}
                                  onOpenArtifact={
                                    supportsSplitPanel
                                      ? (artifact) => {
                                          setActiveArtifact(artifact);
                                          setSplitPanelOpen(true);
                                        }
                                      : undefined
                                  }
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {pendingUserPrompt && (
                        <div className="flex justify-end">
                          <div
                            style={{ backgroundColor: modelTheme.accentHex }}
                            className="max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed text-white"
                          >
                            <p className="whitespace-pre-wrap">{pendingUserPrompt}</p>
                          </div>
                        </div>
                      )}

                      {(isStreaming || streamingContent) && (
                        <div className="flex justify-start">
                          <div
                            style={{
                              backgroundColor: isDark
                                ? modelTheme.darkSurface
                                : modelTheme.lightSurface,
                            }}
                            className="w-full max-w-[95%] rounded-2xl border border-slate-200/80 dark:border-white/10 px-5 py-4"
                          >
                            <div className="mb-2 flex items-center gap-2 font-mono text-xs text-slate-600 dark:text-slate-300">
                              <ProviderBrandIcon
                                brandKey={modelTheme.brandKey}
                                className="h-3.5 w-3.5"
                              />
                              <span>
                                {modelTheme.interfaceName} ({selectedModelId}) · génération en cours…
                              </span>
                            </div>
                            {streamingContent ? (
                              <MarkdownContent
                                content={streamingContent}
                                proseStyle={modelTheme.proseStyle}
                                accentHex={modelTheme.accentHex}
                              />
                            ) : (
                              <p className="text-sm text-slate-500 dark:text-slate-400">
                                Connexion au modèle…
                              </p>
                            )}
                          </div>
                        </div>
                      )}

                      <div ref={messagesEndRef} />
                    </div>
                  )}
                </div>

                {/* Bottom Composer Dock */}
                {(!isEmptySession || !isHeroCenteredLayout) && (
                  <div
                    className={`mx-auto w-full ${
                      modelTheme.layoutVariant === 'gemini' ? 'max-w-4xl' : 'max-w-3xl'
                    }`}
                  >
                    {chatError && !isEmptySession && (
                      <div
                        role="alert"
                        className="mb-2.5 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
                      >
                        {chatError}
                      </div>
                    )}
                    {composerElement(false)}
                    <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
                      {modelTheme.disclaimerText}
                    </p>
                  </div>
                )}

                {isEmptySession && isHeroCenteredLayout && (
                  <p className="mt-1 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    {modelTheme.disclaimerText}
                  </p>
                )}
              </div>

              {/* Adaptive Split Pane for Artifacts / Canvas */}
              {splitPanelOpen && supportsSplitPanel && (
                <div className="h-full w-full lg:w-[46%]">
                  <ArtifactCanvasPanel
                    artifact={activeArtifact}
                    panelTitle={splitPanelTitle}
                    accentHex={modelTheme.accentHex}
                    isStreaming={isStreaming}
                    onRefineCanvas={(instruction, currentContent) => {
                      void handleSendMessage(
                        `${instruction}\n\n\`\`\`${activeArtifact?.language || 'text'}\n${currentContent}\n\`\`\``,
                      );
                    }}
                    onClose={() => setSplitPanelOpen(false)}
                  />
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Model-Switch Session Confirmation Modal */}
      <SwitchModelModal
        open={Boolean(pendingSwitchModelId)}
        currentModelId={selectedModelId}
        targetModelId={pendingSwitchModelId || selectedModelId}
        targetModelName={pendingTargetModel?.name || pendingSwitchModelId || ''}
        onContinueSession={handleContinueSessionWithModel}
        onStartNewSession={handleStartNewSessionWithModel}
        onCancel={() => setPendingSwitchModelId(null)}
      />
    </div>
  );
}
