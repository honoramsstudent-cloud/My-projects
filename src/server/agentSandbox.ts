import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export const WORKSPACE_ROOT = path.resolve(process.cwd(), 'workspace');
export const AGENT_COMMAND_TIMEOUT_MS = 30_000;
export const AGENT_MAX_OUTPUT_CHARS = 10_000;

export function ensureWorkspaceRoot(baseDir: string = WORKSPACE_ROOT): string {
  fs.mkdirSync(baseDir, { recursive: true });
  return fs.realpathSync(baseDir);
}

function findDeepestExistingAncestor(targetPath: string): string {
  let current = targetPath;
  while (!fs.existsSync(current)) {
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return current;
}

export function resolveWorkspacePath(
  rawInputPath: string,
  baseDir: string = WORKSPACE_ROOT,
): { ok: true; fullPath: string; relativePath: string } | { ok: false; error: string } {
  if (typeof rawInputPath !== 'string') {
    return { ok: false, error: 'Chemin de fichier invalide.' };
  }

  const trimmed = rawInputPath.trim();
  if (!trimmed || trimmed.includes('\0')) {
    return { ok: false, error: 'Chemin de fichier vide ou non autorisé.' };
  }

  const realBase = ensureWorkspaceRoot(baseDir);

  let candidate = trimmed;
  if (candidate === '.' || candidate === './' || candidate === 'workspace' || candidate === '/workspace' || candidate === '/workspace/') {
    return { ok: true, fullPath: realBase, relativePath: '.' };
  }

  if (candidate.startsWith('/workspace/')) {
    candidate = candidate.slice('/workspace/'.length);
  } else if (candidate.startsWith('workspace/')) {
    candidate = candidate.slice('workspace/'.length);
  } else if (candidate.startsWith('./')) {
    candidate = candidate.slice(2);
  }

  if (candidate.split(/[\\/]/).some((seg) => seg === '..')) {
    return {
      ok: false,
      error: `Accès refusé : traversée '..' interdite hors de workspace/ (${trimmed}).`,
    };
  }

  let resolved: string;
  if (path.isAbsolute(candidate)) {
    const normalizedAbs = path.resolve(candidate);
    if (normalizedAbs !== realBase && !normalizedAbs.startsWith(realBase + path.sep)) {
      return {
        ok: false,
        error: `Accès refusé : le chemin absolu "${trimmed}" est hors du dossier isolé workspace/.`,
      };
    }
    resolved = normalizedAbs;
  } else {
    resolved = path.resolve(realBase, candidate);
  }

  if (resolved !== realBase && !resolved.startsWith(realBase + path.sep)) {
    return {
      ok: false,
      error: `Accès refusé : "${trimmed}" sort du dossier isolé workspace/.`,
    };
  }

  // Symlink escape guard via realpath on deepest existing ancestor
  const existingAncestor = findDeepestExistingAncestor(resolved);
  const realAncestor = fs.realpathSync(existingAncestor);
  if (realAncestor !== realBase && !realAncestor.startsWith(realBase + path.sep)) {
    return {
      ok: false,
      error: `Accès refusé : lien symbolique pointant hors de workspace/ (${trimmed}).`,
    };
  }

  const relativePath = path.relative(realBase, resolved) || '.';
  return { ok: true, fullPath: resolved, relativePath };
}

export function validateBashCommand(
  rawCommand: string,
  baseDir: string = WORKSPACE_ROOT,
): { ok: true; command: string } | { ok: false; error: string } {
  if (typeof rawCommand !== 'string') {
    return { ok: false, error: 'Commande invalide.' };
  }
  const command = rawCommand.trim();
  if (!command) {
    return { ok: false, error: 'Commande vide.' };
  }
  if (command.length > 8000 || command.includes('\0')) {
    return { ok: false, error: 'Commande trop longue ou contenant des caractères non autorisés.' };
  }

  // 1. Interdiction stricte de sudo et élévation de privilèges
  if (/(^|[;|&(\s`'"$])(sudo|doas|pkexec|su)(\s|$|[;|&)])/i.test(command)) {
    return {
      ok: false,
      error: 'Commande bloquée par sécurité : utilisation de sudo / élévation de privilèges interdite.',
    };
  }

  // 2. Interdiction de lire ou exposer des fichiers secrets / environnement hôte
  if (
    /(\.env\b|\/\.git\b|firebase-applet-config|\/proc\/self\/environ|printenv\b|\benv\b\s*($|[|;]))/i.test(
      command,
    )
  ) {
    return {
      ok: false,
      error: 'Commande bloquée par sécurité : accès aux fichiers secrets ou variables d’environnement interdit.',
    };
  }

  // 3. Interdiction de traverser hors de workspace/ via ..
  if (/(^|[\/\s;|&`"'(=])\.\.(\/|$|\s|;|&|`|"|')/.test(command)) {
    return {
      ok: false,
      error: 'Commande bloquée par sécurité : navigation ".." hors de workspace/ interdite.',
    };
  }

  // 4. Interdiction d'opérations destructrices ou de manipulation sur des chemins absolus hors workspace/
  const realBase = path.resolve(baseDir);
  const absPaths = command.match(/(?:^|[\s"'=])(\/[^\s"'`;|&)]*)/g) || [];
  for (const rawMatch of absPaths) {
    const cleanAbs = rawMatch.trim().replace(/^['"=]/, '');
    const allowedSystemBins =
      cleanAbs.startsWith('/dev/null') ||
      cleanAbs.startsWith('/usr/bin/') ||
      cleanAbs.startsWith('/usr/local/bin/') ||
      cleanAbs.startsWith('/bin/') ||
      cleanAbs === '/workspace' ||
      cleanAbs.startsWith('/workspace/') ||
      cleanAbs === realBase ||
      cleanAbs.startsWith(realBase + path.sep);

    if (!allowedSystemBins) {
      return {
        ok: false,
        error: `Commande bloquée par sécurité : chemin hors de workspace/ non autorisé (${cleanAbs}).`,
      };
    }
  }

  // 5. Interdiction spécifique de suppression/déplacement vers ~, $HOME, ou racine
  if (/\b(rm|rmdir|unlink|shred|mv|dd|mkfs|chmod|chown|truncate)\b/i.test(command)) {
    if (/(~|\$HOME|\$PWD\/\.\.)/i.test(command)) {
      return {
        ok: false,
        error: 'Commande bloquée par sécurité : suppression ou modification hors de workspace/ interdite.',
      };
    }
  }

  if (/\b(shutdown|reboot|poweroff|halt|init\s+0|mkfs\.)\b/i.test(command)) {
    return { ok: false, error: 'Commande système bloquée par sécurité.' };
  }

  return { ok: true, command };
}

export function truncateOutput(text: string, maxChars: number = AGENT_MAX_OUTPUT_CHARS): {
  output: string;
  truncated: boolean;
} {
  if (text.length <= maxChars) {
    return { output: text, truncated: false };
  }
  const headSize = Math.floor(maxChars * 0.72);
  const tailSize = maxChars - headSize - 80;
  const omitted = text.length - headSize - tailSize;
  const output = `${text.slice(0, headSize)}\n\n... [${omitted} caractères tronqués] ...\n\n${text.slice(
    text.length - tailSize,
  )}`;
  return { output, truncated: true };
}

export function buildSanitizedBashEnv(realBase: string): NodeJS.ProcessEnv {
  const safeEnv: NodeJS.ProcessEnv = {
    PATH: process.env.PATH || '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    HOME: realBase,
    PWD: realBase,
    WORKSPACE_DIR: realBase,
    LANG: process.env.LANG || 'C.UTF-8',
    TERM: 'xterm-256color',
    NODE_ENV: 'development',
    npm_config_cache: path.join(realBase, '.npm-cache'),
  };
  return safeEnv;
}

export async function executeSandboxedBash(
  rawCommand: string,
  options?: { baseDir?: string; timeoutMs?: number; maxChars?: number },
): Promise<{
  ok: boolean;
  output: string;
  exitCode: number | null;
  timedOut: boolean;
  truncated: boolean;
}> {
  const baseDir = options?.baseDir ?? WORKSPACE_ROOT;
  const timeoutMs = options?.timeoutMs ?? AGENT_COMMAND_TIMEOUT_MS;
  const maxChars = options?.maxChars ?? AGENT_MAX_OUTPUT_CHARS;

  const check = validateBashCommand(rawCommand, baseDir);
  if (check.ok === false) {
    return {
      ok: false,
      output: check.error,
      exitCode: 126,
      timedOut: false,
      truncated: false,
    };
  }

  const realBase = ensureWorkspaceRoot(baseDir);
  const sanitizedEnv = buildSanitizedBashEnv(realBase);

  return new Promise((resolve) => {
    let combined = '';
    let timedOut = false;

    const child = spawn('bash', ['-lc', check.command], {
      cwd: realBase,
      env: sanitizedEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const append = (chunk: Buffer) => {
      if (combined.length < maxChars * 3) {
        combined += chunk.toString('utf8');
      }
    };

    child.stdout?.on('data', append);
    child.stderr?.on('data', append);

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        output: `Erreur d'exécution : ${err.message}`,
        exitCode: 1,
        timedOut: false,
        truncated: false,
      });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const rawText = timedOut
        ? `${combined}\n[Délai maximal de ${Math.round(timeoutMs / 1000)} s dépassé — processus interrompu]`
        : combined || (code === 0 ? '(commande exécutée sans sortie)' : `(code de sortie ${code})`);

      const { output, truncated } = truncateOutput(rawText.trim(), maxChars);
      resolve({
        ok: !timedOut && code === 0,
        output,
        exitCode: code,
        timedOut,
        truncated,
      });
    });
  });
}

function formatLineNumbered(content: string, startLine = 1, endLine?: number): string {
  const lines = content.split('\n');
  const from = Math.max(1, startLine);
  const to = endLine && endLine >= from ? Math.min(lines.length, endLine) : lines.length;
  const slice = lines.slice(from - 1, to);
  return slice.map((line, idx) => `${from + idx}: ${line}`).join('\n');
}

function listDirTwoLevels(dirPath: string, realBase: string, depth = 0): string[] {
  if (depth > 2) return [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const lines: string[] = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.npm-cache') {
      lines.push(`${path.relative(realBase, path.join(dirPath, entry.name))}/ (dépendances)`);
      continue;
    }
    const full = path.join(dirPath, entry.name);
    const rel = path.relative(realBase, full);
    if (entry.isDirectory()) {
      lines.push(`${rel}/`);
      if (depth < 1) {
        lines.push(...listDirTwoLevels(full, realBase, depth + 1));
      }
    } else {
      lines.push(rel);
    }
  }
  return lines;
}

export function executeEditorTool(
  input: Record<string, unknown>,
  undoMap: Map<string, string[]>,
  options?: { baseDir?: string; maxChars?: number },
): { ok: boolean; output: string; truncated: boolean } {
  const baseDir = options?.baseDir ?? WORKSPACE_ROOT;
  const maxChars = options?.maxChars ?? AGENT_MAX_OUTPUT_CHARS;
  const realBase = ensureWorkspaceRoot(baseDir);

  const command = typeof input.command === 'string' ? input.command.trim() : '';
  const rawPath = typeof input.path === 'string' ? input.path : '';

  const resolved = resolveWorkspacePath(rawPath, realBase);
  if (resolved.ok === false) {
    return { ok: false, output: resolved.error, truncated: false };
  }

  const target = resolved.fullPath;
  const rel = resolved.relativePath;

  try {
    if (command === 'view') {
      if (!fs.existsSync(target)) {
        return { ok: false, output: `Chemin introuvable dans workspace/ : ${rel}`, truncated: false };
      }
      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        const items = listDirTwoLevels(target, realBase);
        const text = items.length > 0 ? items.join('\n') : '(dossier workspace/ vide)';
        const tr = truncateOutput(text, maxChars);
        return { ok: true, ...tr };
      }
      const content = fs.readFileSync(target, 'utf8');
      const viewRange = Array.isArray(input.view_range) ? input.view_range : null;
      const start = typeof viewRange?.[0] === 'number' ? viewRange[0] : 1;
      const end = typeof viewRange?.[1] === 'number' && viewRange[1] > 0 ? viewRange[1] : undefined;
      const formatted = formatLineNumbered(content, start, end);
      const tr = truncateOutput(formatted, maxChars);
      return { ok: true, ...tr };
    }

    if (command === 'create') {
      if (fs.existsSync(target)) {
        return {
          ok: false,
          output: `Le fichier ${rel} existe déjà. Utilisez str_replace pour le modifier.`,
          truncated: false,
        };
      }
      const fileText = typeof input.file_text === 'string' ? input.file_text : '';
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, fileText, 'utf8');
      return { ok: true, output: `Fichier créé dans workspace/ : ${rel}`, truncated: false };
    }

    if (command === 'str_replace') {
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        return { ok: false, output: `Fichier introuvable : ${rel}`, truncated: false };
      }
      const oldStr = typeof input.old_str === 'string' ? input.old_str : '';
      const newStr = typeof input.new_str === 'string' ? input.new_str : '';
      if (!oldStr) {
        return { ok: false, output: 'old_str ne peut pas être vide.', truncated: false };
      }
      const current = fs.readFileSync(target, 'utf8');
      const firstIdx = current.indexOf(oldStr);
      if (firstIdx === -1) {
        return { ok: false, output: `Segment old_str introuvable dans ${rel}.`, truncated: false };
      }
      if (current.indexOf(oldStr, firstIdx + 1) !== -1) {
        return {
          ok: false,
          output: `Plusieurs occurrences trouvées pour old_str dans ${rel}. Fournissez plus de contexte.`,
          truncated: false,
        };
      }
      const stack = undoMap.get(target) ?? [];
      stack.push(current);
      undoMap.set(target, stack.slice(-10));

      const updated = current.slice(0, firstIdx) + newStr + current.slice(firstIdx + oldStr.length);
      fs.writeFileSync(target, updated, 'utf8');
      return { ok: true, output: `Fichier ${rel} mis à jour avec succès.`, truncated: false };
    }

    if (command === 'insert') {
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        return { ok: false, output: `Fichier introuvable : ${rel}`, truncated: false };
      }
      const insertLine = typeof input.insert_line === 'number' ? input.insert_line : 0;
      const newStr = typeof input.new_str === 'string' ? input.new_str : '';
      const current = fs.readFileSync(target, 'utf8');
      const lines = current.split('\n');
      if (insertLine < 0 || insertLine > lines.length) {
        return {
          ok: false,
          output: `Numéro de ligne hors limites (0..${lines.length}) dans ${rel}.`,
          truncated: false,
        };
      }
      const stack = undoMap.get(target) ?? [];
      stack.push(current);
      undoMap.set(target, stack.slice(-10));

      lines.splice(insertLine, 0, newStr);
      fs.writeFileSync(target, lines.join('\n'), 'utf8');
      return { ok: true, output: `Texte inséré après la ligne ${insertLine} dans ${rel}.`, truncated: false };
    }

    if (command === 'undo_edit') {
      const stack = undoMap.get(target);
      if (!stack || stack.length === 0) {
        return { ok: false, output: `Aucune modification précédente à annuler pour ${rel}.`, truncated: false };
      }
      const previous = stack.pop()!;
      fs.writeFileSync(target, previous, 'utf8');
      return { ok: true, output: `Dernière modification annulée sur ${rel}.`, truncated: false };
    }

    return { ok: false, output: `Commande d'édition non reconnue : ${command}`, truncated: false };
  } catch (err) {
    return {
      ok: false,
      output: `Erreur outil éditeur : ${err instanceof Error ? err.message : 'Erreur inconnue'}`,
      truncated: false,
    };
  }
}

export interface WorkspaceFileEntry {
  path: string;
  size: number;
}

export function listWorkspaceFiles(baseDir: string = WORKSPACE_ROOT): WorkspaceFileEntry[] {
  const realBase = ensureWorkspaceRoot(baseDir);
  const results: WorkspaceFileEntry[] = [];

  const walk = (dir: string, depth: number) => {
    if (depth > 4 || results.length >= 200) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.npm-cache' || entry.name === '.git') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full, depth + 1);
      } else {
        const stat = fs.statSync(full);
        results.push({
          path: path.relative(realBase, full),
          size: stat.size,
        });
      }
    }
  };

  walk(realBase, 0);
  return results;
}
