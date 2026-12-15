export interface AIModelDescriptor {
  id: string;
  name: string;
  provider: string;
  family: 'Anthropic' | 'OpenAI' | 'Google' | 'DeepSeek' | 'Qwen' | 'Zhipu' | 'Moonshot' | 'MiniMax' | 'Autre';
  tier: string;
  contextWindow: string;
  summary: string;
  strengths: string[];
  accentHue: string;
  recommendedFor: string;
}

export interface ChatTurnInput {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type ReasoningEffortLevel = 'minimal' | 'low' | 'medium' | 'high';

export type GenerationEffortId = 'faible' | 'moyen' | 'eleve' | 'extra' | 'ultra';

export interface GenerationEffortSpec {
  id: GenerationEffortId;
  label: string;
  shortDesc: string;
  upstreamEffort: ReasoningEffortLevel;
  recommendedMaxTokens: number;
  directive: string;
}

export const GENERATION_EFFORT_LEVELS: GenerationEffortSpec[] = [
  {
    id: 'faible',
    label: 'Faible',
    shortDesc: 'Réponse directe et rapide',
    upstreamEffort: 'low',
    recommendedMaxTokens: 2048,
    directive:
      'Effort de génération Faible : réponds de façon directe, claire et efficace sans surcharger.',
  },
  {
    id: 'moyen',
    label: 'Moyen',
    shortDesc: 'Équilibre vitesse / analyse',
    upstreamEffort: 'medium',
    recommendedMaxTokens: 3200,
    directive:
      'Effort de génération Moyen : structure la réflexion avec rigueur et donne une réponse complète et équilibrée.',
  },
  {
    id: 'eleve',
    label: 'Élevé',
    shortDesc: 'Raisonnement approfondi',
    upstreamEffort: 'high',
    recommendedMaxTokens: 4096,
    directive:
      'Effort de génération Élevé : active un raisonnement approfondi étape par étape entre <think> et </think>, vérifie les hypothèses, puis produis une réponse finale solide et détaillée.',
  },
  {
    id: 'extra',
    label: 'Extra',
    shortDesc: 'Analyse multi-angles & cas limites',
    upstreamEffort: 'high',
    recommendedMaxTokens: 6144,
    directive:
      'Effort de génération Extra : décompose le problème en profondeur entre <think> et </think>, évalue plusieurs approches, teste les cas limites et la robustesse avant de rédiger une réponse finale exhaustive et irréprochable.',
  },
  {
    id: 'ultra',
    label: 'Ultra',
    shortDesc: 'Raisonnement maximal & vérification critique',
    upstreamEffort: 'high',
    recommendedMaxTokens: 8192,
    directive:
      'Effort de génération Ultra (raisonnement maximal) : mène une réflexion extrêmement poussée et critique entre <think> et </think>. Formule des hypothèses, cherche des contre-exemples, vérifie chaque calcul, étape logique, architecture ou contrainte de sécurité, puis livre une réponse finale d’excellence, complète et directement exploitable.',
  },
];

export function resolveEffortSpec(id?: string): GenerationEffortSpec {
  const found = GENERATION_EFFORT_LEVELS.find((item) => item.id === id);
  return found ?? GENERATION_EFFORT_LEVELS[4]; // Ultra par défaut pour un raisonnement maximal
}

export type ConnectorId =
  | 'web_search'
  | 'workspace_ctx'
  | 'artifacts'
  | 'code_audit'
  | 'tables'
  | 'research'
  | 'json_strict';

export interface StudioConnectorSpec {
  id: ConnectorId;
  label: string;
  description: string;
  instruction: string;
}

export interface CustomConnectorSpec {
  id: string;
  name: string;
  kind: 'url' | 'context';
  targetUrl?: string;
  instructions?: string;
  enabled: boolean;
}

export const STUDIO_CONNECTORS: StudioConnectorSpec[] = [
  {
    id: 'web_search',
    label: 'Accès Internet (Temps réel)',
    description: 'Recherche Web intelligente et lecture de pages publiques avec sources',
    instruction:
      'Connecteur Accès Internet actif : appuie-toi sur les résultats de recherche Web temps réel fournis dans le contexte lorsqu’ils sont présents et cite les liens exacts.',
  },
  {
    id: 'workspace_ctx',
    label: 'Workspace & Skills locaux',
    description: 'Partage les fichiers de workspace/ et les skills installés avec le modèle',
    instruction:
      'Connecteur Workspace actif : utilise le contexte des fichiers et skills de workspace/ fourni pour répondre avec précision.',
  },
  {
    id: 'artifacts',
    label: 'Artifacts & Canvas',
    description: 'Génère un livrable complet prévisualisable et éditable',
    instruction:
      'Connecteur Artifacts & Canvas actif : produis un livrable complet, structuré et directement exploitable dans un bloc de code (```html, ```tsx, ```ts ou ```markdown) adapté au panneau latéral.',
  },
  {
    id: 'code_audit',
    label: 'Code & Audit Pro',
    description: 'Architecture, sécurité, typage strict et complexité',
    instruction:
      'Connecteur Code & Audit Pro actif : analyse les cas limites, la sécurité, la gestion d’erreurs, la complexité et fournis un code propre prêt pour la production.',
  },
  {
    id: 'tables',
    label: 'Analyse & Tableaux',
    description: 'Compare critères, chiffres et compromis en tableaux',
    instruction:
      'Connecteur Analyse & Tableaux actif : structure les comparaisons et métriques clés sous forme de tableau Markdown clair (| Critère | ... |) suivi de recommandations précises.',
  },
  {
    id: 'research',
    label: 'Recherche & Vérification',
    description: 'Synthèse multi-angles, risques et citations exactes',
    instruction:
      'Connecteur Recherche & Vérification actif : organise l’analyse en synthèse exécutive, faits vérifiés, zones d’incertitude et plan d’action priorisé.',
  },
  {
    id: 'json_strict',
    label: 'JSON Structuré',
    description: 'Sortie typée valide prête pour API et automatisation',
    instruction:
      'Connecteur JSON Structuré actif : fournis une sortie JSON strictement valide et bien typée dans un bloc ```json.',
  },
];

export interface ValidatedChatRequest {
  model: string;
  messages: ChatTurnInput[];
  temperature: number;
  max_tokens: number;
  stream: boolean;
  reasoning_effort: ReasoningEffortLevel;
  web_search: boolean;
  include_workspace: boolean;
  custom_connectors: Array<{
    id: string;
    name: string;
    kind: 'url' | 'context';
    targetUrl?: string;
    instructions?: string;
  }>;
}

const KNOWN_MODEL_SPECS: Record<string, Omit<AIModelDescriptor, 'id'>> = {
  'claude-fable-5.2': {
    name: 'Claude Fable 5.2',
    provider: 'Anthropic',
    family: 'Anthropic',
    tier: 'Éditorial & Synthèse',
    contextWindow: '200K',
    summary: 'Modèle calibré pour la rédaction structurée, le raisonnement nuancé et la synthèse produit.',
    strengths: ['Rédaction longue', 'Analyse nuancée', 'Structuration'],
    accentHue: '#2563EB',
    recommendedFor: 'Stratégie & contenus longs',
  },
  'claude-opus-5.5': {
    name: 'Claude Opus 5.5',
    provider: 'Anthropic',
    family: 'Anthropic',
    tier: 'Raisonnement Avancé',
    contextWindow: '200K',
    summary: 'Modèle phare pour l’architecture logicielle complexe, l’audit de code et les décisions critiques.',
    strengths: ['Architecture', 'Audit technique', 'Logique profonde'],
    accentHue: '#1D4ED8',
    recommendedFor: 'Ingénierie & décisions critiques',
  },
  'gpt-6.3-astra': {
    name: 'GPT-6.3 Astra',
    provider: 'OpenAI',
    family: 'OpenAI',
    tier: 'Flagship Polyvalent',
    contextWindow: '256K',
    summary: 'Moteur haute capacité conçu pour la planification multi-étapes et la résolution analytique.',
    strengths: ['Planification', 'Raisonnement', 'Polyvalence'],
    accentHue: '#0284C7',
    recommendedFor: 'Workflows multi-étapes',
  },
  'gpt-6.2-sol': {
    name: 'GPT-6.2 Sol',
    provider: 'OpenAI',
    family: 'OpenAI',
    tier: 'Équilibre & Vitesse',
    contextWindow: '128K',
    summary: 'Réponses rapides et structurées pour l’itération produit, le JSON strict et les assistants temps réel.',
    strengths: ['Faible latence', 'Format structuré', 'Efficacité'],
    accentHue: '#0EA5E9',
    recommendedFor: 'Itérations rapides & API',
  },
  'gemini-4-carbon': {
    name: 'Gemini 4 Carbon',
    provider: 'Google',
    family: 'Google',
    tier: 'Grand Contexte',
    contextWindow: '1M',
    summary: 'Fenêtre contextuelle étendue pour croiser des documents volumineux, bases de code et synthèses.',
    strengths: ['Contexte 1M', 'Code polyglotte', 'Synthèse multi-sources'],
    accentHue: '#2563EB',
    recommendedFor: 'Documents & bases de code',
  },
  'deepseek-v4.1-flash-1017': {
    name: 'DeepSeek V4.1 Flash',
    provider: 'DeepSeek',
    family: 'DeepSeek',
    tier: 'Haute Vélocité',
    contextWindow: '128K',
    summary: 'Inférence ultra-rapide spécialisée en mathématiques, algorithmes et génération de code dense.',
    strengths: ['Vélocité', 'Algorithmes', 'Mathématiques'],
    accentHue: '#0369A1',
    recommendedFor: 'Code rapide & calculs',
  },
  'qwen4-max': {
    name: 'Qwen 4 Max',
    provider: 'Qwen',
    family: 'Qwen',
    tier: 'Ingénierie & Multilingue',
    contextWindow: '128K',
    summary: 'Performances élevées sur le développement logiciel, la logique formelle et le multilingue.',
    strengths: ['Code backend', 'Multilingue', 'Rigueur logique'],
    accentHue: '#1E40AF',
    recommendedFor: 'Développement & traduction',
  },
  'glm-5.4': {
    name: 'GLM 5.4',
    provider: 'Zhipu AI',
    family: 'Zhipu',
    tier: 'Précision Métier',
    contextWindow: '128K',
    summary: 'Assistant structuré adapté aux procédures opérationnelles, fiches techniques et synthèses claires.',
    strengths: ['Procédures', 'Clarté', 'Extraction'],
    accentHue: '#0284C7',
    recommendedFor: 'Opérations & documentation',
  },
  'kimi-k3.1-pro': {
    name: 'Kimi K3.1 Pro',
    provider: 'Moonshot AI',
    family: 'Moonshot',
    tier: 'Recherche Longue',
    contextWindow: '256K',
    summary: 'Optimisé pour l’exploration documentaire approfondie, les comptes rendus et l’analyse détaillée.',
    strengths: ['Lecture longue', 'Recherche', 'Mémoire de fil'],
    accentHue: '#1D4ED8',
    recommendedFor: 'Analyse de rapports',
  },
  'minimax-m4': {
    name: 'MiniMax M4',
    provider: 'MiniMax',
    family: 'MiniMax',
    tier: 'Dialogue & Produit',
    contextWindow: '128K',
    summary: 'Expression naturelle et fluide pour le copywriting, les dialogues utilisateur et l’idéation.',
    strengths: ['Ton naturel', 'Copywriting', 'Fluidité'],
    accentHue: '#0369A1',
    recommendedFor: 'Produit & rédaction fluide',
  },
};

export const FALLBACK_MODEL_IDS: string[] = Object.keys(KNOWN_MODEL_SPECS);

function inferFamily(id: string): AIModelDescriptor['family'] {
  const lower = id.toLowerCase();
  if (lower.includes('claude')) return 'Anthropic';
  if (lower.includes('gpt')) return 'OpenAI';
  if (lower.includes('gemini')) return 'Google';
  if (lower.includes('deepseek')) return 'DeepSeek';
  if (lower.includes('qwen')) return 'Qwen';
  if (lower.includes('glm')) return 'Zhipu';
  if (lower.includes('kimi')) return 'Moonshot';
  if (lower.includes('minimax')) return 'MiniMax';
  return 'Autre';
}

function formatModelDisplayName(id: string): string {
  return id
    .split('-')
    .map((part) => (part.length <= 3 && /\d/.test(part) ? part.toUpperCase() : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

export function mergeLiveModels(rawIds: string[]): AIModelDescriptor[] {
  const uniqueIds = Array.from(
    new Set(rawIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean)),
  );

  return uniqueIds.map((id) => {
    const known = KNOWN_MODEL_SPECS[id];
    if (known) {
      return { id, ...known };
    }
    const family = inferFamily(id);
    return {
      id,
      name: formatModelDisplayName(id),
      provider: family === 'Autre' ? 'Gateway' : family,
      family,
      tier: 'Modèle Actif',
      contextWindow: '128K',
      summary: 'Modèle synchronisé dynamiquement depuis la passerelle API côté serveur.',
      strengths: ['Synchronisé', 'Temps réel', 'Streaming'],
      accentHue: '#2563EB',
      recommendedFor: 'Usage polyvalent',
    };
  });
}

export function filterModels(
  models: AIModelDescriptor[],
  family: string,
  searchQuery: string,
): AIModelDescriptor[] {
  const normalizedFamily = family.trim();
  const q = searchQuery.trim().toLowerCase();

  return models.filter((model) => {
    const matchesFamily = !normalizedFamily || normalizedFamily === 'Tous' || model.family === normalizedFamily;
    if (!matchesFamily) return false;
    if (!q) return true;
    return (
      model.id.toLowerCase().includes(q) ||
      model.name.toLowerCase().includes(q) ||
      model.provider.toLowerCase().includes(q) ||
      model.tier.toLowerCase().includes(q) ||
      model.recommendedFor.toLowerCase().includes(q)
    );
  });
}

export function validateChatPayload(
  body: unknown,
  allowedModelIds: Set<string>,
): { ok: true; data: ValidatedChatRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Corps de requête JSON invalide.' };
  }

  const record = body as Record<string, unknown>;
  const model = typeof record.model === 'string' ? record.model.trim() : '';
  if (!model || model.length > 100 || !/^[a-zA-Z0-9._\-:]+$/.test(model)) {
    return { ok: false, error: 'Identifiant de modèle invalide.' };
  }
  if (allowedModelIds.size > 0 && !allowedModelIds.has(model)) {
    return { ok: false, error: `Modèle non disponible sur la passerelle : ${model}` };
  }

  if (!Array.isArray(record.messages) || record.messages.length === 0 || record.messages.length > 40) {
    return { ok: false, error: 'Le fil de messages doit contenir entre 1 et 40 entrées.' };
  }

  const sanitizedMessages: ChatTurnInput[] = [];
  for (const item of record.messages) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, error: 'Format de message invalide.' };
    }
    const msg = item as Record<string, unknown>;
    const role = msg.role;
    if (role !== 'system' && role !== 'user' && role !== 'assistant') {
      return { ok: false, error: 'Rôle de message non autorisé.' };
    }
    const content = typeof msg.content === 'string' ? msg.content.trim() : '';
    if (!content || content.length > 32000) {
      return { ok: false, error: 'Chaque message doit contenir entre 1 et 32 000 caractères.' };
    }
    sanitizedMessages.push({ role, content });
  }

  const rawTemp = typeof record.temperature === 'number' ? record.temperature : 0.7;
  const temperature = Number.isFinite(rawTemp) ? Math.min(2, Math.max(0, rawTemp)) : 0.7;

  const rawMaxTokens = typeof record.max_tokens === 'number' ? Math.round(record.max_tokens) : 4096;
  const max_tokens = Number.isFinite(rawMaxTokens) ? Math.min(8192, Math.max(256, rawMaxTokens)) : 4096;

  const stream = record.stream !== false;
  const web_search = record.web_search !== false;
  const include_workspace = record.include_workspace === true;
  const rawEffort = typeof record.reasoning_effort === 'string' ? record.reasoning_effort.trim().toLowerCase() : '';
  const reasoning_effort: ReasoningEffortLevel =
    rawEffort === 'low' || rawEffort === 'medium' || rawEffort === 'high' || rawEffort === 'minimal'
      ? rawEffort
      : 'high';

  const custom_connectors: ValidatedChatRequest['custom_connectors'] = [];
  if (Array.isArray(record.custom_connectors)) {
    for (const entry of record.custom_connectors.slice(0, 6)) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 64) : '';
      const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
      const kind = obj.kind === 'url' ? 'url' : obj.kind === 'context' ? 'context' : null;
      if (!id || !name || !kind) continue;
      custom_connectors.push({
        id,
        name,
        kind,
        targetUrl: typeof obj.targetUrl === 'string' ? obj.targetUrl.trim().slice(0, 600) : undefined,
        instructions:
          typeof obj.instructions === 'string' ? obj.instructions.trim().slice(0, 2500) : undefined,
      });
    }
  }

  return {
    ok: true,
    data: {
      model,
      messages: sanitizedMessages,
      temperature,
      max_tokens,
      stream,
      reasoning_effort,
      web_search,
      include_workspace,
      custom_connectors,
    },
  };
}

export function sanitizeConversationTitle(prompt: string): string {
  const cleaned = prompt.replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Nouvelle conversation';
  return cleaned.length > 56 ? `${cleaned.slice(0, 56).trim()}…` : cleaned;
}

export function estimateTokenCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}
