import fs from 'node:fs';
import path from 'node:path';
import { WORKSPACE_ROOT, ensureWorkspaceRoot, listWorkspaceFiles } from './agentSandbox.ts';
import { listInstalledWorkspaceSkills, parseGitHubSkillUrl } from './skillInstaller.ts';
import { fetchSafePublicUrl, validatePublicHttpUrl } from './webAccess.ts';

export type ServerConnectorKind = 'github' | 'rest_api' | 'workspace' | 'web_page';

export interface CustomConnectorPayload {
  id: string;
  name: string;
  kind: 'url' | 'context';
  targetUrl?: string;
  instructions?: string;
}

export async function fetchGitHubConnectorData(
  repoUrl: string,
): Promise<{ ok: true; title: string; summary: string } | { ok: false; error: string }> {
  const parsed = parseGitHubSkillUrl(repoUrl);
  if (parsed.ok === false) return parsed;

  const { owner, repo, branch, subpath } = parsed.source;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const apiBase = `https://api.github.com/repos/${owner}/${repo}`;
    const headers = {
      'User-Agent': 'Aetheris-Connector/1.0',
      Accept: 'application/vnd.github+json',
    };

    const [repoRes, treeRes, readmeRes] = await Promise.allSettled([
      fetch(apiBase, { headers, signal: controller.signal }),
      fetch(
        `${apiBase}/contents/${subpath ? encodeURI(subpath) : ''}${
          branch ? `?ref=${encodeURIComponent(branch)}` : ''
        }`,
        { headers, signal: controller.signal },
      ),
      fetch(`${apiBase}/readme`, {
        headers: { ...headers, Accept: 'application/vnd.github.raw+json' },
        signal: controller.signal,
      }),
    ]);

    clearTimeout(timer);

    let repoDesc = '';
    let stars = 0;
    let defaultBranch = branch || 'main';
    if (repoRes.status === 'fulfilled' && repoRes.value.ok) {
      const meta = (await repoRes.value.json()) as {
        description?: string;
        stargazers_count?: number;
        default_branch?: string;
      };
      repoDesc = meta.description || '';
      stars = meta.stargazers_count || 0;
      if (meta.default_branch) defaultBranch = meta.default_branch;
    }

    let fileList: string[] = [];
    if (treeRes.status === 'fulfilled' && treeRes.value.ok) {
      const items = (await treeRes.value.json()) as Array<{ name?: string; type?: string }>;
      if (Array.isArray(items)) {
        fileList = items
          .slice(0, 30)
          .map((i) => `${i.name}${i.type === 'dir' ? '/' : ''}`);
      }
    }

    let readmeText = '';
    if (readmeRes.status === 'fulfilled' && readmeRes.value.ok) {
      readmeText = (await readmeRes.value.text()).slice(0, 4000);
    }

    if (!repoDesc && fileList.length === 0 && !readmeText) {
      return {
        ok: false,
        error: `Impossible de lire le dépôt GitHub ${owner}/${repo} (dépôt privé ou introuvable).`,
      };
    }

    const lines = [
      `Dépôt GitHub : ${owner}/${repo} (branche ${defaultBranch}, ★ ${stars})`,
      repoDesc ? `Description : ${repoDesc}` : '',
      fileList.length > 0 ? `Fichiers racine : ${fileList.join(', ')}` : '',
      readmeText ? `Extrait README :\n${readmeText}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    return {
      ok: true,
      title: `GitHub · ${owner}/${repo}`,
      summary: lines.slice(0, 6000),
    };
  } catch {
    clearTimeout(timer);
    return { ok: false, error: 'Délai dépassé lors de la lecture du dépôt GitHub.' };
  }
}

export async function fetchRestApiConnectorData(
  rawUrl: string,
): Promise<{ ok: true; title: string; summary: string } | { ok: false; error: string }> {
  const check = await validatePublicHttpUrl(rawUrl);
  if (check.ok === false) return check;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(check.url.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'Aetheris-APIConnector/1.0',
        Accept: 'application/json, text/plain, */*',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return { ok: false, error: `L’API a répondu avec le statut ${res.status}.` };
    }

    const finalCheck = await validatePublicHttpUrl(res.url || check.url.toString());
    if (finalCheck.ok === false) {
      return { ok: false, error: 'Redirection non autorisée détectée.' };
    }

    const raw = (await res.text()).slice(0, 24_000);
    let formatted = raw;
    try {
      const parsed = JSON.parse(raw);
      formatted = JSON.stringify(parsed, null, 2).slice(0, 6000);
    } catch {
      formatted = raw.slice(0, 6000);
    }

    return {
      ok: true,
      title: `API · ${check.url.hostname}${check.url.pathname}`,
      summary: `Endpoint : ${finalCheck.url.toString()}\n${formatted}`,
    };
  } catch {
    clearTimeout(timer);
    return { ok: false, error: 'Délai dépassé lors de l’appel au connecteur API.' };
  }
}

export function buildWorkspaceConnectorSnapshot(baseDir: string = WORKSPACE_ROOT): {
  title: string;
  summary: string;
} {
  const realBase = ensureWorkspaceRoot(baseDir);
  const files = listWorkspaceFiles(realBase);
  const skills = listInstalledWorkspaceSkills(realBase);

  const previewSnippets: string[] = [];
  for (const f of files.slice(0, 5)) {
    if (f.size > 0 && f.size <= 16_000) {
      try {
        const content = fs.readFileSync(path.join(realBase, f.path), 'utf8').slice(0, 900);
        previewSnippets.push(`--- ${f.path} ---\n${content}`);
      } catch {
        // ignore unreadable file
      }
    }
  }

  const lines = [
    `Fichiers dans workspace/ (${files.length}) : ${
      files.length > 0 ? files.map((f) => `${f.path} (${f.size} o)`).join(', ') : '(aucun)'
    }`,
    skills.length > 0
      ? `Skills installés (${skills.length}) : ${skills.map((s) => `${s.name}: ${s.description}`).join(' | ')}`
      : 'Skills installés : aucun',
    ...previewSnippets,
  ];

  return {
    title: `Workspace (${files.length} fichiers, ${skills.length} skills)`,
    summary: lines.join('\n').slice(0, 6000),
  };
}

export async function resolveDynamicConnectorContexts(
  customConnectors: CustomConnectorPayload[],
): Promise<string[]> {
  if (!Array.isArray(customConnectors) || customConnectors.length === 0) return [];

  const capped = customConnectors.slice(0, 6);
  const resolved = await Promise.all(
    capped.map(async (conn) => {
      const cleanName = (conn.name || 'Connecteur').trim().slice(0, 60);
      if (conn.kind === 'context') {
        const inst = (conn.instructions || '').trim().slice(0, 2500);
        return inst ? `[Connecteur ${cleanName}]\n${inst}` : '';
      }
      if (conn.kind === 'url' && conn.targetUrl) {
        const url = conn.targetUrl.trim();
        if (/^https:\/\/github\.com\//i.test(url)) {
          const gh = await fetchGitHubConnectorData(url);
          return gh.ok ? `[Connecteur ${cleanName}]\n${gh.summary}` : '';
        }
        const page = await fetchSafePublicUrl(url, 3500, 2500);
        return page.ok ? `[Connecteur ${cleanName} (${page.url})]\n${page.text}` : '';
      }
      return '';
    }),
  );

  return resolved.filter(Boolean);
}
