import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  AGENT_COMMAND_TIMEOUT_MS,
  WORKSPACE_ROOT,
  buildSanitizedBashEnv,
  ensureWorkspaceRoot,
  resolveWorkspacePath,
  truncateOutput,
} from './agentSandbox.ts';

export interface InstalledSkillInfo {
  slug: string;
  name: string;
  description: string;
  path: string;
  excerpt: string;
}

export interface ParsedGitHubSkillSource {
  owner: string;
  repo: string;
  branch?: string;
  subpath?: string;
  cloneUrl: string;
  slug: string;
}

const SAFE_SEGMENT_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,80}$/;

export function parseGitHubSkillUrl(rawUrl: string):
  | { ok: true; source: ParsedGitHubSkillSource }
  | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes('..')) {
    return { ok: false, error: 'URL GitHub invalide ou contenant une traversée non autorisée.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'URL GitHub invalide.' };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
    return {
      ok: false,
      error: 'Seules les URL HTTPS officielles github.com sont autorisées pour installer un skill.',
    };
  }

  const segments = parsed.pathname
    .replace(/\.git$/i, '')
    .split('/')
    .filter(Boolean);

  if (segments.length < 2) {
    return { ok: false, error: 'URL GitHub incomplète (attendu : https://github.com/owner/repo).' };
  }

  const [owner, repo, mode, branch, ...rest] = segments;
  if (!SAFE_SEGMENT_RE.test(owner) || !SAFE_SEGMENT_RE.test(repo) || owner === '..' || repo === '..') {
    return { ok: false, error: 'Nom de dépôt GitHub invalide.' };
  }

  const cleanSubpathParts = rest.filter((s) => s && s !== '.' && s !== '..');
  if (cleanSubpathParts.length !== rest.length) {
    return { ok: false, error: 'Sous-chemin GitHub non autorisé.' };
  }

  const safeBranch =
    mode === 'tree' && branch && /^[a-zA-Z0-9._/-]{1,80}$/.test(branch) && !branch.includes('..')
      ? branch
      : undefined;

  const lastSub = cleanSubpathParts[cleanSubpathParts.length - 1];
  const rawSlug = (lastSub || repo).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  const slug = rawSlug.slice(0, 64) || 'custom-skill';

  return {
    ok: true,
    source: {
      owner,
      repo,
      branch: safeBranch,
      subpath: cleanSubpathParts.length > 0 ? cleanSubpathParts.join('/') : undefined,
      cloneUrl: `https://github.com/${owner}/${repo}.git`,
      slug,
    },
  };
}

export function extractGitHubUrlsFromPrompt(text: string): string[] {
  const matches = text.match(/https:\/\/github\.com\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+(?:\/[^\s"'<>)]*)?/g) || [];
  const seen = new Set<string>();
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '');
    seen.add(cleaned);
  }
  return Array.from(seen);
}

function parseSkillFrontmatter(markdown: string, fallbackName: string): {
  name: string;
  description: string;
  excerpt: string;
} {
  let name = fallbackName;
  let description = 'Skill installé dans workspace/.claude/skills/';
  let body = markdown;

  const fmMatch = markdown.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (fmMatch) {
    const fm = fmMatch[1];
    body = fmMatch[2] || '';
    const nameMatch = fm.match(/^name:\s*(.+)$/im);
    const descMatch = fm.match(/^description:\s*(.+)$/im);
    if (nameMatch?.[1]) name = nameMatch[1].replace(/^["']|["']$/g, '').trim();
    if (descMatch?.[1]) description = descMatch[1].replace(/^["']|["']$/g, '').trim();
  } else {
    const headingMatch = markdown.match(/^#\s+(.+)$/m);
    if (headingMatch?.[1]) name = headingMatch[1].trim();
  }

  return {
    name: name.slice(0, 100),
    description: description.slice(0, 260),
    excerpt: body.replace(/\s+/g, ' ').trim().slice(0, 700),
  };
}

function findPrimarySkillFile(dirPath: string, depth = 0): string | null {
  if (depth > 3 || !fs.existsSync(dirPath)) return null;
  const direct = path.join(dirPath, 'SKILL.md');
  if (fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    if (entry.isDirectory()) {
      const nested = findPrimarySkillFile(path.join(dirPath, entry.name), depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

export function listInstalledWorkspaceSkills(baseDir: string = WORKSPACE_ROOT): InstalledSkillInfo[] {
  const realBase = ensureWorkspaceRoot(baseDir);
  const skillsRoot = path.join(realBase, '.claude', 'skills');
  if (!fs.existsSync(skillsRoot)) return [];

  const entries = fs.readdirSync(skillsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const skills: InstalledSkillInfo[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(skillsRoot, entry.name);
    const skillFile = findPrimarySkillFile(skillDir);
    const fallbackMd =
      skillFile ||
      (fs.existsSync(path.join(skillDir, 'README.md')) ? path.join(skillDir, 'README.md') : null);

    if (!fallbackMd) continue;

    try {
      const content = fs.readFileSync(fallbackMd, 'utf8');
      const parsed = parseSkillFrontmatter(content, entry.name);
      skills.push({
        slug: entry.name,
        name: parsed.name,
        description: parsed.description,
        path: path.relative(realBase, fallbackMd),
        excerpt: parsed.excerpt,
      });
    } catch {
      // ignore unreadable skill file
    }
  }

  return skills;
}

function runGitCloneSandboxed(
  cloneUrl: string,
  targetDir: string,
  realBase: string,
  branch?: string,
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const args = ['clone', '--depth', '1'];
    if (branch) {
      args.push('--branch', branch);
    }
    args.push(cloneUrl, targetDir);

    let output = '';
    let timedOut = false;

    const child = spawn('git', args, {
      cwd: realBase,
      env: buildSanitizedBashEnv(realBase),
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const onData = (chunk: Buffer) => {
      if (output.length < 16000) output += chunk.toString('utf8');
    };
    child.stdout?.on('data', onData);
    child.stderr?.on('data', onData);

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, AGENT_COMMAND_TIMEOUT_MS);

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ ok: false, output: err.message });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) {
        resolve({ ok: false, output: 'Délai de 30 s dépassé lors du clonage GitHub.' });
        return;
      }
      resolve({ ok: code === 0, output: output.trim() });
    });
  });
}

async function fetchRawGitHubSkillFallback(
  source: ParsedGitHubSkillSource,
): Promise<{ ok: true; markdown: string } | { ok: false; error: string }> {
  const branches = source.branch ? [source.branch] : ['main', 'master'];
  const relCandidates = source.subpath
    ? [`${source.subpath}/SKILL.md`, `${source.subpath}/README.md`]
    : ['SKILL.md', 'skills/SKILL.md', 'README.md'];

  for (const br of branches) {
    for (const rel of relCandidates) {
      const rawUrl = `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${br}/${rel}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(rawUrl, {
          headers: { 'User-Agent': 'Aetheris-SkillInstaller/1.0' },
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          const text = await res.text();
          if (text.trim()) {
            return { ok: true, markdown: text.slice(0, 60_000) };
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }
  }

  return { ok: false, error: 'Impossible de télécharger SKILL.md ou README.md depuis GitHub.' };
}

export async function executeInstallSkillTool(
  input: Record<string, unknown>,
  baseDir: string = WORKSPACE_ROOT,
): Promise<{ ok: boolean; output: string; truncated: boolean }> {
  const realBase = ensureWorkspaceRoot(baseDir);
  const rawSource = typeof input.source_url === 'string' ? input.source_url.trim() : '';
  const rawMarkdown = typeof input.skill_markdown === 'string' ? input.skill_markdown.trim() : '';
  const customSlug =
    typeof input.skill_name === 'string'
      ? input.skill_name.toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
      : '';

  if (rawSource) {
    const parsed = parseGitHubSkillUrl(rawSource);
    if (parsed.ok === false) {
      return { ok: false, output: parsed.error, truncated: false };
    }
    const slug = customSlug || parsed.source.slug;
    const targetRel = `.claude/skills/${slug}`;
    const resolved = resolveWorkspacePath(targetRel, realBase);
    if (resolved.ok === false) {
      return { ok: false, output: resolved.error, truncated: false };
    }

    fs.mkdirSync(path.dirname(resolved.fullPath), { recursive: true });
    if (fs.existsSync(resolved.fullPath)) {
      fs.rmSync(resolved.fullPath, { recursive: true, force: true });
    }

    const cloneRes = await runGitCloneSandboxed(
      parsed.source.cloneUrl,
      resolved.fullPath,
      realBase,
      parsed.source.branch,
    );

    if (cloneRes.ok) {
      // Remove nested .git to keep workspace lightweight and avoid exposing repo metadata
      const gitDir = path.join(resolved.fullPath, '.git');
      if (fs.existsSync(gitDir)) {
        fs.rmSync(gitDir, { recursive: true, force: true });
      }
      const primary = findPrimarySkillFile(resolved.fullPath);
      const summary = primary
        ? `Skill "${slug}" installé dans workspace/${path.relative(realBase, primary)}`
        : `Dépôt skill "${slug}" installé dans workspace/${targetRel}/`;
      const tr = truncateOutput(`${summary}\n${cloneRes.output}`.trim());
      return { ok: true, ...tr };
    }

    // Fallback: download SKILL.md directly over HTTPS if git clone is unavailable
    const rawFallback = await fetchRawGitHubSkillFallback(parsed.source);
    if (rawFallback.ok) {
      fs.mkdirSync(resolved.fullPath, { recursive: true });
      const destFile = path.join(resolved.fullPath, 'SKILL.md');
      fs.writeFileSync(destFile, rawFallback.markdown, 'utf8');
      return {
        ok: true,
        output: `Skill "${slug}" téléchargé et installé dans workspace/${targetRel}/SKILL.md`,
        truncated: false,
      };
    }

    return {
      ok: false,
      output: `Échec de l’installation du skill depuis ${rawSource} : ${cloneRes.output || rawFallback.error}`,
      truncated: false,
    };
  }

  if (rawMarkdown) {
    const slug = customSlug || `skill-${Date.now().toString(36)}`;
    const targetRel = `.claude/skills/${slug}/SKILL.md`;
    const resolved = resolveWorkspacePath(targetRel, realBase);
    if (resolved.ok === false) {
      return { ok: false, output: resolved.error, truncated: false };
    }
    fs.mkdirSync(path.dirname(resolved.fullPath), { recursive: true });
    fs.writeFileSync(resolved.fullPath, rawMarkdown.slice(0, 60_000), 'utf8');
    return {
      ok: true,
      output: `Skill "${slug}" enregistré dans workspace/${targetRel}`,
      truncated: false,
    };
  }

  return {
    ok: false,
    output: 'Fournissez une URL GitHub (source_url) ou le contenu Markdown (skill_markdown) du skill.',
    truncated: false,
  };
}
