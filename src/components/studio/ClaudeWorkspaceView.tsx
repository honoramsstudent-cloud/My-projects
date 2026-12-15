import { useEffect, useMemo, useRef, useState, type ChangeEvent, type RefObject } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ChevronDown,
  Code2,
  Copy,
  Folder,
  GraduationCap,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  PenLine,
  Plug,
  PlusCircle,
  RefreshCw,
  Settings,
  Sparkles,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AIModelDescriptor,
  ConnectorId,
  CustomConnectorSpec,
  GenerationEffortId,
} from '../../shared/models';
import { extractPrimaryArtifact, resolveModelTheme, type ExtractedArtifact } from '../../shared/modelThemes';
import {
  CLAUDE_STARTER_CHIPS,
  getClaudeGreeting,
  loadClaudeProjects,
  saveClaudeProjects,
  type ClaudeProjectRecord,
} from '../../shared/claudeData';
import type { ConversationRecord } from '../../lib/workspaceService';
import { MarkdownContent } from '../MarkdownContent';
import { ArtifactCanvasPanel } from './ArtifactCanvasPanel';
import { ClaudeComposer } from './ClaudeComposer';
import { ClaudeConnectorsModal } from './ClaudeConnectorsModal';
import { ProviderBrandIcon } from './ProviderBrandIcon';

interface SessionMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}

interface ClaudeWorkspaceViewProps {
  models: AIModelDescriptor[];
  activeModelId: string;
  activeModel?: AIModelDescriptor;
  user: User | null;
  userFirstName: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onRequireAuth: () => void;
  onSignOut: () => void;
  onBackToLanding: () => void;
  onSwitchWorkspaceTab: (tab: 'chat' | 'arena' | 'terminal' | 'catalog') => void;
  onRequestModelSwitch: (modelId: string) => void;
  onSelectClaudeModelDirect: (modelId: string) => void;
  conversations: ConversationRecord[];
  activeConvId: string | null;
  onNewConversation: () => void;
  onSelectConversation: (conv: ConversationRecord) => void;
  onDeleteConversation: (convId: string) => void;
  messages: SessionMessage[];
  pendingUserPrompt: string | null;
  streamingContent: string;
  isStreaming: boolean;
  chatError: string | null;
  draftInput: string;
  onChangeDraft: (val: string) => void;
  onSendMessage: (overridePrompt?: string) => void;
  onStopStreaming: () => void;
  onRegenerateIndex: (assistantMsgIndex: number) => void;
  selectedEffortId: GenerationEffortId;
  onSelectEffort: (id: GenerationEffortId) => void;
  activeConnectorIds: ConnectorId[];
  onToggleConnector: (id: ConnectorId) => void;
  directoryState: Record<string, boolean>;
  onToggleDirectoryConnector: (id: string, name: string) => void;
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
  splitPanelOpen: boolean;
  onToggleSplitPanel: () => void;
  activeArtifact: ExtractedArtifact | null;
  onOpenArtifact: (artifact: ExtractedArtifact) => void;
  onCloseSplitPanel: () => void;
}

type ClaudeListSection = 'chats' | 'projects' | 'artifacts' | null;

const CHIP_ICONS = {
  write: PenLine,
  learn: GraduationCap,
  code: Code2,
  life: Home,
  choice: Sparkles,
};

export function ClaudeWorkspaceView({
  models,
  activeModelId,
  activeModel,
  user,
  userFirstName,
  isDark,
  onToggleTheme,
  onRequireAuth,
  onSignOut,
  onBackToLanding,
  onSwitchWorkspaceTab,
  onRequestModelSwitch,
  onSelectClaudeModelDirect,
  conversations,
  activeConvId,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  messages,
  pendingUserPrompt,
  streamingContent,
  isStreaming,
  chatError,
  draftInput,
  onChangeDraft,
  onSendMessage,
  onStopStreaming,
  onRegenerateIndex,
  selectedEffortId,
  onSelectEffort,
  activeConnectorIds,
  onToggleConnector,
  directoryState,
  onToggleDirectoryConnector,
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
  splitPanelOpen,
  onToggleSplitPanel,
  activeArtifact,
  onOpenArtifact,
  onCloseSplitPanel,
}: ClaudeWorkspaceViewProps) {
  const [listSection, setListSection] = useState<ClaudeListSection>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [modelSwitcherOpen, setModelSwitcherOpen] = useState(false);
  const [connectorsModalOpen, setConnectorsModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [projects, setProjects] = useState<ClaudeProjectRecord[]>(() => loadClaudeProjects(user?.uid));
  const [showNewProjectForm, setShowNewProjectForm] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectDesc, setNewProjectDesc] = useState('');

  const toastTimerRef = useRef<number | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);
  const modelSwitcherRef = useRef<HTMLDivElement | null>(null);
  const msgsEndRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  };

  useEffect(() => {
    setProjects(loadClaudeProjects(user?.uid));
  }, [user?.uid]);

  useEffect(() => {
    if (messages.length > 0 || pendingUserPrompt || streamingContent) {
      msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, pendingUserPrompt, streamingContent]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
      if (modelSwitcherRef.current && !modelSwitcherRef.current.contains(e.target as Node)) {
        setModelSwitcherOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const claudeModels = useMemo(
    () => models.filter((m) => resolveModelTheme(m.id).brandKey === 'claude'),
    [models],
  );

  const claudeConversations = useMemo(
    () => conversations.filter((c) => resolveModelTheme(c.modelId).brandKey === 'claude'),
    [conversations],
  );

  const extractedArtifacts = useMemo(() => {
    const found: Array<{ id: string; title: string; artifact: ExtractedArtifact }> = [];
    for (const m of messages) {
      if (m.role !== 'assistant') continue;
      const art = extractPrimaryArtifact(m.content);
      if (art) {
        found.push({ id: m.id, title: art.title, artifact: art });
      }
    }
    if (activeArtifact && !found.some((f) => f.artifact.code === activeArtifact.code)) {
      found.unshift({ id: 'active_art', title: activeArtifact.title, artifact: activeArtifact });
    }
    return found;
  }, [messages, activeArtifact]);

  const greetingText = useMemo(
    () => getClaudeGreeting(new Date().getHours(), userFirstName),
    [userFirstName],
  );

  const isHomeView =
    !listSection && messages.length === 0 && !pendingUserPrompt && !isStreaming;
  const activeConvTitle = useMemo(() => {
    if (listSection === 'chats') return 'Conversations';
    if (listSection === 'projects') return 'Projets';
    if (listSection === 'artifacts') return 'Artefacts';
    if (!activeConvId) return '';
    return conversations.find((c) => c.id === activeConvId)?.title || 'Conversation';
  }, [listSection, activeConvId, conversations]);

  const directoryConnectedCount = Object.values(directoryState).filter(Boolean).length;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast('Copié');
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      showToast('Impossible de copier');
    }
  };

  const handleToggleLike = (id: string) => {
    setLikedIds((prev) => {
      const next = !prev[id];
      showToast(next ? 'Merci pour votre retour' : 'Retour retiré');
      return { ...prev, [id]: next };
    });
  };

  const handleCreateProject = () => {
    const name = newProjectName.trim();
    if (!name) return;
    const item: ClaudeProjectRecord = {
      id: `proj_${Date.now().toString(36)}`,
      name,
      description: newProjectDesc.trim() || `Contexte projet : ${name}`,
      createdAt: Date.now(),
    };
    const next = [item, ...projects];
    setProjects(next);
    saveClaudeProjects(next, user?.uid);
    setNewProjectName('');
    setNewProjectDesc('');
    setShowNewProjectForm(false);
    showToast(`Projet « ${name} » créé`);
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    setProjects(next);
    saveClaudeProjects(next, user?.uid);
    showToast('Projet supprimé');
  };

  const handleOpenProject = (proj: ClaudeProjectRecord) => {
    setListSection(null);
    onNewConversation();
    onChangeAttachedDocument(`Projet : ${proj.name}\n${proj.description}`);
    showToast(`Projet « ${proj.name} » chargé`);
    textareaRef.current?.focus();
  };

  const handleGoHome = () => {
    setListSection(null);
    setSidebarOpen(false);
    onNewConversation();
    window.setTimeout(() => textareaRef.current?.focus(), 40);
  };

  const sidebarContent = (
    <div
      style={{
        backgroundColor: 'var(--cl-side)',
        borderColor: 'var(--cl-line)',
        color: 'var(--cl-text)',
      }}
      className="relative flex h-full w-[272px] flex-col border-r px-2.5 py-3.5"
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between px-2.5 pb-3.5">
        <button
          type="button"
          onClick={handleGoHome}
          className="flex items-center gap-2 font-editorial text-[22px] font-normal tracking-tight cursor-pointer hover:opacity-85"
        >
          <ProviderBrandIcon brandKey="claude" className="h-6 w-6 shrink-0" />
          <span>Claude</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onBackToLanding}
            title="Retour à l’accueil Aetheris"
            aria-label="Retour à l’accueil Aetheris"
            style={{ color: 'var(--cl-muted)' }}
            className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Fermer le menu latéral"
            style={{ color: 'var(--cl-muted)' }}
            className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cl-hover)] lg:hidden cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Primary Sidebar Navigation Buttons (exact match to HTML) */}
      <button
        type="button"
        onClick={handleGoHome}
        style={{ color: 'var(--cl-accent)' }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
      >
        <PlusCircle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span>Nouvelle conversation</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setListSection('chats');
          setSidebarOpen(false);
        }}
        style={listSection === 'chats' ? { backgroundColor: 'var(--cl-hover)' } : undefined}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
      >
        <MessageSquare className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span>Conversations</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setListSection('projects');
          setSidebarOpen(false);
        }}
        style={listSection === 'projects' ? { backgroundColor: 'var(--cl-hover)' } : undefined}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
      >
        <Folder className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span>Projets</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setListSection('artifacts');
          setSidebarOpen(false);
        }}
        style={listSection === 'artifacts' ? { backgroundColor: 'var(--cl-hover)' } : undefined}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
      >
        <Code2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span>Artefacts</span>
      </button>

      <button
        type="button"
        onClick={() => {
          setSidebarOpen(false);
          setConnectorsModalOpen(true);
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
      >
        <Plug className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span>Connecteurs</span>
      </button>

      {/* Récents */}
      <div className="mt-4 flex-1 overflow-y-auto pr-0.5">
        <h2
          className="px-2.5 pb-1.5 text-xs font-medium"
          style={{ color: 'var(--cl-muted)' }}
        >
          Récents
        </h2>
        {!user ? (
          <p className="px-2.5 py-2 text-xs leading-relaxed" style={{ color: 'var(--cl-muted)' }}>
            Connectez-vous pour retrouver vos discussions Claude.
          </p>
        ) : claudeConversations.length === 0 ? (
          <p className="px-2.5 py-2 text-xs" style={{ color: 'var(--cl-muted)' }}>
            Aucune discussion récente.
          </p>
        ) : (
          claudeConversations.map((conv) => {
            const selected = conv.id === activeConvId && !listSection;
            return (
              <div
                key={conv.id}
                style={selected ? { backgroundColor: 'var(--cl-hover)' } : undefined}
                className="group flex items-center justify-between gap-1 rounded-lg px-2.5 py-1.5 transition-colors hover:bg-[var(--cl-hover)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setListSection(null);
                    setSidebarOpen(false);
                    onSelectConversation(conv);
                  }}
                  style={{ color: selected ? 'var(--cl-text)' : 'var(--cl-muted)' }}
                  className="min-w-0 flex-1 truncate text-left text-sm cursor-pointer"
                >
                  {conv.title}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteConversation(conv.id);
                    showToast('Discussion supprimée');
                  }}
                  aria-label={`Supprimer ${conv.title}`}
                  style={{ color: 'var(--cl-muted)' }}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* User Footer + User Popover (#um) */}
      <div ref={userMenuRef} className="relative mt-2 border-t pt-2" style={{ borderColor: 'var(--cl-line)' }}>
        {userMenuOpen && (
          <div
            role="dialog"
            aria-label="Menu utilisateur"
            style={{
              backgroundColor: 'var(--cl-card)',
              borderColor: 'var(--cl-line)',
              color: 'var(--cl-text)',
            }}
            className="absolute bottom-full left-0 z-40 mb-2 w-full min-w-[230px] rounded-[14px] border p-1.5 shadow-xl"
          >
            <button
              type="button"
              role="switch"
              aria-checked={isDark}
              onClick={() => {
                onToggleTheme();
                showToast(isDark ? 'Mode clair activé' : 'Mode sombre activé');
              }}
              className="flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Moon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Mode sombre</span>
              </span>
              <span
                style={{ backgroundColor: isDark ? 'var(--cl-accent)' : 'var(--cl-line)' }}
                className="relative h-[18px] w-8 shrink-0 rounded-full transition-colors"
              >
                <span
                  className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white transition-all ${
                    isDark ? 'left-4' : 'left-0.5'
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false);
                setConnectorsModalOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
            >
              <Settings className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Réglages & Connecteurs</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setUserMenuOpen(false);
                setHelpOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
            >
              <HelpCircle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Aide</span>
            </button>

            <hr className="my-1 border-0 border-t" style={{ borderColor: 'var(--cl-line)' }} />

            {user ? (
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  onSignOut();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
              >
                <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Se déconnecter</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  onRequireAuth();
                }}
                style={{ color: 'var(--cl-accent)' }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-semibold transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
              >
                <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span>Se connecter</span>
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setUserMenuOpen((prev) => !prev)}
          aria-expanded={userMenuOpen}
          className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
        >
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Profil'}
              referrerPolicy="no-referrer"
              className="h-8 w-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <div
              style={{ backgroundColor: 'var(--cl-text)', color: 'var(--cl-bg)' }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-semibold"
            >
              {(userFirstName || user?.email || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{userFirstName || user?.email || 'Compte invité'}</p>
            <small className="block truncate text-xs" style={{ color: 'var(--cl-muted)' }}>
              {user ? 'Compte connecté' : 'Mode aperçu'}
            </small>
          </div>
        </button>
      </div>
    </div>
  );

  return (
    <div className="claude-theme flex h-screen w-full overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden h-full shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex bg-black/40 lg:hidden">
          <div className="h-full shadow-2xl">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Fermer le menu"
            onClick={() => setSidebarOpen(false)}
            className="flex-1"
          />
        </div>
      )}

      {/* Main Claude Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar (.top) preserving Aetheris switcher & tabs + Claude aesthetics */}
        <header
          style={{ borderColor: 'var(--cl-line)' }}
          className="relative z-20 flex min-h-[56px] flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5"
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Menu"
              style={{ color: 'var(--cl-muted)' }}
              className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-lg hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] lg:hidden cursor-pointer"
            >
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {/* Top-Left AI Model Family Switcher */}
            <div ref={modelSwitcherRef} className="relative">
              <button
                type="button"
                id="top-model-switcher-btn"
                aria-haspopup="listbox"
                aria-expanded={modelSwitcherOpen}
                onClick={() => setModelSwitcherOpen((prev) => !prev)}
                style={{
                  borderColor: 'var(--cl-line)',
                  backgroundColor: 'var(--cl-card)',
                  color: 'var(--cl-text)',
                }}
                className="inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
              >
                <ProviderBrandIcon brandKey="claude" className="h-4 w-4 shrink-0" />
                <span className="max-w-[140px] truncate sm:max-w-none">
                  Claude · {activeModel?.name || activeModelId}
                </span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              </button>

              {modelSwitcherOpen && (
                <div
                  role="listbox"
                  aria-label="Choisir un modèle IA"
                  style={{
                    backgroundColor: 'var(--cl-card)',
                    borderColor: 'var(--cl-line)',
                    color: 'var(--cl-text)',
                  }}
                  className="absolute left-0 top-11 z-50 max-h-[70vh] w-[300px] overflow-y-auto rounded-2xl border p-2 shadow-xl"
                >
                  <p
                    className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--cl-muted)' }}
                  >
                    Modèles disponibles ({models.length})
                  </p>
                  <div className="space-y-1">
                    {models.map((m) => {
                      const t = resolveModelTheme(m.id);
                      const isCurrent = m.id === activeModelId;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          role="option"
                          aria-selected={isCurrent}
                          onClick={() => {
                            setModelSwitcherOpen(false);
                            onRequestModelSwitch(m.id);
                          }}
                          style={isCurrent ? { backgroundColor: 'var(--cl-hover)' } : undefined}
                          className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
                        >
                          <ProviderBrandIcon brandKey={t.brandKey} className="mt-0.5 h-4 w-4 shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-semibold">
                                {t.interfaceName} · {m.name}
                              </span>
                              <span
                                className="font-mono text-[10px]"
                                style={{ color: 'var(--cl-muted)' }}
                              >
                                {m.contextWindow}
                              </span>
                            </div>
                            <p className="truncate text-[11px]" style={{ color: 'var(--cl-muted)' }}>
                              {m.tier}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {activeConvTitle && (
              <h3 className="hidden md:block truncate text-[15px] font-medium pl-2">
                {activeConvTitle}
              </h3>
            )}
          </div>

          {/* Aetheris Workspace Tabs */}
          <div
            role="tablist"
            aria-label="Vues du Studio"
            style={{ borderColor: 'var(--cl-line)', backgroundColor: 'var(--cl-side)' }}
            className="flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border p-1"
          >
            {[
              { id: 'chat' as const, label: 'Chat Studio' },
              { id: 'arena' as const, label: 'Arena' },
              { id: 'terminal' as const, label: 'Terminal' },
              { id: 'catalog' as const, label: 'Modèles & Métriques' },
            ].map((tab) => {
              const active = tab.id === 'chat';
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSwitchWorkspaceTab(tab.id)}
                  style={
                    active
                      ? { backgroundColor: 'var(--cl-text)', color: 'var(--cl-bg)' }
                      : { color: 'var(--cl-muted)' }
                  }
                  className="rounded-lg px-3 py-1 text-xs font-medium transition-colors hover:text-[var(--cl-text)] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Right Pill / Artifacts Action */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSplitPanel}
              style={{ borderColor: 'var(--cl-line)', color: 'var(--cl-muted)' }}
              className="rounded-full border px-3 py-1.5 text-[13px] transition-colors hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer whitespace-nowrap"
            >
              {splitPanelOpen ? 'Fermer Artefacts' : 'Artefacts'}
            </button>

            {!user && (
              <button
                type="button"
                onClick={onRequireAuth}
                style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                className="rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                Se connecter
              </button>
            )}
          </div>
        </header>

        {/* Main Content + Optional Artifacts Split Panel */}
        <main className="flex min-h-0 flex-1 gap-3 px-4 pb-3.5 sm:px-5">
          <div
            className={`relative flex min-h-0 min-w-0 flex-1 flex-col items-center ${
              splitPanelOpen ? 'hidden lg:flex lg:w-[54%]' : 'w-full'
            }`}
          >
            {/* 1. LIST VIEWS (Conversations / Projets / Artefacts) */}
            {listSection && (
              <div className="w-full max-w-[720px] flex-1 overflow-y-auto pt-3 pb-6">
                {listSection === 'chats' && (
                  <>
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-[28px] font-normal">Conversations</h2>
                      <button
                        type="button"
                        onClick={handleGoHome}
                        style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                        className="rounded-[9px] px-3.5 py-2 text-sm font-medium hover:bg-[var(--cl-accent-h)] cursor-pointer"
                      >
                        Nouvelle conversation
                      </button>
                    </div>
                    {claudeConversations.length === 0 ? (
                      <p className="text-sm" style={{ color: 'var(--cl-muted)' }}>
                        Aucune conversation Claude enregistrée pour le moment.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {claudeConversations.map((c) => (
                          <div
                            key={c.id}
                            style={{
                              borderColor: 'var(--cl-line)',
                              backgroundColor: 'var(--cl-card)',
                            }}
                            className="flex items-center justify-between gap-2 rounded-lg border px-3.5 py-3 transition-colors hover:bg-[var(--cl-hover)]"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setListSection(null);
                                onSelectConversation(c);
                              }}
                              className="min-w-0 flex-1 text-left text-sm font-medium cursor-pointer"
                            >
                              <p className="truncate">{c.title}</p>
                              <small className="block truncate text-xs" style={{ color: 'var(--cl-muted)' }}>
                                {c.modelId} · {c.lastPreview || 'Ouvrir la discussion'}
                              </small>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteConversation(c.id);
                                showToast('Conversation supprimée');
                              }}
                              aria-label={`Supprimer ${c.title}`}
                              style={{ color: 'var(--cl-muted)' }}
                              className="p-1.5 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {listSection === 'projects' && (
                  <>
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-[28px] font-normal">Projets</h2>
                      <button
                        type="button"
                        onClick={() => setShowNewProjectForm((prev) => !prev)}
                        style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                        className="rounded-[9px] px-3.5 py-2 text-sm font-medium hover:bg-[var(--cl-accent-h)] cursor-pointer"
                      >
                        {showNewProjectForm ? 'Fermer' : 'Nouveau projet'}
                      </button>
                    </div>

                    {showNewProjectForm && (
                      <div
                        style={{
                          borderColor: 'var(--cl-line)',
                          backgroundColor: 'var(--cl-card)',
                        }}
                        className="mb-4 space-y-2.5 rounded-xl border p-4"
                      >
                        <input
                          type="text"
                          value={newProjectName}
                          onChange={(e) => setNewProjectName(e.target.value)}
                          placeholder="Nom du projet (ex: Refonte API Paiements)"
                          aria-label="Nom du projet"
                          style={{
                            borderColor: 'var(--cl-line)',
                            backgroundColor: 'var(--cl-bg)',
                          }}
                          className="h-9 w-full rounded-lg border px-3 text-sm focus:outline-none"
                        />
                        <textarea
                          rows={2}
                          value={newProjectDesc}
                          onChange={(e) => setNewProjectDesc(e.target.value)}
                          placeholder="Instructions ou contexte du projet…"
                          aria-label="Instructions du projet"
                          style={{
                            borderColor: 'var(--cl-line)',
                            backgroundColor: 'var(--cl-bg)',
                          }}
                          className="w-full rounded-lg border p-2.5 text-sm focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={!newProjectName.trim()}
                          onClick={handleCreateProject}
                          style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                          className="rounded-[9px] px-4 py-2 text-sm font-medium disabled:opacity-45 cursor-pointer"
                        >
                          Créer le projet
                        </button>
                      </div>
                    )}

                    {projects.length === 0 ? (
                      <p className="text-sm" style={{ color: 'var(--cl-muted)' }}>
                        Aucun projet enregistré. Créez un projet pour réutiliser son contexte en un
                        clic.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {projects.map((p) => (
                          <div
                            key={p.id}
                            style={{
                              borderColor: 'var(--cl-line)',
                              backgroundColor: 'var(--cl-card)',
                            }}
                            className="flex items-center justify-between gap-2 rounded-lg border px-3.5 py-3 transition-colors hover:bg-[var(--cl-hover)]"
                          >
                            <button
                              type="button"
                              onClick={() => handleOpenProject(p)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <p className="truncate text-sm font-medium">{p.name}</p>
                              <small className="block truncate text-xs" style={{ color: 'var(--cl-muted)' }}>
                                {p.description}
                              </small>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProject(p.id)}
                              aria-label={`Supprimer le projet ${p.name}`}
                              style={{ color: 'var(--cl-muted)' }}
                              className="p-1.5 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {listSection === 'artifacts' && (
                  <>
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-[28px] font-normal">Artefacts</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setListSection(null);
                          if (!activeConnectorIds.includes('artifacts')) {
                            onToggleConnector('artifacts');
                          }
                          onChangeDraft('Crée un Artifact HTML/CSS interactif : ');
                          textareaRef.current?.focus();
                        }}
                        style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                        className="rounded-[9px] px-3.5 py-2 text-sm font-medium hover:bg-[var(--cl-accent-h)] cursor-pointer"
                      >
                        Nouvel artefact
                      </button>
                    </div>
                    {extractedArtifacts.length === 0 ? (
                      <p className="text-sm" style={{ color: 'var(--cl-muted)' }}>
                        Les blocs de code, schémas HTML et composants générés dans vos discussions
                        apparaîtront ici.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {extractedArtifacts.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setListSection(null);
                              onOpenArtifact(item.artifact);
                            }}
                            style={{
                              borderColor: 'var(--cl-line)',
                              backgroundColor: 'var(--cl-card)',
                            }}
                            className="flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-3 text-left transition-colors hover:bg-[var(--cl-hover)] cursor-pointer"
                          >
                            <div>
                              <p className="text-sm font-medium">{item.title}</p>
                              <small className="font-mono text-xs" style={{ color: 'var(--cl-muted)' }}>
                                {item.artifact.language} · {item.artifact.code.split('\n').length}{' '}
                                lignes
                              </small>
                            </div>
                            <span className="text-xs font-semibold" style={{ color: 'var(--cl-accent)' }}>
                              Prévisualiser →
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 2. HOME VIEW (exact match to HTML) */}
            {!listSection && isHomeView && (
              <div className="flex w-full flex-1 flex-col items-center justify-center pb-14">
                {chatError && (
                  <div
                    role="alert"
                    className="mb-4 w-full max-w-[700px] rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
                  >
                    {chatError}
                  </div>
                )}

                <div className="mb-6 flex flex-col items-center gap-2.5 sm:flex-row sm:gap-3.5">
                  <ProviderBrandIcon
                    brandKey="claude"
                    className="claude-spark-go h-[38px] w-[38px] shrink-0"
                  />
                  <h1 className="font-editorial text-[clamp(30px,5vw,42px)] font-normal tracking-tight text-center">
                    {greetingText}
                  </h1>
                </div>

                <ClaudeComposer
                  claudeModels={claudeModels.length > 0 ? claudeModels : models}
                  activeModel={activeModel}
                  onSelectClaudeModel={onSelectClaudeModelDirect}
                  draftInput={draftInput}
                  onChangeDraft={onChangeDraft}
                  onSend={() => onSendMessage()}
                  onStop={onStopStreaming}
                  isStreaming={isStreaming}
                  selectedEffortId={selectedEffortId}
                  onSelectEffort={onSelectEffort}
                  activeConnectorIds={activeConnectorIds}
                  onToggleConnector={onToggleConnector}
                  directoryConnectedCount={directoryConnectedCount}
                  customConnectors={customConnectors}
                  onOpenConnectorsModal={() => setConnectorsModalOpen(true)}
                  selectedStyleId={selectedStyleId}
                  onSelectStyle={onSelectStyle}
                  temperature={temperature}
                  onChangeTemperature={onChangeTemperature}
                  attachedDocument={attachedDocument}
                  attachedDocName={attachedDocName}
                  onChangeAttachedDocument={onChangeAttachedDocument}
                  onClearAttachedDocument={onClearAttachedDocument}
                  fetchedWebTitle={fetchedWebTitle}
                  fetchedWebContext={fetchedWebContext}
                  onFetchWebUrl={onFetchWebUrl}
                  onClearWebContext={onClearWebContext}
                  isFetchingUrl={isFetchingUrl}
                  urlFetchError={urlFetchError}
                  onFileUpload={onFileUpload}
                  onNotify={showToast}
                  textareaRef={textareaRef}
                  fileInputRef={fileInputRef}
                  isHomeView
                />

                {/* 5 Starter Chips (exact match to HTML) */}
                <div className="mt-4.5 flex max-w-[700px] flex-wrap justify-center gap-2">
                  {CLAUDE_STARTER_CHIPS.map((chip) => {
                    const Icon = CHIP_ICONS[chip.id];
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          onChangeDraft(chip.prompt);
                          textareaRef.current?.focus();
                        }}
                        style={{ borderColor: 'var(--cl-line)', color: 'var(--cl-muted)' }}
                        className="inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm transition-colors hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
                      >
                        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                        <span>{chip.label}</span>
                      </button>
                    );
                  })}
                </div>

                <p
                  className="mt-6 text-center text-xs"
                  style={{ color: 'var(--cl-muted)' }}
                >
                  Claude peut faire des erreurs. Vérifiez les informations importantes.
                </p>
              </div>
            )}

            {/* 3. CHAT CONVERSATION VIEW */}
            {!listSection && !isHomeView && (
              <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-end">
                <div className="flex w-full max-w-[720px] flex-1 flex-col gap-4.5 overflow-y-auto px-1 pt-2.5 pb-4">
                  {messages.map((msg, idx) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      {msg.role === 'user' ? (
                        <div
                          style={{ backgroundColor: 'var(--cl-hover)', color: 'var(--cl-text)' }}
                          className="max-w-[85%] rounded-2xl px-4 py-2.5 text-[15.5px] leading-relaxed whitespace-pre-wrap"
                        >
                          {msg.content}
                        </div>
                      ) : (
                        <div className="w-full max-w-[92%]">
                          <div className="font-editorial text-[16.5px] leading-relaxed">
                            <MarkdownContent
                              content={msg.content}
                              proseStyle="editorial"
                              accentHex="#C96442"
                              panelLabel="Artifacts"
                              onOpenArtifact={onOpenArtifact}
                            />
                          </div>
                          {/* Message Actions (.acts): Copy, Thumbs Up, Regenerate */}
                          <div className="mt-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.content)}
                              aria-label="Copier"
                              style={{ color: 'var(--cl-muted)' }}
                              className="grid h-[30px] w-[30px] place-items-center rounded-lg hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
                            >
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLike(msg.id)}
                              aria-label="Utile"
                              aria-pressed={Boolean(likedIds[msg.id])}
                              style={{
                                color: likedIds[msg.id] ? 'var(--cl-accent)' : 'var(--cl-muted)',
                              }}
                              className="grid h-[30px] w-[30px] place-items-center rounded-lg hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
                            >
                              <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={isStreaming}
                              onClick={() => onRegenerateIndex(idx)}
                              aria-label="Régénérer"
                              style={{ color: 'var(--cl-muted)' }}
                              className="grid h-[30px] w-[30px] place-items-center rounded-lg hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] disabled:opacity-40 cursor-pointer"
                            >
                              <RefreshCw className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {copiedId === msg.id && (
                              <span className="text-[11px]" style={{ color: 'var(--cl-accent)' }}>
                                Copié
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {pendingUserPrompt && (
                    <div className="flex justify-end">
                      <div
                        style={{ backgroundColor: 'var(--cl-hover)', color: 'var(--cl-text)' }}
                        className="max-w-[85%] rounded-2xl px-4 py-2.5 text-[15.5px] leading-relaxed whitespace-pre-wrap"
                      >
                        {pendingUserPrompt}
                      </div>
                    </div>
                  )}

                  {(isStreaming || streamingContent) && (
                    <div className="max-w-[92%] font-editorial text-[16.5px] leading-relaxed">
                      {streamingContent ? (
                        <MarkdownContent
                          content={streamingContent}
                          proseStyle="editorial"
                          accentHex="#C96442"
                        />
                      ) : (
                        <span className="text-sm" style={{ color: 'var(--cl-muted)' }}>
                          Claude réfléchit…
                        </span>
                      )}
                    </div>
                  )}
                  <div ref={msgsEndRef} />
                </div>

                {chatError && (
                  <div
                    role="alert"
                    className="mb-2 w-full max-w-[700px] rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs text-red-700 dark:text-red-300"
                  >
                    {chatError}
                  </div>
                )}

                <ClaudeComposer
                  claudeModels={claudeModels.length > 0 ? claudeModels : models}
                  activeModel={activeModel}
                  onSelectClaudeModel={onSelectClaudeModelDirect}
                  draftInput={draftInput}
                  onChangeDraft={onChangeDraft}
                  onSend={() => onSendMessage()}
                  onStop={onStopStreaming}
                  isStreaming={isStreaming}
                  selectedEffortId={selectedEffortId}
                  onSelectEffort={onSelectEffort}
                  activeConnectorIds={activeConnectorIds}
                  onToggleConnector={onToggleConnector}
                  directoryConnectedCount={directoryConnectedCount}
                  customConnectors={customConnectors}
                  onOpenConnectorsModal={() => setConnectorsModalOpen(true)}
                  selectedStyleId={selectedStyleId}
                  onSelectStyle={onSelectStyle}
                  temperature={temperature}
                  onChangeTemperature={onChangeTemperature}
                  attachedDocument={attachedDocument}
                  attachedDocName={attachedDocName}
                  onChangeAttachedDocument={onChangeAttachedDocument}
                  onClearAttachedDocument={onClearAttachedDocument}
                  fetchedWebTitle={fetchedWebTitle}
                  fetchedWebContext={fetchedWebContext}
                  onFetchWebUrl={onFetchWebUrl}
                  onClearWebContext={onClearWebContext}
                  isFetchingUrl={isFetchingUrl}
                  urlFetchError={urlFetchError}
                  onFileUpload={onFileUpload}
                  onNotify={showToast}
                  textareaRef={textareaRef}
                  fileInputRef={fileInputRef}
                  isHomeView={false}
                />

                <p className="mt-2.5 text-center text-xs" style={{ color: 'var(--cl-muted)' }}>
                  Claude peut faire des erreurs. Vérifiez les informations importantes.
                </p>
              </div>
            )}
          </div>

          {/* Artifacts Split Panel */}
          {splitPanelOpen && (
            <div className="h-full w-full lg:w-[46%]">
              <ArtifactCanvasPanel
                artifact={activeArtifact}
                panelTitle="Artifacts"
                accentHex="#C96442"
                isStreaming={isStreaming}
                onRefineCanvas={(instruction, currentContent) => {
                  onSendMessage(
                    `${instruction}\n\n\`\`\`${activeArtifact?.language || 'text'}\n${currentContent}\n\`\`\``,
                  );
                }}
                onClose={onCloseSplitPanel}
              />
            </div>
          )}
        </main>
      </div>

      {/* Claude Connectors Directory Modal */}
      <ClaudeConnectorsModal
        open={connectorsModalOpen}
        onClose={() => setConnectorsModalOpen(false)}
        directoryState={directoryState}
        onToggleDirectoryConnector={(id, name) => {
          const wasOn = Boolean(directoryState[id]);
          onToggleDirectoryConnector(id, name);
          showToast(`${name} ${wasOn ? 'déconnecté' : 'connecté'}`);
        }}
        activeConnectorIds={activeConnectorIds}
        onToggleStudioConnector={onToggleConnector}
        customConnectors={customConnectors}
        onToggleCustomConnector={onToggleCustomConnector}
        onAddCustomConnector={onAddCustomConnector}
        onDeleteCustomConnector={onDeleteCustomConnector}
      />

      {/* Quick Help Modal */}
      {helpOpen && (
        <div
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setHelpOpen(false);
          }}
          className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Aide Claude"
            style={{
              backgroundColor: 'var(--cl-card)',
              borderColor: 'var(--cl-line)',
              color: 'var(--cl-text)',
            }}
            className="w-full max-w-md rounded-2xl border p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3">
              <h2 className="font-editorial text-xl">Raccourcis & Outils Claude</h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Fermer l’aide"
                style={{ color: 'var(--cl-muted)' }}
                className="p-1 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="space-y-2 text-sm" style={{ color: 'var(--cl-muted)' }}>
              <li>
                <strong style={{ color: 'var(--cl-text)' }}>+</strong> : importer fichiers, coller
                une capture ou URL, activer la recherche Web et Workspace.
              </li>
              <li>
                <strong style={{ color: 'var(--cl-text)' }}>Options</strong> : régler l’effort
                (Faible à Ultra), la réflexion étendue, le style et la température.
              </li>
              <li>
                <strong style={{ color: 'var(--cl-text)' }}>Connecteurs</strong> : activer les
                connecteurs intégrés et vos connecteurs URL/GitHub/API personnalisés.
              </li>
              <li>
                <strong style={{ color: 'var(--cl-text)' }}>Entrée</strong> : envoyer (Maj+Entrée
                pour un saut de ligne).
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* Toast Notification (#toast) */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          style={{ backgroundColor: 'var(--cl-text)', color: 'var(--cl-bg)' }}
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-[10px] px-4 py-2.5 text-sm shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
