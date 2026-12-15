import crypto from 'node:crypto';
import fs from 'node:fs';
import {
  executeEditorTool,
  executeSandboxedBash,
  listWorkspaceFiles,
  resolveWorkspacePath,
  validateBashCommand,
  type WorkspaceFileEntry,
} from './agentSandbox.ts';
import {
  executeInstallSkillTool,
  listInstalledWorkspaceSkills,
  parseGitHubSkillUrl,
  type InstalledSkillInfo,
} from './skillInstaller.ts';
import { fetchSafePublicUrl, searchLiveWeb } from './webAccess.ts';
import {
  fetchGitHubConnectorData,
  fetchRestApiConnectorData,
  resolveDynamicConnectorContexts,
  type CustomConnectorPayload,
} from './connectorService.ts';

export const DEFAULT_ANTHROPIC_AGENT_MODEL = 'claude-fable-5-2';
export const AGENT_MAX_TURNS = 15;

export interface AgentGatewayTarget {
  baseUrl: string;
  apiKey: string;
}

export interface AnthropicContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
}

export interface OpenAIToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export type OpenAIAgentMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: OpenAIToolCall[] }
  | { role: 'tool'; tool_call_id: string; name?: string; content: string };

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

interface AgentSession {
  id: string;
  ownerUid: string;
  modelId: string;
  backend: 'anthropic' | 'gateway';
  effort: 'low' | 'medium' | 'high';
  connectorSummary: string;
  anthropicMessages: Array<{ role: 'user' | 'assistant'; content: string | AnthropicContentBlock[] }>;
  openaiMessages: OpenAIAgentMessage[];
  pendingTools: PendingAgentTool[];
  turnsUsed: number;
  undoMap: Map<string, string[]>;
  updatedAt: number;
}

const sessions = new Map<string, AgentSession>();
const SESSION_TTL_MS = 60 * 60 * 1000;

function cleanupExpiredSessions() {
  const cutoff = Date.now() - SESSION_TTL_MS;
  for (const [id, sess] of sessions.entries()) {
    if (sess.updatedAt < cutoff) {
      sessions.delete(id);
    }
  }
}

function buildAgentSystemPrompt(extraConnectorSummary = ''): string {
  const installedSkills = listInstalledWorkspaceSkills();
  const skillsSection =
    installedSkills.length > 0
      ? [
          '',
          'Skills actuellement installés dans workspace/.claude/skills/ :',
          ...installedSkills.map(
            (s) => `- ${s.name} (${s.path}) : ${s.description}\n  Aperçu : ${s.excerpt.slice(0, 260)}`,
          ),
        ].join('\n')
      : '';

  return [
    'Tu es un agent d’ingénierie IA connecté à un terminal sécurisé, à Internet et aux connecteurs externes.',
    'Capacités disponibles :',
    '1. Lire et modifier des fichiers dans workspace/ via str_replace_based_edit_tool (view, create, str_replace, insert, undo_edit).',
    '2. Exécuter des commandes, installer des packages (npm/pip/etc.) et déboguer du code dans workspace/ via bash.',
    '3. Installer des skills envoyés par l’utilisateur (URL GitHub https://github.com/... ou contenu SKILL.md) dans workspace/.claude/skills/ via install_skill.',
    '4. Rechercher sur Internet en temps réel via web_search / fetch_url et interroger des dépôts GitHub ou API REST publiques via connector_fetch.',
    'Règles strictes : utilise uniquement des chemins relatifs dans workspace/ (jamais sudo, jamais .., jamais de chemin hors de workspace/). Sois concis et efficace.',
    'Si l’utilisateur t’envoie un lien GitHub de skill ou te demande d’installer un skill, appelle install_skill avec source_url ou skill_markdown.',
    skillsSection,
    extraConnectorSummary ? `\nConnecteurs actifs :\n${extraConnectorSummary}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function summarizeToolInput(name: string, input: Record<string, unknown>): string {
  if (name === 'bash') {
    return typeof input.command === 'string' ? input.command : 'Commande bash';
  }
  if (name === 'install_skill') {
    const src = typeof input.source_url === 'string' ? input.source_url : '';
    const slug = typeof input.skill_name === 'string' ? input.skill_name : '';
    return src ? `Installer skill ${src}` : `Installer skill ${slug || 'SKILL.md'}`;
  }
  const cmd = typeof input.command === 'string' ? input.command : 'edit';
  const filePath = typeof input.path === 'string' ? input.path : '';
  return `${cmd} ${filePath}`.trim();
}

function checkToolSafety(name: string, input: Record<string, unknown>): string | null {
  if (name === 'bash') {
    const cmd = typeof input.command === 'string' ? input.command : '';
    const check = validateBashCommand(cmd);
    return check.ok ? null : check.error;
  }
  if (name === 'str_replace_based_edit_tool') {
    const filePath = typeof input.path === 'string' ? input.path : '';
    const check = resolveWorkspacePath(filePath);
    return check.ok ? null : check.error;
  }
  if (name === 'install_skill') {
    const src = typeof input.source_url === 'string' ? input.source_url.trim() : '';
    const md = typeof input.skill_markdown === 'string' ? input.skill_markdown.trim() : '';
    if (src) {
      const parsed = parseGitHubSkillUrl(src);
      return parsed.ok ? null : parsed.error;
    }
    if (!md) {
      return 'Fournissez une URL GitHub https://github.com/... ou le contenu Markdown du skill.';
    }
    return null;
  }
  return `Outil non reconnu : ${name}`;
}

function extractTextAndWebCitations(blocks: AnthropicContentBlock[]): {
  text: string;
  citations: WebSearchCitation[];
} {
  const texts: string[] = [];
  const citations: WebSearchCitation[] = [];
  const seenUrls = new Set<string>();

  for (const block of blocks) {
    if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
      texts.push(block.text.trim());
    }
    if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
      for (const item of block.content as Array<{ url?: string; title?: string }>) {
        if (item && typeof item.url === 'string' && !seenUrls.has(item.url)) {
          seenUrls.add(item.url);
          citations.push({
            url: item.url,
            title: typeof item.title === 'string' && item.title.trim() ? item.title : item.url,
          });
        }
      }
    }
  }

  return { text: texts.join('\n\n'), citations };
}

async function callAnthropicMessages(
  apiKey: string,
  modelId: string,
  messages: AgentSession['anthropicMessages'],
  connectorSummary = '',
): Promise<{
  stop_reason: string;
  content: AnthropicContentBlock[];
}> {
  const baseUrl = (process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com').replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);

  try {
    const response = await fetch(`${baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: modelId,
        max_tokens: 4096,
        system: buildAgentSystemPrompt(connectorSummary),
        tools: [
          { type: 'bash_20250124', name: 'bash' },
          {
            type: 'text_editor_20250728',
            name: 'str_replace_based_edit_tool',
            max_characters: 12000,
          },
          {
            name: 'install_skill',
            description:
              'Installe un skill Claude depuis une URL GitHub (https://github.com/owner/repo) ou un contenu SKILL.md directement dans le dossier isolé workspace/.claude/skills/.',
            input_schema: {
              type: 'object',
              properties: {
                source_url: {
                  type: 'string',
                  description: 'URL GitHub du skill (ex: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)',
                },
                skill_name: {
                  type: 'string',
                  description: 'Nom court optionnel du dossier skill',
                },
                skill_markdown: {
                  type: 'string',
                  description: 'Contenu Markdown SKILL.md si aucun lien GitHub n’est fourni',
                },
              },
            },
          },
          { type: 'web_search_20250305', name: 'web_search', max_uses: 5 },
        ],
        messages,
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      let msg = `Erreur API Anthropic (${response.status}).`;
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        if (errBody?.error?.message) {
          msg = errBody.error.message;
        }
      } catch {
        // ignore parse error
      }
      throw new Error(msg);
    }

    const data = (await response.json()) as {
      stop_reason?: string;
      content?: AnthropicContentBlock[];
    };

    return {
      stop_reason: data.stop_reason || 'end_turn',
      content: Array.isArray(data.content) ? data.content : [],
    };
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error)?.name === 'AbortError') {
      throw new Error('Délai dépassé lors de l’appel à l’API Anthropic.');
    }
    throw err;
  }
}

const GATEWAY_AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'bash',
      description:
        'Exécute une commande shell dans le dossier isolé workspace/ (lister fichiers, lancer node/python/tests, installer des packages npm/pip, déboguer). Jamais de sudo ni de chemin hors workspace/.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Commande bash à exécuter dans workspace/' },
        },
        required: ['command'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'str_replace_based_edit_tool',
      description:
        'Lit, crée ou modifie des fichiers dans workspace/. Commandes supportées : view, create, str_replace, insert, undo_edit.',
      parameters: {
        type: 'object',
        properties: {
          command: {
            type: 'string',
            enum: ['view', 'create', 'str_replace', 'insert', 'undo_edit'],
          },
          path: { type: 'string', description: 'Chemin relatif dans workspace/ (ex: app.js ou .)' },
          file_text: { type: 'string', description: 'Contenu complet pour create' },
          old_str: { type: 'string', description: 'Segment exact à remplacer pour str_replace' },
          new_str: { type: 'string', description: 'Nouveau texte pour str_replace ou insert' },
          insert_line: { type: 'number', description: 'Numéro de ligne (0-indexé) pour insert' },
          view_range: {
            type: 'array',
            items: { type: 'number' },
            description: '[début, fin] optionnel pour view',
          },
        },
        required: ['command', 'path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'install_skill',
      description:
        'Installe un skill depuis un lien GitHub (https://github.com/owner/repo) ou un contenu SKILL.md dans workspace/.claude/skills/.',
      parameters: {
        type: 'object',
        properties: {
          source_url: { type: 'string', description: 'URL GitHub du skill' },
          skill_name: { type: 'string', description: 'Nom court du skill (optionnel)' },
          skill_markdown: { type: 'string', description: 'Contenu SKILL.md brut si pas d’URL' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'web_search',
      description:
        'Recherche sur Internet en temps réel pour trouver une documentation, un package, une erreur ou une information récente.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Requête de recherche web' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'fetch_url',
      description: 'Lit le contenu textuel d’une page Web publique HTTPS/HTTP.',
      parameters: {
        type: 'object',
        properties: {
          url: { type: 'string', description: 'URL publique https://...' },
        },
        required: ['url'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'connector_fetch',
      description:
        'Connecteur externe pour interroger un dépôt GitHub public (arborescence + README) ou une API REST/JSON publique.',
      parameters: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['github', 'rest_api'],
            description: 'Type de connecteur : github ou rest_api',
          },
          target: {
            type: 'string',
            description: 'URL du dépôt GitHub ou de l’endpoint API REST https://...',
          },
        },
        required: ['kind', 'target'],
      },
    },
  },
];

function extractToolCallsFromTextFallback(rawText: string): {
  cleanedText: string;
  calls: Array<{ name: string; input: Record<string, unknown> }>;
} {
  const calls: Array<{ name: string; input: Record<string, unknown> }> = [];
  let cleanedText = rawText;

  const xmlRegex = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi;
  cleanedText = cleanedText.replace(xmlRegex, (_full, inner: string) => {
    try {
      const parsed = JSON.parse(inner) as {
        name?: string;
        arguments?: Record<string, unknown>;
        input?: Record<string, unknown>;
      };
      if (parsed?.name) {
        calls.push({
          name: parsed.name,
          input: parsed.arguments || parsed.input || {},
        });
        return '';
      }
    } catch {
      // ignore invalid JSON fallback
    }
    return _full;
  });

  return { cleanedText: cleanedText.trim(), calls };
}

async function callGatewayChatCompletions(
  gateway: AgentGatewayTarget,
  modelId: string,
  messages: OpenAIAgentMessage[],
  options: { effort: 'low' | 'medium' | 'high'; connectorSummary: string },
): Promise<{
  text: string;
  toolCalls: OpenAIToolCall[];
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);

  const systemMessage: OpenAIAgentMessage = {
    role: 'system',
    content: buildAgentSystemPrompt(options.connectorSummary),
  };

  try {
    const response = await fetch(`${gateway.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gateway.apiKey}`,
      },
      body: JSON.stringify({
        model: modelId,
        messages: [systemMessage, ...messages],
        tools: GATEWAY_AGENT_TOOLS,
        tool_choice: 'auto',
        reasoning_effort: options.effort,
        temperature: 0.3,
        max_tokens: 4096,
        stream: false,
      }),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      let msg = `Erreur passerelle modèle (${response.status}).`;
      try {
        const err = (await response.json()) as { error?: { message?: string } | string };
        if (typeof err?.error === 'string') msg = err.error;
        else if (err?.error && typeof err.error.message === 'string') msg = err.error.message;
      } catch {
        // ignore parse error
      }
      throw new Error(msg);
    }

    const data = (await response.json()) as {
      choices?: Array<{
        message?: {
          content?: string | Array<{ text?: string }> | null;
          tool_calls?: OpenAIToolCall[];
        };
      }>;
    };

    const msg = data.choices?.[0]?.message;
    let rawText = '';
    if (typeof msg?.content === 'string') {
      rawText = msg.content;
    } else if (Array.isArray(msg?.content)) {
      rawText = msg.content.map((p) => p?.text || '').join('');
    }

    let toolCalls: OpenAIToolCall[] = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];

    if (toolCalls.length === 0 && rawText.includes('<tool_call>')) {
      const parsedFallback = extractToolCallsFromTextFallback(rawText);
      rawText = parsedFallback.cleanedText;
      toolCalls = parsedFallback.calls.map((c) => ({
        id: `call_${crypto.randomUUID().slice(0, 10)}`,
        type: 'function',
        function: {
          name: c.name,
          arguments: JSON.stringify(c.input),
        },
      }));
    }

    return { text: rawText.trim(), toolCalls };
  } catch (err) {
    clearTimeout(timer);
    if ((err as Error)?.name === 'AbortError') {
      throw new Error('Délai dépassé lors de l’appel au modèle Terminal.');
    }
    throw err;
  }
}

async function advanceAnthropicSession(
  apiKey: string,
  session: AgentSession,
  executedTools: AgentExecutedToolLog[],
): Promise<AgentTurnResponse> {
  if (session.turnsUsed >= AGENT_MAX_TURNS) {
    session.pendingTools = [];
    session.updatedAt = Date.now();
    return {
      sessionId: session.id,
      status: 'max_turns_reached',
      model: session.modelId,
      backend: 'anthropic',
      turnCount: session.turnsUsed,
      maxTurns: AGENT_MAX_TURNS,
      assistantText: `Limite de ${AGENT_MAX_TURNS} tours atteinte pour cette session agent.`,
      webCitations: [],
      pendingTools: [],
      executedTools,
      files: listWorkspaceFiles(),
      installedSkills: listInstalledWorkspaceSkills(),
    };
  }

  session.turnsUsed += 1;
  const apiRes = await callAnthropicMessages(
    apiKey,
    session.modelId,
    session.anthropicMessages,
    session.connectorSummary,
  );
  session.anthropicMessages.push({ role: 'assistant', content: apiRes.content });
  session.updatedAt = Date.now();

  const { text, citations } = extractTextAndWebCitations(apiRes.content);

  if (apiRes.stop_reason === 'tool_use') {
    const pendingTools: PendingAgentTool[] = [];
    for (const block of apiRes.content) {
      if (
        block.type === 'tool_use' &&
        block.id &&
        (block.name === 'bash' ||
          block.name === 'str_replace_based_edit_tool' ||
          block.name === 'install_skill')
      ) {
        const input = block.input && typeof block.input === 'object' ? block.input : {};
        pendingTools.push({
          id: block.id,
          name: block.name,
          input,
          summary: summarizeToolInput(block.name, input),
          safetyViolation: checkToolSafety(block.name, input),
        });
      }
    }

    if (pendingTools.length > 0) {
      session.pendingTools = pendingTools;
      return {
        sessionId: session.id,
        status: session.turnsUsed >= AGENT_MAX_TURNS ? 'max_turns_reached' : 'awaiting_approval',
        model: session.modelId,
        backend: 'anthropic',
        turnCount: session.turnsUsed,
        maxTurns: AGENT_MAX_TURNS,
        assistantText: text,
        webCitations: citations,
        pendingTools,
        executedTools,
        files: listWorkspaceFiles(),
        installedSkills: listInstalledWorkspaceSkills(),
      };
    }
  }

  session.pendingTools = [];
  return {
    sessionId: session.id,
    status: 'completed',
    model: session.modelId,
    backend: 'anthropic',
    turnCount: session.turnsUsed,
    maxTurns: AGENT_MAX_TURNS,
    assistantText: text || 'Tâche terminée.',
    webCitations: citations,
    pendingTools: [],
    executedTools,
    files: listWorkspaceFiles(),
    installedSkills: listInstalledWorkspaceSkills(),
  };
}

async function advanceGatewaySession(
  gateway: AgentGatewayTarget,
  session: AgentSession,
  executedTools: AgentExecutedToolLog[],
): Promise<AgentTurnResponse> {
  const allCitations: WebSearchCitation[] = [];
  const seenUrls = new Set<string>();
  const textFragments: string[] = [];

  for (let webLoop = 0; webLoop < 3; webLoop++) {
    if (session.turnsUsed >= AGENT_MAX_TURNS) {
      session.pendingTools = [];
      session.updatedAt = Date.now();
      return {
        sessionId: session.id,
        status: 'max_turns_reached',
        model: session.modelId,
        backend: 'gateway',
        turnCount: session.turnsUsed,
        maxTurns: AGENT_MAX_TURNS,
        assistantText: `Limite de ${AGENT_MAX_TURNS} tours atteinte pour cette session agent.`,
        webCitations: allCitations,
        pendingTools: [],
        executedTools,
        files: listWorkspaceFiles(),
        installedSkills: listInstalledWorkspaceSkills(),
      };
    }

    session.turnsUsed += 1;
    const res = await callGatewayChatCompletions(gateway, session.modelId, session.openaiMessages, {
      effort: session.effort,
      connectorSummary: session.connectorSummary,
    });
    session.updatedAt = Date.now();
    if (res.text) textFragments.push(res.text);

    if (res.toolCalls.length === 0) {
      session.openaiMessages.push({ role: 'assistant', content: res.text });
      session.pendingTools = [];
      return {
        sessionId: session.id,
        status: 'completed',
        model: session.modelId,
        backend: 'gateway',
        turnCount: session.turnsUsed,
        maxTurns: AGENT_MAX_TURNS,
        assistantText: textFragments.join('\n\n') || 'Tâche terminée.',
        webCitations: allCitations,
        pendingTools: [],
        executedTools,
        files: listWorkspaceFiles(),
        installedSkills: listInstalledWorkspaceSkills(),
      };
    }

    session.openaiMessages.push({
      role: 'assistant',
      content: res.text || null,
      tool_calls: res.toolCalls,
    });

    const pendingTools: PendingAgentTool[] = [];
    const readOnlyWebCalls: Array<{ id: string; name: string; input: Record<string, unknown> }> = [];

    for (const tc of res.toolCalls) {
      let parsedInput: Record<string, unknown> = {};
      try {
        const raw = tc.function?.arguments ? JSON.parse(tc.function.arguments) : {};
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          parsedInput = raw as Record<string, unknown>;
        }
      } catch {
        parsedInput = {};
      }

      const fnName = tc.function?.name || '';
      if (fnName === 'web_search' || fnName === 'fetch_url' || fnName === 'connector_fetch') {
        readOnlyWebCalls.push({ id: tc.id, name: fnName, input: parsedInput });
      } else if (
        fnName === 'bash' ||
        fnName === 'str_replace_based_edit_tool' ||
        fnName === 'install_skill'
      ) {
        pendingTools.push({
          id: tc.id,
          name: fnName,
          input: parsedInput,
          summary: summarizeToolInput(fnName, parsedInput),
          safetyViolation: checkToolSafety(fnName, parsedInput),
        });
      } else {
        session.openaiMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          name: fnName,
          content: `Outil inconnu : ${fnName}`,
        });
      }
    }

    // Read-only web_search / fetch_url / connector_fetch execute server-side in parallel
    await Promise.all(
      readOnlyWebCalls.map(async (wc) => {
        if (wc.name === 'web_search') {
          const q = typeof wc.input.query === 'string' ? wc.input.query : '';
          const results = await searchLiveWeb(q, 5);
          for (const r of results) {
            if (!seenUrls.has(r.url)) {
              seenUrls.add(r.url);
              allCitations.push({ title: r.title, url: r.url });
            }
          }
          const formatted =
            results.length > 0
              ? results.map((r, i) => `${i + 1}. ${r.title} (${r.url})\n   ${r.snippet}`).join('\n')
              : 'Aucun résultat trouvé sur le web pour cette requête.';
          session.openaiMessages.push({
            role: 'tool',
            tool_call_id: wc.id,
            name: 'web_search',
            content: formatted,
          });
        } else if (wc.name === 'connector_fetch') {
          const kind = wc.input.kind === 'github' ? 'github' : 'rest_api';
          const target = typeof wc.input.target === 'string' ? wc.input.target : '';
          const resConn =
            kind === 'github'
              ? await fetchGitHubConnectorData(target)
              : await fetchRestApiConnectorData(target);
          session.openaiMessages.push({
            role: 'tool',
            tool_call_id: wc.id,
            name: 'connector_fetch',
            content: resConn.ok ? `${resConn.title}\n${resConn.summary}` : resConn.error,
          });
        } else {
          const rawUrl = typeof wc.input.url === 'string' ? wc.input.url : '';
          const page = await fetchSafePublicUrl(rawUrl, 8000);
          if (page.ok && !seenUrls.has(page.url)) {
            seenUrls.add(page.url);
            allCitations.push({ title: page.title, url: page.url });
          }
          session.openaiMessages.push({
            role: 'tool',
            tool_call_id: wc.id,
            name: 'fetch_url',
            content: page.ok ? `${page.title} (${page.url})\n${page.text}` : page.error,
          });
        }
      }),
    );

    // If there are disk/shell/skill operations, stop immediately and require user approval click!
    if (pendingTools.length > 0) {
      // Note: if readOnlyWebCalls ran in the same batch, their tool outputs are already in openaiMessages.
      // Any pending tools will be answered with tool messages when user approves/denies.
      session.pendingTools = pendingTools;
      return {
        sessionId: session.id,
        status: session.turnsUsed >= AGENT_MAX_TURNS ? 'max_turns_reached' : 'awaiting_approval',
        model: session.modelId,
        backend: 'gateway',
        turnCount: session.turnsUsed,
        maxTurns: AGENT_MAX_TURNS,
        assistantText: textFragments.join('\n\n'),
        webCitations: allCitations,
        pendingTools,
        executedTools,
        files: listWorkspaceFiles(),
        installedSkills: listInstalledWorkspaceSkills(),
      };
    }
  }

  session.pendingTools = [];
  return {
    sessionId: session.id,
    status: 'completed',
    model: session.modelId,
    backend: 'gateway',
    turnCount: session.turnsUsed,
    maxTurns: AGENT_MAX_TURNS,
    assistantText: textFragments.join('\n\n') || 'Recherche terminée.',
    webCitations: allCitations,
    pendingTools: [],
    executedTools,
    files: listWorkspaceFiles(),
    installedSkills: listInstalledWorkspaceSkills(),
  };
}

function resolveSessionBackend(params: {
  requestedModel?: string;
  anthropicApiKey?: string;
  gateway?: AgentGatewayTarget;
}): { modelId: string; backend: 'anthropic' | 'gateway' } {
  const cleanRequested = (params.requestedModel || '').trim();
  const hasAnthropic = Boolean(params.anthropicApiKey?.trim());

  if ((!cleanRequested || cleanRequested === DEFAULT_ANTHROPIC_AGENT_MODEL) && hasAnthropic) {
    return { modelId: DEFAULT_ANTHROPIC_AGENT_MODEL, backend: 'anthropic' };
  }

  if (cleanRequested === DEFAULT_ANTHROPIC_AGENT_MODEL && !hasAnthropic && params.gateway) {
    return { modelId: 'claude-opus-5.5', backend: 'gateway' };
  }

  if (params.gateway) {
    return { modelId: cleanRequested || 'claude-opus-5.5', backend: 'gateway' };
  }

  if (hasAnthropic) {
    return { modelId: DEFAULT_ANTHROPIC_AGENT_MODEL, backend: 'anthropic' };
  }

  throw new Error('Aucun moteur IA serveur n’est configuré pour le Terminal Agent.');
}

export async function startOrContinueAgentTask(params: {
  anthropicApiKey?: string;
  gateway?: AgentGatewayTarget;
  requestedModel?: string;
  effort?: 'low' | 'medium' | 'high';
  customConnectors?: CustomConnectorPayload[];
  ownerUid: string;
  prompt: string;
  sessionId?: string;
}): Promise<AgentTurnResponse> {
  cleanupExpiredSessions();

  const resolvedConnectorCtx =
    params.customConnectors && params.customConnectors.length > 0
      ? (await resolveDynamicConnectorContexts(params.customConnectors)).join('\n\n')
      : '';

  let session: AgentSession | undefined;
  if (params.sessionId) {
    const existing = sessions.get(params.sessionId);
    if (!existing || existing.ownerUid !== params.ownerUid) {
      throw new Error('Session terminal introuvable ou non autorisée.');
    }
    if (existing.pendingTools.length > 0) {
      throw new Error(
        'Des commandes attendent encore votre décision (Autoriser ou Refuser) dans cette session.',
      );
    }
    if (params.effort) existing.effort = params.effort;
    if (resolvedConnectorCtx) existing.connectorSummary = resolvedConnectorCtx;
    session = existing;
  } else {
    const resolved = resolveSessionBackend({
      requestedModel: params.requestedModel,
      anthropicApiKey: params.anthropicApiKey,
      gateway: params.gateway,
    });
    const newId = `term_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    session = {
      id: newId,
      ownerUid: params.ownerUid,
      modelId: resolved.modelId,
      backend: resolved.backend,
      effort: params.effort || 'low',
      connectorSummary: resolvedConnectorCtx,
      anthropicMessages: [],
      openaiMessages: [],
      pendingTools: [],
      turnsUsed: 0,
      undoMap: new Map(),
      updatedAt: Date.now(),
    };
    sessions.set(newId, session);
  }

  if (session.backend === 'anthropic') {
    if (!params.anthropicApiKey) {
      throw new Error('Clé ANTHROPIC_API_KEY manquante pour claude-fable-5-2.');
    }
    session.anthropicMessages.push({ role: 'user', content: params.prompt });
    return advanceAnthropicSession(params.anthropicApiKey, session, []);
  }

  if (!params.gateway) {
    throw new Error('Passerelle IA indisponible pour ce modèle.');
  }
  session.openaiMessages.push({ role: 'user', content: params.prompt });
  return advanceGatewaySession(params.gateway, session, []);
}

export function proposeDirectSkillInstallSession(params: {
  requestedModel?: string;
  anthropicApiKey?: string;
  gateway?: AgentGatewayTarget;
  ownerUid: string;
  sourceUrl?: string;
  skillMarkdown?: string;
  skillName?: string;
}): AgentTurnResponse {
  cleanupExpiredSessions();
  const resolved = resolveSessionBackend({
    requestedModel: params.requestedModel,
    anthropicApiKey: params.anthropicApiKey,
    gateway: params.gateway,
  });

  const input: Record<string, unknown> = {};
  if (params.sourceUrl) input.source_url = params.sourceUrl;
  if (params.skillMarkdown) input.skill_markdown = params.skillMarkdown;
  if (params.skillName) input.skill_name = params.skillName;

  const toolId = `skill_${crypto.randomUUID().slice(0, 12)}`;
  const pendingTool: PendingAgentTool = {
    id: toolId,
    name: 'install_skill',
    input,
    summary: summarizeToolInput('install_skill', input),
    safetyViolation: checkToolSafety('install_skill', input),
  };

  const sessionId = `term_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const promptText = params.sourceUrl
    ? `Installe ce skill dans workspace/.claude/skills/ : ${params.sourceUrl}`
    : `Installe ce skill dans workspace/.claude/skills/${params.skillName || 'custom-skill'}/SKILL.md.`;

  const session: AgentSession = {
    id: sessionId,
    ownerUid: params.ownerUid,
    modelId: resolved.modelId,
    backend: resolved.backend,
    effort: 'low',
    connectorSummary: '',
    anthropicMessages: [
      { role: 'user', content: promptText },
      {
        role: 'assistant',
        content: [
          {
            type: 'text',
            text: 'Je propose d’installer ce skill dans le dossier isolé `workspace/.claude/skills/`. Cliquez sur Autoriser pour lancer l’installation.',
          },
          { type: 'tool_use', id: toolId, name: 'install_skill', input },
        ],
      },
    ],
    openaiMessages: [
      { role: 'user', content: promptText },
      {
        role: 'assistant',
        content:
          'Je propose d’installer ce skill dans le dossier isolé `workspace/.claude/skills/`. Cliquez sur Autoriser pour lancer l’installation.',
        tool_calls: [
          {
            id: toolId,
            type: 'function',
            function: { name: 'install_skill', arguments: JSON.stringify(input) },
          },
        ],
      },
    ],
    pendingTools: [pendingTool],
    turnsUsed: 1,
    undoMap: new Map(),
    updatedAt: Date.now(),
  };
  sessions.set(sessionId, session);

  return {
    sessionId,
    status: 'awaiting_approval',
    model: session.modelId,
    backend: session.backend,
    turnCount: 1,
    maxTurns: AGENT_MAX_TURNS,
    assistantText:
      'Skill prêt à être installé dans `workspace/.claude/skills/`. Cliquez sur **Autoriser** pour confirmer l’installation.',
    webCitations: [],
    pendingTools: [pendingTool],
    executedTools: [],
    files: listWorkspaceFiles(),
    installedSkills: listInstalledWorkspaceSkills(),
  };
}

export async function resolvePendingToolDecisions(params: {
  anthropicApiKey?: string;
  gateway?: AgentGatewayTarget;
  ownerUid: string;
  sessionId: string;
  decisions: Record<string, 'approve' | 'deny'>;
}): Promise<AgentTurnResponse> {
  cleanupExpiredSessions();

  const session = sessions.get(params.sessionId);
  if (!session || session.ownerUid !== params.ownerUid) {
    throw new Error('Session terminal introuvable ou non autorisée.');
  }

  if (session.pendingTools.length === 0) {
    throw new Error('Aucune commande en attente d’autorisation.');
  }

  const anthropicToolResults: AnthropicContentBlock[] = [];
  const openaiToolMessages: OpenAIAgentMessage[] = [];
  const executedTools: AgentExecutedToolLog[] = [];

  for (const tool of session.pendingTools) {
    const decision = params.decisions[tool.id] === 'approve' ? 'approve' : 'deny';

    if (decision === 'deny') {
      const msg = 'Exécution refusée par l’utilisateur dans le panneau Terminal.';
      anthropicToolResults.push({
        type: 'tool_result',
        tool_use_id: tool.id,
        content: msg,
        is_error: true,
      });
      openaiToolMessages.push({
        role: 'tool',
        tool_call_id: tool.id,
        name: tool.name,
        content: msg,
      });
      executedTools.push({
        id: tool.id,
        name: tool.name,
        summary: tool.summary,
        decision: 'denied',
        ok: false,
        output: msg,
      });
      continue;
    }

    if (tool.safetyViolation) {
      anthropicToolResults.push({
        type: 'tool_result',
        tool_use_id: tool.id,
        content: tool.safetyViolation,
        is_error: true,
      });
      openaiToolMessages.push({
        role: 'tool',
        tool_call_id: tool.id,
        name: tool.name,
        content: tool.safetyViolation,
      });
      executedTools.push({
        id: tool.id,
        name: tool.name,
        summary: tool.summary,
        decision: 'blocked',
        ok: false,
        output: tool.safetyViolation,
      });
      continue;
    }

    if (tool.name === 'bash') {
      const cmd = typeof tool.input.command === 'string' ? tool.input.command : '';
      const res = await executeSandboxedBash(cmd);
      anthropicToolResults.push({
        type: 'tool_result',
        tool_use_id: tool.id,
        content: res.output,
        is_error: !res.ok,
      });
      openaiToolMessages.push({
        role: 'tool',
        tool_call_id: tool.id,
        name: 'bash',
        content: res.output,
      });
      executedTools.push({
        id: tool.id,
        name: tool.name,
        summary: tool.summary,
        decision: 'approved',
        ok: res.ok,
        output: res.output,
        timedOut: res.timedOut,
        truncated: res.truncated,
      });
    } else if (tool.name === 'install_skill') {
      const res = await executeInstallSkillTool(tool.input);
      anthropicToolResults.push({
        type: 'tool_result',
        tool_use_id: tool.id,
        content: res.output,
        is_error: !res.ok,
      });
      openaiToolMessages.push({
        role: 'tool',
        tool_call_id: tool.id,
        name: 'install_skill',
        content: res.output,
      });
      executedTools.push({
        id: tool.id,
        name: tool.name,
        summary: tool.summary,
        decision: 'approved',
        ok: res.ok,
        output: res.output,
        truncated: res.truncated,
      });
    } else {
      const res = executeEditorTool(tool.input, session.undoMap);
      anthropicToolResults.push({
        type: 'tool_result',
        tool_use_id: tool.id,
        content: res.output,
        is_error: !res.ok,
      });
      openaiToolMessages.push({
        role: 'tool',
        tool_call_id: tool.id,
        name: 'str_replace_based_edit_tool',
        content: res.output,
      });
      executedTools.push({
        id: tool.id,
        name: tool.name,
        summary: tool.summary,
        decision: 'approved',
        ok: res.ok,
        output: res.output,
        truncated: res.truncated,
      });
    }
  }

  session.pendingTools = [];

  if (session.backend === 'anthropic') {
    if (!params.anthropicApiKey) {
      throw new Error('Clé ANTHROPIC_API_KEY manquante.');
    }
    session.anthropicMessages.push({ role: 'user', content: anthropicToolResults });
    return advanceAnthropicSession(params.anthropicApiKey, session, executedTools);
  }

  if (!params.gateway) {
    throw new Error('Passerelle IA indisponible.');
  }
  session.openaiMessages.push(...openaiToolMessages);
  return advanceGatewaySession(params.gateway, session, executedTools);
}

export function readWorkspacePreviewFile(relPath: string): {
  ok: true;
  path: string;
  content: string;
} | { ok: false; error: string } {
  const check = resolveWorkspacePath(relPath);
  if (check.ok === false) return check;
  if (!fs.existsSync(check.fullPath) || fs.statSync(check.fullPath).isDirectory()) {
    return { ok: false, error: 'Fichier introuvable dans workspace/.' };
  }
  const raw = fs.readFileSync(check.fullPath, 'utf8');
  return {
    ok: true,
    path: check.relativePath,
    content: raw.slice(0, 24000),
  };
}
