import type { ChatTurnInput, ReasoningEffortLevel } from './models';

export type BrandInterfaceKey =
  | 'claude'
  | 'openai'
  | 'gemini'
  | 'deepseek'
  | 'qwen'
  | 'glm'
  | 'kimi'
  | 'minimax';

export type WorkspaceLayoutVariant = 'chatgpt' | 'deepseek' | 'claude' | 'gemini' | 'centered';

export interface ModelFeatureMode {
  id: string;
  label: string;
  systemInstruction: string;
  reasoningEffort?: ReasoningEffortLevel;
}

export interface ModelStyleOption {
  id: string;
  label: string;
  instruction: string;
}

export interface ModelStarterChip {
  label: string;
  prompt: string;
}

export interface ModelWorkspaceTheme {
  brandKey: BrandInterfaceKey;
  layoutVariant: WorkspaceLayoutVariant;
  interfaceName: string;
  accentHex: string;
  lightBg: string;
  darkBg: string;
  lightSurface: string;
  darkSurface: string;
  proseStyle: 'editorial' | 'sans';
  supportsArtifacts: boolean;
  supportsCanvas: boolean;
  supportsThinking: boolean;
  supportsDocumentContext: boolean;
  contextLimitLabel: string;
  greetingTitle: string;
  greetingSubtitle: string;
  composerPlaceholder: string;
  disclaimerText: string;
  modes: ModelFeatureMode[];
  responseStyles?: ModelStyleOption[];
  starters: ModelStarterChip[];
  capabilities?: string[];
  limitations?: string[];
}

export const MODEL_WORKSPACE_THEMES: Record<BrandInterfaceKey, ModelWorkspaceTheme> = {
  claude: {
    brandKey: 'claude',
    layoutVariant: 'claude',
    interfaceName: 'Claude',
    accentHex: '#C96442',
    lightBg: '#FAF8F5',
    darkBg: '#1F1E1B',
    lightSurface: '#FFFFFF',
    darkSurface: '#2B2A27',
    proseStyle: 'editorial',
    supportsArtifacts: true,
    supportsCanvas: false,
    supportsThinking: true,
    supportsDocumentContext: true,
    contextLimitLabel: '200K',
    greetingTitle: 'Comment puis-je vous aider ?',
    greetingSubtitle: 'Artifacts interactifs, Extended Thinking, styles de rédaction et analyse 200K.',
    composerPlaceholder: 'Comment puis-je vous aider ?',
    disclaimerText: 'Claude peut faire des erreurs. Vérifiez toujours les réponses importantes.',
    modes: [
      { id: 'normal', label: 'Chat', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'artifact',
        label: 'Artifact',
        systemInstruction:
          'Produis un bloc de code complet, autonome et soigné (HTML/CSS/JS, SVG ou React/TypeScript) dans un bloc ```html ou ```tsx prêt à être prévisualisé dans le panneau Artifact.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'reflexion',
        label: 'Extended Thinking',
        systemInstruction:
          'Active ta réflexion approfondie : décompose d’abord l’analyse entre <think> et </think>, puis rédige une réponse finale claire et complète.',
        reasoningEffort: 'high',
      },
      {
        id: 'architecture',
        label: 'Code & Audit',
        systemInstruction:
          'Adopte la posture d’un ingénieur principal : identifie les cas limites, la sécurité, et fournis un code robuste prêt pour la production.',
        reasoningEffort: 'low',
      },
    ],
    responseStyles: [
      { id: 'normal', label: 'Normal', instruction: '' },
      {
        id: 'concis',
        label: 'Concis',
        instruction: 'Style de réponse : sois direct, précis et synthétique sans remplissage.',
      },
      {
        id: 'formel',
        label: 'Formel',
        instruction: 'Style de réponse : ton professionnel, structuré et rigoureux adapté à un document exécutif.',
      },
      {
        id: 'pedagogique',
        label: 'Pédagogique',
        instruction: 'Style de réponse : explique clairement les concepts étape par étape avec des analogies simples.',
      },
    ],
    starters: [
      {
        label: 'Créer un Artifact HTML interactif',
        prompt: 'Crée un mini calculateur d’intérêts composés complet et esthétique en HTML et CSS autonome prêt pour Artifact.',
      },
      {
        label: 'Extended Thinking sur une architecture',
        prompt: 'Analyse les risques de concurrence dans une passerelle de paiement et propose une architecture idempotente.',
      },
      {
        label: 'Rédiger une note exécutive',
        prompt: 'Rédige une note de cadrage claire de 250 mots pour présenter une feuille de route produit trimestrielle.',
      },
      {
        label: 'Auditer du TypeScript',
        prompt: 'Explique comment typer strictement une couche d’accès aux données asynchrone avec gestion d’erreurs explicite.',
      },
    ],
  },
  openai: {
    brandKey: 'openai',
    layoutVariant: 'chatgpt',
    interfaceName: 'ChatGPT',
    accentHex: '#10A37F',
    lightBg: '#FFFFFF',
    darkBg: '#343541',
    lightSurface: '#F7F7F8',
    darkSurface: '#3E3F4B',
    proseStyle: 'sans',
    supportsArtifacts: false,
    supportsCanvas: true,
    supportsThinking: true,
    supportsDocumentContext: true,
    contextLimitLabel: '256K',
    greetingTitle: 'ChatGPT',
    greetingSubtitle: 'Canvas interactif, raisonnement multi-étapes, tableaux d’analyse et JSON strict.',
    composerPlaceholder: 'Envoyer un message…',
    disclaimerText: 'ChatGPT peut produire des informations inexactes sur des personnes, lieux ou faits.',
    modes: [
      { id: 'standard', label: 'Standard', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'canvas',
        label: 'Canvas',
        systemInstruction:
          'Produis un document ou un bloc de code complet, structuré et facilement éditable dans un bloc ```markdown ou ```html/```ts pour le panneau Canvas.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'reasoning',
        label: 'Raisonnement',
        systemInstruction:
          'Détaille ton raisonnement étape par étape dans <think>...</think> avant de donner la réponse finale claire.',
        reasoningEffort: 'high',
      },
      {
        id: 'tables',
        label: 'Analyse & Tableaux',
        systemInstruction:
          'Présente une analyse structurée avec au moins un tableau Markdown clair (| Colonne | ... |) et des recommandations concrètes.',
        reasoningEffort: 'low',
      },
      {
        id: 'json',
        label: 'JSON Structuré',
        systemInstruction: 'Réponds exclusivement avec un objet JSON valide et bien formaté dans un bloc ```json.',
        reasoningEffort: 'minimal',
      },
    ],
    starters: [
      {
        label: 'Expliquer simplement',
        prompt: 'Explique l’informatique quantique en termes simples avec un exemple concret',
      },
      {
        label: 'Comparer dans un tableau',
        prompt: 'Compare PostgreSQL, Firestore et Redis dans un tableau structuré selon la latence, les coûts et les cas d’usage',
      },
      {
        label: 'Écrire dans Canvas',
        prompt: 'Rédige une spécification technique complète pour un service de notifications temps réel dans Canvas',
      },
    ],
    capabilities: [
      'Édition et réécriture itérative côte à côte dans Canvas',
      'Raisonnement avancé, tableaux comparatifs et génération JSON stricte',
      'Enchaîne les questions en conservant le contexte complet de la session',
    ],
    limitations: [
      'Peut occasionnellement générer des informations inexactes ou datées',
      'Vérifiez toujours les extraits critiques avant mise en production',
      'Le panneau Canvas se met à jour dès qu’un bloc structuré est produit',
    ],
  },
  gemini: {
    brandKey: 'gemini',
    layoutVariant: 'gemini',
    interfaceName: 'Gemini',
    accentHex: '#1A73E8',
    lightBg: '#FFFFFF',
    darkBg: '#131314',
    lightSurface: '#F0F4F9',
    darkSurface: '#1E1F20',
    proseStyle: 'sans',
    supportsArtifacts: false,
    supportsCanvas: true,
    supportsThinking: true,
    supportsDocumentContext: true,
    contextLimitLabel: '1M',
    greetingTitle: 'De quoi avez-vous besoin aujourd’hui ?',
    greetingSubtitle: 'Deep Research, fenêtre contextuelle 1M, Canvas et plans d’action structurés.',
    composerPlaceholder: 'Saisissez une requête ici',
    disclaimerText: 'Gemini peut afficher des informations inexactes, y compris sur des personnes. Vérifiez donc ses réponses.',
    modes: [
      { id: 'standard', label: 'Standard', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'deep-research',
        label: 'Deep Research',
        systemInstruction:
          'Produis un dossier de recherche approfondi structuré en : 1) Synthèse exécutive, 2) Analyse multi-angles, 3) Tableau comparatif, 4) Risques et recommandations actionnables.',
        reasoningEffort: 'high',
      },
      {
        id: 'long-context',
        label: 'Synthèse 1M',
        systemInstruction:
          'Croise l’ensemble du document ou contexte fourni et structure la réponse avec points clés, citations exactes et actions.',
        reasoningEffort: 'low',
      },
      {
        id: 'canvas',
        label: 'Canvas',
        systemInstruction:
          'Rédige une proposition ou un composant complet prêt à être édité et exporté dans le panneau Canvas.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'plan',
        label: 'Plan d’action',
        systemInstruction: 'Organise la réponse en étapes numérotées avec livrables et critères de validation.',
        reasoningEffort: 'minimal',
      },
    ],
    starters: [
      {
        label: 'Aide-moi à rédiger du HTML, du CSS et du JS',
        prompt: 'Aide-moi à rédiger un composant HTML, CSS et JavaScript propre, accessible et réactif.',
      },
      {
        label: 'Lancer un dossier Deep Research',
        prompt: 'Réalise une analyse comparative approfondie des architectures edge vs serveur pour une application IA SaaS.',
      },
      {
        label: 'Synthétiser un document (fenêtre 1M)',
        prompt: 'Extrais les décisions clés, dépendances et points de vigilance du contexte fourni sous forme de tableau.',
      },
      {
        label: 'Crée un plan d’action technique',
        prompt: 'Établis une feuille de route étape par étape pour sécuriser et accélérer une API Express en production.',
      },
    ],
  },
  deepseek: {
    brandKey: 'deepseek',
    layoutVariant: 'deepseek',
    interfaceName: 'DeepSeek',
    accentHex: '#4D6BFE',
    lightBg: '#F8FAFC',
    darkBg: '#212327',
    lightSurface: '#FFFFFF',
    darkSurface: '#303238',
    proseStyle: 'sans',
    supportsArtifacts: true,
    supportsCanvas: false,
    supportsThinking: true,
    supportsDocumentContext: true,
    contextLimitLabel: '128K',
    greetingTitle: 'Bonjour, je suis DeepSeek.',
    greetingSubtitle: 'Comment puis-je vous aider aujourd’hui ?',
    composerPlaceholder: 'Message DeepSeek',
    disclaimerText: 'Contenu généré par DeepSeek — vérifiez les raisonnements critiques.',
    modes: [
      {
        id: 'fast',
        label: 'Réponse directe',
        systemInstruction: 'Réponds clairement, rapidement et sans préambule inutile.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'deepthink',
        label: 'DeepThink (R1)',
        systemInstruction:
          'Tu es en mode DeepThink. Décompose ta réflexion mathématique ou algorithmique entre <think> et </think>, puis donne une réponse finale complète.',
        reasoningEffort: 'high',
      },
      {
        id: 'code',
        label: 'Code & Complexité',
        systemInstruction:
          'Donne l’implémentation optimale avec analyse de complexité temporelle et spatiale (Big-O) et cas limites.',
        reasoningEffort: 'low',
      },
      {
        id: 'math',
        label: 'Maths & Logique',
        systemInstruction:
          'Fournis une démonstration rigoureuse étape par étape suivie d’une vérification explicite du résultat.',
        reasoningEffort: 'high',
      },
    ],
    starters: [
      {
        label: 'Optimiser un algorithme (Big-O)',
        prompt: 'Implémente en TypeScript un limiteur de débit (Token Bucket) en O(1) avec cas limites.',
      },
      {
        label: 'DeepThink sur la concurrence',
        prompt: 'Explique étape par étape comment éviter les conditions de concurrence lors de paiements idempotents.',
      },
      {
        label: 'Requête SQL analytique',
        prompt: 'Écris une requête PostgreSQL utilisant des fonctions de fenêtrage pour calculer la rétention à 30 jours.',
      },
      {
        label: 'Auditer une fonction asynchrone',
        prompt: 'Montre comment annuler proprement des requêtes concurrentes via AbortController sans fuite mémoire.',
      },
    ],
  },
  qwen: {
    brandKey: 'qwen',
    layoutVariant: 'centered',
    interfaceName: 'Qwen Chat',
    accentHex: '#4F46E5',
    lightBg: '#F8F9FC',
    darkBg: '#161822',
    lightSurface: '#FFFFFF',
    darkSurface: '#232634',
    proseStyle: 'sans',
    supportsArtifacts: true,
    supportsCanvas: false,
    supportsThinking: true,
    supportsDocumentContext: true,
    contextLimitLabel: '128K',
    greetingTitle: 'Bonjour, je suis Qwen.',
    greetingSubtitle: 'Qwen Coder, aperçus Web HTML, raisonnement QwQ et traduction technique.',
    composerPlaceholder: 'Écrire un message à Qwen…',
    disclaimerText: 'Qwen 4 Max — vérifiez toujours le code généré avant déploiement.',
    modes: [
      { id: 'engineering', label: 'Qwen Coder', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'web-preview',
        label: 'Aperçu Web',
        systemInstruction: 'Génère un composant HTML/CSS complet et valide dans un bloc ```html.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'qwq',
        label: 'QwQ Raisonnement',
        systemInstruction:
          'Expose ton raisonnement logique entre <think> et </think> puis donne la solution finale.',
        reasoningEffort: 'high',
      },
      {
        id: 'multilingual',
        label: 'Multilingue FR/EN',
        systemInstruction: 'Fournis la réponse en français avec les termes techniques clés et leur équivalent anglais exact.',
        reasoningEffort: 'minimal',
      },
    ],
    starters: [
      {
        label: 'Générer une page HTML propre',
        prompt: 'Génère une carte tarifaire B2B épurée en HTML et CSS moderne sans dépendance externe.',
      },
      {
        label: 'Traduire une documentation',
        prompt: 'Traduis et adapte en français technique une note de mise à jour logicielle sur la migration vers ESM.',
      },
      {
        label: 'Construire une regex robuste',
        prompt: 'Construis une expression régulière pour valider des identifiants sûrs et explique chaque segment.',
      },
      {
        label: 'Structurer un middleware Express',
        prompt: 'Propose un middleware Express de validation de schéma strict avec codes HTTP normalisés.',
      },
    ],
  },
  glm: {
    brandKey: 'glm',
    layoutVariant: 'centered',
    interfaceName: 'ChatGLM',
    accentHex: '#0284C7',
    lightBg: '#F6FAFD',
    darkBg: '#121B26',
    lightSurface: '#FFFFFF',
    darkSurface: '#1D2938',
    proseStyle: 'sans',
    supportsArtifacts: false,
    supportsCanvas: true,
    supportsThinking: false,
    supportsDocumentContext: true,
    contextLimitLabel: '128K',
    greetingTitle: 'GLM 5.4 — Prêt à collaborer.',
    greetingSubtitle: 'Runbooks opérationnels, extraction en tableaux et analyse documentaire 128K.',
    composerPlaceholder: 'Poser une question à ChatGLM…',
    disclaimerText: 'ChatGLM — relisez les procédures et chiffres sensibles.',
    modes: [
      { id: 'standard', label: 'Standard', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'procedure',
        label: 'Procédure & Runbook',
        systemInstruction: 'Présente la réponse sous forme de procédure opérationnelle numérotée avec prérequis et points de contrôle.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'table',
        label: 'Extraction Tableau',
        systemInstruction: 'Synthétise les informations clés dans un tableau Markdown clair (| Critère | Détail |).',
        reasoningEffort: 'minimal',
      },
      {
        id: 'doc128',
        label: 'Analyse Doc (128K)',
        systemInstruction: 'Analyse méthodiquement le document joint et extrais les points actionnables.',
        reasoningEffort: 'low',
      },
    ],
    starters: [
      {
        label: 'Rédiger un runbook d’incident',
        prompt: 'Rédige une procédure opérationnelle de diagnostic en 6 étapes face à une hausse de latence API.',
      },
      {
        label: 'Checklist de mise en production',
        prompt: 'Établis une liste de contrôle sécurité et performance avant le déploiement d’une application web.',
      },
      {
        label: 'Structurer un cahier des charges',
        prompt: 'Structure les sections essentielles d’un cahier des charges technique pour un portail client.',
      },
      {
        label: 'Analyser des exigences en tableau',
        prompt: 'Transforme une liste d’objectifs produit en tableau avec critères d’acceptation mesurables.',
      },
    ],
  },
  kimi: {
    brandKey: 'kimi',
    layoutVariant: 'centered',
    interfaceName: 'Kimi',
    accentHex: '#334155',
    lightBg: '#FAFAFA',
    darkBg: '#141517',
    lightSurface: '#FFFFFF',
    darkSurface: '#222428',
    proseStyle: 'sans',
    supportsArtifacts: false,
    supportsCanvas: true,
    supportsThinking: false,
    supportsDocumentContext: true,
    contextLimitLabel: '256K',
    greetingTitle: 'Bonjour, je suis Kimi.',
    greetingSubtitle: 'Recherche longue portée 256K, audit documentaire et synthèse avec citations.',
    composerPlaceholder: 'Interroger Kimi ou joindre un document…',
    disclaimerText: 'Kimi — vérifiez les citations et données extraites.',
    modes: [
      { id: 'research', label: 'Recherche 256K', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'audit',
        label: 'Audit Documentaire',
        systemInstruction:
          'Analyse méthodiquement le document joint, relève les incohérences et propose une synthèse structurée.',
        reasoningEffort: 'low',
      },
      {
        id: 'brief',
        label: 'Synthèse Exécutive',
        systemInstruction: 'Résume en 3 sections claires : Enjeux, Faits clés, Recommandations.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'extract',
        label: 'Extraction & Citations',
        systemInstruction: 'Extrais les chiffres, dates et passages exacts sous forme structurée.',
        reasoningEffort: 'minimal',
      },
    ],
    starters: [
      {
        label: 'Analyser un rapport joint',
        prompt: 'Extrais les 5 constats chiffrés majeurs et les zones d’incertitude du document ci-joint.',
      },
      {
        label: 'Vérifier des journaux serveur',
        prompt: 'Identifie les anomalies récurrentes dans les logs joints et classe-les par gravité.',
      },
      {
        label: 'Comparer deux clauses contractuelles',
        prompt: 'Liste les points d’attention juridiques et techniques à vérifier dans un contrat de sous-traitance API.',
      },
      {
        label: 'Préparer une revue trimestrielle',
        prompt: 'Organise une trame de revue trimestrielle claire orientée résultats et indicateurs mesurables.',
      },
    ],
  },
  minimax: {
    brandKey: 'minimax',
    layoutVariant: 'centered',
    interfaceName: 'MiniMax',
    accentHex: '#2563EB',
    lightBg: '#F8F9FB',
    darkBg: '#15171E',
    lightSurface: '#FFFFFF',
    darkSurface: '#222633',
    proseStyle: 'sans',
    supportsArtifacts: false,
    supportsCanvas: true,
    supportsThinking: false,
    supportsDocumentContext: true,
    contextLimitLabel: '128K',
    greetingTitle: 'MiniMax M4 — À votre écoute.',
    greetingSubtitle: 'Dialogue naturel, rédaction créative, copywriting UX et Canvas.',
    composerPlaceholder: 'Écrire à MiniMax M4…',
    disclaimerText: 'MiniMax M4 — relisez vos textes avant publication.',
    modes: [
      { id: 'natural', label: 'Dialogue Naturel', systemInstruction: '', reasoningEffort: 'minimal' },
      {
        id: 'creative',
        label: 'Rédaction Créative',
        systemInstruction: 'Adopte une plume expressive, fluide, précise et sans clichés publicitaires.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'product',
        label: 'Copywriting UX',
        systemInstruction: 'Rédige des textes d’interface courts, orientés action et immédiatement compréhensibles.',
        reasoningEffort: 'minimal',
      },
      {
        id: 'script',
        label: 'Scénarisation',
        systemInstruction: 'Structure un script ou une présentation produit avec rythme, accroche et appel à l’action clair.',
        reasoningEffort: 'minimal',
      },
    ],
    starters: [
      {
        label: 'Améliorer un texte d’accueil',
        prompt: 'Réécris un message de bienvenue utilisateur en 3 variantes claires, sobres et sans exagération.',
      },
      {
        label: 'Préparer un e-mail client',
        prompt: 'Rédige un e-mail professionnel pour informer les utilisateurs d’une nouvelle fonctionnalité de sécurité.',
      },
      {
        label: 'Imaginer des cas d’usage',
        prompt: 'Propose 5 scénarios concrets où une équipe support gagne du temps grâce à un assistant multi-modèles.',
      },
      {
        label: 'Structurer une FAQ',
        prompt: 'Rédige 6 questions-réponses claires sur la confidentialité des données et la gestion des sessions.',
      },
    ],
  },
};

export function resolveModelTheme(modelId: string): ModelWorkspaceTheme {
  const lower = modelId.toLowerCase();
  if (lower.includes('claude')) return MODEL_WORKSPACE_THEMES.claude;
  if (lower.includes('gpt')) return MODEL_WORKSPACE_THEMES.openai;
  if (lower.includes('gemini')) return MODEL_WORKSPACE_THEMES.gemini;
  if (lower.includes('deepseek')) return MODEL_WORKSPACE_THEMES.deepseek;
  if (lower.includes('qwen')) return MODEL_WORKSPACE_THEMES.qwen;
  if (lower.includes('glm')) return MODEL_WORKSPACE_THEMES.glm;
  if (lower.includes('kimi')) return MODEL_WORKSPACE_THEMES.kimi;
  if (lower.includes('minimax')) return MODEL_WORKSPACE_THEMES.minimax;
  return MODEL_WORKSPACE_THEMES.openai;
}

export interface ParsedThinkOutput {
  thinking: string | null;
  answer: string;
  isThinkingOpen: boolean;
}

export function extractThinkSections(raw: string): ParsedThinkOutput {
  const openTag = '<think>';
  const closeTag = '</think>';
  const startIdx = raw.indexOf(openTag);
  if (startIdx === -1) {
    return { thinking: null, answer: raw, isThinkingOpen: false };
  }

  const afterStart = startIdx + openTag.length;
  const endIdx = raw.indexOf(closeTag, afterStart);
  if (endIdx === -1) {
    const partialThinking = raw.slice(afterStart).trim();
    const prefix = raw.slice(0, startIdx).trim();
    return {
      thinking: partialThinking,
      answer: prefix,
      isThinkingOpen: true,
    };
  }

  const thinking = raw.slice(afterStart, endIdx).trim();
  const before = raw.slice(0, startIdx).trim();
  const after = raw.slice(endIdx + closeTag.length).trim();
  const answer = [before, after].filter(Boolean).join('\n\n');

  return {
    thinking: thinking || null,
    answer,
    isThinkingOpen: false,
  };
}

export interface ExtractedArtifact {
  title: string;
  language: string;
  code: string;
  isPreviewableHtml: boolean;
}

export function extractPrimaryArtifact(content: string): ExtractedArtifact | null {
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let best: ExtractedArtifact | null = null;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    const language = (match[1] || 'text').toLowerCase();
    const code = match[2].replace(/\n$/, '');
    const lineCount = code.split('\n').length;
    if (lineCount < 5 && language !== 'html' && language !== 'svg') continue;

    const isPreviewableHtml =
      language === 'html' ||
      language === 'svg' ||
      (code.includes('<html') && code.includes('</html>'));

    if (!best || code.length > best.code.length) {
      best = {
        title: isPreviewableHtml
          ? 'Aperçu HTML'
          : `Code ${language.toUpperCase()}`,
        language,
        code,
        isPreviewableHtml,
      };
    }
  }

  return best;
}

export const STUDIO_RESPONSE_STYLES: ModelStyleOption[] = [
  { id: 'normal', label: 'Normal', instruction: '' },
  {
    id: 'concis',
    label: 'Concis',
    instruction: 'Style de réponse : sois direct, précis et synthétique sans remplissage.',
  },
  {
    id: 'formel',
    label: 'Formel',
    instruction: 'Style de réponse : ton professionnel, structuré et rigoureux adapté à un document exécutif.',
  },
  {
    id: 'pedagogique',
    label: 'Pédagogique',
    instruction: 'Style de réponse : explique clairement les concepts étape par étape avec des exemples concrets.',
  },
];

export function buildConditionedMessages(params: {
  effortDirective?: string;
  connectorInstructions?: string[];
  modeInstruction?: string;
  styleInstruction?: string;
  history: ChatTurnInput[];
  userPrompt: string;
  attachedDocument?: string;
  fetchedWebContext?: string;
}): ChatTurnInput[] {
  const turns: ChatTurnInput[] = [];
  const systemParts = [
    (params.effortDirective || '').trim(),
    ...(params.connectorInstructions || []).map((item) => item.trim()),
    (params.modeInstruction || '').trim(),
    (params.styleInstruction || '').trim(),
  ].filter(Boolean);

  if (systemParts.length > 0) {
    turns.push({ role: 'system', content: systemParts.join('\n\n') });
  }

  for (const item of params.history.slice(-16)) {
    turns.push(item);
  }

  const contextBlocks: string[] = [];
  const webText = (params.fetchedWebContext || '').trim();
  if (webText) {
    contextBlocks.push(`Contenu Web récupéré via Connecteur URL :\n---\n${webText.slice(0, 14000)}\n---`);
  }
  const docText = (params.attachedDocument || '').trim();
  if (docText) {
    contextBlocks.push(`Document / fichier joint :\n---\n${docText.slice(0, 22000)}\n---`);
  }

  const finalUserPrompt =
    contextBlocks.length > 0
      ? `${contextBlocks.join('\n\n')}\n\nConsigne : ${params.userPrompt.trim()}`
      : params.userPrompt.trim();

  turns.push({ role: 'user', content: finalUserPrompt });
  return turns;
}
