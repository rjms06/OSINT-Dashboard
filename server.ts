import 'dotenv/config';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { XMLParser } from 'fast-xml-parser';
import * as cheerio from 'cheerio';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

function getServerGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractGroundingSources(response: {
  candidates?: Array<{
    groundingMetadata?: {
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
    };
  }>;
}): Array<{ title: string; url: string }> {
  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const out: Array<{ title: string; url: string }> = [];
  for (const ch of chunks) {
    const uri = ch?.web?.uri?.trim();
    if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    let title = ch?.web?.title?.trim() || '';
    if (!title) {
      try {
        title = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        title = 'Webbron';
      }
    }
    out.push({ title, url: uri });
  }
  return out.slice(0, 12);
}

function mapGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Onbekende AI-fout');
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message:
        'De AI-sleutel is ongeldig of heeft geen toegang. Controleer GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'AI-limiet tijdelijk bereikt (429). Probeer het over een moment opnieuw of controleer het quotum in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 502,
      message: 'Het AI-model was tijdelijk niet bereikbaar. Probeer het opnieuw.',
    };
  }
  return {
    status: 502,
    message: `AI-analyse tijdelijk niet beschikbaar: ${raw.slice(0, 180)}`,
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  parseTagValue: true,
});

interface IncomingSource {
  id: string;
  name: string;
  url: string;
  region?: string;
  reliability?: string;
  lang?: string;
  active?: boolean;
}

interface ParsedRawItem {
  title: string;
  desc: string;
  nlTitle?: string;
  nlDesc?: string;
  origLang?: string;
  pubDate: string;
  timestamp: number;
  source: string;
  link: string;
  imageUrl?: string;
  autoTranslated: boolean;
}

interface CachedFeedEntry {
  expiresAt: number;
  status: 'ok' | 'empty' | 'error';
  items: ParsedRawItem[];
  freshAt?: string;
  error?: string;
}

interface TeamHighlightRecord {
  id: string;
  itemId: string;
  item: Record<string, unknown>;
  author: string;
  note?: string;
  createdAt: number;
}

interface TeamRoomState {
  updated: number;
  items: unknown[];
  sources: unknown[];
  highlights: TeamHighlightRecord[];
}

const FEED_CACHE = new Map<string, CachedFeedEntry>();
const TRANSLATION_CACHE = new Map<string, { text: string; lang: string }>();
const WEATHER_CACHE = new Map<string, { expiresAt: number; payload: unknown }>();
const INCIDENT_SEARCH_CACHE = new Map<string, { expiresAt: number; payload: unknown }>();
const INCIDENT_AI_CACHE = new Map<string, { expiresAt: number; payload: unknown }>();
const TEAM_ROOMS = new Map<string, TeamRoomState>();
const TEAM_STREAMS = new Map<string, Set<express.Response>>();

function broadcastTeamRoom(room: string, state: TeamRoomState) {
  const subs = TEAM_STREAMS.get(room);
  if (!subs || subs.size === 0) return;
  const payload = `event: sync\ndata: ${JSON.stringify(state)}\n\n`;
  for (const res of subs) {
    try {
      res.write(payload);
    } catch {
      subs.delete(res);
    }
  }
}

const MAX_TRANSLATION_CACHE = 4000;
const MAX_FEED_CACHE = 400;
const MAX_WEATHER_CACHE = 300;
const MAX_INCIDENT_SEARCH_CACHE = 60;
const MAX_INCIDENT_AI_CACHE = 50;
const MAX_TEAM_ROOMS = 200;

function setBoundedCache<K, V>(map: Map<K, V>, max: number, key: K, val: V) {
  if (map.size >= max && !map.has(key)) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) map.delete(firstKey);
  }
  map.set(key, val);
}

function setTranslationCache(key: string, val: { text: string; lang: string }) {
  setBoundedCache(TRANSLATION_CACHE, MAX_TRANSLATION_CACHE, key, val);
}

// --- SSRF-beveiliging ---
function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIp(ip: string): boolean {
  const cleaned = ip.replace(/^\[|\]$/g, '').toLowerCase();
  if (net.isIPv4(cleaned)) return isPrivateIpv4(cleaned);
  if (net.isIPv6(cleaned)) {
    if (cleaned === '::' || cleaned === '::1') return true;
    if (cleaned.startsWith('::ffff:')) {
      const mapped = cleaned.slice(7);
      if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
    }
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true; // fc00::/7 ULA
    if (cleaned.startsWith('fe8') || cleaned.startsWith('fe9') || cleaned.startsWith('fea') || cleaned.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    if (cleaned.startsWith('ff')) return true; // multicast
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Ongeldige URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Alleen HTTP/HTTPS toegestaan');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL-inloggegevens zijn niet toegestaan');
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Alleen standaardpoorten 80/443 toegestaan');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Interne hostnamen zijn niet toegestaan');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Privé IP-adres geweigerd');
    return parsed;
  }

  const resolved = await dns.lookup(host, { all: true });
  if (!resolved.length) throw new Error('Hostnaam kon niet worden omgezet');
  for (const entry of resolved) {
    if (isPrivateIp(entry.address)) {
      throw new Error('Doeladres wijst naar intern netwerk');
    }
  }
  return parsed;
}

let googleNewsActive = 0;
const googleNewsWaiters: Array<() => void> = [];

async function withGoogleNewsSlot<T>(fn: () => Promise<T>): Promise<T> {
  while (googleNewsActive >= 2) {
    await new Promise<void>((resolve) => googleNewsWaiters.push(resolve));
  }
  googleNewsActive++;
  try {
    await new Promise((r) => setTimeout(r, 180));
    return await fn();
  } finally {
    googleNewsActive--;
    const next = googleNewsWaiters.shift();
    if (next) next();
  }
}

async function fetchPublicTextOnce(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; accept?: string; userAgent?: string } = {}
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxBytes = options.maxBytes ?? 2 * 1024 * 1024;
  let currentUrl = (await assertSafePublicUrl(rawUrl)).toString();

  for (let hop = 0; hop < 4; hop++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: ctrl.signal,
        headers: {
          'User-Agent':
            options.userAgent ||
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept:
            options.accept ||
            'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
          'Accept-Language': 'nl-NL,nl;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get('location');
        if (!loc) throw new Error(`Redirect zonder locatie (${res.status})`);
        const nextUrl = new URL(loc, currentUrl).toString();
        currentUrl = (await assertSafePublicUrl(nextUrl)).toString();
        continue;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const contentLength = Number(res.headers.get('content-length') || '0');
      if (contentLength > maxBytes) {
        throw new Error('Respons overschrijdt maximale grootte');
      }

      const buf = await res.arrayBuffer();
      if (buf.byteLength > maxBytes) {
        throw new Error('Respons overschrijdt maximale grootte');
      }
      return new TextDecoder('utf-8').decode(buf);
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Te veel redirects');
}

async function fetchPublicText(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; accept?: string; userAgent?: string } = {}
): Promise<string> {
  const isGoogleNews = rawUrl.includes('news.google.com');
  const exec = async () => {
    try {
      return await fetchPublicTextOnce(rawUrl, options);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('HTTP 429') || msg.includes('HTTP 503') || msg.includes('HTTP 502')) {
        await new Promise((r) => setTimeout(r, 850));
        return await fetchPublicTextOnce(rawUrl, options);
      }
      if (msg.includes('HTTP 403')) {
        await new Promise((r) => setTimeout(r, 200));
        return await fetchPublicTextOnce(rawUrl, {
          ...options,
          userAgent: options.userAgent?.includes('curl')
            ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
            : 'Feedfetcher-Google; (+http://www.google.com/feedfetcher.html)',
          accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        });
      }
      throw err;
    }
  };

  return isGoogleNews ? withGoogleNewsSlot(exec) : exec();
}

function sanitizeImageUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return u.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

// --- Tekst & Vertaling ---
function stripHtml(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  let str = '';
  if (typeof raw === 'string') {
    str = raw;
  } else if (typeof raw === 'object' && '#text' in (raw as Record<string, unknown>)) {
    str = String((raw as Record<string, unknown>)['#text'] || '');
  } else {
    str = String(raw);
  }
  return str
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return cp >= 32 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' ';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return cp >= 32 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ' ';
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTimestamp(rawDate: string, fallbackIndex = 0): number {
  const now = Date.now();
  if (!rawDate) return now - (90 + fallbackIndex * 15) * 60_000;
  let ts = Date.parse(rawDate);
  if (Number.isNaN(ts)) {
    ts = Date.parse(rawDate.replace(' ', 'T') + 'Z');
  }
  if (Number.isNaN(ts)) {
    return now - (90 + fallbackIndex * 15) * 60_000;
  }
  // Voorkom dat berichten met afwijkende toekomstige tijdzone bovenaan springen
  return Math.min(ts, now);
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

  out = out
    .replace(/(^|\s)['’]\s*s\s+(nachts|morgens|ochtends|avonds|middags|winters|zomers)\b/gi, "$1's $2")
    .replace(/(\p{L})\s*['’]\s*s\b/gu, "$1's")
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\.{2}(?!\.)/g, '.');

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

function applyBasicDutchGlossary(text: string): string {
  let out = text;
  for (const [rx, rep] of NL_GLOSSARY) {
    out = out.replace(rx, rep);
  }
  return polishDutchTranslation(out);
}

function looksDutch(text: string): boolean {
  const t = ` ${text.toLowerCase()} `;
  let hits = 0;
  for (const w of [' de ', ' het ', ' een ', ' van ', ' voor ', ' met ', ' naar ', ' bij ', ' door ', ' worden ', ' tegen ', ' nederland ', ' volgens ', ' meldt ', ' waarschuwt ']) {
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
  if (/[éàèùçœêîô]/i.test(clean) && (low.includes(' le ') || low.includes(' la ') || low.includes(' les ') || low.includes(' des ') || low.includes(' est '))) {
    return 'fr';
  }
  if (/[äöüß]/i.test(clean) || low.includes(' und ') || low.includes(' der ') || low.includes(' die ')) {
    return 'de';
  }
  return 'en';
}

function normalizeDetectedLang(rawDetected: unknown, text: string, hintLang?: string): string {
  const scriptLang = detectScriptLang(text, hintLang);
  if (['ar', 'fa', 'uk', 'ru', 'he'].includes(scriptLang)) {
    if (typeof rawDetected === 'string' && ['ar', 'fa', 'uk', 'ru', 'he'].includes(rawDetected.toLowerCase())) {
      if ((scriptLang === 'fa' || scriptLang === 'uk') && rawDetected.toLowerCase() !== scriptLang) {
        return scriptLang;
      }
      return rawDetected.toLowerCase();
    }
    return scriptLang;
  }
  if (typeof rawDetected === 'string' && /^[a-z]{2}(-[a-z]{2})?$/i.test(rawDetected.trim())) {
    return rawDetected.trim().toLowerCase().split('-')[0];
  }
  return scriptLang;
}

let activeTranslateJobs = 0;
const translateWaitQueue: Array<() => void> = [];
const MAX_TRANSLATE_CONCURRENCY = 4;
const TRANSLATE_ENDPOINT_COOLDOWN = new Map<string, number>();

async function withTranslateSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (activeTranslateJobs >= MAX_TRANSLATE_CONCURRENCY) {
    await new Promise<void>((resolve) => translateWaitQueue.push(resolve));
  }
  activeTranslateJobs++;
  try {
    return await fn();
  } finally {
    activeTranslateJobs--;
    const next = translateWaitQueue.shift();
    if (next) next();
  }
}

function isEndpointCoolingDown(key: string): boolean {
  const until = TRANSLATE_ENDPOINT_COOLDOWN.get(key) || 0;
  return Date.now() < until;
}

function markEndpointCooldown(key: string, ms = 45_000) {
  TRANSLATE_ENDPOINT_COOLDOWN.set(key, Date.now() + ms);
}

async function requestPublicNlTranslation(
  rawText: string,
  hintLang?: string
): Promise<{ text: string; detectedLang: string } | null> {
  const mozhiTargets = [
    { id: 'adminforge:yandex', host: 'https://mozhi.adminforge.de', engine: 'yandex' },
    { id: 'adminforge:google', host: 'https://mozhi.adminforge.de', engine: 'google' },
    { id: 'aryak:yandex', host: 'https://mozhi.aryak.me', engine: 'yandex' },
    { id: 'aryak:google', host: 'https://mozhi.aryak.me', engine: 'google' },
  ];

  return withTranslateSlot(async () => {
    for (const target of mozhiTargets) {
      if (isEndpointCoolingDown(target.id)) continue;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2800);
      try {
        const url = `${target.host}/api/translate?engine=${target.engine}&from=auto&to=nl&text=${encodeURIComponent(rawText)}`;
        const res = await fetch(url, {
          signal: ctrl.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'curl/8.5.0',
          },
        });
        if (res.status === 429 || res.status === 403) {
          markEndpointCooldown(target.id);
          continue;
        }
        if (!res.ok) {
          const bodyPreview = await res.text().catch(() => '');
          if (/429|403|request failed/i.test(bodyPreview)) {
            markEndpointCooldown(target.id, 30_000);
          }
          continue;
        }
        const data = (await res.json()) as { 'translated-text'?: string; detected?: string };
        const tr = typeof data?.['translated-text'] === 'string' ? data['translated-text'].trim() : '';
        if (!tr || /older version of deepl|error translating|request failed/i.test(tr)) {
          markEndpointCooldown(target.id, 25_000);
          continue;
        }
        const detectedLang = normalizeDetectedLang(data.detected, rawText, hintLang);
        return { text: tr, detectedLang };
      } catch {
        // probeer volgende host/engine
      } finally {
        clearTimeout(timer);
      }
    }

    if (!isEndpointCoolingDown('gtx')) {
      const gtxCtrl = new AbortController();
      const gtxTimer = setTimeout(() => gtxCtrl.abort(), 2800);
      try {
        const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=nl&dt=t&q=${encodeURIComponent(rawText)}`;
        const gtxRes = await fetch(gtxUrl, {
          signal: gtxCtrl.signal,
          headers: { Accept: 'application/json' },
        });
        if (gtxRes.status === 429 || gtxRes.status === 403) {
          markEndpointCooldown('gtx', 60_000);
        } else if (gtxRes.ok) {
          const gtxData = (await gtxRes.json()) as unknown[];
          const rawChunks = Array.isArray(gtxData?.[0])
            ? (gtxData[0] as unknown[]).map((c) => (Array.isArray(c) && typeof c[0] === 'string' ? c[0] : '')).join('')
            : '';
          if (rawChunks.trim()) {
            const detectedLang = normalizeDetectedLang(
              typeof gtxData?.[2] === 'string' ? gtxData[2] : undefined,
              rawText,
              hintLang
            );
            return { text: rawChunks.trim(), detectedLang };
          }
        }
      } catch {
        // negeer
      } finally {
        clearTimeout(gtxTimer);
      }
    }

    return null;
  });
}

async function translateLinesBatchToDutch(
  lines: string[],
  hintLang?: string
): Promise<Array<{ text: string; translated: boolean; detectedLang: string }>> {
  const results = lines.map((line) => {
    const clean = line.replace(/\s+/g, ' ').trim();
    const baseLang = detectScriptLang(clean, hintLang);
    return { text: clean, translated: false, detectedLang: baseLang };
  });

  const pendingIdx: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const clean = results[i].text;
    if (!clean) continue;
    if (looksDutch(clean) && (hintLang === 'nl' || results[i].detectedLang === 'nl')) {
      results[i] = { text: clean, translated: false, detectedLang: 'nl' };
      continue;
    }
    const cacheKey = `${hintLang || 'auto'}::${clean}`;
    const cached = TRANSLATION_CACHE.get(cacheKey);
    if (cached) {
      results[i] = {
        text: cached.text,
        translated: cached.text.toLowerCase() !== clean.toLowerCase(),
        detectedLang: cached.lang,
      };
    } else {
      pendingIdx.push(i);
    }
  }

  if (pendingIdx.length === 0) return results;

  // Groepeer onvertaalde regels in compacte batches (max 950 tekens) gescheiden door \n en vertaal parallel
  const chunks: number[][] = [];
  let curBatch: number[] = [];
  let curLen = 0;
  for (const idx of pendingIdx) {
    const snippet = results[idx].text.slice(0, 340);
    if (curBatch.length > 0 && curLen + snippet.length + 1 > 950) {
      chunks.push(curBatch);
      curBatch = [idx];
      curLen = snippet.length;
    } else {
      curBatch.push(idx);
      curLen += snippet.length + 1;
    }
  }
  if (curBatch.length > 0) chunks.push(curBatch);

  await runPool(chunks, 5, async (batch) => {
    const joined = batch.map((idx) => results[idx].text.slice(0, 340)).join('\n');
    const resp = await requestPublicNlTranslation(joined, hintLang);
    if (resp) {
      const outLines = resp.text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l, _, arr) => arr.length === batch.length || l.length > 0);
      if (outLines.length === batch.length) {
        for (let k = 0; k < batch.length; k++) {
          const origIdx = batch[k];
          const orig = results[origIdx].text;
          const polished = polishDutchTranslation(outLines[k]);
          const detLang = normalizeDetectedLang(resp.detectedLang, orig, hintLang);
          if (detLang === 'nl') {
            setTranslationCache(`${hintLang || 'auto'}::${orig}`, { text: orig, lang: 'nl' });
            results[origIdx] = { text: orig, translated: false, detectedLang: 'nl' };
          } else if (polished && polished.toLowerCase() !== orig.toLowerCase()) {
            setTranslationCache(`${hintLang || 'auto'}::${orig}`, { text: polished, lang: detLang });
            results[origIdx] = { text: polished, translated: true, detectedLang: detLang };
          }
        }
        return;
      }
    }

    // Fallback als batch line-count afwijkt: vertaal alleen als <= 2 items, anders begrippenlijst
    if (batch.length <= 2) {
      await Promise.all(
        batch.map(async (origIdx) => {
          const orig = results[origIdx].text;
          const single = await requestPublicNlTranslation(orig.slice(0, 360), hintLang);
          if (single) {
            const polished = polishDutchTranslation(single.text);
            const detLang = normalizeDetectedLang(single.detectedLang, orig, hintLang);
            if (polished && polished.toLowerCase() !== orig.toLowerCase()) {
              setTranslationCache(`${hintLang || 'auto'}::${orig}`, { text: polished, lang: detLang });
              results[origIdx] = { text: polished, translated: true, detectedLang: detLang };
              return;
            }
          }
          const gloss = applyBasicDutchGlossary(orig);
          results[origIdx] = {
            text: gloss,
            translated: gloss.toLowerCase() !== orig.toLowerCase(),
            detectedLang: results[origIdx].detectedLang,
          };
        })
      );
    } else {
      for (const origIdx of batch) {
        const orig = results[origIdx].text;
        const gloss = applyBasicDutchGlossary(orig);
        results[origIdx] = {
          text: gloss,
          translated: gloss.toLowerCase() !== orig.toLowerCase(),
          detectedLang: results[origIdx].detectedLang,
        };
      }
    }
  });

  return results;
}

async function translateFeedItemsBatch(items: ParsedRawItem[], hintLang?: string): Promise<void> {
  if (items.length === 0) return;
  const titles = items.map((it) => it.title);
  const descs = items.map((it) => {
    const cleanDesc = (it.desc || '').replace(/\s+/g, ' ').trim();
    if (!cleanDesc || cleanDesc.toLowerCase() === it.title.replace(/\s+/g, ' ').trim().toLowerCase()) {
      return '';
    }
    return cleanDesc.slice(0, 320);
  });

  const [trTitles, trDescs] = await Promise.all([
    translateLinesBatchToDutch(titles, hintLang),
    translateLinesBatchToDutch(descs, hintLang),
  ]);

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const t = trTitles[i];
    const d = trDescs[i];
    it.nlTitle = t.text || it.title;
    it.nlDesc = d.text || it.nlTitle;
    it.origLang = t.detectedLang || detectScriptLang(`${it.title} ${it.desc}`, hintLang);
    it.autoTranslated = Boolean(t.translated || d.translated);
  }
}

// --- Telegram, Bluesky, X/Twitter & RSS Parsers ---
function extractTelegramHandle(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('telegram:')) {
    const h = trimmed.slice('telegram:'.length).replace(/^@/, '');
    return /^[a-zA-Z0-9_]{3,64}$/.test(h) ? h : null;
  }
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host === 'rsshub.app' || host.endsWith('.rsshub.app')) {
      const m = u.pathname.match(/^\/telegram\/channel\/([a-zA-Z0-9_]{3,64})/);
      if (m) return m[1];
    }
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

function extractBlueskyActor(rawUrl: string): string | null {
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

function extractXHandle(rawUrl: string): string | null {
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

async function fetchBlueskyFeed(actor: string, sourceName: string): Promise<ParsedRawItem[]> {
  const apiUrl = `https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor=${encodeURIComponent(actor)}&limit=12`;
  const jsonText = await fetchPublicText(apiUrl, { timeoutMs: 5500, accept: 'application/json' });
  const data = JSON.parse(jsonText) as {
    feed?: Array<{
      post?: {
        uri?: string;
        indexedAt?: string;
        author?: { handle?: string; displayName?: string };
        record?: { text?: string; createdAt?: string };
        embed?: {
          images?: Array<{ fullsize?: string; thumb?: string }>;
          external?: { thumb?: string; uri?: string };
          media?: { images?: Array<{ fullsize?: string; thumb?: string }> };
        };
      };
    }>;
  };
  const entries = Array.isArray(data.feed) ? data.feed : [];
  const parsed: ParsedRawItem[] = [];

  for (const row of entries) {
    const post = row.post;
    if (!post?.record?.text) continue;
    const cleanText = post.record.text.replace(/\s+/g, ' ').trim();
    if (cleanText.length < 10) continue;

    const rkey = (post.uri || '').split('/').pop() || '';
    const authorHandle = post.author?.handle || actor;
    const link = rkey
      ? `https://bsky.app/profile/${encodeURIComponent(authorHandle)}/post/${encodeURIComponent(rkey)}`
      : `https://bsky.app/profile/${encodeURIComponent(actor)}`;
    const pubDate = post.record.createdAt || post.indexedAt || '';
    const sentenceEnd = cleanText.search(/[.!?]\s/);
    const title =
      sentenceEnd > 18 && sentenceEnd < 140
        ? cleanText.slice(0, sentenceEnd + 1)
        : cleanText.slice(0, 130) + (cleanText.length > 130 ? '…' : '');
    const imgCandidate =
      post.embed?.images?.[0]?.fullsize ||
      post.embed?.images?.[0]?.thumb ||
      post.embed?.media?.images?.[0]?.fullsize ||
      post.embed?.external?.thumb;

    parsed.push({
      title,
      desc: cleanText.slice(0, 900),
      pubDate,
      timestamp: parseTimestamp(pubDate, parsed.length),
      source: post.author?.displayName?.trim() || sourceName,
      link,
      imageUrl: sanitizeImageUrl(imgCandidate),
      autoTranslated: false,
    });
  }

  parsed.sort((a, b) => b.timestamp - a.timestamp);
  return parsed.slice(0, 12);
}

async function fetchXProfile(handle: string, sourceName: string): Promise<ParsedRawItem[]> {
  // 1. Probeer directe X syndication tijdlijn (__NEXT_DATA__)
  try {
    const html = await fetchPublicText(
      `https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(handle)}`,
      { timeoutMs: 3800, accept: 'text/html,application/xhtml+xml,*/*;q=0.8' }
    );
    const $ = cheerio.load(html);
    const nextDataRaw = $('#__NEXT_DATA__').html();
    if (nextDataRaw) {
      const json = JSON.parse(nextDataRaw) as {
        props?: {
          pageProps?: {
            timeline?: {
              entries?: Array<{
                content?: {
                  tweet?: {
                    id_str?: string;
                    full_text?: string;
                    text?: string;
                    created_at?: string;
                    entities?: { media?: Array<{ media_url_https?: string }> };
                    extended_entities?: { media?: Array<{ media_url_https?: string }> };
                  };
                };
              }>;
            };
          };
        };
      };
      const entries = json?.props?.pageProps?.timeline?.entries || [];
      const out: ParsedRawItem[] = [];
      for (const entry of entries.slice(0, 14)) {
        const tw = entry?.content?.tweet;
        if (!tw) continue;
        const cleanText = (tw.full_text || tw.text || '').replace(/https:\/\/t\.co\/\S+/g, '').replace(/\s+/g, ' ').trim();
        if (!cleanText || cleanText.length < 10) continue;
        const link = tw.id_str
          ? `https://x.com/${handle}/status/${tw.id_str}`
          : `https://x.com/${handle}`;
        const mediaUrl =
          tw.extended_entities?.media?.[0]?.media_url_https ||
          tw.entities?.media?.[0]?.media_url_https;
        const sentenceEnd = cleanText.search(/[.!?]\s/);
        const title =
          sentenceEnd > 18 && sentenceEnd < 140
            ? cleanText.slice(0, sentenceEnd + 1)
            : cleanText.slice(0, 130) + (cleanText.length > 130 ? '…' : '');
        out.push({
          title,
          desc: cleanText.slice(0, 900),
          pubDate: tw.created_at || '',
          timestamp: parseTimestamp(tw.created_at || '', out.length),
          source: `${sourceName} (@${handle})`,
          link,
          imageUrl: sanitizeImageUrl(mediaUrl),
          autoTranslated: false,
        });
      }
      if (out.length > 0) {
        out.sort((a, b) => b.timestamp - a.timestamp);
        return out.slice(0, 12);
      }
    }
  } catch {
    // Ga parallel door naar FxTwitter profielcheck + publieke indexering
  }

  // 2. Parallel: verifieer X-profiel via FxTwitter API en haal openbare vermeldingen op via Google Nieuws
  const q = encodeURIComponent(`(site:x.com/${handle} OR site:twitter.com/${handle} OR "${handle}") when:14d`);
  const [fxRes, newsRes] = await Promise.allSettled([
    fetchPublicText(`https://api.fxtwitter.com/${encodeURIComponent(handle)}`, {
      timeoutMs: 3500,
      accept: 'application/json',
    }),
    fetchRssOrAtom(
      `https://news.google.com/rss/search?q=${q}&hl=en-GB&gl=GB&ceid=GB:en`,
      `${sourceName} (@${handle})`
    ),
  ]);

  let profileLabel = `${sourceName} (@${handle})`;
  let profileValid = false;
  if (fxRes.status === 'fulfilled') {
    try {
      const fx = JSON.parse(fxRes.value) as { user?: { name?: string; screen_name?: string } };
      if (fx?.user?.screen_name) {
        profileValid = true;
        profileLabel = `${fx.user.name || sourceName} (@${fx.user.screen_name})`;
      }
    } catch {
      // negeer
    }
  }

  if (newsRes.status === 'fulfilled' && newsRes.value.length > 0) {
    return newsRes.value.map((it) => ({ ...it, source: profileLabel }));
  }

  if (profileValid) {
    throw new Error(`X-profiel @${handle} geverifieerd (directe X-tijdlijn begrensd)`);
  }
  throw new Error(`X-tijdlijn @${handle} niet bereikbaar`);
}

async function fetchTelegramChannel(handle: string, sourceName: string): Promise<ParsedRawItem[]> {
  const targetUrl = `https://t.me/s/${encodeURIComponent(handle)}`;
  const html = await fetchPublicText(targetUrl, {
    timeoutMs: 6500,
    accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
  });
  const $ = cheerio.load(html);
  const wraps = $('.tgme_widget_message_wrap').toArray();
  const parsed: ParsedRawItem[] = [];

  for (const el of wraps.slice(-15).reverse()) {
    const wrap = $(el);
    const textHtml = wrap.find('.tgme_widget_message_text').html() || '';
    const cleanText = textHtml
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText || cleanText.length < 12) continue;

    const dtAttr = wrap.find('time.time').attr('datetime') || '';
    const link = wrap.find('a.tgme_widget_message_date').attr('href') || `https://t.me/s/${handle}`;
    const styleBg =
      wrap.find('.tgme_widget_message_photo_wrap').first().attr('style') ||
      wrap.find('.tgme_widget_message_video_thumb').first().attr('style') ||
      '';
    const bgMatch = styleBg.match(/background-image:\s*url\(['"]?(https?:\/\/[^'")\s]+)['"]?\)/i);
    const imageUrl = sanitizeImageUrl(bgMatch?.[1]);

    const sentenceEnd = cleanText.search(/[.!?]\s/);
    const title =
      sentenceEnd > 18 && sentenceEnd < 140
        ? cleanText.slice(0, sentenceEnd + 1)
        : cleanText.slice(0, 130) + (cleanText.length > 130 ? '…' : '');

    parsed.push({
      title,
      desc: cleanText.slice(0, 900),
      pubDate: dtAttr,
      timestamp: parseTimestamp(dtAttr, parsed.length),
      source: sourceName,
      link,
      imageUrl,
      autoTranslated: false,
    });
  }

  parsed.sort((a, b) => b.timestamp - a.timestamp);
  return parsed.slice(0, 12);
}

function extractXmlLink(rawLink: unknown): string {
  if (!rawLink) return '';
  if (typeof rawLink === 'string') return rawLink.trim();
  if (Array.isArray(rawLink)) {
    const alt = rawLink.find(
      (l) => typeof l === 'object' && l && (l as Record<string, unknown>)['@_rel'] === 'alternate'
    );
    return extractXmlLink(alt || rawLink[0]);
  }
  if (typeof rawLink === 'object') {
    const obj = rawLink as Record<string, unknown>;
    if (typeof obj['@_href'] === 'string') return obj['@_href'].trim();
    if (typeof obj['#text'] === 'string') return obj['#text'].trim();
  }
  return '';
}

function extractRssImageUrl(item: Record<string, unknown>): string | undefined {
  const checkNode = (val: unknown): string | undefined => {
    if (!val) return undefined;
    if (Array.isArray(val)) {
      for (const entry of val) {
        const hit = checkNode(entry);
        if (hit) return hit;
      }
      return undefined;
    }
    if (typeof val === 'object') {
      const obj = val as Record<string, unknown>;
      const candidate = obj['@_url'] || obj['@_href'] || obj['@_src'];
      const type = String(obj['@_type'] || '').toLowerCase();
      if (typeof candidate === 'string' && (!type || type.startsWith('image/'))) {
        return sanitizeImageUrl(candidate);
      }
    }
    return undefined;
  };

  const fromMedia =
    checkNode(item['media:content']) ||
    checkNode(item['media:thumbnail']) ||
    checkNode((item['media:group'] as Record<string, unknown> | undefined)?.['media:content']) ||
    checkNode(item.enclosure) ||
    checkNode(item.image);
  if (fromMedia) return fromMedia;

  const rawHtml = String(item['content:encoded'] || item.description || item.content || item.summary || '');
  const imgMatch = rawHtml.match(/<img[^>]+src=['"](https?:\/\/[^'">\s]+)['"]/i);
  return sanitizeImageUrl(imgMatch?.[1]);
}

function parseRssXmlToItems(xmlText: string, sourceName: string): ParsedRawItem[] {
  const head = xmlText.slice(0, 3000);
  if (!/<(?:rss|feed|rdf:RDF)\b/i.test(head) && /<(?:!doctype\s+html|html)\b/i.test(head)) {
    return [];
  }
  let doc: Record<string, unknown>;
  try {
    doc = xmlParser.parse(xmlText) as Record<string, unknown>;
  } catch {
    return [];
  }

  let rawEntries: unknown[] = [];
  if (doc?.rss && typeof doc.rss === 'object') {
    const channel = (doc.rss as Record<string, unknown>).channel as Record<string, unknown> | undefined;
    if (channel?.item) rawEntries = Array.isArray(channel.item) ? channel.item : [channel.item];
  } else if (doc?.feed && typeof doc.feed === 'object') {
    const feed = doc.feed as Record<string, unknown>;
    if (feed.entry) rawEntries = Array.isArray(feed.entry) ? feed.entry : [feed.entry];
  } else if (doc?.['rdf:RDF'] && typeof doc['rdf:RDF'] === 'object') {
    const rdf = doc['rdf:RDF'] as Record<string, unknown>;
    if (rdf.item) rawEntries = Array.isArray(rdf.item) ? rdf.item : [rdf.item];
  }

  const parsed: ParsedRawItem[] = [];
  for (const node of rawEntries.slice(0, 20)) {
    if (!node || typeof node !== 'object') continue;
    const item = node as Record<string, unknown>;
    const fullDesc = stripHtml(item.description || item.summary || item.content || item['content:encoded']);
    let title = stripHtml(item.title);
    if (!title && fullDesc) {
      const sentenceEnd = fullDesc.search(/[.!?]\s/);
      title =
        sentenceEnd > 16 && sentenceEnd < 140
          ? fullDesc.slice(0, sentenceEnd + 1)
          : fullDesc.slice(0, 130) + (fullDesc.length > 130 ? '…' : '');
    }
    if (!title) continue;
    const desc = fullDesc.slice(0, 900);
    const pubDate = stripHtml(item.pubDate || item.updated || item.published || item['dc:date']);
    const link = extractXmlLink(item.link || item.guid);
    const itemSource = stripHtml(item.source || item.author || item['dc:creator']) || sourceName;
    const imageUrl = extractRssImageUrl(item);

    parsed.push({
      title,
      desc,
      pubDate,
      timestamp: parseTimestamp(pubDate, parsed.length),
      source: itemSource,
      link,
      imageUrl,
      autoTranslated: false,
    });
  }

  parsed.sort((a, b) => b.timestamp - a.timestamp);
  return parsed.slice(0, 14);
}

const SERVER_PATH_STOPWORDS = new Set([
  'where', 'news', 'world', 'region', 'regions', 'category', 'categories', 'tag', 'tags',
  'topic', 'topics', 'section', 'sections', 'article', 'articles', 'story', 'stories',
  'index', 'html', 'htm', 'php', 'asp', 'aspx', 'en', 'nl', 'fr', 'de', 'ar', 'uk', 'ru',
  'rss', 'feed', 'xml', 'latest', 'breaking', 'live', 'home',
]);

function buildServerSiteNewsQuery(rawUrl: string): { host: string; query: string; hasTopic: boolean } | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.replace(/^www\./, '');
    if (!host || host.includes('news.google.com')) return null;
    const segments = u.pathname
      .split('/')
      .flatMap((seg) => seg.split(/[-_]+/))
      .map((w) => w.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, ''))
      .filter((w) => w.length >= 3 && !/^\d+$/.test(w) && !SERVER_PATH_STOPWORDS.has(w));
    const uniqueTopics = Array.from(new Set(segments)).slice(0, 3);
    const query = uniqueTopics.length > 0 ? `site:${host} ${uniqueTopics.join(' ')}` : `site:${host}`;
    return { host, query, hasTopic: uniqueTopics.length > 0 };
  } catch {
    return null;
  }
}

async function discoverWebsiteFeedItems(siteUrl: string, html: string | null, sourceName: string): Promise<ParsedRawItem[]> {
  const candidates: string[] = [];
  const siteInfo = buildServerSiteNewsQuery(siteUrl);
  try {
    const base = new URL(siteUrl);

    // Voor rubriek- of landenpagina's (zoals /where/lebanon/): eerst gericht nieuws op domein + rubriek
    if (siteInfo?.hasTopic) {
      const isNl = /\.(nl|be)$/i.test(siteInfo.host);
      const loc = isNl ? 'hl=nl&gl=NL&ceid=NL:nl' : 'hl=en-GB&gl=GB&ceid=GB:en';
      try {
        const topicUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(siteInfo.query)}+when:7d&${loc}`;
        const topicXml = await fetchPublicText(topicUrl, { timeoutMs: 6500, userAgent: 'curl/8.5.0' });
        const topicItems = parseRssXmlToItems(topicXml, sourceName);
        if (topicItems.length > 0) return topicItems;
      } catch {
        // val terug op autodiscovery
      }
    }

    if (html) {
      const $ = cheerio.load(html);
      $('link[rel~="alternate"]').each((_, el) => {
        const type = String($(el).attr('type') || '').toLowerCase();
        const href = String($(el).attr('href') || '').trim();
        if (href && (type.includes('rss') || type.includes('atom') || type.includes('xml'))) {
          try {
            const abs = new URL(href, base).toString();
            if (!candidates.includes(abs)) candidates.push(abs);
          } catch {
            // negeer
          }
        }
      });
    }

    for (const suffix of ['/rss', '/rss.xml', '/feed', '/feed/', '/atom.xml']) {
      const probe = `${base.origin}${suffix}`;
      if (!candidates.includes(probe)) candidates.push(probe);
    }

    for (const feedCandidate of candidates.slice(0, 5)) {
      try {
        const xml = await fetchPublicText(feedCandidate, { timeoutMs: 4200, userAgent: 'curl/8.5.0' });
        const items = parseRssXmlToItems(xml, sourceName);
        if (items.length > 0) return items;
      } catch {
        // probeer volgende kandidaat
      }
    }

    // Fallback: site:domein via Google Nieuws RSS (werkt ook achter Cloudflare/JS-sites zoals nu.nl of lorientlejour)
    if (siteInfo) {
      const isNl = /\.(nl|be)$/i.test(siteInfo.host);
      const loc = isNl ? 'hl=nl&gl=NL&ceid=NL:nl' : 'hl=en-GB&gl=GB&ceid=GB:en';
      const siteNewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(siteInfo.query)}+when:7d&${loc}`;
      const newsXml = await fetchPublicText(siteNewsUrl, { timeoutMs: 7500, userAgent: 'curl/8.5.0' });
      const newsItems = parseRssXmlToItems(newsXml, sourceName);
      if (newsItems.length > 0) return newsItems;
    }
  } catch {
    // negeer
  }
  return [];
}

async function fetchRssOrAtom(feedUrl: string, sourceName: string): Promise<ParsedRawItem[]> {
  let rawText = '';
  let fetchErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      rawText = await fetchPublicText(feedUrl, {
        timeoutMs: 8500,
        userAgent: attempt === 0 ? 'curl/8.5.0' : 'Feedfetcher-Google; (+http://www.google.com/feedfetcher.html)',
      });
      fetchErr = null;
      break;
    } catch (err) {
      fetchErr = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (attempt === 0 && (msg.includes('abort') || msg.includes('timeout') || msg.includes('fetch'))) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      break;
    }
  }

  if (rawText) {
    const directItems = parseRssXmlToItems(rawText, sourceName);
    if (directItems.length > 0) return directItems;
    if (/<(?:!doctype\s+html|html)\b/i.test(rawText)) {
      const discovered = await discoverWebsiteFeedItems(feedUrl, rawText, sourceName);
      if (discovered.length > 0) return discovered;
    }
    return [];
  }

  // Als directe website-URL HTTP 403/404 gaf, probeer autodiscovery + site:domein nieuwsfeed
  if (!/\.xml($|\?)|\/rss|\/feed/i.test(feedUrl) && !feedUrl.includes('news.google.com')) {
    const discovered = await discoverWebsiteFeedItems(feedUrl, null, sourceName);
    if (discovered.length > 0) return discovered;
  }

  throw fetchErr instanceof Error ? fetchErr : new Error('Feed tijdelijk onbereikbaar');
}

async function withOverallTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} (timeout ${Math.round(ms / 1000)}s)`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Live feeds ophalen, parsen & naar Nederlands vertalen
  app.post('/api/feeds/refresh', async (req, res) => {
    const body = req.body as { sources?: IncomingSource[]; force?: boolean } | undefined;
    const rawSources = Array.isArray(body?.sources) ? body.sources.slice(0, 120) : [];
    const force = Boolean(body?.force);
    const now = Date.now();
    const checkedAt = new Date(now).toLocaleTimeString('nl-NL', {
      timeZone: 'Europe/Amsterdam',
      hour: '2-digit',
      minute: '2-digit',
    });

    const results = await runPool(rawSources, 12, async (src) => {
      if (!src || !src.id || !src.url || src.active === false) {
        return {
          sourceId: src?.id || '',
          status: 'empty' as const,
          count: 0,
          checkedAt,
          items: [] as ParsedRawItem[],
        };
      }

      const cacheKey = `${src.url}::${src.region || 'all'}::${src.lang || ''}`;
      const cached = FEED_CACHE.get(cacheKey);
      const minFreshWindow = force ? now - 10_000 : now;
      if (cached && cached.expiresAt > minFreshWindow) {
        return {
          sourceId: src.id,
          status: cached.status,
          count: cached.items.length,
          checkedAt,
          freshAt: cached.freshAt,
          error: cached.error,
          items: cached.items,
        };
      }

      try {
        const fetchRawOnly = async (): Promise<ParsedRawItem[]> => {
          const tgHandle = extractTelegramHandle(src.url);
          const bskyActor = extractBlueskyActor(src.url);
          const xHandle = extractXHandle(src.url);

          if (tgHandle) {
            return fetchTelegramChannel(tgHandle, src.name);
          }
          if (bskyActor) {
            try {
              return await fetchBlueskyFeed(bskyActor, src.name);
            } catch {
              return fetchRssOrAtom(src.url, src.name);
            }
          }
          if (xHandle) {
            return fetchXProfile(xHandle, src.name);
          }
          return fetchRssOrAtom(src.url, src.name);
        };

        const rawItems = await withOverallTimeout(fetchRawOnly(), 9500, src.name);
        const targetItems = rawItems.slice(0, src.lang === 'nl' ? 10 : 8);
        const isNativeNl = src.lang === 'nl';

        if (
          isNativeNl ||
          (src.region === 'netherlands' && src.lang !== 'en' && targetItems.every((it) => looksDutch(it.title)))
        ) {
          for (const it of targetItems) {
            it.origLang = 'nl';
            it.autoTranslated = false;
          }
        } else {
          await translateFeedItemsBatch(targetItems, src.lang);
        }

        const status = targetItems.length > 0 ? ('ok' as const) : ('empty' as const);
        const freshAt = targetItems.length > 0 ? checkedAt : cached?.freshAt;

        setBoundedCache(FEED_CACHE, MAX_FEED_CACHE, cacheKey, {
          expiresAt: now + 90_000,
          status,
          items: targetItems,
          freshAt,
        });

        return {
          sourceId: src.id,
          status,
          count: targetItems.length,
          checkedAt,
          freshAt,
          items: targetItems,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Fout bij ophalen';
        const preservedItems = cached?.items && cached.items.length > 0 ? cached.items : ([] as ParsedRawItem[]);
        setBoundedCache(FEED_CACHE, MAX_FEED_CACHE, cacheKey, {
          expiresAt: now + 20_000,
          status: 'error',
          items: preservedItems,
          freshAt: cached?.freshAt,
          error: msg,
        });
        return {
          sourceId: src.id,
          status: 'error' as const,
          count: preservedItems.length,
          checkedAt,
          freshAt: cached?.freshAt,
          error: msg,
          items: preservedItems,
        };
      }
    });

    res.json({ fetchedAt: now, results });
  });

  // --- OSINT Incident Onderzoeker: multi-bron live zoeken zonder API-sleutels ---
  const INCIDENT_NL_TO_EN_TERMS: Array<[RegExp, string]> = [
    [/\bzelfmoordaanslag(en)?\b/gi, 'suicide attack'],
    [/\bbomaanslag(en)?\b/gi, 'bombing'],
    [/\bterreuraanslag(en)?\b/gi, 'terror attack'],
    [/\baanslag(en)?\b/gi, 'attack'],
    [/\bexplosie(s)?\b/gi, 'explosion'],
    [/\bontploffing(en)?\b/gi, 'blast'],
    [/\bprotest(en)?\b/gi, 'protests'],
    [/\bdemonstratie(s)?\b/gi, 'protest'],
    [/\bbetoging(en)?\b/gi, 'protest'],
    [/\brellen\b/gi, 'riots'],
    [/\bongeluk(ken)?\b/gi, 'crash accident'],
    [/\bongeval(len)?\b/gi, 'accident'],
    [/\btreinongeluk\b/gi, 'train crash'],
    [/\bvliegtuigongeluk\b/gi, 'plane crash'],
    [/\bslachtoffers?\b/gi, 'casualties'],
    [/\bdoden\b/gi, 'killed'],
    [/\bgewonden\b/gi, 'injured'],
    [/\bgijzeling\b/gi, 'hostage'],
    [/\bschietpartij(en)?\b/gi, 'shooting'],
    [/\bsteekpartij(en)?\b/gi, 'stabbing'],
    [/\bbrand(en)?\b/gi, 'fire'],
    [/\bontruiming(en)?\b/gi, 'evacuation'],
    [/\bevacuatie(s)?\b/gi, 'evacuation'],
    [/\bblokkade(s)?\b/gi, 'blockade'],
    [/\bafzetting(en)?\b/gi, 'cordon closure'],
    [/\bluchtaanval(len)?\b/gi, 'airstrike'],
    [/\braketaanval(len)?\b/gi, 'rocket attack'],
    [/\braket(ten)?\b/gi, 'missile'],
    [/\bstroomstoring(en)?\b/gi, 'power outage'],
    [/\bstroomuitval\b/gi, 'blackout'],
    [/\bcyberaanval(len)?\b/gi, 'cyberattack'],
    [/\boverstroming(en)?\b/gi, 'flood'],
    [/\baardbeving(en)?\b/gi, 'earthquake'],
    [/\bpolitie\b/gi, 'police'],
    [/\bleger\b/gi, 'military'],
    [/\bdefensie\b/gi, 'defense'],
    [/\bluchthaven\b/gi, 'airport'],
    [/\bhaven\b/gi, 'port'],
    [/\bambassade\b/gi, 'embassy'],
    [/\bgrens\b/gi, 'border'],
    [/\bdaders?\b/gi, 'suspect attacker'],
    [/\bopge[eë]ist\b/gi, 'claimed responsibility'],
    [/\bopeisen\b/gi, 'claimed responsibility'],
    [/\bwegen\b/gi, 'roads'],
    [/\bverkeer\b/gi, 'traffic'],
    [/\boorzaak\b/gi, 'cause'],
    [/\baanleiding\b/gi, 'trigger'],
    [/\barrestatie(s)?\b/gi, 'arrests'],
    [/\baanhouding(en)?\b/gi, 'arrests'],
    [/\bvluchten\b/gi, 'flights'],
    [/\bschade\b/gi, 'damage'],
    [/\bveiligheid\b/gi, 'security'],
    [/\blibanon\b/gi, 'Lebanon'],
    [/\bbeiroet\b/gi, 'Beirut'],
    [/\bzuid-libanon\b/gi, 'South Lebanon'],
    [/\bsyri[eë]\b/gi, 'Syria'],
    [/\birak\b/gi, 'Iraq'],
    [/\bbagdad\b/gi, 'Baghdad'],
    [/\boekra[iï]ne\b/gi, 'Ukraine'],
    [/\bkiev\b/gi, 'Kyiv'],
    [/\bcharkov\b/gi, 'Kharkiv'],
    [/\brusland\b/gi, 'Russia'],
    [/\bisra[eë]l\b/gi, 'Israel'],
    [/\bjordani[eë]\b/gi, 'Jordan'],
    [/\bsaoedi-arabi[eë]\b/gi, 'Saudi Arabia'],
    [/\bteheran\b/gi, 'Tehran'],
    [/\bduitsland\b/gi, 'Germany'],
    [/\bberlijn\b/gi, 'Berlin'],
    [/\bfrankrijk\b/gi, 'France'],
    [/\bparijs\b/gi, 'Paris'],
    [/\bbelgi[eë]\b/gi, 'Belgium'],
    [/\bbrussel\b/gi, 'Brussels'],
    [/\bnederland\b/gi, 'Netherlands'],
    [/\bden haag\b/gi, 'The Hague'],
    [/\bmidden-oosten\b/gi, 'Middle East'],
    [/\brode zee\b/gi, 'Red Sea'],
    [/\bmet veel\b/gi, 'major mass'],
    [/\bgroot\b/gi, 'major'],
    [/\bgrote\b/gi, 'major'],
  ];

  const INCIDENT_NL_STOPWORDS = new Set([
    'de', 'het', 'een', 'van', 'in', 'op', 'bij', 'met', 'voor', 'naar', 'over', 'door', 'aan', 'uit', 'tot',
    'te', 'is', 'zijn', 'was', 'waren', 'wordt', 'worden', 'er', 'dat', 'die', 'dit', 'wat', 'wie', 'waar',
    'wanneer', 'hoe', 'welke', 'nog', 'ook', 'maar', 'en', 'of', 'om', 'als', 'dan', 'meer', 'veel', 'alle',
    'nieuws', 'update', 'vandaag', 'gisteren', 'recent', 'actueel', 'incident', 'melding', 'bericht',
  ]);

  function translateSearchPhraseToEn(raw: string): string {
    let translated = raw.replace(/[?!;,"'()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
    for (const [rx, en] of INCIDENT_NL_TO_EN_TERMS) {
      translated = translated.replace(rx, en);
    }
    const tokens = translated
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !INCIDENT_NL_STOPWORDS.has(t.toLowerCase()));
    const dedup = Array.from(new Set(tokens));
    return dedup.slice(0, 10).join(' ');
  }

  function cleanDutchSearchPhrase(raw: string): string {
    const cleaned = raw.replace(/[?!;,"'()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
    const tokens = cleaned
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !INCIDENT_NL_STOPWORDS.has(t.toLowerCase()));
    return (tokens.length > 0 ? Array.from(new Set(tokens)).slice(0, 10).join(' ') : cleaned).trim();
  }

  function unwrapSearchLink(rawLink: string): string {
    const trimmed = (rawLink || '').trim();
    if (!trimmed) return '';
    try {
      const u = new URL(trimmed);
      if (u.hostname.includes('bing.com') && u.pathname.includes('apiclick')) {
        const direct = u.searchParams.get('url');
        if (direct && /^https?:\/\//i.test(direct)) return direct;
      }
      return trimmed;
    } catch {
      return trimmed;
    }
  }

  function normalizeIncidentHitTitle(title: string, fallbackSource: string): { cleanTitle: string; extractedSource: string } {
    const t = title.replace(/\s+/g, ' ').trim();
    const suffixMatch = t.match(/^(.*)\s+[-–|]\s+([^–|-]{2,48})$/);
    if (suffixMatch && suffixMatch[1].trim().length >= 20) {
      const candidateSource = suffixMatch[2].trim();
      if (!/\d{4}|update|breaking/i.test(candidateSource)) {
        return {
          cleanTitle: suffixMatch[1].trim(),
          extractedSource: candidateSource,
        };
      }
    }
    return { cleanTitle: t, extractedSource: fallbackSource };
  }

  function cleanIncidentText(raw: string): string {
    let s = (raw || '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\bpic\.twitter\.com\/\S+/gi, ' ')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/(?:^|\s)(?:Volg ons live verslag|Follow our live coverage|Read more|Lees meer|Watch live|LIVE BLOG|LIVE UPDATES?)\s*:?/gi, ' ')
      .replace(/#\s+([A-Za-zÀ-ÿ0-9_]+)/g, '$1')
      .replace(/#([A-Za-zÀ-ÿ0-9_]+)/g, '$1')
      .replace(/\s*(?:[-–—|]\s*(?:X|Twitter|Bluesky|Telegram))\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
    s = s.replace(/^[-–—|:,•·\s]+/, '').replace(/\s+([,.;:!?])/g, '$1').trim();
    return s;
  }

  function cleanIncidentDesc(rawDesc: string, cleanTitle: string, publisher: string): string {
    let d = cleanIncidentText(rawDesc);
    if (!d) return '';
    // Verwijder trailing bronnaam die Google Nieuws vaak achter de RSS-beschrijving plakt
    if (publisher && publisher.length >= 2) {
      const escPub = publisher.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      d = d.replace(new RegExp(`\\s*[-–—|]?\\s*${escPub}\\s*$`, 'i'), '').trim();
    }
    const normT = cleanTitle.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');
    const normD = d.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');
    if (!normD || normD === normT || (normT.length >= 20 && normD.startsWith(normT) && normD.length <= normT.length + 18)) {
      return '';
    }
    return d.slice(0, 380);
  }

  function getHostLabel(rawUrl: string, fallback: string): string {
    try {
      const host = new URL(rawUrl).hostname.replace(/^www\./, '');
      if (host && !host.includes('news.google.com') && !host.includes('bing.com')) {
        return host;
      }
    } catch {
      // negeer
    }
    return fallback;
  }

  app.post('/api/incident/search', async (req, res) => {
    const body = req.body as
      | { query?: string; followUp?: string; window?: string; regionHint?: string; force?: boolean }
      | undefined;
    const rawQuery = typeof body?.query === 'string' ? body.query.trim().slice(0, 200) : '';
    const rawFollowUp = typeof body?.followUp === 'string' ? body.followUp.trim().slice(0, 160) : '';
    const rawWindow = body?.window;
    const windowVal: '6h' | '24h' | '3d' | '7d' =
      rawWindow === '6h' || rawWindow === '24h' || rawWindow === '3d' || rawWindow === '7d' ? rawWindow : '24h';
    const regionHint = typeof body?.regionHint === 'string' ? body.regionHint.trim().toLowerCase() : '';
    const force = Boolean(body?.force);

    if (rawQuery.length < 2) {
      res.status(400).json({ error: 'Voer een zoekterm van minimaal 2 tekens in.' });
      return;
    }

    const searchCacheKey = `${rawQuery.toLowerCase()}|${rawFollowUp.toLowerCase()}|${windowVal}|${regionHint}`;
    const cachedSearch = INCIDENT_SEARCH_CACHE.get(searchCacheKey);
    if (!force && cachedSearch && cachedSearch.expiresAt > Date.now()) {
      res.json(cachedSearch.payload);
      return;
    }

    const baseNl = cleanDutchSearchPhrase(rawQuery);
    const followNl = rawFollowUp ? cleanDutchSearchPhrase(rawFollowUp) : '';
    const combinedNl = [baseNl, followNl].filter(Boolean).join(' ').trim();

    const baseEn = translateSearchPhraseToEn(rawQuery);
    const followEn = rawFollowUp ? translateSearchPhraseToEn(rawFollowUp) : '';
    const combinedEn = [baseEn, followEn].filter(Boolean).join(' ').trim() || combinedNl;

    const lowerAll = `${rawQuery} ${rawFollowUp} ${regionHint}`.toLowerCase();
    const isLebanonCtx = /\b(libanon|lebanon|beiroet|beirut|hezbollah|unifil|dahieh|litani|bekaa|tyre|sidon)\b/i.test(
      lowerAll
    );
    const isMenaArCtx =
      /\b(syri[eë]|syria|damascus|aleppo|irak|iraq|bagdad|baghdad|erbil|isis|daesh|iran|teheran|tehran|gaza|israel|isra[eë]l|houthi|jemen|yemen|jordani[eë]|midden-oosten)\b/i.test(
        lowerAll
      );
    const isGermanCtx = /\b(duitsland|germany|berlijn|berlin|m[uü]nchen|hamburg|frankfurt)\b/i.test(lowerAll);

    interface SearchChannel {
      label: string;
      url: string;
      lang: string;
      sourceType: 'social' | 'news';
    }

    const isUkraineCtx =
      /\b(oekra[iï]ne|ukraine|kiev|kyiv|charkov|kharkiv|odessa|odesa|donbas|rusland|russia|krim|crimea|pokrovsk|lviv)\b/i.test(
        lowerAll
      );
    const isNetherlandsCtx =
      /\b(nederland|netherlands|amsterdam|rotterdam|den haag|the hague|utrecht|eindhoven|schiphol|groningen|maastricht|nijmegen|tilburg|arnhem|nctv|politie|a12)\b/i.test(
        lowerAll
      );

    const channels: SearchChannel[] = [
      // Nieuwsmedia (NL & Internationaal)
      {
        label: 'Google Nieuws NL',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${combinedNl} when:${windowVal}`)}&hl=nl&gl=NL&ceid=NL:nl`,
        lang: 'nl',
        sourceType: 'news',
      },
      {
        label: 'Google Nieuws Internationaal',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${combinedEn} when:${windowVal}`)}&hl=en-GB&gl=GB&ceid=GB:en`,
        lang: 'en',
        sourceType: 'news',
      },
      {
        label: 'Bing Nieuws NL',
        url: `https://www.bing.com/news/search?q=${encodeURIComponent(combinedNl)}&format=rss&setlang=nl&cc=NL`,
        lang: 'nl',
        sourceType: 'news',
      },
      {
        label: 'Bing Nieuws Internationaal',
        url: `https://www.bing.com/news/search?q=${encodeURIComponent(combinedEn)}&format=rss`,
        lang: 'en',
        sourceType: 'news',
      },
      // Snelle Social Media OSINT-indexen (X / Twitter & Bluesky)
      {
        label: 'X / Twitter (OSINT & Breaking)',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(site:x.com OR site:twitter.com) ${combinedEn} when:${windowVal}`)}&hl=en-GB&gl=GB&ceid=GB:en`,
        lang: 'en',
        sourceType: 'social',
      },
      {
        label: 'Bluesky (OSINT & Live)',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`site:bsky.app ${combinedEn} when:${windowVal}`)}&hl=en-GB&gl=GB&ceid=GB:en`,
        lang: 'en',
        sourceType: 'social',
      },
    ];

    if (isNetherlandsCtx) {
      channels.push({
        label: 'X / Twitter NL (Breaking)',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(site:x.com OR site:twitter.com) ${combinedNl} when:${windowVal}`)}&hl=nl&gl=NL&ceid=NL:nl`,
        lang: 'nl',
        sourceType: 'social',
      });
    }

    if (isLebanonCtx) {
      channels.push({
        label: 'Google Nieuws FR (Libanon)',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${combinedEn} when:${windowVal}`)}&hl=fr&gl=LB&ceid=LB:fr`,
        lang: 'fr',
        sourceType: 'news',
      });
    } else if (isMenaArCtx) {
      channels.push({
        label: 'Google Nieuws Regio (Midden-Oosten)',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${combinedEn} when:${windowVal}`)}&hl=en-US&gl=US&ceid=US:en`,
        lang: 'en',
        sourceType: 'news',
      });
    } else if (isGermanCtx) {
      channels.push({
        label: 'Google Nieuws DE',
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${combinedEn} when:${windowVal}`)}&hl=de&gl=DE&ceid=DE:de`,
        lang: 'de',
        sourceType: 'news',
      });
    }

    // Directe live Telegram OSINT-kanalen & Bluesky OSINT-accounts (100-350ms, vaak minuten sneller dan persbureaus!)
    interface FastSocialFeed {
      kind: 'telegram' | 'bluesky_rss';
      handle: string;
      label: string;
      lang: string;
    }

    const fastSocialFeeds: FastSocialFeed[] = [
      { kind: 'telegram', handle: 'BNONews', label: 'Telegram · BNO News', lang: 'en' },
      { kind: 'telegram', handle: 'faytuks', label: 'Telegram · Faytuks News', lang: 'en' },
      { kind: 'telegram', handle: 'clashreport', label: 'Telegram · Clash Report', lang: 'en' },
      { kind: 'telegram', handle: 'osintdefender', label: 'Telegram · OSINTdefender', lang: 'en' },
      { kind: 'bluesky_rss', handle: 'bellingcat.com', label: 'Bluesky · Bellingcat', lang: 'en' },
      { kind: 'bluesky_rss', handle: 'osinttechnical.bsky.social', label: 'Bluesky · OSINTtechnical', lang: 'en' },
    ];

    if (isLebanonCtx || isMenaArCtx) {
      fastSocialFeeds.push(
        { kind: 'telegram', handle: 'auroraintel', label: 'Telegram · Aurora Intel', lang: 'en' },
        { kind: 'telegram', handle: 'AlHadath', label: 'Telegram · Al Hadath', lang: 'ar' },
        { kind: 'telegram', handle: 'lebanonnews2', label: 'Telegram · Lebanon News', lang: 'en' }
      );
    }
    if (isUkraineCtx) {
      fastSocialFeeds.push(
        { kind: 'telegram', handle: 'noel_reports', label: 'Telegram · NOELreports', lang: 'en' },
        { kind: 'telegram', handle: 'DeepStateUA', label: 'Telegram · DeepStateUA', lang: 'uk' }
      );
    }

    const matchTokens = Array.from(
      new Set(
        `${combinedNl} ${combinedEn}`
          .toLowerCase()
          .replace(/[^a-z0-9\u00c0-\u024f\u0600-\u06ff\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3 && !INCIDENT_NL_STOPWORDS.has(t))
      )
    );

    const matchesSocialQuery = (text: string): boolean => {
      if (matchTokens.length === 0) return false;
      const hay = text.toLowerCase();
      let hits = 0;
      for (const tok of matchTokens) {
        if (hay.includes(tok)) hits++;
      }
      const required = matchTokens.length === 1 ? 1 : Math.min(2, matchTokens.length);
      return hits >= required;
    };

    const windowMsMap: Record<'6h' | '24h' | '3d' | '7d', number> = {
      '6h': 10 * 3600_000,
      '24h': 30 * 3600_000,
      '3d': 4 * 24 * 3600_000,
      '7d': 8 * 24 * 3600_000,
    };
    const maxAgeCutoff = Date.now() - windowMsMap[windowVal];

    const [settledRss, settledSocial] = await Promise.all([
      Promise.allSettled(
        channels.map(async (ch) => {
          const xml = await fetchPublicText(ch.url, { timeoutMs: 3600, userAgent: 'curl/8.5.0' });
          const parsed = parseRssXmlToItems(xml, ch.label);
          return { channel: ch, items: parsed };
        })
      ),
      Promise.allSettled(
        fastSocialFeeds.map(async (sf) => {
          const rawList =
            sf.kind === 'telegram'
              ? await withOverallTimeout(fetchTelegramChannel(sf.handle, sf.label), 3400, sf.label)
              : parseRssXmlToItems(
                  await fetchPublicText(`https://bsky.app/profile/${encodeURIComponent(sf.handle)}/rss`, {
                    timeoutMs: 3000,
                    userAgent: 'curl/8.5.0',
                  }),
                  sf.label
                );
          const relevant = rawList.filter(
            (it) => (!it.timestamp || it.timestamp >= maxAgeCutoff) && matchesSocialQuery(`${it.title} ${it.desc}`)
          );
          return { feed: sf, items: relevant };
        })
      ),
    ]);

    const channelsUsed: string[] = [];
    const seenKeys = new Set<string>();
    interface RawIncidentCandidate {
      raw: ParsedRawItem;
      channel: string;
      lang: string;
      sourceType: 'social' | 'news';
      cleanUrl: string;
      publisher: string;
    }
    const candidates: RawIncidentCandidate[] = [];

    // 1. Directe Telegram / Bluesky OSINT-treffers eerst toevoegen (hoogste snelheid)
    for (const sEntry of settledSocial) {
      if (sEntry.status !== 'fulfilled') continue;
      const { feed, items } = sEntry.value;
      if (items.length > 0) channelsUsed.push(feed.label);
      for (const it of items) {
        const cleanUrl = unwrapSearchLink(it.link);
        const cleanedTitle = cleanIncidentText(it.title);
        if (cleanedTitle.length < 12) continue;
        const cleanedDesc = cleanIncidentDesc(it.desc || '', cleanedTitle, feed.label);
        const normTitle = cleanedTitle
          .toLowerCase()
          .replace(/[^a-z0-9\u00c0-\u024f]/g, '')
          .slice(0, 72);
        const dedupKey = normTitle || cleanUrl;
        if (!dedupKey || seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);
        candidates.push({
          raw: {
            ...it,
            title: cleanedTitle,
            desc: cleanedDesc,
            source: feed.label,
            link: cleanUrl || it.link,
          },
          channel: feed.label,
          lang: feed.lang,
          sourceType: 'social',
          cleanUrl: cleanUrl || it.link,
          publisher: feed.label,
        });
      }
    }

    // 2. Nieuws- en X/Bluesky-zoekindexen toevoegen
    for (const entry of settledRss) {
      if (entry.status !== 'fulfilled') continue;
      const { channel, items } = entry.value;
      if (items.length > 0) channelsUsed.push(channel.label);

      for (const it of items) {
        if (it.timestamp && it.timestamp < maxAgeCutoff) continue;
        const cleanUrl = unwrapSearchLink(it.link);
        const { cleanTitle: rawCleanTitle, extractedSource } = normalizeIncidentHitTitle(it.title, it.source);
        const cleanTitle = cleanIncidentText(rawCleanTitle);
        if (cleanTitle.length < 12) continue;

        const publisher =
          extractedSource && extractedSource !== channel.label
            ? extractedSource
            : getHostLabel(cleanUrl, channel.label);

        const isSocialUrl = /\b(x\.com|twitter\.com|bsky\.app|t\.me|telegram\.me)\b/i.test(cleanUrl);
        const resolvedType: 'social' | 'news' =
          channel.sourceType === 'social' || isSocialUrl ? 'social' : 'news';

        const cleanDesc = cleanIncidentDesc(it.desc || '', cleanTitle, publisher);

        const normTitle = cleanTitle
          .toLowerCase()
          .replace(/[^a-z0-9\u00c0-\u024f]/g, '')
          .slice(0, 72);
        const normUrl = cleanUrl.replace(/^https?:\/\/(www\.)?/, '').split('?')[0].toLowerCase();
        const dedupKey = normTitle || normUrl;
        if (!dedupKey || seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        candidates.push({
          raw: {
            ...it,
            title: cleanTitle,
            desc: cleanDesc,
            source: publisher,
            link: cleanUrl || it.link,
          },
          channel: channel.label,
          lang: channel.lang,
          sourceType: resolvedType,
          cleanUrl: cleanUrl || it.link,
          publisher,
        });
      }
    }

    // Sorteer op actualiteit en behoud tot 42 meldingen (social + nieuws gemengd)
    candidates.sort((a, b) => b.raw.timestamp - a.raw.timestamp);
    const trimmed = candidates.slice(0, 42);

    // Vertaal buitenlandse meldingen in snelle parallelle batches naar natuurlijk Nederlands
    const foreignToTranslate = trimmed
      .filter((c) => c.lang !== 'nl' && !looksDutch(c.raw.title))
      .slice(0, 22);

    if (foreignToTranslate.length > 0) {
      const byLang = new Map<string, ParsedRawItem[]>();
      for (const c of foreignToTranslate) {
        const list = byLang.get(c.lang) || [];
        list.push(c.raw);
        byLang.set(c.lang, list);
      }
      await Promise.allSettled(
        Array.from(byLang.entries()).map(([lang, list]) => translateFeedItemsBatch(list, lang))
      );
    }

    const hits = trimmed.map((c, idx) => {
      const finalTitle = cleanIncidentText(c.raw.nlTitle || c.raw.title);
      const rawDescAfter = c.raw.nlDesc && c.raw.nlDesc !== c.raw.nlTitle ? c.raw.nlDesc : c.raw.desc;
      const finalDesc = cleanIncidentDesc(rawDescAfter || '', finalTitle, c.publisher);
      const origLang = c.raw.origLang || (looksDutch(c.raw.title) ? 'nl' : c.lang);
      const translated = Boolean(c.raw.autoTranslated && finalTitle.toLowerCase() !== c.raw.title.toLowerCase());
      return {
        id: `inc_${Date.now()}_${idx}`,
        title: finalTitle,
        origTitle: translated || origLang !== 'nl' ? c.raw.title : undefined,
        desc: finalDesc || finalTitle,
        timestamp: c.raw.timestamp,
        pubDate: c.raw.pubDate,
        source: c.publisher,
        channel: c.channel,
        sourceType: c.sourceType,
        url: c.cleanUrl,
        origLang,
        autoTranslated: translated,
        imageUrl: c.raw.imageUrl,
      };
    });

    const socialCount = hits.filter((h) => h.sourceType === 'social').length;
    const newsCount = hits.length - socialCount;
    const effectiveQueries = Array.from(new Set([combinedNl, combinedEn].filter(Boolean)));
    const payload = {
      query: rawQuery,
      effectiveQueries,
      window: windowVal,
      fetchedAt: Date.now(),
      channelsUsed: Array.from(new Set(channelsUsed)),
      socialCount,
      newsCount,
      hits,
    };
    setBoundedCache(INCIDENT_SEARCH_CACHE, MAX_INCIDENT_SEARCH_CACHE, searchCacheKey, {
      expiresAt: Date.now() + 90_000,
      payload,
    });
    res.json(payload);
  });

  // --- AI OSINT Incident Samenvatting (Gemini 4 Hydrogen + optionele artikelverdieping & Search Grounding) ---
  function extractMetaAndLeadFromHtml(html: string): string {
    if (!html || html.length < 150) return '';
    const pieces: string[] = [];
    const metaDescMatch =
      html.match(/<meta[^>]+(?:name|property)=["'](?:og:description|description|twitter:description)["'][^>]+content=["']([^"']{30,400})["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']{30,400})["'][^>]+(?:name|property)=["'](?:og:description|description|twitter:description)["']/i);
    if (metaDescMatch?.[1]) {
      const m = stripHtml(metaDescMatch[1]).replace(/\s+/g, ' ').trim();
      if (m.length >= 35) pieces.push(m);
    }
    const stripped = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
      .replace(/<header[\s\S]*?<\/header>/gi, ' ')
      .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');
    const pMatches = stripped.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi);
    for (const pm of pMatches) {
      const txt = stripHtml(pm[1]);
      if (txt.length < 55 || txt.length > 600) continue;
      if (/cookie|privacy|subscribe|sign up|abonneer|advertentie|all rights reserved|javascript/i.test(txt)) continue;
      if (!pieces.some((existing) => existing.slice(0, 40).toLowerCase() === txt.slice(0, 40).toLowerCase())) {
        pieces.push(txt);
      }
      if (pieces.join(' ').length >= 460 || pieces.length >= 3) break;
    }
    return pieces.join(' ').replace(/\s+/g, ' ').trim().slice(0, 520);
  }

  async function enrichTopArticleExcerpts(
    hits: Array<{ url?: string; sourceType?: string }>
  ): Promise<Map<number, string>> {
    const out = new Map<number, string>();
    const candidates: Array<{ idx: number; url: string }> = [];
    for (let i = 0; i < hits.length && candidates.length < 5; i++) {
      const u = (hits[i]?.url || '').trim();
      if (!u || !/^https?:\/\//i.test(u)) continue;
      // Sla ondoorzichtige redirect-wrappers of zware social SPA's over; lees directe nieuwsartikelen razendsnel uit
      if (/\b(news\.google\.com|x\.com|twitter\.com|t\.me|bsky\.app|youtube\.com|youtu\.be|facebook\.com|instagram\.com)\b/i.test(u)) {
        continue;
      }
      candidates.push({ idx: i, url: u });
    }
    if (candidates.length === 0) return out;

    await Promise.allSettled(
      candidates.map(async ({ idx, url }) => {
        try {
          const html = await fetchPublicText(url, { timeoutMs: 2100 });
          const excerpt = extractMetaAndLeadFromHtml(html);
          if (excerpt.length >= 50) {
            out.set(idx, excerpt);
          }
        } catch {
          // negeer langzame/paywalled sites
        }
      })
    );
    return out;
  }

  function parseAiAnalysisSections(rawText: string): {
    narrative: string;
    summary: string;
    keyFindings: string[];
    casualtiesAndImpact: string;
    actorsAndStatus: string;
    uncertainties: string;
    suggestedQuestions: string[];
  } {
    const text = (rawText || '').trim();
    const grabSection = (headingRx: RegExp): string => {
      const match = text.match(
        new RegExp(`(?:^|\\n)#{1,3}\\s*(?:${headingRx.source})[^\\n]*\\n([\\s\\S]*?)(?=\\n#{1,3}\\s+|$)`, 'i')
      );
      return match ? match[1].trim() : '';
    };

    const cleanBullets = (block: string): string[] =>
      block
        .split(/\r?\n/)
        .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/\*\*/g, '').trim())
        .filter((l) => l.length > 4);

    const narrativeRaw = grabSection(/Samenvatting|Situatiebeeld|Analyse|Wat speelt er nu/i).trim();
    const narrative = (narrativeRaw || text.split(/\n#{1,3}\s+/)[0] || text)
      .replace(/^#{1,3}\s+[^\n]+\n?/gm, '')
      .replace(/\*\*/g, '')
      .trim();
    const firstParagraph = narrative.split(/\n\s*\n/)[0]?.trim() || narrative.slice(0, 600);
    const keyFindings = cleanBullets(grabSection(/Kernpunten|Kernfeiten|Belangrijkste feiten/i)).slice(0, 6);
    const casualtiesAndImpact = grabSection(/Slachtoffers|Impact/i).replace(/\*\*/g, '').trim();
    const actorsAndStatus = grabSection(/Actoren|Verantwoordelijkheid|Status/i).replace(/\*\*/g, '').trim();
    const uncertainties = grabSection(/Onzekerheden|Onbevestigd|Verificatie/i).replace(/\*\*/g, '').trim();
    const suggestedQuestions = cleanBullets(grabSection(/Vervolgvragen|Aanbevolen vragen/i)).slice(0, 4);

    return {
      narrative,
      summary: firstParagraph,
      keyFindings,
      casualtiesAndImpact,
      actorsAndStatus,
      uncertainties,
      suggestedQuestions,
    };
  }

  let geminiSearchCooldownUntil = 0;

  async function generateOsintWithGemini(
    ai: GoogleGenAI,
    params: { prompt: string; systemInstruction: string }
  ): Promise<{ response: Awaited<ReturnType<GoogleGenAI['models']['generateContent']>>; modelUsed: string; usedGrounding: boolean }> {
    const canTrySearch = Date.now() >= geminiSearchCooldownUntil;
    // Gebruik uitsluitend ondersteunde, snelle Gemini-modellen; val bij zoek-quotum (429) direct terug op directe bronsynthese zonder grounding
    const attempts: Array<{ model: string; useSearch: boolean }> = canTrySearch
      ? [
          { model: 'gemini-4-hydrogen', useSearch: true },
          { model: 'gemini-4-hydrogen', useSearch: false },
          { model: 'gemini-3.1-flash-lite', useSearch: false },
        ]
      : [
          { model: 'gemini-4-hydrogen', useSearch: false },
          { model: 'gemini-3.1-flash-lite', useSearch: false },
        ];

    let lastErr: unknown;
    for (const attempt of attempts) {
      try {
        const config: Record<string, unknown> = {
          systemInstruction: params.systemInstruction,
          temperature: 0.3,
        };
        if (attempt.useSearch) config.tools = [{ googleSearch: {} }];

        const response = await ai.models.generateContent({
          model: attempt.model,
          contents: params.prompt,
          config,
        });
        const text = (response.text || '').trim();
        if (text) {
          return { response, modelUsed: attempt.model, usedGrounding: attempt.useSearch };
        }
      } catch (err) {
        lastErr = err;
        const msg = String((err as { message?: string })?.message || err || '');
        if (attempt.useSearch && /429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
          geminiSearchCooldownUntil = Date.now() + 10 * 60_000;
        }
        const isRetryable =
          /429|503|500|RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL|quota|high demand|overloaded|404|NOT_FOUND|unsupported|not found|tool/i.test(
            msg
          );
        if (!isRetryable) throw err;
      }
    }
    throw lastErr || new Error('AI-model kon geen antwoord genereren.');
  }

  app.post('/api/incident/analyze', async (req, res) => {
    const ai = getServerGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI-analyse is nog niet actief omdat GEMINI_API_KEY niet is ingesteld in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as
      | {
          query?: string;
          window?: string;
          hits?: Array<{
            date?: string;
            time?: string;
            location?: string;
            title?: string;
            origTitle?: string;
            info?: string;
            source?: string;
            sourceType?: string;
            url?: string;
          }>;
        }
      | undefined;

    const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 200) : '';
    const windowVal = typeof body?.window === 'string' ? body.window : '24h';
    const hits = Array.isArray(body?.hits) ? body.hits.slice(0, 18) : [];

    if (query.length < 2) {
      res.status(400).json({ error: 'Ongeldige zoekopdracht voor AI-analyse.' });
      return;
    }

    const aiCacheKey = `v2|${query.toLowerCase()}|${windowVal}|${hits
      .slice(0, 3)
      .map((h) => (h.origTitle || h.title || '').slice(0, 40))
      .join('||')}`;
    const cachedAi = INCIDENT_AI_CACHE.get(aiCacheKey);
    if (cachedAi && cachedAi.expiresAt > Date.now()) {
      res.json(cachedAi.payload);
      return;
    }

    // Haal snel de inleidende alinea's van max 5 directe nieuwsartikelen op voor echte diepgang
    const excerpts = await enrichTopArticleExcerpts(hits);

    const evidenceContext =
      hits.length > 0
        ? hits
            .map((h, i) => {
              const headline = h.origTitle ? `${h.origTitle} (NL: ${h.title || ''})` : h.title || '';
              const extraInfo =
                h.info && h.info.toLowerCase() !== (h.title || '').toLowerCase() ? ` | Samenvatting: ${h.info.slice(0, 220)}` : '';
              const articleLead = excerpts.get(i) ? ` | Artikelinhoud: ${excerpts.get(i)}` : '';
              return `[${i + 1}] ${h.date || ''} ${h.time || ''} | ${h.location || 'Onbekend'} | ${h.source || 'Bron'} (${h.sourceType || 'nieuws'}): ${headline}${extraInfo}${articleLead}`;
            })
            .join('\n')
        : 'Geen vooraf opgehaalde RSS/social-treffers; gebruik Google Search grounding om het actuele beeld te verifiëren.';

    const todayStr = new Date().toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' });

    const prompt = `Huidige Nederlandse tijd: ${todayStr}
Onderzoeksvraag / onderwerp: "${query}" (tijdvenster: ${windowVal})

Genummerde openbare bronnen (nieuwsmedia, Telegram, X & Bluesky):
${evidenceContext}

Opdracht:
Schrijf een glasheldere, volledige en vloeiende Nederlandse OSINT-samenvatting als LOPENDE TEKST op basis van ALLE relevante bronnen hierboven (en eventuele live Google Search verificatie).

Belangrijke kwaliteitsregels:
- Plak NOOIT losse krantenkoppen achter elkaar en herhaal niet steeds dezelfde zin. Vlecht de feiten samen tot één helder, professioneel geschreven Nederlands verhaal.
- Gebruik bij buitenlandse bronnen de originele tekst om vertaalfouten te voorkomen (zoals fout vertaalde juridische of militaire termen).
- Plaats direct na elke belangrijke bewering de corresponderende bronnummers tussen rechte haken, zoals [1] of [2][4], zodat de lezer elke zin direct kan verifiëren in de bronnenlijst eronder.
- Verzin nooit feiten of aantallen. Als bronnen elkaar tegenspreken (bijv. een partij die een oproep ontkent terwijl media iets anders melden), leg dat dan helder en evenwichtig uit.

Gebruik EXACT deze koppen (Markdown ##):

## Samenvatting
Schrijf 3 tot 4 goed opgebouwde, vlot leesbare alinea's in natuurlijk Nederlands (met witregels ertussen):
- Alinea 1: Wat speelt er nu precies? Geef direct het kernantwoord met datum/tijd en de belangrijkste locaties, voorzien van bronnummers [1].
- Alinea 2: Aanleiding en verloop — waarom is dit ontstaan, welke actoren spelen een rol en hoe ontwikkelt de situatie zich nu?
- Alinea 3: Concrete impact & reacties — wegblokkades, slachtoffers, arrestaties, verstoringen of reacties van regering, politie of leger (of meld expliciet dat er geen slachtoffers bekend zijn).
- Alinea 4 (kort): Wat is op dit moment nog onbevestigd, onduidelijk of tegenstrijdig tussen bronnen?

## Kernpunten
- (3 tot 5 korte, opgeschoonde kernfeiten met datum/plaats en bronnummer [1])

## Vervolgvragen
- (3 concrete, direct relevante Nederlandse vervolgvragen over dit onderwerp)`;

    try {
      const { response, modelUsed, usedGrounding } = await generateOsintWithGemini(ai, {
        prompt,
        systemInstruction:
          'Je bent een senior Nederlandse OSINT-eindredacteur en veiligheidsanalist. Je schrijft helder, rustig, journalistiek-analytisch Nederlands in vloeiende lopende alinea’s. Je synthetiseert versnipperde bronnen tot één samenhangend beeld met exacte bronverwijzingen [1], [2]. Je speculeert nooit.',
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'AI gaf een leeg antwoord terug. Probeer het opnieuw.' });
        return;
      }

      const parsed = parseAiAnalysisSections(rawText);
      const groundingSources = extractGroundingSources(response);

      const aiPayload = {
        ...parsed,
        groundingSources,
        modelUsed,
        usedGrounding,
        generatedAt: Date.now(),
      };
      setBoundedCache(INCIDENT_AI_CACHE, MAX_INCIDENT_AI_CACHE, aiCacheKey, {
        expiresAt: Date.now() + 180_000,
        payload: aiPayload,
      });
      res.json(aiPayload);
    } catch (err) {
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // --- AI OSINT Gerichte Vervolgvraag (Multi-turn Q&A met direct lopend antwoord + bronverwijzingen) ---
  app.post('/api/incident/followup', async (req, res) => {
    const ai = getServerGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'AI-vervolgvragen zijn nog niet actief omdat GEMINI_API_KEY niet is ingesteld in Settings > Secrets.',
      });
      return;
    }

    const body = req.body as
      | {
          query?: string;
          question?: string;
          window?: string;
          hits?: Array<{
            date?: string;
            time?: string;
            location?: string;
            title?: string;
            origTitle?: string;
            info?: string;
            source?: string;
            sourceType?: string;
            url?: string;
          }>;
          history?: Array<{ question: string; answer: string }>;
        }
      | undefined;

    const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 200) : '';
    const question = typeof body?.question === 'string' ? body.question.trim().slice(0, 300) : '';
    const windowVal = typeof body?.window === 'string' ? body.window : '24h';
    const hits = Array.isArray(body?.hits) ? body.hits.slice(0, 18) : [];
    const history = Array.isArray(body?.history) ? body.history.slice(-5) : [];

    if (query.length < 2 || question.length < 2) {
      res.status(400).json({ error: 'Voer zowel een incident als een duidelijke vervolgvraag in.' });
      return;
    }

    const evidenceContext = hits
      .map((h, i) => {
        const headline = h.origTitle ? `${h.origTitle} (NL: ${h.title || ''})` : h.title || '';
        const extra = h.info && h.info !== h.title ? ` — ${h.info.slice(0, 200)}` : '';
        return `[${i + 1}] ${h.date || ''} ${h.time || ''} | ${h.location || ''} | ${h.source || ''} (${h.sourceType || 'nieuws'}): ${headline}${extra}`;
      })
      .join('\n');

    const historyContext =
      history.length > 0
        ? `\nEerdere vragen in dit onderzoek:\n${history.map((h) => `Vraag: ${h.question}\nAntwoord: ${h.answer.slice(0, 300)}`).join('\n\n')}\n`
        : '';

    const todayStr = new Date().toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' });

    const prompt = `Huidige Nederlandse tijd: ${todayStr}
Incidentdossier: "${query}" (tijdvenster: ${windowVal})

Genummerde dossierbronnen:
${evidenceContext || '(Geen eerdere berichten)'}
${historyContext}
Gerichte vraag van de gebruiker: "${question}"

Beantwoord deze vraag DIRECT als heldere, vloeiende lopende Nederlandse tekst (1 tot 2 korte alinea's, geen losse onbewerkte krantenkoppen).
- Begin meteen met het concrete antwoord op de vraag.
- Plaats de bijbehorende bronnummers zoals [1] of [3] direct achter de feiten zodat de lezer dit kan verifiëren.
- Als bronnen elkaar tegenspreken of iets nog onbevestigd is, zeg dat helder en eerlijk.`;

    try {
      const { response } = await generateOsintWithGemini(ai, {
        prompt,
        systemInstruction:
          'Je bent een senior Nederlandse OSINT-analist die gerichte vervolgvragen over lopende veiligheidsincidenten beantwoordt in heldere, vloeiende lopende tekst met exacte bronverwijzingen [1], [2].',
      });

      const answer = (response.text || '').trim();
      if (!answer) {
        res.status(502).json({ error: 'AI gaf geen antwoord terug. Probeer de vraag opnieuw te stellen.' });
        return;
      }

      const groundingSources = extractGroundingSources(response);
      const askedAt = new Date().toLocaleTimeString('nl-NL', {
        timeZone: 'Europe/Amsterdam',
        hour: '2-digit',
        minute: '2-digit',
      });

      res.json({
        answer,
        groundingSources,
        askedAt,
      });
    } catch (err) {
      const mapped = mapGeminiErrorMessage(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Actueel weer + 7-daagse verwachting + RainViewer radarpath
  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Ongeldige coördinaten' });
      return;
    }

    const key = `${lat.toFixed(1)},${lng.toFixed(1)}`;
    const cached = WEATHER_CACHE.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.payload);
      return;
    }

    try {
      const meteoUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&current=temperature_2m,wind_speed_10m,visibility,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=auto`;
      const [meteoRes, rvRes] = await Promise.allSettled([
        fetch(meteoUrl, { signal: AbortSignal.timeout(5500) }).then((r) => (r.ok ? r.json() : null)),
        fetch('https://api.rainviewer.com/public/weather-maps.json', { signal: AbortSignal.timeout(4500) }).then((r) =>
          r.ok ? r.json() : null
        ),
      ]);

      const meteoData = meteoRes.status === 'fulfilled' ? (meteoRes.value as Record<string, unknown> | null) : null;
      const rvData = rvRes.status === 'fulfilled' ? (rvRes.value as { radar?: { past?: Array<{ path?: string }> } } | null) : null;
      const past = rvData?.radar?.past;
      const radarPath = Array.isArray(past) && past.length > 0 ? past[past.length - 1]?.path || null : null;

      const payload = {
        current: meteoData?.current || null,
        daily: meteoData?.daily || null,
        radarPath,
      };
      setBoundedCache(WEATHER_CACHE, MAX_WEATHER_CACHE, key, { expiresAt: Date.now() + 180_000, payload });
      res.json(payload);
    } catch {
      res.status(502).json({ current: null, daily: null, radarPath: null });
    }
  });

  // Live Space Weather (NOAA SWPC: Kp-index, R/S/G schalen & meldingen — GPS/GNSS, HF-radio & satellietverstoring)
  let spaceWeatherCache: { expiresAt: number; payload: unknown } | null = null;

  function computeSubsolarPoint(nowDate: Date): { lat: number; lng: number } {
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

  function summarizeSpaceWeatherImpact(kp: number, g: number, r: number, s: number): {
    impactSummary: string;
    gpsRisk: 'low' | 'moderate' | 'high';
    hfRisk: 'low' | 'moderate' | 'high';
    satRisk: 'low' | 'moderate' | 'high';
  } {
    const gpsRisk: 'low' | 'moderate' | 'high' = g >= 3 || kp >= 7 ? 'high' : g >= 1 || kp >= 5 ? 'moderate' : 'low';
    const hfRisk: 'low' | 'moderate' | 'high' = r >= 3 ? 'high' : r >= 1 || g >= 2 ? 'moderate' : 'low';
    const satRisk: 'low' | 'moderate' | 'high' = s >= 2 || g >= 3 ? 'high' : s >= 1 || g >= 1 ? 'moderate' : 'low';

    const parts: string[] = [];
    if (g >= 3 || kp >= 7) {
      parts.push(`Sterke geomagnetische storm (G${Math.max(g, 3)}): kans op GPS/GNSS-afwijking en satellietstoring.`);
    } else if (g >= 1 || kp >= 5) {
      parts.push(`Geomagnetische storm (G${Math.max(g, 1)}, Kp ${kp.toFixed(1)}): verhoogde kans op GNSS-scintillatie op hogere breedtegraden.`);
    }
    if (r >= 2) {
      parts.push(`Zonnevlam / Radio Blackout (R${r}): directe storing op HF-radio aan de dagzijde van de aarde.`);
    } else if (r === 1) {
      parts.push('Lichte HF-radiostoring (R1) mogelijk aan de verlichte dagzijde.');
    }
    if (s >= 1) {
      parts.push(`Zonnestralingsstorm (S${s}): verhoogde straling voor satellieten en polaire luchtvaart.`);
    }
    if (parts.length === 0) {
      parts.push('Rustige ruimteweercondities: geen noemenswaardige verstoring voor GPS/GNSS, HF-radio of satellietverbindingen.');
    }
    return { impactSummary: parts.join(' '), gpsRisk, hfRisk, satRisk };
  }

  app.get('/api/spaceweather', async (_req, res) => {
    const now = Date.now();
    if (spaceWeatherCache && spaceWeatherCache.expiresAt > now) {
      res.json(spaceWeatherCache.payload);
      return;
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

      const recentAlerts = (Array.isArray(alertsList) ? alertsList : [])
        .slice(0, 4)
        .map((a, idx) => {
          const lines = String(a.message || '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          const headline =
            lines.find((l) => /^(ALERT|WARNING|WATCH|SUMMARY|EXTENDED WARNING):/i.test(l)) ||
            lines.find((l) => !/^Space Weather Message Code|^Serial Number|^Issue Time/i.test(l)) ||
            'NOAA Space Weather melding';
          const low = headline.toLowerCase();
          const category =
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

      const subsolar = computeSubsolarPoint(new Date(now));
      const auroraMinLat = Math.max(46, Math.min(72, Math.round(71 - kpIndex * 2.8)));
      const { impactSummary, gpsRisk, hfRisk, satRisk } = summarizeSpaceWeatherImpact(kpIndex, gScale, rScale, sScale);

      const payload = {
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
        impactSummary,
        gpsRisk,
        hfRisk,
        satRisk,
        recentAlerts,
      };

      spaceWeatherCache = { expiresAt: now + 300_000, payload };
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'NOAA Space Weather tijdelijk niet bereikbaar' });
    }
  });

  // Gedeelde Team-ruimte synchronisatie (REST + realtime SSE)
  app.get('/api/team/:room', (req, res) => {
    const room = String(req.params.room || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,48}$/.test(room)) {
      res.status(400).json({ error: 'Ongeldige teamcode' });
      return;
    }
    const entry = TEAM_ROOMS.get(room);
    res.json(entry || { updated: 0, items: [], sources: [], highlights: [] });
  });

  app.get('/api/team/:room/stream', (req, res) => {
    const room = String(req.params.room || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,48}$/.test(room)) {
      res.status(400).json({ error: 'Ongeldige teamcode' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let subs = TEAM_STREAMS.get(room);
    if (!subs) {
      subs = new Set();
      TEAM_STREAMS.set(room, subs);
    }
    subs.add(res);

    const initial = TEAM_ROOMS.get(room) || { updated: 0, items: [], sources: [], highlights: [] };
    res.write(`event: sync\ndata: ${JSON.stringify(initial)}\n\n`);

    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepalive);
      subs?.delete(res);
      if (subs && subs.size === 0) TEAM_STREAMS.delete(room);
    });
  });

  app.post('/api/team/:room', (req, res) => {
    const room = String(req.params.room || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,48}$/.test(room)) {
      res.status(400).json({ error: 'Ongeldige teamcode' });
      return;
    }
    const body = req.body as {
      items?: unknown[];
      sources?: unknown[];
      highlights?: TeamHighlightRecord[];
    } | undefined;
    const prev = TEAM_ROOMS.get(room) || { updated: 0, items: [], sources: [], highlights: [] };

    const itemMap = new Map<string, unknown>();
    for (const it of [...prev.items, ...(Array.isArray(body?.items) ? body.items : [])]) {
      if (it && typeof it === 'object' && 'id' in it && typeof (it as { id?: unknown }).id === 'string') {
        itemMap.set((it as { id: string }).id, it);
      }
    }

    const srcMap = new Map<string, unknown>();
    for (const s of [...prev.sources, ...(Array.isArray(body?.sources) ? body.sources : [])]) {
      if (s && typeof s === 'object' && 'url' in s && typeof (s as { url?: unknown }).url === 'string') {
        srcMap.set((s as { url: string }).url, s);
      }
    }

    const hlMap = new Map<string, TeamHighlightRecord>();
    for (const h of [...prev.highlights, ...(Array.isArray(body?.highlights) ? body.highlights : [])]) {
      if (h && typeof h === 'object' && typeof h.id === 'string' && h.item && typeof h.item === 'object') {
        hlMap.set(h.id, {
          id: h.id.slice(0, 180),
          itemId: String(h.itemId || h.id).slice(0, 120),
          item: h.item,
          author: String(h.author || 'Analist').trim().slice(0, 40) || 'Analist',
          note: typeof h.note === 'string' ? h.note.trim().slice(0, 240) : undefined,
          createdAt: Number(h.createdAt) || Date.now(),
        });
      }
    }

    if (TEAM_ROOMS.size >= MAX_TEAM_ROOMS && !TEAM_ROOMS.has(room)) {
      const oldest = TEAM_ROOMS.keys().next().value;
      if (oldest !== undefined) TEAM_ROOMS.delete(oldest);
    }

    const next: TeamRoomState = {
      updated: Date.now(),
      items: Array.from(itemMap.values()).slice(0, 80),
      sources: Array.from(srcMap.values()).slice(0, 40),
      highlights: Array.from(hlMap.values())
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 40),
    };
    TEAM_ROOMS.set(room, next);
    broadcastTeamRoom(room, next);
    res.json(next);
  });

  app.post('/api/team/:room/highlight', (req, res) => {
    const room = String(req.params.room || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,48}$/.test(room)) {
      res.status(400).json({ error: 'Ongeldige teamcode' });
      return;
    }
    const body = req.body as Partial<TeamHighlightRecord> | undefined;
    if (!body || typeof body.id !== 'string' || !body.item || typeof body.item !== 'object') {
      res.status(400).json({ error: 'Ongeldig bericht voor team-aanwijzing' });
      return;
    }

    const prev = TEAM_ROOMS.get(room) || { updated: 0, items: [], sources: [], highlights: [] };
    const cleanRecord: TeamHighlightRecord = {
      id: body.id.slice(0, 180),
      itemId: String(body.itemId || body.id).slice(0, 120),
      item: body.item,
      author: String(body.author || 'Analist').trim().slice(0, 40) || 'Analist',
      note: typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 240) : undefined,
      createdAt: Number(body.createdAt) || Date.now(),
    };

    const nextHighlights = [
      cleanRecord,
      ...prev.highlights.filter((h) => h.id !== cleanRecord.id && h.itemId !== cleanRecord.itemId),
    ].slice(0, 40);

    if (TEAM_ROOMS.size >= MAX_TEAM_ROOMS && !TEAM_ROOMS.has(room)) {
      const oldest = TEAM_ROOMS.keys().next().value;
      if (oldest !== undefined) TEAM_ROOMS.delete(oldest);
    }

    const next: TeamRoomState = {
      ...prev,
      updated: Date.now(),
      highlights: nextHighlights,
    };
    TEAM_ROOMS.set(room, next);
    broadcastTeamRoom(room, next);
    res.json(next);
  });

  app.delete('/api/team/:room/highlight/:highlightId', (req, res) => {
    const room = String(req.params.room || '').trim();
    const targetId = decodeURIComponent(String(req.params.highlightId || '')).trim();
    if (!/^[a-zA-Z0-9_-]{3,48}$/.test(room) || !targetId) {
      res.status(400).json({ error: 'Ongeldige aanvraag' });
      return;
    }
    const prev = TEAM_ROOMS.get(room) || { updated: 0, items: [], sources: [], highlights: [] };
    const next: TeamRoomState = {
      ...prev,
      updated: Date.now(),
      highlights: prev.highlights.filter((h) => h.id !== targetId && h.itemId !== targetId),
    };
    TEAM_ROOMS.set(room, next);
    broadcastTeamRoom(room, next);
    res.json(next);
  });

  // Zelfstandig single-file index.html exporteren voor GitHub Pages
  app.get('/api/export/html', async (_req, res) => {
    try {
      const standalonePath = path.resolve(__dirname, 'dist', 'standalone.html');
      if (!fs.existsSync(standalonePath)) {
        const { build } = await import('vite');
        await build({ root: __dirname, logLevel: 'silent' });
        const { generateStandaloneHtml } = await import('./scripts/build-standalone.mjs');
        await generateStandaloneHtml();
      }
      const html = fs.readFileSync(standalonePath, 'utf8');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', 'attachment; filename="index.html"');
      res.send(html);
    } catch (err) {
      console.error('Fout bij exporteren standalone HTML:', err);
      res.status(500).json({ error: 'Kon standalone index.html niet genereren' });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OSINT Veiligheidsdashboard actief op http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fout bij starten van server:', err);
  process.exit(1);
});
