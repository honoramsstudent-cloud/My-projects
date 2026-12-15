import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  estimateTokenCount,
  sanitizeConversationTitle,
  type AIModelDescriptor,
  type ChatTurnInput,
  type CustomConnectorSpec,
} from '../shared/models';

export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  preferredModel: string;
  totalRequests: number;
  totalTokens: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConversationRecord {
  id: string;
  ownerId: string;
  title: string;
  modelId: string;
  systemPrompt: string;
  temperature: number;
  messageCount: number;
  lastPreview: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ChatMessageRecord {
  id: string;
  ownerId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  createdAt?: Timestamp;
}

export interface UsageLogRecord {
  id: string;
  ownerId: string;
  modelId: string;
  mode: 'chat' | 'arena';
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  createdAt?: Timestamp;
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function generateDocId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${randomPart}`.slice(0, 64);
}

export async function fetchModelsCatalog(refresh = false): Promise<{
  models: AIModelDescriptor[];
  liveSync: boolean;
}> {
  const res = await fetch(`/api/models${refresh ? '?refresh=1' : ''}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Impossible de charger la liste des modèles.');
  }
  const data = (await res.json()) as { models: AIModelDescriptor[]; liveSync: boolean };
  return {
    models: Array.isArray(data.models) ? data.models : [],
    liveSync: Boolean(data.liveSync),
  };
}

const profileEnsurePromises = new Map<string, Promise<UserProfileRecord>>();

export function ensureUserProfile(
  user: User,
  defaultModelId: string,
): Promise<UserProfileRecord> {
  const existing = profileEnsurePromises.get(user.uid);
  if (existing) return existing;

  const task = (async () => {
    const userPath = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        const displayName = clampString(
          user.displayName || user.email?.split('@')[0] || 'Utilisateur',
          120,
        );
        const email = clampString(user.email || `${user.uid}@user.local`, 320);
        const photoURL = user.photoURL ? clampString(user.photoURL, 1000) : undefined;

        const payload: Record<string, unknown> = {
          uid: user.uid,
          email,
          displayName,
          preferredModel: clampString(defaultModelId, 100),
          totalRequests: 0,
          totalTokens: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (photoURL) {
          payload.photoURL = photoURL;
        }

        await setDoc(ref, payload);
        return {
          uid: user.uid,
          email,
          displayName,
          photoURL,
          preferredModel: defaultModelId,
          totalRequests: 0,
          totalTokens: 0,
        };
      }

      return snap.data() as UserProfileRecord;
    } catch (error) {
      profileEnsurePromises.delete(user.uid);
      console.warn('Non-fatal user profile sync error:', error);
      return {
        uid: user.uid,
        email: user.email || '',
        displayName: user.displayName || 'Utilisateur',
        preferredModel: defaultModelId,
        totalRequests: 0,
        totalTokens: 0,
      };
    }
  })();

  profileEnsurePromises.set(user.uid, task);
  return task;
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfileRecord | null) => void,
) {
  return onSnapshot(
    doc(db, 'users', uid),
    (snapshot) => {
      onData(snapshot.exists() ? (snapshot.data() as UserProfileRecord) : null);
    },
    (error) => {
      console.warn('Non-fatal profile listener error:', error);
    },
  );
}

export function subscribeConversations(
  uid: string,
  onData: (items: ConversationRecord[]) => void,
) {
  const path = `users/${uid}/conversations`;
  const q = query(
    collection(db, 'users', uid, 'conversations'),
    orderBy('updatedAt', 'desc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ConversationRecord, 'id'>),
      }));
      onData(rows);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeMessages(
  uid: string,
  conversationId: string,
  onData: (items: ChatMessageRecord[]) => void,
) {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessageRecord, 'id'>),
      }));
      onData(rows);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path),
  );
}

export function subscribeUsageLogs(
  uid: string,
  onData: (items: UsageLogRecord[]) => void,
) {
  const q = query(
    collection(db, 'users', uid, 'usageLogs'),
    orderBy('createdAt', 'desc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<UsageLogRecord, 'id'>),
      }));
      onData(rows);
    },
    (error) => {
      console.warn('Non-fatal usage logs listener error:', error);
    },
  );
}

export async function createConversation(params: {
  uid: string;
  conversationId?: string;
  modelId: string;
  title?: string;
  systemPrompt?: string;
  temperature?: number;
}): Promise<string> {
  const convId = params.conversationId || generateDocId('conv');
  const path = `users/${params.uid}/conversations/${convId}`;
  try {
    const pendingProfile = profileEnsurePromises.get(params.uid);
    if (pendingProfile) {
      await pendingProfile;
    }
    await setDoc(doc(db, 'users', params.uid, 'conversations', convId), {
      ownerId: params.uid,
      title: clampString(params.title || 'Nouvelle conversation', 160),
      modelId: clampString(params.modelId, 100),
      systemPrompt: clampString(params.systemPrompt || '', 4000),
      temperature: Math.min(2, Math.max(0, params.temperature ?? 0.7)),
      messageCount: 0,
      lastPreview: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return convId;
  } catch (error) {
    console.warn('Non-fatal conversation create error:', path, error);
    return convId;
  }
}

export async function updateConversationSettings(params: {
  uid: string;
  conversationId: string;
  modelId: string;
  systemPrompt: string;
  temperature: number;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', params.uid, 'conversations', params.conversationId), {
      modelId: clampString(params.modelId, 100),
      systemPrompt: clampString(params.systemPrompt, 4000),
      temperature: Math.min(2, Math.max(0, params.temperature)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Non-fatal conversation settings update error:', error);
  }
}

export async function renameConversation(
  uid: string,
  conversationId: string,
  title: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      title: clampString(title || 'Conversation', 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Non-fatal rename error:', error);
  }
}

export async function deleteConversation(uid: string, conversationId: string): Promise<void> {
  try {
    const msgsSnap = await getDocs(
      query(collection(db, 'users', uid, 'conversations', conversationId, 'messages'), limit(100)),
    );
    if (!msgsSnap.empty) {
      const batch = writeBatch(db);
      msgsSnap.docs.forEach((msgDoc) => batch.delete(msgDoc.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', uid, 'conversations', conversationId));
  } catch (error) {
    console.warn('Non-fatal delete conversation error:', error);
  }
}

export async function persistChatTurn(params: {
  uid: string;
  conversationId: string;
  userPrompt: string;
  assistantReply: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  currentMessageCount: number;
  shouldUpdateTitle: boolean;
  isNewConversation?: boolean;
  systemPrompt?: string;
  temperature?: number;
}): Promise<void> {
  const userMsgId = generateDocId('msg');
  const assistantMsgId = generateDocId('msg');
  const logId = generateDocId('log');

  const convRef = doc(db, 'users', params.uid, 'conversations', params.conversationId);
  const userMsgRef = doc(
    db,
    'users',
    params.uid,
    'conversations',
    params.conversationId,
    'messages',
    userMsgId,
  );
  const assistantMsgRef = doc(
    db,
    'users',
    params.uid,
    'conversations',
    params.conversationId,
    'messages',
    assistantMsgId,
  );
  const logRef = doc(db, 'users', params.uid, 'usageLogs', logId);
  const userRef = doc(db, 'users', params.uid);

  const totalTokens = Math.max(0, params.promptTokens + params.completionTokens);

  try {
    const pendingProfile = profileEnsurePromises.get(params.uid);
    if (pendingProfile) {
      await pendingProfile;
    }

    if (params.isNewConversation) {
      await setDoc(convRef, {
        ownerId: params.uid,
        title: clampString(sanitizeConversationTitle(params.userPrompt), 160),
        modelId: clampString(params.modelId, 100),
        systemPrompt: clampString(params.systemPrompt || '', 4000),
        temperature: Math.min(2, Math.max(0, params.temperature ?? 0.7)),
        messageCount: 0,
        lastPreview: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await setDoc(userMsgRef, {
      ownerId: params.uid,
      conversationId: params.conversationId,
      role: 'user',
      content: clampString(params.userPrompt, 32000),
      modelId: clampString(params.modelId, 100),
      promptTokens: params.promptTokens,
      completionTokens: 0,
      latencyMs: 0,
      createdAt: serverTimestamp(),
    });

    await setDoc(assistantMsgRef, {
      ownerId: params.uid,
      conversationId: params.conversationId,
      role: 'assistant',
      content: clampString(params.assistantReply || ' ', 32000),
      modelId: clampString(params.modelId, 100),
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      createdAt: serverTimestamp(),
    });

    const convUpdate: Record<string, unknown> = {
      messageCount: Math.min(10000, params.currentMessageCount + 2),
      lastPreview: clampString(params.assistantReply.replace(/\s+/g, ' '), 280),
      modelId: clampString(params.modelId, 100),
      updatedAt: serverTimestamp(),
    };
    if (params.shouldUpdateTitle) {
      convUpdate.title = clampString(sanitizeConversationTitle(params.userPrompt), 160);
    }
    await updateDoc(convRef, convUpdate);

    await setDoc(logRef, {
      ownerId: params.uid,
      modelId: clampString(params.modelId, 100),
      mode: 'chat',
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      totalTokens,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      createdAt: serverTimestamp(),
    });

    await updateDoc(userRef, {
      totalRequests: increment(1),
      totalTokens: increment(totalTokens),
      preferredModel: clampString(params.modelId, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Non-fatal persistChatTurn error:', error);
  }
}

export async function recordUsageLog(params: {
  uid: string;
  modelId: string;
  mode: 'chat' | 'arena';
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}): Promise<void> {
  const logId = generateDocId('log');
  const totalTokens = Math.max(0, params.promptTokens + params.completionTokens);
  try {
    const pendingProfile = profileEnsurePromises.get(params.uid);
    if (pendingProfile) {
      await pendingProfile;
    }
    await setDoc(doc(db, 'users', params.uid, 'usageLogs', logId), {
      ownerId: params.uid,
      modelId: clampString(params.modelId, 100),
      mode: params.mode,
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      totalTokens,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'users', params.uid), {
      totalRequests: increment(1),
      totalTokens: increment(totalTokens),
      preferredModel: clampString(params.modelId, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Non-fatal telemetry log error:', error);
  }
}

export async function recordArenaUsage(params: {
  uid: string;
  modelId: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}): Promise<void> {
  return recordUsageLog({ ...params, mode: 'arena' });
}

function formatStreamOutput(reasoning: string, content: string, isDone: boolean): string {
  const cleanReasoning = reasoning.trim();
  const cleanContent = content.trim();
  if (!cleanReasoning) return content;
  if (content.includes('<think>')) return content;
  if (!cleanContent && isDone) {
    return cleanReasoning;
  }
  if (!cleanContent && !isDone) {
    return `<think>\n${cleanReasoning}`;
  }
  return `<think>\n${cleanReasoning}\n</think>\n\n${content}`;
}

export async function fetchUrlConnector(params: {
  idToken: string;
  url: string;
}): Promise<{ title: string; url: string; text: string }> {
  const response = await fetch('/api/fetch-url', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({ url: params.url }),
  });

  const json = (await response.json()) as {
    title?: string;
    url?: string;
    text?: string;
    error?: string;
  };
  if (!response.ok || !json.text) {
    throw new Error(json.error || 'Impossible de récupérer le contenu de cette URL.');
  }
  return {
    title: json.title || params.url,
    url: json.url || params.url,
    text: json.text,
  };
}

export function loadCustomConnectors(uid?: string): CustomConnectorSpec[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`aetheris_custom_connectors_${uid || 'anon'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CustomConnectorSpec => {
        if (!item || typeof item !== 'object') return false;
        const obj = item as Record<string, unknown>;
        return (
          typeof obj.id === 'string' &&
          typeof obj.name === 'string' &&
          (obj.kind === 'url' || obj.kind === 'context')
        );
      })
      .slice(0, 12);
  } catch {
    return [];
  }
}

export function saveCustomConnectors(items: CustomConnectorSpec[], uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `aetheris_custom_connectors_${uid || 'anon'}`,
      JSON.stringify(items.slice(0, 12)),
    );
  } catch {
    // ignore storage quota errors
  }
}

export async function fetchLiveConnector(params: {
  idToken: string;
  kind: 'workspace' | 'github' | 'rest_api' | 'web_page';
  target?: string;
}): Promise<{ title: string; text: string }> {
  const response = await fetch('/api/connector', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({ kind: params.kind, target: params.target || '' }),
  });
  const json = (await response.json().catch(() => ({}))) as {
    title?: string;
    text?: string;
    error?: string;
  };
  if (!response.ok || !json.text) {
    throw new Error(json.error || 'Connecteur indisponible.');
  }
  return { title: json.title || params.kind, text: json.text };
}

export async function streamChatCompletion(params: {
  idToken: string;
  model: string;
  messages: ChatTurnInput[];
  temperature: number;
  maxTokens: number;
  reasoningEffort?: 'minimal' | 'low' | 'medium' | 'high';
  webSearch?: boolean;
  includeWorkspace?: boolean;
  customConnectors?: CustomConnectorSpec[];
  onToken: (accumulatedText: string) => void;
  signal?: AbortSignal;
}): Promise<{
  content: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}> {
  const startedAt = performance.now();
  const activeCustom = (params.customConnectors || [])
    .filter((c) => c.enabled)
    .slice(0, 6)
    .map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      targetUrl: c.targetUrl,
      instructions: c.instructions,
    }));

  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.idToken}`,
    },
    body: JSON.stringify({
      model: params.model,
      messages: params.messages,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
      reasoning_effort: params.reasoningEffort || 'medium',
      web_search: params.webSearch !== false,
      include_workspace: Boolean(params.includeWorkspace),
      custom_connectors: activeCustom,
      stream: true,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    let message = `Erreur serveur (${response.status})`;
    try {
      const errJson = (await response.json()) as { error?: string };
      if (errJson?.error) message = errJson.error;
    } catch {
      // ignore parse error
    }
    throw new Error(message);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = (await response.json()) as {
      choices?: Array<{
        text?: string;
        message?: { content?: string; reasoning?: string; reasoning_content?: string };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const c0 = json.choices?.[0];
    const msg = c0?.message;
    const rawContent = msg?.content || c0?.text || '';
    const rawReasoning = msg?.reasoning || msg?.reasoning_content || '';
    const content = formatStreamOutput(rawReasoning, rawContent, true);
    params.onToken(content);
    const promptTokens =
      json.usage?.prompt_tokens ??
      params.messages.reduce((sum, m) => sum + estimateTokenCount(m.content), 0);
    const completionTokens = json.usage?.completion_tokens ?? estimateTokenCount(content);
    return {
      content,
      promptTokens,
      completionTokens,
      latencyMs: Math.round(performance.now() - startedAt),
    };
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('Flux de réponse indisponible.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let reasoningAccum = '';
  let contentAccum = '';
  let promptTokens = params.messages.reduce((sum, m) => sum + estimateTokenCount(m.content), 0);
  let completionTokens = 0;

  let rafId: number | null = null;
  let dirtyToken = false;

  const scheduleTokenFlush = () => {
    if (dirtyToken) return;
    dirtyToken = true;
    const flush = () => {
      dirtyToken = false;
      rafId = null;
      params.onToken(formatStreamOutput(reasoningAccum, contentAccum, false));
    };
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(flush);
    } else {
      flush();
    }
  };

  const processSseLine = (rawLine: string) => {
    const line = rawLine.trim();
    if (!line || !line.startsWith('data:')) return;
    const dataStr = line.slice(5).trim();
    if (dataStr === '[DONE]') return;

    try {
      const parsed = JSON.parse(dataStr) as {
        error?: string;
        choices?: Array<{
          text?: string;
          delta?: {
            content?: string;
            text?: string;
            reasoning?: string;
            reasoning_content?: string;
            thinking?: string;
          };
          message?: {
            content?: string;
            reasoning?: string;
            reasoning_content?: string;
          };
        }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      if (parsed.error) {
        throw new Error(parsed.error);
      }
      const c0 = parsed.choices?.[0];
      const deltaObj = c0?.delta ?? c0?.message;
      const reasoningDelta =
        deltaObj?.reasoning ??
        deltaObj?.reasoning_content ??
        (deltaObj && 'thinking' in deltaObj ? deltaObj.thinking : '') ??
        '';
      const contentDelta =
        deltaObj?.content ??
        (deltaObj && 'text' in deltaObj ? deltaObj.text : '') ??
        c0?.text ??
        '';
      if (reasoningDelta) {
        reasoningAccum += reasoningDelta;
      }
      if (contentDelta) {
        contentAccum += contentDelta;
      }
      if (reasoningDelta || contentDelta) {
        scheduleTokenFlush();
      }
      if (parsed.usage?.prompt_tokens) promptTokens = parsed.usage.prompt_tokens;
      if (parsed.usage?.completion_tokens) completionTokens = parsed.usage.completion_tokens;
    } catch (err) {
      if (err instanceof Error && !err.message.includes('JSON')) {
        throw err;
      }
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      processSseLine(rawLine);
    }
  }

  buffer += decoder.decode();
  if (buffer.trim()) {
    for (const rem of buffer.split('\n')) {
      processSseLine(rem);
    }
  }

  if (rafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }

  const finalOutput = formatStreamOutput(reasoningAccum, contentAccum, true);
  if (finalOutput) {
    params.onToken(finalOutput);
  }
  if (!completionTokens) {
    completionTokens = estimateTokenCount(finalOutput);
  }

  return {
    content: finalOutput,
    promptTokens,
    completionTokens,
    latencyMs: Math.round(performance.now() - startedAt),
  };
}

export interface PendingAgentTool {
  id: string;
  name: 'bash' | 'str_replace_based_edit_tool' | 'install_skill';
  input: Record<string, unknown>;
  summary: string;
  safetyViolation: string | null;
}

export interface AgentExecutedToolLog {
  id: string;
  name: string;
  summary: string;
  decision: 'approved' | 'denied' | 'blocked';
  ok: boolean;
  output: string;
  timedOut?: boolean;
  truncated?: boolean;
}

export interface WebSearchCitation {
  title: string;
  url: string;
}

export interface WorkspaceFileEntry {
  path: string;
  size: number;
}

export interface InstalledSkillInfo {
  slug: string;
  name: string;
  description: string;
  path: string;
  excerpt: string;
}

export interface AgentTurnResponse {
  sessionId: string;
  status: 'awaiting_approval' | 'completed' | 'max_turns_reached';
  model: string;
  backend: 'anthropic' | 'gateway';
  turnCount: number;
  maxTurns: number;
  assistantText: string;
  webCitations: WebSearchCitation[];
  pendingTools: PendingAgentTool[];
  executedTools: AgentExecutedToolLog[];
  files: WorkspaceFileEntry[];
  installedSkills: InstalledSkillInfo[];
}

async function postAgentRequest<T>(idToken: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/agent', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Erreur Terminal Agent (${response.status}).`);
  }
  return data;
}

export function fetchAgentWorkspaceFiles(idToken: string): Promise<{
  files: WorkspaceFileEntry[];
  installedSkills: InstalledSkillInfo[];
  anthropicConfigured: boolean;
  gatewayConfigured: boolean;
}> {
  return postAgentRequest(idToken, { action: 'workspace_files' });
}

export function readAgentWorkspaceFile(
  idToken: string,
  filePath: string,
): Promise<{ path: string; content: string }> {
  return postAgentRequest(idToken, { action: 'read_file', path: filePath });
}

export function startAgentTerminalTurn(params: {
  idToken: string;
  prompt: string;
  model?: string;
  sessionId?: string;
  effort?: 'low' | 'medium' | 'high';
  customConnectors?: CustomConnectorSpec[];
}): Promise<AgentTurnResponse> {
  const activeCustom = (params.customConnectors || [])
    .filter((c) => c.enabled)
    .slice(0, 6)
    .map((c) => ({
      id: c.id,
      name: c.name,
      kind: c.kind,
      targetUrl: c.targetUrl,
      instructions: c.instructions,
    }));

  return postAgentRequest(params.idToken, {
    action: 'start',
    prompt: params.prompt,
    model: params.model,
    sessionId: params.sessionId,
    effort: params.effort || 'low',
    customConnectors: activeCustom,
  });
}

export function proposeSkillInstallTurn(params: {
  idToken: string;
  model?: string;
  sourceUrl?: string;
  skillMarkdown?: string;
  skillName?: string;
}): Promise<AgentTurnResponse> {
  return postAgentRequest(params.idToken, {
    action: 'install_skill',
    model: params.model,
    sourceUrl: params.sourceUrl,
    skillMarkdown: params.skillMarkdown,
    skillName: params.skillName,
  });
}

export function submitAgentToolDecisions(params: {
  idToken: string;
  sessionId: string;
  model?: string;
  decisions: Record<string, 'approve' | 'deny'>;
}): Promise<AgentTurnResponse> {
  return postAgentRequest(params.idToken, {
    action: 'decide',
    sessionId: params.sessionId,
    model: params.model,
    decisions: params.decisions,
  });
}

