import type {
  FeedFetchItemRaw,
  FeedFetchResult,
  IncidentAiAnalysis,
  IncidentGroundingSource,
  IncidentSearchHit,
  IncidentSearchResponse,
  IncidentSearchWindow,
  IncidentTimelineEntry,
  MonitorSource,
  RegionId,
  SpaceWeatherPayload,
  WeatherPayload,
} from '../types/osint';

const CLIENT_FEED_CACHE = new Map<
  string,
  { expiresAt: number; status: 'ok' | 'empty' | 'error'; items: ParsedClientItem[]; freshAt?: string; error?: string }
>();
const CLIENT_TRANS_CACHE = new Map<string, { text: string; lang: string }>();
const STORAGE_TRANS_CACHE_KEY = 'mena_osint_tr_cache_v1';
const MAX_PERSISTED_TRANS = 320;
let transPersistTimer: ReturnType<typeof setTimeout> | null = null;

// Hydrateer vertaalcache direct uit localStorage (maakt GitHub Pages herlaad direct snel)
if (typeof window !== 'undefined') {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_TRANS_CACHE_KEY) || 'null');
    if (Array.isArray(saved)) {
      for (const entry of saved.slice(-MAX_PERSISTED_TRANS)) {
        if (Array.isArray(entry) && entry.length === 3 && typeof entry[0] === 'string') {
          CLIENT_TRANS_CACHE.set(entry[0], { text: String(entry[1] || ''), lang: String(entry[2] || 'en') });
        }
      }
    }
  } catch {
    // negeer opslagfout
  }
}

function setClientTransCache(key: string, val: { text: string; lang: string }) {
  if (CLIENT_TRANS_CACHE.size >= 800 && !CLIENT_TRANS_CACHE.has(key)) {
    const first = CLIENT_TRANS_CACHE.keys().next().value;
    if (first !== undefined) CLIENT_TRANS_CACHE.delete(first);
  }
  CLIENT_TRANS_CACHE.set(key, val);
  if (typeof window !== 'undefined' && !transPersistTimer) {
    transPersistTimer = setTimeout(() => {
      transPersistTimer = null;
      try {
        const entries = Array.from(CLIENT_TRANS_CACHE.entries())
          .slice(-MAX_PERSISTED_TRANS)
          .map(([k, v]) => [k, v.text, v.lang]);
        localStorage.setItem(STORAGE_TRANS_CACHE_KEY, JSON.stringify(entries));
      } catch {
        // negeer opslagquota
      }
    }, 1200);
  }
}

interface ParsedClientItem extends FeedFetchItemRaw {
  autoTranslated: boolean;
}

const NL_GLOSSARY: Array<[RegExp, string]> = [
  [/\bairstrike(s)?\b/gi, 'luchtaanval$1'],
  [/\bair strike(s)?\b/gi, 'luchtaanval$1'],
  [/\bmissile(s)?\b/gi, 'raket$1'],
  [/\bceasefire\b/gi, 'staakt-het-vuren'],
  [/\bclash(es)?\b/gi, 'botsing$1'],
  [/\bexplosion(s)?\b/gi, 'explosie$1'],
  [/\bwarning(s)?\b/gi, 'waarschuwing$1'],
  [/\bthreat(s)?\b/gi, 'dreiging$1'],
  [/\barmy\b/gi, 'leger'],
  [/\btroops\b/gi, 'troepen'],
  [/\bairport\b/gi, 'luchthaven'],
  [/\bborder\b/gi, 'grens'],
  [/\battack(s)?\b/gi, 'aanval$1'],
  [/\bkilled\b/gi, 'gedood'],
  [/\binjured\b/gi, 'gewond'],
  [/\bsecurity\b/gi, 'veiligheid'],
  [/\bcyberattack(s)?\b/gi, 'cyberaanval$1'],
  [/\bblockade(s)?\b/gi, 'blokkade$1'],
  [/\bBeirut\b/g, 'Beiroet'],
  [/\bBaghdad\b/g, 'Bagdad'],
  [/\bTehran\b/g, 'Teheran'],
  [/\bKyiv\b/g, 'Kiev'],
  [/\bKharkiv\b/g, 'Charkov'],
  [/\bOdesa\b/g, 'Odessa'],
  [/\bLebanon\b/g, 'Libanon'],
  [/\bIraq\b/g, 'Irak'],
  [/\bSyria\b/g, 'Syrië'],
  [/\bUkraine\b/g, 'Oekraïne'],
  [/\bNetherlands\b/g, 'Nederland'],
];

function polishDutchTranslation(text: string): string {
  let out = (text || '').replace(/\s+/g, ' ').trim();
  if (!out) return '';

  // Fix gebroken apostrof-spaties uit machinevertaling ("Syrië ' s", "' s nachts")
  out = out
    .replace(/(^|\s)['’]\s*s\s+(nachts|morgens|ochtends|avonds|middags|winters|zomers)\b/gi, "$1's $2")
    .replace(/(\p{L})\s*['’]\s*s\b/gu, "$1's")
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\.{2}(?!\.)/g, '.');

  // Minder letterlijke 1-op-1 constructies omzetten naar natuurlijk Nederlands nieuwsjargon
  const replacements: Array<[RegExp, string]> = [
    [/\bvan de ene op de andere dag\b/gi, 'afgelopen nacht'],
    [/\bhet aanvallen van\b/gi, 'de aanval op'],
    [/\bhet slaan van\b/gi, 'het treffen van'],
    [/\bluchtstaking(en)?\b/gi, 'luchtaanval$1'],
    [/\braketstaking(en)?\b/gi, 'raketaanval$1'],
    [/\bdronestaking(en)?\b/gi, 'droneaanval$1'],
    [/\b(militaire|israëlische|amerikaanse|russische|oekraïense|iraanse)\s+staking(en)?\b/gi, '$1 aanval$2'],
    [/\bstakingen\s+(op|nabij|rond)\s+/gi, 'aanvallen $1 '],
    [/\binlichtingen\s+rapporten\b/gi, 'inlichtingenrapporten'],
    [/\bluchtverdediging\b/gi, 'luchtafweer'],
    [/\bop\s+(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/gi, '$1'],
    [/\bminister van buitenlandse zaken\b/gi, 'minister van Buitenlandse Zaken'],
    [/\bverenigde naties\b/gi, 'Verenigde Naties'],
    [/\beuropese unie\b/gi, 'Europese Unie'],
    [/\bBeirut\b/gi, 'Beiroet'],
    [/\bBaghdad\b/gi, 'Bagdad'],
    [/\bTehran\b/gi, 'Teheran'],
    [/\bKyiv\b/gi, 'Kiev'],
    [/\bKharkiv\b/gi, 'Charkov'],
    [/\bOdesa\b/gi, 'Odessa'],
    [/\bZaporizhzhia\b/gi, 'Zaporizja'],
    [/\bMykolaiv\b/gi, 'Mykolajiv'],
    [/\bKherson\b/gi, 'Cherson'],
    [/\bMosul\b/gi, 'Mosoel'],
    [/\bLebanon\b/gi, 'Libanon'],
    [/\bIraq\b/gi, 'Irak'],
    [/\bSyria\b/gi, 'Syrië'],
    [/\bUkraine\b/gi, 'Oekraïne'],
    [/\bRussia\b/gi, 'Rusland'],
    [/\bIsrael\b/gi, 'Israël'],
    [/\bJerusalem\b/gi, 'Jeruzalem'],
    [/\bStrait of Hormuz\b/gi, 'Straat van Hormuz'],
    [/\bRed Sea\b/gi, 'Rode Zee'],
    [/\bBlack Sea\b/gi, 'Zwarte Zee'],
  ];

  for (const [rx, rep] of replacements) {
    out = out.replace(rx, rep);
  }
  return out.replace(/\s+/g, ' ').trim();
}

function applyGlossary(text: string): string {
  let out = text;
  for (const [rx, rep] of NL_GLOSSARY) {
    out = out.replace(rx, rep);
  }
  return polishDutchTranslation(out);
}

function sanitizeImageClient(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

function looksDutch(text: string): boolean {
  const t = ` ${text.toLowerCase()} `;
  let hits = 0;
  for (const w of [
    ' de ',
    ' het ',
    ' een ',
    ' van ',
    ' voor ',
    ' met ',
    ' naar ',
    ' bij ',
    ' door ',
    ' worden ',
    ' tegen ',
    ' nederland ',
    ' volgens ',
    ' meldt ',
    ' waarschuwt ',
  ]) {
    if (t.includes(w)) hits++;
  }
  return hits >= 2;
}

function detectScriptLang(text: string, hintLang?: string): string {
  const clean = (text || '').trim();
  if (/[\u0590-\u05FF]/.test(clean)) return 'he';
  if (/[\u0600-\u06FF]/.test(clean)) {
    if (/[\u067E\u0686\u0698\u06AF\u06A9\u06CC]/.test(clean) || hintLang === 'fa') return 'fa';
    return 'ar';
  }
  if (/[\u0400-\u04FF]/.test(clean)) {
    if (/[\u0404\u0406\u0407\u0490\u0454\u0456\u0457\u0491]/.test(clean) || hintLang === 'uk') return 'uk';
    return 'ru';
  }
  if (hintLang && hintLang !== 'auto') return hintLang.toLowerCase();
  if (looksDutch(clean)) return 'nl';
  const low = ` ${clean.toLowerCase()} `;
  if (/[éàèùçœêîô]/i.test(clean) && (low.includes(' le ') || low.includes(' la ') || low.includes(' des '))) {
    return 'fr';
  }
  if (/[äöüß]/i.test(clean) || low.includes(' und ') || low.includes(' der ')) return 'de';
  return 'en';
}

function normalizeLang(raw: unknown, text: string, hintLang?: string): string {
  const script = detectScriptLang(text, hintLang);
  if (['ar', 'fa', 'uk', 'ru', 'he'].includes(script)) {
    if (typeof raw === 'string' && ['ar', 'fa', 'uk', 'ru', 'he'].includes(raw.toLowerCase())) {
      if ((script === 'fa' || script === 'uk') && raw.toLowerCase() !== script) return script;
      return raw.toLowerCase();
    }
    return script;
  }
  if (typeof raw === 'string' && /^[a-z]{2}(-[a-z]{2})?$/i.test(raw.trim())) {
    return raw.trim().toLowerCase().split('-')[0];
  }
  return script;
}

function stripHtmlClient(raw: string): string {
  if (!raw) return '';
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

function parseTimestampClient(rawDate: string, fallbackIdx = 0): number {
  const now = Date.now();
  if (!rawDate) return now - (90 + fallbackIdx * 15) * 60_000;
  let ts = Date.parse(rawDate);
  if (Number.isNaN(ts)) ts = Date.parse(rawDate.replace(' ', 'T') + 'Z');
  if (Number.isNaN(ts)) return now - (90 + fallbackIdx * 15) * 60_000;
  return Math.min(ts, now);
}

function extractTelegramHandleClient(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('telegram:')) {
    const h = trimmed.slice('telegram:'.length).replace(/^@/, '');
    return /^[a-zA-Z0-9_]{3,64}$/.test(h) ? h : null;
  }
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host === 't.me' || host === 'telegram.me') {
      const parts = u.pathname.split('/').filter(Boolean);
      const handle = parts[0] === 's' ? parts[1] : parts[0];
      if (handle && /^[a-zA-Z0-9_]{3,64}$/.test(handle)) return handle;
    }
  } catch {
    return null;
  }
  return null;
}

function extractBlueskyActorClient(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const host = u.hostname.toLowerCase();
    if (host !== 'bsky.app' && !host.endsWith('.bsky.app')) return null;
    const m = u.pathname.match(/^\/profile\/([^/]+)(?:\/rss)?\/?$/i);
    return m ? decodeURIComponent(m[1]) : null;
  } catch {
    return null;
  }
}

const RESERVED_X_PATHS = new Set(['home', 'explore', 'notifications', 'messages', 'i', 'search', 'settings', 'compose']);

function extractXHandleClient(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('x:')) {
    const h = trimmed.slice(2).replace(/^@/, '').trim();
    return /^[a-zA-Z0-9_]{1,15}$/.test(h) ? h : null;
  }
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (host !== 'x.com' && host !== 'twitter.com' && host !== 'mobile.twitter.com') return null;
    const first = u.pathname.split('/').filter(Boolean)[0] || '';
    const handle = first.replace(/^@/, '');
    if (handle && !RESERVED_X_PATHS.has(handle.toLowerCase()) && /^[a-zA-Z0-9_]{1,15}$/.test(handle)) {
      return handle;
    }
  } catch {
    return null;
  }
  return null;
}

function splitAtSentenceBoundaryClient(text: string, maxLen = 430): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return [clean];

  const minCut = Math.floor(maxLen * 0.45);
  let cut = -1;
  for (const sep of ['. ', '! ', '? ', '; ', ', ']) {
    const idx = clean.lastIndexOf(sep, maxLen);
    if (idx >= minCut) {
      cut = idx + 1;
      break;
    }
  }
  if (cut < minCut) {
    const sp = clean.lastIndexOf(' ', maxLen);
    cut = sp >= minCut ? sp : maxLen;
  }

  const first = clean.slice(0, cut).trim();
  const rest = clean.slice(cut).trim();
  if (!rest) return [first];
  return [first, rest.slice(0, maxLen)];
}

let hostIdx = 0;

async function translateClient(
  text: string,
  hintLang?: string
): Promise<{ text: string; translated: boolean; detectedLang: string }> {
  const clean = text.replace(/\s+/g, ' ').trim();
  const baseLang = detectScriptLang(clean, hintLang);
  if (!clean) return { text: '', translated: false, detectedLang: baseLang };
  if (looksDutch(clean) && (hintLang === 'nl' || baseLang === 'nl')) {
    return { text: clean, translated: false, detectedLang: 'nl' };
  }

  const key = `${hintLang || 'auto'}::${clean}`;
  const cached = CLIENT_TRANS_CACHE.get(key);
  if (cached) {
    return {
      text: cached.text,
      translated: cached.text.toLowerCase() !== clean.toLowerCase(),
      detectedLang: cached.lang,
    };
  }

  const snippet = clean.slice(0, 440);
  const primaryFirst = hostIdx++ % 2 === 0;
  const targets = primaryFirst
    ? [
        { host: 'https://mozhi.adminforge.de', engine: 'google' },
        { host: 'https://mozhi.adminforge.de', engine: 'yandex' },
        { host: 'https://mozhi.aryak.me', engine: 'google' },
        { host: 'https://mozhi.aryak.me', engine: 'yandex' },
      ]
    : [
        { host: 'https://mozhi.adminforge.de', engine: 'google' },
        { host: 'https://mozhi.aryak.me', engine: 'google' },
        { host: 'https://mozhi.adminforge.de', engine: 'yandex' },
        { host: 'https://mozhi.aryak.me', engine: 'yandex' },
      ];

  for (const target of targets) {
    try {
      const res = await fetch(
        `${target.host}/api/translate?engine=${target.engine}&from=auto&to=nl&text=${encodeURIComponent(snippet)}`,
        { signal: AbortSignal.timeout(4200) }
      );
      if (!res.ok) continue;
      const data = (await res.json()) as { 'translated-text'?: string; detected?: string };
      const rawTr = typeof data?.['translated-text'] === 'string' ? data['translated-text'].trim() : '';
      if (!rawTr || /older version of deepl|error translating|request failed/i.test(rawTr)) continue;

      const lang = normalizeLang(data.detected, clean, hintLang);
      if (lang === 'nl') {
        setClientTransCache(key, { text: clean, lang: 'nl' });
        return { text: clean, translated: false, detectedLang: 'nl' };
      }
      const polished = polishDutchTranslation(rawTr);
      if (polished && polished.toLowerCase() !== clean.toLowerCase()) {
        setClientTransCache(key, { text: polished, lang });
        return { text: polished, translated: true, detectedLang: lang };
      }
    } catch {
      // probeer volgende vertaal-engine/host
    }
  }

  const fallback = applyGlossary(clean);
  const didTranslate = fallback.toLowerCase() !== clean.toLowerCase();
  if (didTranslate) {
    CLIENT_TRANS_CACHE.set(key, { text: fallback, lang: baseLang });
  }
  return {
    text: fallback,
    translated: didTranslate,
    detectedLang: baseLang,
  };
}

function looksBlockedChallengeHtml(txt: string): boolean {
  if (!txt || txt.length < 60) return true;
  if (/<title>\s*(?:Just a moment|Attention Required|403 Forbidden|Access denied|Error 5\d\d)/i.test(txt)) {
    return true;
  }
  return false;
}

function looksLikeFeedXml(txt: string): boolean {
  const head = txt.slice(0, 2000).toLowerCase();
  return head.includes('<rss') || head.includes('<feed') || head.includes('<rdf:rdf') || head.includes('<item') || head.includes('<entry');
}

async function fetchViaFastCorsProxy(url: string, expectXml = false): Promise<string> {
  const tryRawProxy = async (proxyUrl: string, timeoutMs: number): Promise<string> => {
    const res = await fetch(proxyUrl, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const txt = await res.text();
    if (looksBlockedChallengeHtml(txt)) throw new Error('Blocked HTML');
    if (expectXml && !looksLikeFeedXml(txt)) throw new Error('Not XML');
    return txt;
  };

  // 1. Snelle primaire gateway (meestal 100-450ms)
  try {
    return await tryRawProxy(`https://proxy.cors.dev/${url}`, 3600);
  } catch {
    // ga door naar parallelle race van back-up gateways
  }

  // 2. Parallelle race over back-up gateways (max 4.2s i.p.v. 17s serieel)
  const tryAllOriginsJson = async (): Promise<string> => {
    const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(4200),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as { contents?: string; status?: { http_code?: number } };
    if (payload?.status?.http_code && payload.status.http_code >= 400) {
      throw new Error(`HTTP ${payload.status.http_code}`);
    }
    const txt = typeof payload?.contents === 'string' ? payload.contents : '';
    if (looksBlockedChallengeHtml(txt)) throw new Error('Blocked HTML');
    if (expectXml && !looksLikeFeedXml(txt)) throw new Error('Not XML');
    return txt;
  };

  try {
    return await Promise.any([
      tryAllOriginsJson(),
      tryRawProxy(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, 3800),
      tryRawProxy(`https://api.cors.lol/?url=${encodeURIComponent(url)}`, 3500),
    ]);
  } catch {
    throw new Error('Bron tijdelijk niet bereikbaar via publieke gateway');
  }
}

function parseXmlFeedString(xmlText: string, fallbackSource: string): ParsedClientItem[] {
  const xmlDoc = new DOMParser().parseFromString(xmlText, 'text/xml');
  let nodes = Array.from(xmlDoc.querySelectorAll('item, entry')).slice(0, 14);
  if (nodes.length === 0) {
    const htmlFallbackDoc = new DOMParser().parseFromString(xmlText, 'text/html');
    nodes = Array.from(htmlFallbackDoc.querySelectorAll('item, entry')).slice(0, 14);
  }
  const parsed: ParsedClientItem[] = [];
  for (const node of nodes) {
    const rawTitle = node.querySelector('title')?.textContent || '';
    const rawDesc = node.querySelector('description, summary, content')?.textContent || '';
    const desc = stripHtmlClient(rawDesc).slice(0, 900);
    let title = stripHtmlClient(rawTitle);
    if (!title && desc) title = desc.slice(0, 130);
    if (!title) continue;
    const pubDate = node.querySelector('pubDate, updated, published')?.textContent?.trim() || '';
    const linkEl = node.querySelector('link');
    const link = (linkEl?.getAttribute('href') || linkEl?.textContent || '').trim();
    const mediaEl = node.querySelector('enclosure, content, thumbnail');
    const mediaSrc = mediaEl?.getAttribute('url') || mediaEl?.getAttribute('href') || '';
    const imgMatch = rawDesc.match(/<img[^>]+src=['"](https?:\/\/[^'">\s]+)['"]/i);

    parsed.push({
      title,
      desc: desc || title,
      pubDate,
      timestamp: parseTimestampClient(pubDate, parsed.length),
      source: fallbackSource,
      link,
      imageUrl: sanitizeImageClient(mediaSrc || imgMatch?.[1]),
      autoTranslated: false,
    });
  }
  parsed.sort((a, b) => b.timestamp - a.timestamp);
  return parsed.slice(0, 12);
}

// 2-slots rate-limited queue voor rss2json fallback (voorkomt HTTP 429 burst)
let r2jActive = 0;
const r2jWaiters: Array<() => void> = [];

async function withRss2JsonSlot<T>(fn: () => Promise<T>): Promise<T> {
  while (r2jActive >= 2) {
    await new Promise<void>((resolve) => r2jWaiters.push(resolve));
  }
  r2jActive++;
  try {
    return await fn();
  } finally {
    r2jActive--;
    const next = r2jWaiters.shift();
    if (next) next();
  }
}

async function fetchViaRss2Json(feedUrl: string, fallbackSource: string): Promise<ParsedClientItem[]> {
  return withRss2JsonSlot(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 950));
      const r2j = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`, {
        signal: AbortSignal.timeout(5500),
      });
      if (r2j.status === 429) continue;
      if (!r2j.ok) return [];
      const data = (await r2j.json()) as {
        status?: string;
        items?: Array<{
          title?: string;
          description?: string;
          pubDate?: string;
          link?: string;
          author?: string;
          thumbnail?: string;
          enclosure?: { link?: string; type?: string };
        }>;
      };
      if (data.status === 'ok' && Array.isArray(data.items) && data.items.length > 0) {
        const out: ParsedClientItem[] = [];
        for (const it of data.items.slice(0, 12)) {
          const rawHtmlDesc = it.description || '';
          const desc = stripHtmlClient(rawHtmlDesc).slice(0, 900);
          let title = stripHtmlClient(it.title || '');
          if (!title && desc) title = desc.slice(0, 130);
          if (!title) continue;

          const imgMatch = rawHtmlDesc.match(/<img[^>]+src=['"](https?:\/\/[^'">\s]+)['"]/i);
          const encImg =
            it.enclosure?.link && (!it.enclosure.type || it.enclosure.type.startsWith('image/'))
              ? it.enclosure.link
              : undefined;

          out.push({
            title,
            desc: desc || title,
            pubDate: it.pubDate || '',
            timestamp: parseTimestampClient(it.pubDate || '', out.length),
            source: it.author?.trim() || fallbackSource,
            link: it.link || '',
            imageUrl: sanitizeImageClient(it.thumbnail || encImg || imgMatch?.[1]),
            autoTranslated: false,
          });
        }
        out.sort((a, b) => b.timestamp - a.timestamp);
        return out;
      }
      return [];
    }
    return [];
  });
}

const SITE_PATH_STOPWORDS = new Set([
  'where', 'news', 'world', 'region', 'regions', 'category', 'categories', 'tag', 'tags',
  'topic', 'topics', 'section', 'sections', 'article', 'articles', 'story', 'stories',
  'index', 'html', 'htm', 'php', 'asp', 'aspx', 'en', 'nl', 'fr', 'de', 'ar', 'uk', 'ru',
  'rss', 'feed', 'xml', 'latest', 'breaking', 'live', 'home',
]);

function buildSiteNewsQueryClient(rawUrl: string): { host: string; query: string; hasTopic: boolean } | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '');
    if (!host) return null;
    const segments = u.pathname
      .split('/')
      .flatMap((seg) => seg.split(/[-_]+/))
      .map((w) => w.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, ''))
      .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !SITE_PATH_STOPWORDS.has(w));
    const uniqueTopics = Array.from(new Set(segments)).slice(0, 3);
    const query = uniqueTopics.length > 0 ? `site:${host} ${uniqueTopics.join(' ')}` : `site:${host}`;
    return { host, query, hasTopic: uniqueTopics.length > 0 };
  } catch {
    return null;
  }
}

async function fetchBingSiteNewsClient(siteQuery: string, fallbackSource: string): Promise<ParsedClientItem[]> {
  const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(siteQuery)}&format=rss`;
  try {
    const res = await fetch(`https://proxy.cors.dev/${bingUrl}`, { signal: AbortSignal.timeout(3800) });
    if (res.ok) {
      const xml = await res.text();
      if (looksLikeFeedXml(xml)) {
        const items = parseXmlFeedString(xml, fallbackSource);
        if (items.length > 0) return items;
      }
    }
  } catch {
    // val terug op rss2json
  }
  try {
    const r2j = await fetchViaRss2Json(bingUrl, fallbackSource);
    if (r2j.length > 0) return r2j;
  } catch {
    // negeer
  }
  return [];
}

async function fetchRssViaRss2JsonOrProxy(feedUrl: string, fallbackSource: string): Promise<ParsedClientItem[]> {
  const isLikelyDirectFeed = /\.xml($|\?)|\/rss|\/feed|format=rss|news\.google\.com/i.test(feedUrl);
  const siteInfo = !isLikelyDirectFeed ? buildSiteNewsQueryClient(feedUrl) : null;

  // 0. Als het een specifieke rubriek/land-URL op een nieuwssite is (bijv. aljazeera.com/where/lebanon/),
  // haal direct rubriek-specifiek nieuws op via Bing News RSS (300ms) i.p.v. een algemene site-RSS.
  if (siteInfo?.hasTopic) {
    const topicItems = await fetchBingSiteNewsClient(siteInfo.query, fallbackSource);
    if (topicItems.length > 0) return topicItems;
  }

  let htmlCandidate: string | null = null;

  // 1. Eerst directe XML via snelle CORS-gateway (of snelle 1-shot check bij website-URL)
  if (isLikelyDirectFeed) {
    try {
      const rawText = await fetchViaFastCorsProxy(feedUrl, false);
      if (looksLikeFeedXml(rawText)) {
        const items = parseXmlFeedString(rawText, fallbackSource);
        if (items.length > 0) return items;
      } else if (/<(?:!doctype\s+html|html)\b/i.test(rawText)) {
        htmlCandidate = rawText;
      }
    } catch {
      // val terug op rss2json
    }
  } else {
    try {
      const res = await fetch(`https://proxy.cors.dev/${feedUrl}`, { signal: AbortSignal.timeout(3200) });
      if (res.ok) {
        const txt = await res.text();
        if (looksLikeFeedXml(txt)) {
          const items = parseXmlFeedString(txt, fallbackSource);
          if (items.length > 0) return items;
        } else if (!looksBlockedChallengeHtml(txt) && /<(?:!doctype\s+html|html)\b/i.test(txt)) {
          htmlCandidate = txt;
        }
      }
    } catch {
      // ga door naar website-nieuwsindex
    }
  }

  // 1b. Website HTML RSS-autodiscovery (<link rel="alternate" type="application/rss+xml">)
  if (htmlCandidate) {
    try {
      const base = new URL(feedUrl);
      const doc = new DOMParser().parseFromString(htmlCandidate, 'text/html');
      const altLinks = Array.from(
        doc.querySelectorAll('link[rel~="alternate"][type*="rss"], link[rel~="alternate"][type*="atom"]')
      )
        .map((el) => el.getAttribute('href') || '')
        .filter(Boolean);
      for (const href of altLinks.slice(0, 2)) {
        try {
          const abs = new URL(href, base).toString();
          const r2jAlt = await fetchViaRss2Json(abs, fallbackSource);
          if (r2jAlt.length > 0) return r2jAlt;
          const subXml = await fetchViaFastCorsProxy(abs, true);
          const items = parseXmlFeedString(subXml, fallbackSource);
          if (items.length > 0) return items;
        } catch {
          // probeer volgende alternate link
        }
      }
    } catch {
      // negeer
    }
  }

  // 2. Fallback: rate-limited rss2json (alleen voor directe feed-URLs; gewone HTML geeft daar altijd 422)
  if (isLikelyDirectFeed) {
    try {
      const r2jItems = await fetchViaRss2Json(feedUrl, fallbackSource);
      if (r2jItems.length > 0) return r2jItems;
    } catch {
      // probeer eventueel Bing/Google News RSS fallback
    }
  }

  // 3. Google News fallback -> Bing News RSS met dezelfde zoekopdracht
  if (feedUrl.includes('news.google.com/rss/search')) {
    try {
      const qParam = new URL(feedUrl).searchParams.get('q') || '';
      const cleanQ = qParam.replace(/\bwhen:\d+[dh]\b/gi, '').trim();
      if (cleanQ) {
        const bingItems = await fetchBingSiteNewsClient(cleanQ, fallbackSource);
        if (bingItems.length > 0) return bingItems;
      }
    } catch {
      // negeer
    }
  } else if (siteInfo) {
    // 4. Gewone nieuwswebsite zonder directe RSS-toegang -> Bing News site:domein (werkt achter Cloudflare!)
    const bingSiteItems = await fetchBingSiteNewsClient(siteInfo.query, fallbackSource);
    if (bingSiteItems.length > 0) return bingSiteItems;

    const isNl = /\.(nl|be)$/i.test(siteInfo.host);
    const gnSiteUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(siteInfo.query)}+when:4d&${
      isNl ? 'hl=nl&gl=NL&ceid=NL:nl' : 'hl=en-GB&gl=GB&ceid=GB:en'
    }`;
    try {
      const xml = await fetchViaFastCorsProxy(gnSiteUrl, true);
      const items = parseXmlFeedString(xml, fallbackSource);
      if (items.length > 0) return items;
    } catch {
      // negeer
    }
  }

  throw new Error('Website of feed tijdelijk niet bereikbaar');
}

async function fetchClientSourceItems(src: MonitorSource): Promise<ParsedClientItem[]> {
  // 1. Directe Bluesky JSON API (CORS open, razendsnel, met afbeeldingen)
  const bskyActor = extractBlueskyActorClient(src.url);
  if (bskyActor) {
    const res = await fetch(
      `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(bskyActor)}&limit=12`,
      { signal: AbortSignal.timeout(4800) }
    );
    if (!res.ok) throw new Error(`Bluesky HTTP ${res.status}`);
    const data = (await res.json()) as {
      feed?: Array<{
        post?: {
          uri?: string;
          indexedAt?: string;
          author?: { handle?: string; displayName?: string };
          record?: { text?: string; createdAt?: string };
          embed?: {
            images?: Array<{ fullsize?: string; thumb?: string }>;
            external?: { thumb?: string };
            media?: { images?: Array<{ fullsize?: string; thumb?: string }> };
          };
        };
      }>;
    };
    const out: ParsedClientItem[] = [];
    for (const row of data.feed || []) {
      const post = row.post;
      if (!post?.record?.text) continue;
      const cleanText = post.record.text.replace(/\s+/g, ' ').trim();
      if (cleanText.length < 10) continue;
      const rkey = (post.uri || '').split('/').pop() || '';
      const handle = post.author?.handle || bskyActor;
      const link = rkey
        ? `https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}`
        : `https://bsky.app/profile/${encodeURIComponent(bskyActor)}`;
      const pubDate = post.record.createdAt || post.indexedAt || '';
      const sentenceEnd = cleanText.search(/[.!?]\s/);
      const title =
        sentenceEnd > 18 && sentenceEnd < 140
          ? cleanText.slice(0, sentenceEnd + 1)
          : cleanText.slice(0, 130) + (cleanText.length > 130 ? '…' : '');
      const img =
        post.embed?.images?.[0]?.fullsize ||
        post.embed?.images?.[0]?.thumb ||
        post.embed?.media?.images?.[0]?.fullsize ||
        post.embed?.external?.thumb;

      out.push({
        title,
        desc: cleanText.slice(0, 900),
        pubDate,
        timestamp: parseTimestampClient(pubDate, out.length),
        source: post.author?.displayName?.trim() || src.name,
        link,
        imageUrl: sanitizeImageClient(img),
        autoTranslated: false,
      });
    }
    out.sort((a, b) => b.timestamp - a.timestamp);
    return out;
  }

  // 2. X / Twitter-profiel in browser-modus: parallel FxTwitter (CORS *) + Google Nieuws zoekindex
  const xHandle = extractXHandleClient(src.url);
  if (xHandle) {
    const q = encodeURIComponent(`(site:x.com/${xHandle} OR site:twitter.com/${xHandle} OR "${xHandle}") when:14d`);
    const [fxRes, newsRes] = await Promise.allSettled([
      fetch(`https://api.fxtwitter.com/${encodeURIComponent(xHandle)}`, {
        signal: AbortSignal.timeout(4000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetchRssViaRss2JsonOrProxy(
        `https://news.google.com/rss/search?q=${q}&hl=en-GB&gl=GB&ceid=GB:en`,
        `${src.name} (@${xHandle})`
      ),
    ]);

    let profileName = `${src.name} (@${xHandle})`;
    let profileVerified = false;
    if (fxRes.status === 'fulfilled' && fxRes.value && typeof fxRes.value === 'object') {
      const user = (fxRes.value as { user?: { name?: string; screen_name?: string } }).user;
      if (user?.screen_name) {
        profileVerified = true;
        profileName = `${user.name || src.name} (@${user.screen_name})`;
      }
    }

    if (newsRes.status === 'fulfilled' && newsRes.value.length > 0) {
      return newsRes.value.map((it) => ({ ...it, source: profileName }));
    }

    throw new Error(
      profileVerified
        ? `X-profiel @${xHandle} actief (geen recente publieke vermeldingen)`
        : `X-tijdlijn @${xHandle} tijdelijk afgeschermd`
    );
  }

  // 3. Telegram publiek kanaal (eerst t.me/s via CORS-gateway, dan tg.i-c-a.su RSS-spiegel)
  const tgHandle = extractTelegramHandleClient(src.url);
  if (tgHandle) {
    try {
      const html = await fetchViaFastCorsProxy(`https://t.me/s/${encodeURIComponent(tgHandle)}`, false);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const wraps = Array.from(doc.querySelectorAll('.tgme_widget_message_wrap')).slice(-12).reverse();
      const out: ParsedClientItem[] = [];
      for (const el of wraps) {
        const txtEl = el.querySelector('.tgme_widget_message_text');
        const cleanText = (txtEl?.textContent || '').replace(/\s+/g, ' ').trim();
        if (!cleanText || cleanText.length < 12) continue;
        const dtAttr = el.querySelector('time.time')?.getAttribute('datetime') || '';
        const link = el.querySelector('a.tgme_widget_message_date')?.getAttribute('href') || `https://t.me/s/${tgHandle}`;
        const photoEl = el.querySelector('.tgme_widget_message_photo_wrap, .tgme_widget_message_video_thumb');
        const styleBg = photoEl?.getAttribute('style') || '';
        const bgMatch = styleBg.match(/background-image:\s*url\(['"]?(https?:\/\/[^'")\s]+)['"]?\)/i);
        const sentenceEnd = cleanText.search(/[.!?]\s/);
        const title =
          sentenceEnd > 18 && sentenceEnd < 140
            ? cleanText.slice(0, sentenceEnd + 1)
            : cleanText.slice(0, 130) + (cleanText.length > 130 ? '…' : '');
        out.push({
          title,
          desc: cleanText.slice(0, 900),
          pubDate: dtAttr,
          timestamp: parseTimestampClient(dtAttr, out.length),
          source: src.name,
          link,
          imageUrl: sanitizeImageClient(bgMatch?.[1]),
          autoTranslated: false,
        });
      }
      if (out.length > 0) {
        out.sort((a, b) => b.timestamp - a.timestamp);
        return out;
      }
    } catch {
      // val terug op Telegram RSS-spiegel
    }
    return fetchRssViaRss2JsonOrProxy(`https://tg.i-c-a.su/rss/${encodeURIComponent(tgHandle)}`, src.name);
  }

  // 4. RSS / Atom feeds via snelle XML-gateway + rate-limited rss2json fallback
  return fetchRssViaRss2JsonOrProxy(src.url, src.name);
}

async function withTimeoutClient<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runClientPool<T, R>(
  list: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
  staggerMs = 0
): Promise<R[]> {
  const out = new Array<R>(list.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, list.length) }, async (_, workerIdx) => {
    if (staggerMs > 0 && workerIdx > 0) {
      await new Promise((r) => setTimeout(r, workerIdx * staggerMs));
    }
    while (i < list.length) {
      const idx = i++;
      out[idx] = await fn(list[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

function prioritizeSourcesForRegion(sources: MonitorSource[], activeRegion?: RegionId): MonitorSource[] {
  if (!activeRegion || activeRegion === 'all') return sources;
  const menaSet = new Set(['lebanon', 'iraq', 'syria', 'iran', 'mena_other', 'mena_all']);
  const score = (s: MonitorSource): number => {
    if (s.region === activeRegion) return 0;
    if (activeRegion === 'mena_all' && menaSet.has(s.region)) return 1;
    if (s.region === 'all') return 2;
    return 3;
  };
  return [...sources].sort((a, b) => score(a) - score(b));
}

export async function refreshFeedsWithFallback(
  sources: MonitorSource[],
  force: boolean,
  options?: {
    activeRegion?: RegionId;
    onBatchResults?: (batchResults: FeedFetchResult[], staticMode: boolean) => void;
  }
): Promise<{ fetchedAt: number; results: FeedFetchResult[]; staticMode: boolean }> {
  const orderedSources = prioritizeSourcesForRegion(sources, options?.activeRegion);

  // 1. Probeer altijd eerst de Express backend met snelle 1e batch (10 bronnen voor directe weergave) + 2 parallelle vervolgbatches
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    const batches: MonitorSource[][] = [];
    if (orderedSources.length > 0) {
      const firstSize = Math.min(10, orderedSources.length);
      batches.push(orderedSources.slice(0, firstSize));
      const nextBatchSize = 16;
      for (let idx = firstSize; idx < orderedSources.length; idx += nextBatchSize) {
        batches.push(orderedSources.slice(idx, idx + nextBatchSize));
      }
    }

    if (batches.length > 0) {
      try {
        const allResults: FeedFetchResult[] = [];
        let latestFetchedAt = Date.now();
        let backendAlive = false;

        const fetchOneBatch = async (batch: MonitorSource[]) => {
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const res = await fetch('/api/feeds/refresh', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(30_000),
                body: JSON.stringify({
                  force,
                  sources: batch.map((s) => ({
                    id: s.id,
                    name: s.name,
                    url: s.url,
                    region: s.region,
                    reliability: s.reliability,
                    lang: s.lang,
                    active: s.active,
                  })),
                }),
              });
              const ct = res.headers.get('content-type') || '';
              if (!res.ok || !ct.includes('application/json')) {
                throw new Error(`Backend HTTP ${res.status}`);
              }
              backendAlive = true;
              const part = (await res.json()) as { fetchedAt: number; results: FeedFetchResult[] };
              if (Array.isArray(part?.results) && part.results.length > 0) {
                options?.onBatchResults?.(part.results, false);
              }
              return part;
            } catch (err) {
              if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 350));
                continue;
              }
              if (backendAlive) {
                const nowStr = new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
                return {
                  fetchedAt: Date.now(),
                  results: batch.map((s) => ({
                    sourceId: s.id,
                    status: 'error' as const,
                    count: 0,
                    checkedAt: nowStr,
                    error: 'Tijdelijke time-out — probeert zo opnieuw',
                    items: [],
                  })),
                };
              }
              throw err;
            }
          }
          return { fetchedAt: Date.now(), results: [] as FeedFetchResult[] };
        };

        // Voer 1e geprioriteerde batch direct uit zodat de backend gecheckt is én actieve regio binnen ~1-2s verschijnt
        const firstPart = await fetchOneBatch(batches[0]);
        if (firstPart?.fetchedAt) latestFetchedAt = Math.max(latestFetchedAt, firstPart.fetchedAt);
        if (Array.isArray(firstPart?.results)) allResults.push(...firstPart.results);

        if (backendAlive && batches.length > 1) {
          const restParts = await runClientPool(batches.slice(1), 2, fetchOneBatch);
          for (const part of restParts) {
            if (part?.fetchedAt) latestFetchedAt = Math.max(latestFetchedAt, part.fetchedAt);
            if (Array.isArray(part?.results)) allResults.push(...part.results);
          }
        }

        if (backendAlive) {
          return { fetchedAt: latestFetchedAt, results: allResults, staticMode: false };
        }
      } catch {
        // Statische host (GitHub Pages) of geen backend: ga door naar snelle browser-modus
      }
    }
  }

  // 2. Browser-only statische modus (GitHub Pages / standalone HTML) met stapsgewijze live weergave
  const now = Date.now();
  const checkedAt = new Date(now).toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const pendingFlush: FeedFetchResult[] = [];
  const flushProgress = (forceFlush = false) => {
    if (pendingFlush.length >= 4 || (forceFlush && pendingFlush.length > 0)) {
      const chunk = pendingFlush.splice(0, pendingFlush.length);
      options?.onBatchResults?.(chunk, true);
    }
  };

  const results = await runClientPool(
    orderedSources,
    5,
    async (src): Promise<FeedFetchResult> => {
      if (!src.active) {
        return { sourceId: src.id, status: 'empty', count: 0, checkedAt, items: [] };
      }
      const cacheKey = `${src.url}::${src.lang || ''}`;
      const cached = CLIENT_FEED_CACHE.get(cacheKey);
      if (cached && cached.expiresAt > (force ? now - 10_000 : now)) {
        const resObj: FeedFetchResult = {
          sourceId: src.id,
          status: cached.status,
          count: cached.items.length,
          checkedAt,
          freshAt: cached.freshAt,
          error: cached.error,
          items: cached.items,
        };
        pendingFlush.push(resObj);
        flushProgress();
        return resObj;
      }

      try {
        const rawItems = await withTimeoutClient(fetchClientSourceItems(src), 13000, src.name);
        const items = rawItems.slice(0, src.lang === 'nl' ? 10 : 8);
        await runClientPool(items, 5, async (it) => {
          const detected = detectScriptLang(`${it.title} ${it.desc}`, src.lang);
          if (src.lang === 'nl' || (src.region === 'netherlands' && src.lang !== 'en' && looksDutch(it.title))) {
            it.origLang = 'nl';
            it.autoTranslated = false;
            return it;
          }
          const cleanTitle = it.title.trim();
          const cleanDesc = (it.desc || '').trim().slice(0, 860);
          if (!cleanDesc || cleanDesc.toLowerCase() === cleanTitle.toLowerCase()) {
            const tr = await translateClient(cleanTitle, src.lang || detected);
            it.nlTitle = tr.text;
            it.nlDesc = tr.text;
            it.origLang = tr.detectedLang;
            it.autoTranslated = tr.translated;
            return it;
          }

          const descChunks = splitAtSentenceBoundaryClient(cleanDesc, 430);
          const [trT, ...trDescChunks] = await Promise.all([
            translateClient(cleanTitle, src.lang || detected),
            ...descChunks.map((chunk) => translateClient(chunk, src.lang || detected)),
          ]);
          it.nlTitle = trT.text;
          it.nlDesc = trDescChunks
            .map((c) => c.text)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          it.origLang = trT.detectedLang;
          it.autoTranslated = trT.translated || trDescChunks.some((c) => c.translated);
          return it;
        });

        const status = items.length > 0 ? 'ok' : 'empty';
        const freshAt = items.length > 0 ? checkedAt : cached?.freshAt;
        CLIENT_FEED_CACHE.set(cacheKey, { expiresAt: now + 90_000, status, items, freshAt });
        const resObj: FeedFetchResult = { sourceId: src.id, status, count: items.length, checkedAt, freshAt, items };
        pendingFlush.push(resObj);
        flushProgress();
        return resObj;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Bron tijdelijk onbereikbaar';
        const preservedItems = cached?.items && cached.items.length > 0 ? cached.items : [];
        CLIENT_FEED_CACHE.set(cacheKey, {
          expiresAt: now + 20_000,
          status: 'error',
          items: preservedItems,
          freshAt: cached?.freshAt,
          error: msg,
        });
        const resObj: FeedFetchResult = {
          sourceId: src.id,
          status: 'error',
          count: preservedItems.length,
          checkedAt,
          freshAt: cached?.freshAt,
          error: msg,
          items: preservedItems,
        };
        pendingFlush.push(resObj);
        flushProgress();
        return resObj;
      }
    },
    45
  );

  flushProgress(true);
  return { fetchedAt: now, results, staticMode: true };
}

export async function fetchWeatherWithFallback(lat: number, lng: number): Promise<WeatherPayload> {
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    try {
      const res = await fetch(`/api/weather?lat=${lat.toFixed(2)}&lng=${lng.toFixed(2)}`);
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        return (await res.json()) as WeatherPayload;
      }
    } catch {
      // val terug op directe CORS-aanroep
    }
  }

  const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,wind_speed_10m,visibility,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=auto`;
  const [meteoRes, rvRes] = await Promise.allSettled([
    fetch(meteoUrl, { signal: AbortSignal.timeout(5500) }).then((r) => (r.ok ? r.json() : null)),
    fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(4500) }).then((r) =>
      r.ok ? r.json() : null
    ),
  ]);

  const meteoData = meteoRes.status === 'fulfilled' ? (meteoRes.value as Record<string, unknown> | null) : null;
  const rvData =
    rvRes.status === 'fulfilled' ? (rvRes.value as { radar?: { past?: Array<{ path?: string }> } } | null) : null;
  const past = rvData?.radar?.past;
  const radarPath = Array.isArray(past) && past.length > 0 ? past[past.length - 1]?.path || null : null;

  return {
    current: (meteoData?.current as WeatherPayload['current']) || null,
    daily: (meteoData?.daily as WeatherPayload['daily']) || null,
    radarPath,
  };
}

const CLIENT_NL_TO_EN: Array<[RegExp, string]> = [
  [/\baanslag(en)?\b/gi, 'attack'],
  [/\bbomaanslag(en)?\b/gi, 'bombing'],
  [/\bexplosie(s)?\b/gi, 'explosion'],
  [/\bprotest(en)?\b/gi, 'protests'],
  [/\bdemonstratie(s)?\b/gi, 'protest'],
  [/\bongeluk(ken)?\b/gi, 'crash accident'],
  [/\bslachtoffers?\b/gi, 'casualties'],
  [/\bdoden\b/gi, 'killed'],
  [/\bgewonden\b/gi, 'injured'],
  [/\bluchtaanval(len)?\b/gi, 'airstrike'],
  [/\bschietpartij(en)?\b/gi, 'shooting'],
  [/\bsteekpartij(en)?\b/gi, 'stabbing'],
  [/\bontruiming(en)?\b/gi, 'evacuation'],
  [/\bstroomstoring(en)?\b/gi, 'power outage'],
  [/\bcyberaanval(len)?\b/gi, 'cyberattack'],
  [/\blibanon\b/gi, 'Lebanon'],
  [/\bbeiroet\b/gi, 'Beirut'],
  [/\bsyri[eë]\b/gi, 'Syria'],
  [/\birak\b/gi, 'Iraq'],
  [/\boekra[iï]ne\b/gi, 'Ukraine'],
  [/\bkiev\b/gi, 'Kyiv'],
  [/\bisra[eë]l\b/gi, 'Israel'],
  [/\bnederland\b/gi, 'Netherlands'],
  [/\bden haag\b/gi, 'The Hague'],
];

function clientExpandEnQuery(raw: string): string {
  let out = raw.replace(/[?!;,"'()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [rx, en] of CLIENT_NL_TO_EN) {
    out = out.replace(rx, en);
  }
  return out;
}

function unwrapBingLinkClient(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('bing.com') && u.pathname.includes('apiclick')) {
      const target = u.searchParams.get('url');
      if (target && /^https?:\/\//i.test(target)) return target;
    }
  } catch {
    // negeer
  }
  return rawUrl;
}

export async function searchIncidentWithFallback(params: {
  query: string;
  followUp?: string;
  window: IncidentSearchWindow;
  regionHint?: RegionId;
  force?: boolean;
  onPartialHits?: (hits: IncidentSearchHit[], channels: string[]) => void;
}): Promise<IncidentSearchResponse> {
  const cleanQuery = params.query.trim();
  const cleanFollowUp = params.followUp?.trim() || '';

  // 1. Probeer eerst de snelle multi-kanaal Express backend
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/incident/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(18_000),
        body: JSON.stringify({
          query: cleanQuery,
          followUp: cleanFollowUp || undefined,
          window: params.window,
          regionHint: params.regionHint,
          force: params.force,
        }),
      });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        return (await res.json()) as IncidentSearchResponse;
      }
    } catch {
      // Statische HTML / GitHub Pages modus: val terug op browser-side nieuwszoekers
    }
  }

  // 2. Statische browser-only fallback (snelle Telegram & Bluesky OSINT + X/Twitter + Bing/Google Nieuws)
  const nlQuery = [cleanQuery, cleanFollowUp].filter(Boolean).join(' ').trim();
  const enQuery = clientExpandEnQuery(nlQuery);
  const combinedLower = `${nlQuery} ${enQuery}`.toLowerCase();

  const channels: Array<{ label: string; url: string; lang: string; sourceType: 'social' | 'news' }> = [
    {
      label: 'Google Nieuws NL',
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${nlQuery} when:${params.window}`)}&hl=nl&gl=NL&ceid=NL:nl`,
      lang: 'nl',
      sourceType: 'news',
    },
    {
      label: 'Google Nieuws Internationaal',
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${enQuery} when:${params.window}`)}&hl=en-GB&gl=GB&ceid=GB:en`,
      lang: 'en',
      sourceType: 'news',
    },
    {
      label: 'Bing Nieuws NL',
      url: `https://www.bing.com/news/search?q=${encodeURIComponent(nlQuery)}&format=rss&setlang=nl&cc=NL`,
      lang: 'nl',
      sourceType: 'news',
    },
    {
      label: 'Bing Nieuws Internationaal',
      url: `https://www.bing.com/news/search?q=${encodeURIComponent(enQuery)}&format=rss`,
      lang: 'en',
      sourceType: 'news',
    },
    {
      label: 'X / Twitter (OSINT & Breaking)',
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(site:x.com OR site:twitter.com) ${enQuery} when:${params.window}`)}&hl=en-GB&gl=GB&ceid=GB:en`,
      lang: 'en',
      sourceType: 'social',
    },
    {
      label: 'Bluesky (OSINT)',
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(`site:bsky.app ${enQuery} when:${params.window}`)}&hl=en-GB&gl=GB&ceid=GB:en`,
      lang: 'en',
      sourceType: 'social',
    },
  ];

  // Regio-specifieke snelle social kanalen (Telegram + Bluesky direct, gefilterd op incident-trefwoorden)
  const isMenaQuery =
    params.regionHint === 'lebanon' ||
    params.regionHint === 'syria' ||
    params.regionHint === 'iraq' ||
    params.regionHint === 'iran' ||
    params.regionHint === 'mena_all' ||
    /\b(libanon|lebanon|beiroet|beirut|hezbollah|syri|damascus|irak|iraq|bagdad|iran|teheran|hormuz|gaza|israel|israël)\b/i.test(
      combinedLower
    );
  const isUkraineQuery =
    params.regionHint === 'ukraine' ||
    /\b(oekra[iï]ne|ukraine|kiev|kyiv|charkov|kharkiv|odessa|odesa|donbas|rusland|russia)\b/i.test(combinedLower);

  if (isMenaQuery) {
    channels.push({
      label: 'Libanon / MENA Nieuws (FR)',
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${enQuery} when:${params.window}`)}&hl=fr&gl=LB&ceid=LB:fr`,
      lang: 'fr',
      sourceType: 'news',
    });
  }

  const liveSocialSources: Array<{ label: string; url: string; lang: string }> = [
    { label: 'Telegram OSINT: BNO News', url: 'https://t.me/s/BNONews', lang: 'en' },
    { label: 'Telegram OSINT: Faytuks', url: 'https://t.me/s/faytuks', lang: 'en' },
    { label: 'Telegram OSINT: Clash Report', url: 'https://t.me/s/clashreport', lang: 'en' },
    { label: 'Bluesky OSINT: Faytuks', url: 'https://bsky.app/profile/faytuks.bsky.social/rss', lang: 'en' },
    { label: 'Bluesky OSINT: OSINTtechnical', url: 'https://bsky.app/profile/osinttechnical.bsky.social/rss', lang: 'en' },
  ];
  if (isMenaQuery) {
    liveSocialSources.push(
      { label: 'Telegram Live: Lebanon News', url: 'https://t.me/s/lebanonnews2', lang: 'en' },
      { label: 'Telegram Live: Aurora Intel', url: 'https://t.me/s/auroraintel', lang: 'en' },
      { label: 'Telegram Live: Al Hadath', url: 'https://t.me/s/AlHadath', lang: 'ar' }
    );
  }
  if (isUkraineQuery) {
    liveSocialSources.push(
      { label: 'Telegram Live: NOELreports', url: 'https://t.me/s/noel_reports', lang: 'en' },
      { label: 'Telegram Live: DeepStateUA', url: 'https://t.me/s/DeepStateUA', lang: 'uk' }
    );
  }

  const socialMatchTokens = Array.from(
    new Set(
      `${nlQuery} ${enQuery}`
        .toLowerCase()
        .replace(/[^a-z0-9\u00c0-\u024f\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'van', 'het', 'een', 'bij', 'voor', 'naar', 'over', 'zijn', 'met'].includes(w))
    )
  );
  const windowMsMap: Record<IncidentSearchWindow, number> = {
    '6h': 8 * 3600_000,
    '24h': 30 * 3600_000,
    '3d': 4 * 24 * 3600_000,
    '7d': 8 * 24 * 3600_000,
  };
  const cutoffTs = Date.now() - (windowMsMap[params.window] || 3 * 24 * 3600_000);

  const [settledNews, settledSocial] = await Promise.all([
    Promise.allSettled(
      channels.map(async (ch) => {
        const items = await fetchRssViaRss2JsonOrProxy(ch.url, ch.label);
        return { ch, items };
      })
    ),
    Promise.allSettled(
      liveSocialSources.map(async (sc) => {
        const fakeSrc: MonitorSource = {
          id: `inc_soc_${sc.label}`,
          name: sc.label,
          url: sc.url,
          region: 'all',
          reliability: 'medium',
          lang: sc.lang,
          active: true,
        };
        const items = await withTimeoutClient(fetchClientSourceItems(fakeSrc), 6500, sc.label);
        const filtered = items.filter((it) => {
          if (it.timestamp && it.timestamp < cutoffTs) return false;
          if (socialMatchTokens.length === 0) return true;
          const hay = `${it.title} ${it.desc}`.toLowerCase();
          let matched = 0;
          for (const tok of socialMatchTokens) {
            if (hay.includes(tok)) matched++;
          }
          return matched >= (socialMatchTokens.length >= 2 ? Math.min(2, socialMatchTokens.length) : 1);
        });
        return { ch: { label: sc.label, lang: sc.lang, sourceType: 'social' as const }, items: filtered };
      })
    ),
  ]);

  const channelsUsed: string[] = [];
  const seen = new Set<string>();
  const rawList: Array<{ item: ParsedClientItem; channel: string; lang: string; sourceType: 'social' | 'news' }> = [];

  for (const s of [...settledSocial, ...settledNews]) {
    if (s.status !== 'fulfilled') continue;
    if (s.value.items.length > 0 && !channelsUsed.includes(s.value.ch.label)) {
      channelsUsed.push(s.value.ch.label);
    }
    for (const it of s.value.items) {
      const key = it.title.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\u0400-\u04ff]/g, '').slice(0, 64);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      rawList.push({
        item: it,
        channel: s.value.ch.label,
        lang: s.value.ch.lang,
        sourceType: s.value.ch.sourceType,
      });
    }
  }

  rawList.sort((a, b) => b.item.timestamp - a.item.timestamp);
  const top = rawList.slice(0, 28);

  // Stuur direct onvertaalde/Nederlandse voorproef terug zodat de analist geen seconde hoeft te wachten
  if (params.onPartialHits && top.length > 0) {
    const previewHits: IncidentSearchHit[] = top.map((entry, idx) => ({
      id: `inc_pre_${Date.now()}_${idx}`,
      title: entry.item.title,
      desc: entry.item.desc || entry.item.title,
      timestamp: entry.item.timestamp,
      pubDate: entry.item.pubDate,
      source: entry.item.source || entry.channel,
      channel: entry.channel,
      sourceType: entry.sourceType,
      url: unwrapBingLinkClient(entry.item.link),
      origLang: entry.lang,
      autoTranslated: false,
      imageUrl: entry.item.imageUrl,
    }));
    params.onPartialHits(previewHits, channelsUsed);
  }

  const hits: IncidentSearchHit[] = await runClientPool(top, 6, async (entry, idx = 0) => {
    const cleanUrl = unwrapBingLinkClient(entry.item.link);
    const isNl = entry.lang === 'nl' || looksDutch(entry.item.title);
    let finalTitle = entry.item.title;
    let finalDesc = entry.item.desc || entry.item.title;
    let autoTranslated = false;
    let origLang = isNl ? 'nl' : entry.lang;

    if (!isNl) {
      const tr = await translateClient(entry.item.title, entry.lang);
      if (tr.translated && tr.text) {
        finalTitle = tr.text;
        autoTranslated = true;
        origLang = tr.detectedLang || entry.lang;
      }
      if (entry.item.desc && entry.item.desc !== entry.item.title) {
        const trD = await translateClient(entry.item.desc.slice(0, 320), entry.lang);
        if (trD.text) finalDesc = trD.text;
      } else {
        finalDesc = finalTitle;
      }
    }

    return {
      id: `inc_static_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      title: finalTitle,
      origTitle: autoTranslated ? entry.item.title : undefined,
      desc: finalDesc,
      timestamp: entry.item.timestamp,
      pubDate: entry.item.pubDate,
      source: entry.item.source || entry.channel,
      channel: entry.channel,
      sourceType: entry.sourceType,
      url: cleanUrl,
      origLang,
      autoTranslated,
      imageUrl: entry.item.imageUrl,
    };
  });

  const socialCount = hits.filter((h) => h.sourceType === 'social').length;
  return {
    query: cleanQuery,
    effectiveQueries: Array.from(new Set([nlQuery, enQuery].filter(Boolean))),
    window: params.window,
    fetchedAt: Date.now(),
    channelsUsed,
    socialCount,
    newsCount: hits.length - socialCount,
    hits,
    staticMode: true,
  };
}

export async function requestIncidentAiAnalysis(params: {
  query: string;
  window: IncidentSearchWindow;
  entries: IncidentTimelineEntry[];
}): Promise<IncidentAiAnalysis> {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    throw new Error('AI-samenvatting vereist de live serveromgeving (niet beschikbaar in een lokaal geopend HTML-bestand).');
  }

  const res = await fetch('/api/incident/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      query: params.query,
      window: params.window,
      hits: params.entries.slice(0, 18).map((e) => ({
        date: e.date,
        time: e.time,
        location: e.location,
        title: e.title,
        origTitle: e.origTitle,
        info: e.info,
        source: e.primarySource,
        sourceType: e.sourceType,
        url: e.primaryUrl,
      })),
    }),
  });

  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('AI-samenvatting vereist de live serveromgeving (statische weergave ondersteunt geen server-AI).');
  }

  const data = (await res.json()) as IncidentAiAnalysis & { error?: string };
  if (!res.ok) {
    throw new Error(data?.error || `AI-analyse mislukt (HTTP ${res.status}).`);
  }
  return data;
}

export async function requestIncidentAiFollowUp(params: {
  query: string;
  question: string;
  window: IncidentSearchWindow;
  entries: IncidentTimelineEntry[];
  history: Array<{ question: string; answer: string }>;
}): Promise<{ answer: string; groundingSources: IncidentGroundingSource[]; askedAt: string }> {
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    throw new Error('AI-vervolgvragen vereisen de live serveromgeving.');
  }

  const res = await fetch('/api/incident/followup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({
      query: params.query,
      question: params.question,
      window: params.window,
      hits: params.entries.slice(0, 18).map((e) => ({
        date: e.date,
        time: e.time,
        location: e.location,
        title: e.title,
        origTitle: e.origTitle,
        info: e.info,
        source: e.primarySource,
        sourceType: e.sourceType,
        url: e.primaryUrl,
      })),
      history: params.history.slice(-5),
    }),
  });

  const ct = res.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    throw new Error('AI-vervolgvragen vereisen de live serveromgeving.');
  }

  const data = (await res.json()) as {
    answer?: string;
    groundingSources?: IncidentGroundingSource[];
    askedAt?: string;
    error?: string;
  };
  if (!res.ok || !data.answer) {
    throw new Error(data?.error || `AI-vervolgvraag mislukt (HTTP ${res.status}).`);
  }

  return {
    answer: data.answer,
    groundingSources: Array.isArray(data.groundingSources) ? data.groundingSources : [],
    askedAt:
      data.askedAt ||
      new Date().toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }),
  };
}

function computeSubsolarPointClient(nowDate: Date): { lat: number; lng: number } {
  const startOfYear = Date.UTC(nowDate.getUTCFullYear(), 0, 1);
  const dayOfYear = (nowDate.getTime() - startOfYear) / 86_400_000 + 1;
  const decl = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const utcHours =
    nowDate.getUTCHours() + nowDate.getUTCMinutes() / 60 + nowDate.getUTCSeconds() / 3600;
  let lng = (12 - utcHours) * 15;
  if (lng > 180) lng -= 360;
  if (lng < -180) lng += 360;
  return { lat: Number(decl.toFixed(2)), lng: Number(lng.toFixed(2)) };
}

export async function fetchSpaceWeatherWithFallback(): Promise<SpaceWeatherPayload | null> {
  if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/spaceweather', { signal: AbortSignal.timeout(7000) });
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('application/json')) {
        return (await res.json()) as SpaceWeatherPayload;
      }
    } catch {
      // val terug op directe NOAA SWPC CORS-aanroep (werkt op GitHub Pages!)
    }
  }

  try {
    const [scalesRes, kpRes, alertsRes] = await Promise.allSettled([
      fetch('https://services.swpc.noaa.gov/products/noaa-scales.json', { signal: AbortSignal.timeout(6000) }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', {
        signal: AbortSignal.timeout(6000),
      }).then((r) => (r.ok ? r.json() : null)),
      fetch('https://services.swpc.noaa.gov/products/alerts.json', { signal: AbortSignal.timeout(6000) }).then((r) =>
        r.ok ? r.json() : null
      ),
    ]);

    const scalesData =
      scalesRes.status === 'fulfilled'
        ? (scalesRes.value as Record<
            string,
            {
              R?: { Scale?: string | number | null; Text?: string | null };
              S?: { Scale?: string | number | null; Text?: string | null };
              G?: { Scale?: string | number | null; Text?: string | null };
            }
          > | null)
        : null;
    const kpList =
      kpRes.status === 'fulfilled'
        ? (kpRes.value as Array<{ time_tag?: string; Kp?: number | string }> | null)
        : null;
    const alertsList =
      alertsRes.status === 'fulfilled'
        ? (alertsRes.value as Array<{ product_id?: string; issue_datetime?: string; message?: string }> | null)
        : null;

    if (!scalesData && !kpList) return null;

    const curScales = scalesData?.['0'] || {};
    const gScale = Math.max(0, Math.min(5, Number(curScales.G?.Scale || 0) || 0));
    const rScale = Math.max(0, Math.min(5, Number(curScales.R?.Scale || 0) || 0));
    const sScale = Math.max(0, Math.min(5, Number(curScales.S?.Scale || 0) || 0));

    let kpIndex = 0;
    let kpTimeTag = '';
    if (Array.isArray(kpList) && kpList.length > 0) {
      const latest = kpList[kpList.length - 1];
      kpIndex = Number(latest?.Kp || 0) || 0;
      kpTimeTag = String(latest?.time_tag || '');
    }

    const recentAlerts = (Array.isArray(alertsList) ? alertsList : []).slice(0, 4).map((a, idx) => {
      const lines = String(a.message || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const headline =
        lines.find((l) => /^(ALERT|WARNING|WATCH|SUMMARY|EXTENDED WARNING):/i.test(l)) ||
        lines.find((l) => !/^Space Weather Message Code|^Serial Number|^Issue Time/i.test(l)) ||
        'NOAA Space Weather melding';
      const low = headline.toLowerCase();
      const category: 'geomagnetic' | 'radio' | 'radiation' | 'alert' =
        low.includes('geomagnetic') || low.includes('k-index')
          ? 'geomagnetic'
          : low.includes('radio') || low.includes('x-ray') || low.includes('type ii') || low.includes('type iv')
          ? 'radio'
          : low.includes('electron') || low.includes('proton')
          ? 'radiation'
          : 'alert';
      return {
        id: `${a.product_id || 'swpc'}_${idx}`,
        issuedAt: String(a.issue_datetime || '').slice(0, 16),
        summary: headline.slice(0, 150),
        category,
      };
    });

    const now = Date.now();
    const subsolar = computeSubsolarPointClient(new Date(now));
    const auroraMinLat = Math.max(46, Math.min(72, Math.round(71 - kpIndex * 2.8)));
    const gpsRisk: 'low' | 'moderate' | 'high' = gScale >= 3 || kpIndex >= 7 ? 'high' : gScale >= 1 || kpIndex >= 5 ? 'moderate' : 'low';
    const hfRisk: 'low' | 'moderate' | 'high' = rScale >= 3 ? 'high' : rScale >= 1 || gScale >= 2 ? 'moderate' : 'low';
    const satRisk: 'low' | 'moderate' | 'high' = sScale >= 2 || gScale >= 3 ? 'high' : sScale >= 1 || gScale >= 1 ? 'moderate' : 'low';

    const parts: string[] = [];
    if (gScale >= 3 || kpIndex >= 7) {
      parts.push(`Sterke geomagnetische storm (G${Math.max(gScale, 3)}): kans op GPS/GNSS-afwijking en satellietstoring.`);
    } else if (gScale >= 1 || kpIndex >= 5) {
      parts.push(`Geomagnetische storm (G${Math.max(gScale, 1)}, Kp ${kpIndex.toFixed(1)}): verhoogde kans op GNSS-scintillatie op hogere breedtegraden.`);
    }
    if (rScale >= 2) {
      parts.push(`Zonnevlam / Radio Blackout (R${rScale}): directe storing op HF-radio aan de dagzijde van de aarde.`);
    } else if (rScale === 1) {
      parts.push('Lichte HF-radiostoring (R1) mogelijk aan de verlichte dagzijde.');
    }
    if (sScale >= 1) {
      parts.push(`Zonnestralingsstorm (S${sScale}): verhoogde straling voor satellieten en polaire luchtvaart.`);
    }
    if (parts.length === 0) {
      parts.push('Rustige ruimteweercondities: geen noemenswaardige verstoring voor GPS/GNSS, HF-radio of satellietverbindingen.');
    }

    return {
      fetchedAt: now,
      kpIndex: Number(kpIndex.toFixed(2)),
      kpTimeTag,
      gScale,
      gText: String(curScales.G?.Text || (gScale === 0 ? 'geen' : `G${gScale}`)),
      rScale,
      rText: String(curScales.R?.Text || (rScale === 0 ? 'geen' : `R${rScale}`)),
      sScale,
      sText: String(curScales.S?.Text || (sScale === 0 ? 'geen' : `S${sScale}`)),
      subsolarLat: subsolar.lat,
      subsolarLng: subsolar.lng,
      auroraMinLat,
      impactSummary: parts.join(' '),
      gpsRisk,
      hfRisk,
      satRisk,
      recentAlerts,
    };
  } catch {
    return null;
  }
}



