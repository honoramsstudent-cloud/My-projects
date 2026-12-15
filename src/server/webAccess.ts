import dns from 'node:dns/promises';
import net from 'node:net';

export interface LiveWebResult {
  title: string;
  url: string;
  snippet: string;
}

const WEB_CACHE_TTL_MS = 5 * 60 * 1000;
const webSearchCache = new Map<string, { expiresAt: number; results: LiveWebResult[] }>();

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (
    clean === '0.0.0.0' ||
    clean === '::1' ||
    clean === '::' ||
    clean.startsWith('10.') ||
    clean.startsWith('127.') ||
    clean.startsWith('169.254.') ||
    clean.startsWith('192.168.') ||
    clean.startsWith('fc') ||
    clean.startsWith('fd') ||
    clean.startsWith('fe80')
  ) {
    return true;
  }
  const m172 = clean.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  const m100 = clean.match(/^100\.(\d+)\./);
  if (m100 && Number(m100[1]) >= 64 && Number(m100[1]) <= 127) {
    return true;
  }
  return false;
}

export async function validatePublicHttpUrl(
  rawUrl: string,
): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'URL invalide. Utilisez une adresse complète https://…' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, error: 'Seuls les protocoles HTTP et HTTPS sont autorisés.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return { ok: false, error: 'Adresse interne ou locale non autorisée.' };
  }

  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      return { ok: false, error: 'Adresse IP privée ou réservée non autorisée.' };
    }
    return { ok: true, url: parsed };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (records.some((r) => isPrivateOrReservedIp(r.address))) {
      return { ok: false, error: 'Hôte résolu vers une adresse privée non autorisée.' };
    }
  } catch {
    // Allow fetch to fail naturally if DNS is transient or proxied
  }

  return { ok: true, url: parsed };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchSafePublicUrl(
  rawUrl: string,
  maxChars = 14_000,
  timeoutMs = 7000,
): Promise<{ ok: true; title: string; url: string; text: string } | { ok: false; error: string }> {
  const check = await validatePublicHttpUrl(rawUrl);
  if (check.ok === false) return check;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const upstream = await fetch(check.url.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'Aetheris-WebReader/1.0',
        Accept: 'text/html,text/plain,application/json,text/markdown',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!upstream.ok) {
      return { ok: false, error: `Impossible de lire la page (${upstream.status}).` };
    }

    const finalCheck = await validatePublicHttpUrl(upstream.url || check.url.toString());
    if (finalCheck.ok === false) {
      return { ok: false, error: 'Redirection vers une adresse non autorisée bloquée.' };
    }

    const rawText = (await upstream.text()).slice(0, 180_000);
    const titleMatch = rawText.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = (titleMatch?.[1] ? stripTags(titleMatch[1]) : check.url.hostname).slice(0, 140);

    const cleaned = decodeHtmlEntities(
      rawText
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' '),
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxChars);

    if (!cleaned) {
      return { ok: false, error: 'Aucun contenu textuel exploitable trouvé sur cette page.' };
    }

    return {
      ok: true,
      title: title || check.url.hostname,
      url: finalCheck.url.toString(),
      text: cleaned,
    };
  } catch {
    clearTimeout(timer);
    return { ok: false, error: 'Délai dépassé ou erreur réseau lors de la lecture de cette URL.' };
  }
}

function unwrapDuckDuckGoHref(rawHref: string): string {
  const cleaned = decodeHtmlEntities(rawHref.trim());
  try {
    const full = cleaned.startsWith('//') ? `https:${cleaned}` : cleaned;
    const parsed = new URL(full, 'https://html.duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    const target = uddg ? decodeURIComponent(uddg) : parsed.toString();
    const checked = new URL(target);
    if (checked.protocol === 'https:' || checked.protocol === 'http:') {
      return checked.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

async function searchDuckDuckGoHtml(
  query: string,
  maxResults: number,
  timeoutMs = 2000,
): Promise<LiveWebResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];

    const html = await res.text();
    const results: LiveWebResult[] = [];
    const seen = new Set<string>();

    const blockRegex =
      /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>)?/gi;

    let match: RegExpExecArray | null;
    while ((match = blockRegex.exec(html)) !== null && results.length < maxResults) {
      const url = unwrapDuckDuckGoHref(match[1]);
      if (!url || seen.has(url)) continue;
      const title = stripTags(match[2]).slice(0, 140);
      const snippet = stripTags(match[3] || match[4] || '').slice(0, 320);
      if (!title) continue;
      seen.add(url);
      results.push({ title, url, snippet });
    }

    return results;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

async function searchWikipediaFallback(
  query: string,
  maxResults: number,
  timeoutMs = 2000,
): Promise<LiveWebResult[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const endpoint = `https://fr.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&utf8=&format=json&srlimit=${Math.min(maxResults, 5)}`;
    const res = await fetch(endpoint, {
      headers: { 'User-Agent': 'Aetheris-WebSearch/1.0', Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as {
      query?: { search?: Array<{ title?: string; snippet?: string }> };
    };
    const items = data.query?.search ?? [];
    return items
      .filter((item) => typeof item.title === 'string' && item.title.trim())
      .map((item) => ({
        title: `${item.title!.trim()} — Wikipédia`,
        url: `https://fr.wikipedia.org/wiki/${encodeURIComponent(item.title!.trim().replace(/\s+/g, '_'))}`,
        snippet: stripTags(item.snippet || '').slice(0, 320),
      }));
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function searchLiveWeb(query: string, maxResults = 5): Promise<LiveWebResult[]> {
  const clean = query.replace(/\s+/g, ' ').trim().slice(0, 320);
  if (!clean) return [];

  const cacheKey = `${maxResults}:${clean.toLowerCase()}`;
  const cached = webSearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  // Parallel fast lookup (<= 2s) instead of sequential 7s + 6s waterfalls
  const [ddgRes, wikiRes] = await Promise.allSettled([
    searchDuckDuckGoHtml(clean, maxResults, 2000),
    searchWikipediaFallback(clean, maxResults, 2000),
  ]);

  const ddg = ddgRes.status === 'fulfilled' ? ddgRes.value : [];
  const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : [];
  const merged = ddg.length > 0 ? ddg : wiki;

  if (merged.length > 0) {
    if (webSearchCache.size >= 100) {
      const oldestKey = webSearchCache.keys().next().value;
      if (oldestKey) webSearchCache.delete(oldestKey);
    }
    webSearchCache.set(cacheKey, {
      expiresAt: Date.now() + WEB_CACHE_TTL_MS,
      results: merged,
    });
  }

  return merged;
}

export function extractPublicUrlsFromText(text: string, limit = 2): string[] {
  const matches = text.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
  const unique: string[] = [];
  for (const raw of matches) {
    const trimmed = raw.replace(/[.,;:!?]+$/, '');
    if (!unique.includes(trimmed)) {
      unique.push(trimmed);
    }
    if (unique.length >= limit) break;
  }
  return unique;
}

export function shouldAutoGroundWithWeb(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || trimmed.length < 4) return false;

  // Always ground if the prompt explicitly contains a URL
  if (/https?:\/\/\S+/i.test(trimmed)) return true;

  // Skip automatic web scraping for pure short greetings / simple coding prompts to maximize speed
  if (
    /^(bonjour|salut|hello|hi|hey|merci|ok|d'accord|ça va|comment vas-tu)[.!?\s]*$/i.test(trimmed)
  ) {
    return false;
  }

  return /\b(actualit[ée]s?|aujourd['’]hui|en direct|internet|web|google|cherche|recherch|prix|tarif|cours|m[ée]t[ée]o|weather|news|score|r[ée]sultat|classement|version|release|2025|2026|2027|dernier|derni[èe]re|r[ée]cent|qui est|combien co[ûu]te|o[ùu] se trouve|documentation|doc officielle|npm|github|site)\b/i.test(
    trimmed,
  );
}

export async function gatherWebGroundingContext(
  prompt: string,
  options?: { force?: boolean },
): Promise<{
  contextText: string;
  results: LiveWebResult[];
}> {
  if (!options?.force && !shouldAutoGroundWithWeb(prompt)) {
    return { contextText: '', results: [] };
  }

  const urls = extractPublicUrlsFromText(prompt, 2);
  const searchQuery = prompt.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim();

  const [fetchedPages, searchResults] = await Promise.all([
    Promise.all(urls.map((u) => fetchSafePublicUrl(u, 4500, 2200))).then((list) =>
      list.filter((p): p is { ok: true; title: string; url: string; text: string } => p.ok),
    ),
    searchQuery.length >= 3 ? searchLiveWeb(searchQuery, 5) : Promise.resolve([]),
  ]);

  if (fetchedPages.length === 0 && searchResults.length === 0) {
    return { contextText: '', results: [] };
  }

  const todayUtc = new Date().toISOString().slice(0, 10);
  const sections: string[] = [
    `[Accès Internet en direct — Date UTC : ${todayUtc}]`,
    'Utilise ces résultats web vérifiés pour répondre avec exactitude et cite les URLs pertinentes en Markdown :',
  ];

  if (searchResults.length > 0) {
    sections.push(
      'Résultats de recherche Web :',
      ...searchResults.map(
        (r, i) => `${i + 1}. ${r.title} (${r.url})\n   ${r.snippet || 'Aucun extrait'}`,
      ),
    );
  }

  if (fetchedPages.length > 0) {
    sections.push(
      'Contenu extrait des liens fournis :',
      ...fetchedPages.map((p) => `- ${p.title} (${p.url}) :\n${p.text}`),
    );
  }

  const mergedCitations: LiveWebResult[] = [
    ...fetchedPages.map((p) => ({ title: p.title, url: p.url, snippet: '' })),
    ...searchResults,
  ];

  return {
    contextText: sections.join('\n'),
    results: mergedCitations,
  };
}
