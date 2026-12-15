import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  FALLBACK_MODEL_IDS,
  mergeLiveModels,
  validateChatPayload,
  type AIModelDescriptor,
  type ValidatedChatRequest,
} from './src/shared/models.ts';
import { listWorkspaceFiles } from './src/server/agentSandbox.ts';
import {
  proposeDirectSkillInstallSession,
  readWorkspacePreviewFile,
  resolvePendingToolDecisions,
  startOrContinueAgentTask,
} from './src/server/agentService.ts';
import { listInstalledWorkspaceSkills } from './src/server/skillInstaller.ts';
import { fetchSafePublicUrl, gatherWebGroundingContext } from './src/server/webAccess.ts';
import {
  buildWorkspaceConnectorSnapshot,
  fetchGitHubConnectorData,
  fetchRestApiConnectorData,
  resolveDynamicConnectorContexts,
  type CustomConnectorPayload,
} from './src/server/connectorService.ts';

interface FirebaseAppletConfig {
  projectId?: string;
}

interface GatewayConfig {
  name: string;
  baseUrl: string;
  apiKey: string;
}

function loadFirebaseProjectId(): string | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (
      parsed.projectId &&
      parsed.projectId !== 'remixed-project-id' &&
      parsed.projectId.trim().length > 0
    ) {
      return parsed.projectId.trim();
    }
    return null;
  } catch {
    return null;
  }
}

const firebaseProjectId = loadFirebaseProjectId();
const adminApp = firebaseProjectId
  ? getApps().length
    ? getApp()
    : initializeApp({ projectId: firebaseProjectId })
  : null;

function buildGateways(): GatewayConfig[] {
  const list: GatewayConfig[] = [];
  const primaryUrl = (process.env.AI_GATEWAY_BASE_URL || 'https://bansos.gratis/v1').replace(/\/+$/, '');
  const primaryKey = (process.env.AI_GATEWAY_API_KEY || '').trim();
  if (primaryKey) {
    list.push({ name: 'primary', baseUrl: primaryUrl, apiKey: primaryKey });
  }

  const secondaryUrl = (process.env.SECONDARY_AI_GATEWAY_BASE_URL || '').replace(/\/+$/, '');
  const secondaryKey = (process.env.SECONDARY_AI_GATEWAY_API_KEY || '').trim();
  if (secondaryKey && secondaryUrl) {
    list.push({ name: 'secondary', baseUrl: secondaryUrl, apiKey: secondaryKey });
  }
  return list;
}

const GATEWAYS = buildGateways();

let cachedModels: {
  expiresAt: number;
  models: AIModelDescriptor[];
  liveSync: boolean;
  modelGatewayMap: Map<string, GatewayConfig>;
} | null = null;

async function fetchGatewayModelIds(gateway: GatewayConfig): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const upstream = await fetch(`${gateway.baseUrl}/models`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${gateway.apiKey}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!upstream.ok) return [];
    const payload = (await upstream.json()) as { data?: Array<{ id?: unknown }> };
    return Array.isArray(payload?.data)
      ? payload.data
          .map((item) => (typeof item?.id === 'string' ? item.id.trim() : ''))
          .filter(Boolean)
      : [];
  } catch {
    clearTimeout(timer);
    return [];
  }
}

async function fetchLiveModels(forceRefresh = false): Promise<{
  models: AIModelDescriptor[];
  liveSync: boolean;
  modelGatewayMap: Map<string, GatewayConfig>;
}> {
  const now = Date.now();
  if (!forceRefresh && cachedModels && cachedModels.expiresAt > now) {
    return cachedModels;
  }

  const modelGatewayMap = new Map<string, GatewayConfig>();
  if (GATEWAYS.length === 0) {
    const fallback = mergeLiveModels(FALLBACK_MODEL_IDS);
    cachedModels = { expiresAt: now + 30_000, models: fallback, liveSync: false, modelGatewayMap };
    return cachedModels;
  }

  const results = await Promise.all(
    GATEWAYS.map(async (gw) => ({ gw, ids: await fetchGatewayModelIds(gw) })),
  );

  const combinedIds: string[] = [];
  for (const { gw, ids } of results) {
    for (const id of ids) {
      if (!modelGatewayMap.has(id)) {
        modelGatewayMap.set(id, gw);
        combinedIds.push(id);
      }
    }
  }

  const liveSync = combinedIds.length > 0;
  const models = mergeLiveModels(liveSync ? combinedIds : FALLBACK_MODEL_IDS);
  cachedModels = {
    expiresAt: now + (liveSync ? 120_000 : 15_000),
    models,
    liveSync,
    modelGatewayMap,
  };
  return cachedModels;
}

function getFastCatalogSnapshot() {
  if (cachedModels) {
    if (cachedModels.expiresAt <= Date.now()) {
      void fetchLiveModels(true);
    }
    return cachedModels;
  }
  return null;
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchUpstreamWithRetry(
  gateway: GatewayConfig,
  payload: Record<string, unknown>,
  signal: AbortSignal,
): Promise<globalThis.Response> {
  const maxAttempts = 3;
  let lastResponse: globalThis.Response | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const upstream = await fetch(`${gateway.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gateway.apiKey}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (upstream.ok) return upstream;

    const retryable = upstream.status === 429 || upstream.status === 502 || upstream.status === 503;
    lastResponse = upstream;
    if (!retryable || attempt === maxAttempts - 1) {
      return upstream;
    }

    try {
      await upstream.body?.cancel();
    } catch {
      // ignore
    }
    await waitMs(550 * (attempt + 1), signal);
  }

  return lastResponse!;
}

function extractTextFromNonStreamJson(json: unknown): {
  content: string;
  reasoning: string;
} {
  const data = json as {
    choices?: Array<{
      text?: string;
      message?: {
        content?: string | Array<{ text?: string }>;
        reasoning?: string;
        reasoning_content?: string;
      };
    }>;
  };
  const choice = data?.choices?.[0];
  const msg = choice?.message;
  let content = '';
  if (typeof msg?.content === 'string') {
    content = msg.content;
  } else if (Array.isArray(msg?.content)) {
    content = msg.content.map((part) => part?.text || '').join('');
  } else if (typeof choice?.text === 'string') {
    content = choice.text;
  }
  const reasoning = msg?.reasoning || msg?.reasoning_content || '';
  return { content: content.trim(), reasoning: reasoning.trim() };
}

function inspectSseChunkForTokens(
  sseBuffer: string,
): { remaining: string; sawContent: boolean; sawReasoning: boolean } {
  const lines = sseBuffer.split('\n');
  const remaining = lines.pop() ?? '';
  let sawContent = false;
  let sawReasoning = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith('data:')) continue;
    const dataStr = line.slice(5).trim();
    if (!dataStr || dataStr === '[DONE]') continue;
    try {
      const parsed = JSON.parse(dataStr) as {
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
            text?: string;
            reasoning?: string;
            reasoning_content?: string;
            thinking?: string;
          };
        }>;
      };
      const c0 = parsed.choices?.[0];
      const delta = c0?.delta ?? c0?.message;
      if (delta?.content || delta?.text || c0?.text) sawContent = true;
      if (delta?.reasoning || delta?.reasoning_content || delta?.thinking) sawReasoning = true;
    } catch {
      // partial JSON across chunk boundary
    }
  }

  return { remaining, sawContent, sawReasoning };
}

interface AuthenticatedRequest extends Request {
  userUid?: string;
  userEmail?: string;
}

async function requireFirebaseAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!adminApp) {
    res.status(503).json({ error: 'Authentification Firebase non configurée sur le serveur.' });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    res.status(401).json({ error: 'Authentification requise. Connectez-vous pour exécuter un modèle.' });
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(match[1]);
    if (decoded.email && decoded.email_verified === false) {
      res.status(403).json({ error: 'Adresse e-mail non vérifiée.' });
      return;
    }
    req.userUid = decoded.uid;
    req.userEmail = decoded.email || '';
    next();
  } catch {
    res.status(401).json({ error: 'Session expirée ou invalide. Veuillez vous reconnecter.' });
  }
}

function requireAgentOwner(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const rawOwners = (process.env.AGENT_OWNER_EMAIL || 'honoramsstudent@gmail.com').trim();
  const allowedEmails = rawOwners
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const email = (req.userEmail || '').trim().toLowerCase();
  if (!email || !allowedEmails.includes(email)) {
    res.status(403).json({
      error: 'Accès refusé : le Terminal Agent est réservé uniquement à votre compte connecté.',
    });
    return;
  }
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const cleanPath = req.path || '';
    const blocked = cleanPath.split('/').some(
      (segment) =>
        segment.startsWith('.env') ||
        segment === '.git' ||
        segment === '.gitignore' ||
        segment === '.claude' ||
        segment === '.playwright-cli' ||
        segment === 'workspace',
    );
    if (blocked) {
      res.status(404).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      gatewayConfigured: GATEWAYS.length > 0,
      gatewaysCount: GATEWAYS.length,
      authConfigured: Boolean(adminApp),
    });
  });

  app.get('/api/models', async (req, res) => {
    const refresh = req.query.refresh === '1';
    const { models, liveSync } = await fetchLiveModels(refresh);
    res.json({
      models,
      total: models.length,
      liveSync,
    });
  });

  app.post('/api/chat', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    if (GATEWAYS.length === 0) {
      res.status(503).json({
        error: 'Aucune clé API serveur (AI_GATEWAY_API_KEY) n’est configurée dans .env.',
      });
      return;
    }

    const catalog = getFastCatalogSnapshot() ?? (await fetchLiveModels());
    const allowedIds = new Set(catalog.models.map((m) => m.id));
    const validation = validateChatPayload(req.body, allowedIds);
    if (validation.ok === false) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const chatPayload: ValidatedChatRequest = validation.data;
    const gateway = catalog.modelGatewayMap.get(chatPayload.model) ?? GATEWAYS[0];

    let effectiveMessages = chatPayload.messages;
    const lastUserIndex = [...chatPayload.messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIndex !== -1) {
      const realIdx = chatPayload.messages.length - 1 - lastUserIndex;
      const userQuery = chatPayload.messages[realIdx].content;

      const [webCtx, dynamicConnectorCtxs] = await Promise.all([
        chatPayload.web_search
          ? gatherWebGroundingContext(userQuery).catch(() => ({ contextText: '', results: [] }))
          : Promise.resolve({ contextText: '', results: [] }),
        chatPayload.custom_connectors.length > 0
          ? resolveDynamicConnectorContexts(chatPayload.custom_connectors).catch(() => [])
          : Promise.resolve([]),
      ]);

      const extraBlocks: string[] = [];
      if (webCtx.contextText) extraBlocks.push(webCtx.contextText);
      if (chatPayload.include_workspace) {
        const ws = buildWorkspaceConnectorSnapshot();
        extraBlocks.push(`[Connecteur ${ws.title}]\n${ws.summary}`);
      }
      if (dynamicConnectorCtxs.length > 0) {
        extraBlocks.push(...dynamicConnectorCtxs);
      }

      if (extraBlocks.length > 0) {
        effectiveMessages = [
          ...chatPayload.messages.slice(0, realIdx),
          { role: 'system', content: extraBlocks.join('\n\n') },
          ...chatPayload.messages.slice(realIdx),
        ];
      }
    }

    // Keep fast modes snappy while guaranteeing headroom for deep reasoning modes
    const effectiveMaxTokens =
      chatPayload.reasoning_effort === 'high'
        ? Math.max(chatPayload.max_tokens, 4096)
        : chatPayload.reasoning_effort === 'medium'
          ? Math.max(chatPayload.max_tokens, 2400)
          : chatPayload.max_tokens;

    const startedAt = Date.now();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120_000);
    res.on('close', () => {
      clearTimeout(timeoutId);
      if (!res.writableFinished) {
        controller.abort();
      }
    });

    const upstreamBody: Record<string, unknown> = {
      model: chatPayload.model,
      messages: effectiveMessages,
      temperature: chatPayload.temperature,
      max_tokens: effectiveMaxTokens,
      stream: chatPayload.stream,
      reasoning_effort: chatPayload.reasoning_effort,
    };

    try {
      const upstream = await fetchUpstreamWithRetry(gateway, upstreamBody, controller.signal);

      if (!upstream.ok) {
        clearTimeout(timeoutId);
        let upstreamError = `Erreur du modèle (${upstream.status}).`;
        try {
          const errJson = (await upstream.json()) as { error?: { message?: string } | string };
          if (typeof errJson?.error === 'string') {
            upstreamError = errJson.error;
          } else if (errJson?.error && typeof errJson.error.message === 'string') {
            upstreamError = errJson.error.message;
          }
        } catch {
          // keep generic message
        }
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          error: upstreamError,
        });
        return;
      }

      if (!chatPayload.stream) {
        const json = (await upstream.json()) as Record<string, unknown>;
        clearTimeout(timeoutId);
        res.json({
          ...json,
          latencyMs: Date.now() - startedAt,
        });
        return;
      }

      res.socket?.setNoDelay?.(true);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const bodyStream = upstream.body;
      if (!bodyStream) {
        res.write(`data: ${JSON.stringify({ error: 'Flux de réponse vide.' })}\n\n`);
        res.end();
        return;
      }

      const reader = bodyStream.getReader();
      const decoder = new TextDecoder();
      let sseInspectBuf = '';
      let sawContent = false;
      let sawReasoning = false;
      let sawDoneLine = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        if (chunk.includes('[DONE]')) sawDoneLine = true;

        const inspection = inspectSseChunkForTokens(sseInspectBuf + chunk);
        sseInspectBuf = inspection.remaining;
        if (inspection.sawContent) sawContent = true;
        if (inspection.sawReasoning) sawReasoning = true;

        // Hold back trailing [DONE] only if we haven't checked fallback yet; strip [DONE] until end
        if (chunk.includes('data: [DONE]')) {
          const withoutDone = chunk.replace(/data:\s*\[DONE\]\s*/g, '');
          if (withoutDone) res.write(withoutDone);
        } else {
          res.write(chunk);
        }
      }

      const tail = decoder.decode();
      if (tail) {
        if (tail.includes('[DONE]')) sawDoneLine = true;
        const inspection = inspectSseChunkForTokens(sseInspectBuf + tail + '\n');
        if (inspection.sawContent) sawContent = true;
        if (inspection.sawReasoning) sawReasoning = true;
        const withoutDone = tail.replace(/data:\s*\[DONE\]\s*/g, '');
        if (withoutDone) res.write(withoutDone);
      }

      // Guaranteed non-empty fallback: if upstream returned 0 content tokens, run fast non-stream completion
      if (!sawContent && !controller.signal.aborted) {
        try {
          const fallbackRes = await fetchUpstreamWithRetry(
            gateway,
            {
              model: chatPayload.model,
              messages: chatPayload.messages,
              temperature: chatPayload.temperature,
              max_tokens: Math.max(effectiveMaxTokens, 2400),
              stream: false,
              reasoning_effort: 'minimal',
            },
            controller.signal,
          );
          if (fallbackRes.ok) {
            const fallbackJson = await fallbackRes.json();
            const extracted = extractTextFromNonStreamJson(fallbackJson);
            const fallbackText =
              extracted.content ||
              (extracted.reasoning && !sawReasoning ? extracted.reasoning : '');
            if (fallbackText) {
              const syntheticDelta = {
                choices: [{ delta: { content: fallbackText } }],
              };
              res.write(`data: ${JSON.stringify(syntheticDelta)}\n\n`);
            }
          }
        } catch {
          // ignore fallback error, client will use reasoning if received
        }
      }

      if (sawDoneLine || true) {
        res.write('data: [DONE]\n\n');
      }
      clearTimeout(timeoutId);
      res.end();
    } catch (error) {
      clearTimeout(timeoutId);
      if ((error as Error)?.name === 'AbortError') {
        if (!res.writableEnded) res.end();
        return;
      }
      if (!res.headersSent) {
        res.status(502).json({ error: 'Connexion interrompue avec la passerelle IA.' });
      } else {
        res.write(`data: ${JSON.stringify({ error: 'Connexion interrompue.' })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/fetch-url', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawUrl = typeof (req.body as { url?: unknown })?.url === 'string'
      ? (req.body as { url: string }).url.trim()
      : '';

    const result = await fetchSafePublicUrl(rawUrl, 14_000);
    if (result.ok === false) {
      res.status(400).json({ error: result.error });
      return;
    }

    res.json({ title: result.title, url: result.url, text: result.text });
  });

  app.post('/api/connector', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const kind = typeof body.kind === 'string' ? body.kind.trim() : '';
    const target = typeof body.target === 'string' ? body.target.trim() : '';

    if (kind === 'workspace') {
      const ws = buildWorkspaceConnectorSnapshot();
      res.json({ title: ws.title, text: ws.summary });
      return;
    }

    if (kind === 'github') {
      const gh = await fetchGitHubConnectorData(target);
      if (gh.ok === false) {
        res.status(400).json({ error: gh.error });
        return;
      }
      res.json({ title: gh.title, text: gh.summary });
      return;
    }

    if (kind === 'rest_api') {
      const apiRes = await fetchRestApiConnectorData(target);
      if (apiRes.ok === false) {
        res.status(400).json({ error: apiRes.error });
        return;
      }
      res.json({ title: apiRes.title, text: apiRes.summary });
      return;
    }

    if (kind === 'web_page') {
      const page = await fetchSafePublicUrl(target, 14_000);
      if (page.ok === false) {
        res.status(400).json({ error: page.error });
        return;
      }
      res.json({ title: page.title, text: `Source : ${page.url}\n${page.text}` });
      return;
    }

    res.status(400).json({ error: 'Type de connecteur non reconnu.' });
  });

  app.post(
    '/api/agent',
    requireFirebaseAuth,
    requireAgentOwner,
    async (req: AuthenticatedRequest, res: Response) => {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const action = typeof body.action === 'string' ? body.action.trim() : 'start';
      const anthropicKey = (process.env.ANTHROPIC_API_KEY || '').trim();
      const requestedModel = typeof body.model === 'string' ? body.model.trim() : '';

      if (action === 'workspace_files') {
        res.json({
          files: listWorkspaceFiles(),
          installedSkills: listInstalledWorkspaceSkills(),
          anthropicConfigured: Boolean(anthropicKey),
          gatewayConfigured: GATEWAYS.length > 0,
        });
        return;
      }

      if (action === 'read_file') {
        const relPath = typeof body.path === 'string' ? body.path : '';
        const preview = readWorkspacePreviewFile(relPath);
        if (preview.ok === false) {
          res.status(400).json({ error: preview.error });
          return;
        }
        res.json(preview);
        return;
      }

      if (!anthropicKey && GATEWAYS.length === 0) {
        res.status(503).json({
          error:
            'Aucune clé API serveur (AI_GATEWAY_API_KEY ou ANTHROPIC_API_KEY) n’est configurée dans les Secrets.',
        });
        return;
      }

      const catalog = getFastCatalogSnapshot() ?? (await fetchLiveModels());
      const resolvedGateway =
        (requestedModel ? catalog.modelGatewayMap.get(requestedModel) : undefined) ?? GATEWAYS[0];

      try {
        if (action === 'install_skill') {
          const sourceUrl = typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : '';
          const skillMarkdown =
            typeof body.skillMarkdown === 'string' ? body.skillMarkdown.trim() : '';
          const skillName = typeof body.skillName === 'string' ? body.skillName.trim() : '';
          if (!sourceUrl && !skillMarkdown) {
            res.status(400).json({ error: 'Fournissez une URL GitHub ou le texte du skill.' });
            return;
          }
          const turn = proposeDirectSkillInstallSession({
            requestedModel,
            anthropicApiKey: anthropicKey || undefined,
            gateway: resolvedGateway,
            ownerUid: req.userUid!,
            sourceUrl: sourceUrl || undefined,
            skillMarkdown: skillMarkdown || undefined,
            skillName: skillName || undefined,
          });
          res.json(turn);
          return;
        }

        if (action === 'decide') {
          const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : '';
          const rawDecisions =
            body.decisions && typeof body.decisions === 'object' && !Array.isArray(body.decisions)
              ? (body.decisions as Record<string, unknown>)
              : null;

          if (!sessionId || !rawDecisions) {
            res.status(400).json({ error: 'sessionId et decisions sont requis.' });
            return;
          }

          const decisions: Record<string, 'approve' | 'deny'> = {};
          for (const [k, v] of Object.entries(rawDecisions)) {
            decisions[k] = v === 'approve' ? 'approve' : 'deny';
          }

          const turn = await resolvePendingToolDecisions({
            anthropicApiKey: anthropicKey || undefined,
            gateway: resolvedGateway,
            ownerUid: req.userUid!,
            sessionId,
            decisions,
          });
          res.json(turn);
          return;
        }

        const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
        const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : undefined;
        const rawEffort = typeof body.effort === 'string' ? body.effort.trim().toLowerCase() : 'low';
        const effort: 'low' | 'medium' | 'high' =
          rawEffort === 'high' ? 'high' : rawEffort === 'medium' ? 'medium' : 'low';

        const customConnectors: CustomConnectorPayload[] = [];
        if (Array.isArray(body.customConnectors)) {
          for (const item of body.customConnectors.slice(0, 6)) {
            if (!item || typeof item !== 'object') continue;
            const obj = item as Record<string, unknown>;
            const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
            const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
            const kind = obj.kind === 'url' ? 'url' : obj.kind === 'context' ? 'context' : null;
            if (!id || !name || !kind) continue;
            customConnectors.push({
              id,
              name,
              kind,
              targetUrl:
                typeof obj.targetUrl === 'string' ? obj.targetUrl.trim().slice(0, 600) : undefined,
              instructions:
                typeof obj.instructions === 'string'
                  ? obj.instructions.trim().slice(0, 2500)
                  : undefined,
            });
          }
        }

        if (!prompt || prompt.length > 16000) {
          res.status(400).json({
            error: 'La consigne doit contenir entre 1 et 16 000 caractères.',
          });
          return;
        }

        const turn = await startOrContinueAgentTask({
          anthropicApiKey: anthropicKey || undefined,
          gateway: resolvedGateway,
          requestedModel,
          effort,
          customConnectors,
          ownerUid: req.userUid!,
          prompt,
          sessionId,
        });
        res.json(turn);
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Erreur du Terminal Agent.',
        });
      }
    },
  );

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Aetheris server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
