export interface ClaudeDirectoryConnector {
  id: string;
  name: string;
  description: string;
  category:
    | 'Stockage'
    | 'Communication'
    | 'Productivité'
    | 'Développement'
    | 'Design'
    | 'Automatisation';
  colorHex: string;
  instruction: string;
}

export interface ClaudeProjectRecord {
  id: string;
  name: string;
  description: string;
  createdAt: number;
}

export const CLAUDE_DIRECTORY_CONNECTORS: ClaudeDirectoryConnector[] = [
  {
    id: 'google-drive',
    name: 'Google Drive',
    description: 'Fichiers et documents',
    category: 'Stockage',
    colorHex: '#4285f4',
    instruction:
      'Connecteur Google Drive actif : structure la réponse en tenant compte des documents partagés, comptes rendus et classements Drive mentionnés.',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Lire et rédiger des e-mails',
    category: 'Communication',
    colorHex: '#d93025',
    instruction:
      'Connecteur Gmail actif : privilégie un format e-mail prêt à envoyer (Objet, Salutation, Corps structuré, Signature) si pertinent.',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    description: 'Agenda et rendez-vous',
    category: 'Productivité',
    colorHex: '#1a73e8',
    instruction:
      'Connecteur Google Calendar actif : organise les échéances, créneaux horaires et rappels de façon chronologique claire.',
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Messages d’équipe',
    category: 'Communication',
    colorHex: '#611f69',
    instruction:
      'Connecteur Slack actif : adapte les synthèses au format court et actionnable adapté aux canaux d’équipe Slack.',
  },
  {
    id: 'notion',
    name: 'Notion',
    description: 'Pages et bases de données',
    category: 'Productivité',
    colorHex: '#2b2b2b',
    instruction:
      'Connecteur Notion actif : structure les contenus avec titres, checklists et propriétés compatibles Notion.',
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Dépôts et tickets',
    category: 'Développement',
    colorHex: '#24292f',
    instruction:
      'Connecteur GitHub actif : réfère-toi aux bonnes pratiques de pull requests, issues, diffs et revue de code GitHub.',
  },
  {
    id: 'asana',
    name: 'Asana',
    description: 'Tâches et projets',
    category: 'Productivité',
    colorHex: '#f06a6a',
    instruction:
      'Connecteur Asana actif : découpe les plans en tâches assignables avec priorités et jalons mesurables.',
  },
  {
    id: 'canva',
    name: 'Canva',
    description: 'Créer des designs',
    category: 'Design',
    colorHex: '#00a5b5',
    instruction:
      'Connecteur Canva actif : propose des hiérarchies visuelles, accroches et palettes prêtes pour une mise en page.',
  },
  {
    id: 'figma',
    name: 'Figma',
    description: 'Maquettes et prototypes',
    category: 'Design',
    colorHex: '#a259ff',
    instruction:
      'Connecteur Figma actif : raisonne en composants réutilisables, tokens de design, espacements et parcours utilisateur.',
  },
  {
    id: 'linear',
    name: 'Linear',
    description: 'Suivi de tickets',
    category: 'Développement',
    colorHex: '#5e6ad2',
    instruction:
      'Connecteur Linear actif : rédige des tickets techniques précis (Contexte, Critères d’acceptation, Estimation).',
  },
  {
    id: 'atlassian',
    name: 'Atlassian',
    description: 'Jira et Confluence',
    category: 'Développement',
    colorHex: '#0052cc',
    instruction:
      'Connecteur Atlassian actif : aligne les spécifications avec le format Confluence / Jira (User Stories, risques, dépendances).',
  },
  {
    id: 'zapier',
    name: 'Zapier',
    description: 'Automatiser des tâches',
    category: 'Automatisation',
    colorHex: '#ff4f00',
    instruction:
      'Connecteur Zapier actif : modélise les workflows en Déclencheur -> Filtre -> Action avec gestion des cas d’erreur.',
  },
];

export interface ClaudeStarterChip {
  id: 'write' | 'learn' | 'code' | 'life' | 'choice';
  label: string;
  prompt: string;
}

export const CLAUDE_STARTER_CHIPS: ClaudeStarterChip[] = [
  {
    id: 'write',
    label: 'Écrire',
    prompt: 'Aide-moi à rédiger un e-mail professionnel.',
  },
  {
    id: 'learn',
    label: 'Apprendre',
    prompt: 'Explique-moi comment fonctionne l’intelligence artificielle.',
  },
  {
    id: 'code',
    label: 'Code',
    prompt: 'Aide-moi à déboguer ce code Python.',
  },
  {
    id: 'life',
    label: 'Vie perso',
    prompt: 'Donne-moi des idées pour organiser mon week-end.',
  },
  {
    id: 'choice',
    label: 'Au choix de Claude',
    prompt: 'Surprends-moi avec quelque chose d’intéressant.',
  },
];

export const CLAUDE_RESPONSE_STYLES = [
  { id: 'normal', label: 'Normal', instruction: '' },
  {
    id: 'concis',
    label: 'Concis',
    instruction: 'Style de réponse : sois direct, précis et synthétique sans remplissage.',
  },
  {
    id: 'explicatif',
    label: 'Explicatif',
    instruction:
      'Style de réponse : détaille les explications avec clarté, exemples concrets et structure progressive.',
  },
  {
    id: 'formel',
    label: 'Formel',
    instruction:
      'Style de réponse : ton professionnel, structuré et rigoureux adapté à un document exécutif.',
  },
  {
    id: 'pedagogique',
    label: 'Pédagogique',
    instruction:
      'Style de réponse : explique clairement les concepts étape par étape avec des analogies simples.',
  },
];

export function getClaudeGreeting(hour: number, firstName?: string): string {
  const prefix = hour >= 18 || hour < 5 ? 'Bonsoir' : 'Bonjour';
  const cleanName = (firstName || '').trim();
  return cleanName ? `${prefix}, ${cleanName}` : prefix;
}

export function filterClaudeDirectoryConnectors(
  connectors: ClaudeDirectoryConnector[],
  category: string,
  searchQuery: string,
): ClaudeDirectoryConnector[] {
  const q = searchQuery.trim().toLowerCase();
  return connectors.filter((c) => {
    const matchCat = !category || category === 'Tous' || c.category === category;
    if (!matchCat) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.description.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q)
    );
  });
}

export function loadClaudeDirectoryState(uid?: string): Record<string, boolean> {
  if (typeof window === 'undefined') return { 'google-drive': true };
  try {
    const raw = window.localStorage.getItem(`aetheris_claude_dir_${uid || 'anon'}`);
    if (!raw) return { 'google-drive': true };
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { 'google-drive': true };
    }
    const clean: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'boolean') clean[k] = v;
    }
    return clean;
  } catch {
    return { 'google-drive': true };
  }
}

export function saveClaudeDirectoryState(state: Record<string, boolean>, uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`aetheris_claude_dir_${uid || 'anon'}`, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function loadClaudeProjects(uid?: string): ClaudeProjectRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`aetheris_claude_projects_${uid || 'anon'}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p): p is ClaudeProjectRecord => {
      if (!p || typeof p !== 'object') return false;
      const obj = p as Record<string, unknown>;
      return typeof obj.id === 'string' && typeof obj.name === 'string';
    });
  } catch {
    return [];
  }
}

export function saveClaudeProjects(items: ClaudeProjectRecord[], uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `aetheris_claude_projects_${uid || 'anon'}`,
      JSON.stringify(items.slice(0, 30)),
    );
  } catch {
    // ignore storage errors
  }
}
