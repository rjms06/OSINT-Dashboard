import {
  CATEGORY_META,
  PMESII_META,
  PMESII_ORDER,
  classifyPmesii,
  classifyText,
  detectRegionAndLocation,
  formatRegionalDateTime,
  getItemReliability,
  sanitizeExternalUrl,
  titleSimilarity,
} from '../data/osintConfig';
import type {
  IncidentAiAnalysis,
  IncidentFollowUpResult,
  IncidentSearchHit,
  IncidentSearchWindow,
  IncidentSourceLink,
  IncidentSourceType,
  IncidentTimelineEntry,
  OsintItem,
  PmesiiDomain,
  ReliabilityLevel,
} from '../types/osint';
import { downloadTextFile } from './exports';

export interface SynthesizedLocation {
  name: string;
  count: number;
  lat?: number;
  lng?: number;
  precision: 'exact' | 'regional' | 'inferred';
}

export interface SynthesizedSource {
  name: string;
  count: number;
  latestUrl: string;
  channel: string;
  reliability: ReliabilityLevel;
  fromMonitor: boolean;
}

export interface SynthesizedBullet {
  text: string;
  date: string;
  time: string;
  location: string;
  source: string;
  url: string;
  confirmationsCount: number;
}

export interface SynthesizedIncidentDossier {
  query: string;
  window: IncidentSearchWindow;
  totalRawHits: number;
  monitorMatchCount: number;
  socialEntryCount: number;
  entries: IncidentTimelineEntry[];
  uniqueSources: SynthesizedSource[];
  multiConfirmedCount: number;
  firstSeen: { date: string; time: string; timestamp: number } | null;
  lastUpdated: { date: string; time: string; timestamp: number } | null;
  summaryBullets: SynthesizedBullet[];
  impactFacts: SynthesizedBullet[];
  detectedLocations: SynthesizedLocation[];
  detectedActors: Array<{ name: string; count: number }>;
  pmesiiCounts: Record<PmesiiDomain, number>;
  primaryLocation: SynthesizedLocation | null;
  executiveLead: string;
}

const QUERY_STOPWORDS = new Set([
  'de', 'het', 'een', 'van', 'in', 'op', 'bij', 'met', 'voor', 'naar', 'over', 'door', 'aan', 'uit', 'tot',
  'te', 'is', 'zijn', 'was', 'waren', 'wordt', 'worden', 'er', 'dat', 'die', 'dit', 'wat', 'wie', 'waar',
  'wanneer', 'hoe', 'welke', 'nog', 'ook', 'maar', 'en', 'of', 'om', 'als', 'dan', 'meer', 'veel', 'alle',
  'meldt', 'volgens', 'nieuwe', 'grote', 'groot', 'live', 'update', 'breaking', 'video', 'foto', 'nos', 'nu',
  'the', 'and', 'for', 'with', 'from', 'after', 'over', 'into', 'says', 'amid', 'near',
]);

const KNOWN_ACTORS: Array<{ label: string; rx: RegExp }> = [
  { label: 'Hezbollah', rx: /\b(hezbollah|hizbollah|hizbullah)\b/i },
  { label: 'ISIS / IS', rx: /\b(isis|isil|daesh|islamitische staat|islamic state|\bis\b(?=\s+(?:eist|claimt|aanslag|in\s+syri|in\s+irak)))\b/i },
  { label: 'Hamas', rx: /\bhamas\b/i },
  { label: "Houthi's", rx: /\b(houthi|ansar\s+allah)\b/i },
  { label: 'IDF / Israëlisch leger', rx: /\b(idf|isra[eë]lisch(?:e)?\s+leger|israeli\s+(?:military|army|forces))\b/i },
  { label: 'Libanees leger (LAF)', rx: /\b(laf|libanees\s+leger|lebanese\s+(?:army|armed\s+forces))\b/i },
  { label: 'UNIFIL / VN', rx: /\b(unifil|verenigde\s+naties|united\s+nations|\bvn\b)\b/i },
  { label: 'IRGC / Iran', rx: /\b(irgc|revolutionaire\s+garde|revolutionary\s+guard)\b/i },
  { label: 'Politie', rx: /\b(politie|police|marechaussee|me\b|arrestatieteam|dsi)\b/i },
  { label: 'Brandweer / Hulpdiensten', rx: /\b(brandweer|ambulance|hulpdiensten|veiligheidsregio|rode\s+kruis|red\s+cross|civil\s+defense)\b/i },
  { label: 'Defensie / NAVO', rx: /\b(defensie|navo|nato|leger|strijdkrachten|military)\b/i },
  { label: 'NCTV / Inlichtingendiensten', rx: /\b(nctv|aivd|mivd|ncsc|inlichtingendienst|intelligence)\b/i },
  { label: 'Oekraïens leger', rx: /\b(oekra[iï]ens(?:e)?\s+leger|ukrainian\s+(?:forces|military|army)|zsu)\b/i },
  { label: 'Russische strijdkrachten', rx: /\b(russisch(?:e)?\s+(?:leger|troepen|aanval|raket|drone)|russian\s+(?:forces|military|strikes?))\b/i },
  { label: 'Syrische autoriteiten / SDF', rx: /\b(syrische?\s+(?:leger|regering|autoriteiten)|sdf|hts|hayat\s+tahrir)\b/i },
  { label: 'Overheid / Gemeente', rx: /\b(burgemeester|gemeente|ministerie|kabinet|regering|autoriteiten|authorities|government)\b/i },
];

const IMPACT_FACT_RX =
  /\b(\d+\s*(?:dod|gewond|slachtoffer|arrestat|aangehouden|verdacht|ontheem|evacu|raket|drone|luchtaanval|killed|dead|injured|wounded|casualt|arrested|detained|displaced)|doden|gewonden|slachtoffers|zwaargewond|om\s+het\s+leven|aangehouden|verdachte|opge[eë]ist|claimed\s+responsibility|afgezet|ontruimd|evacuatie|noodbevel|stroomuitval|vluchten\s+geannuleerd|treinverkeer|wegen\s+dicht|schade|verwoest)\b/i;

export function buildQueryFromMonitorItem(item: OsintItem): string {
  const cleanedTitle = (item.title || '')
    .replace(/\s+[-–|]\s+[^-–|]{2,42}$/, '')
    .replace(/["'“”‘’()[\]:;!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleanedTitle
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !QUERY_STOPWORDS.has(w.toLowerCase()));

  const locClean = (item.location || '')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .trim();
  const locLower = locClean.toLowerCase();
  const titleLower = cleanedTitle.toLowerCase();

  const selected = words.slice(0, 6);
  if (
    locClean &&
    locLower !== 'internationaal' &&
    locLower !== 'midden-oosten' &&
    !titleLower.includes(locLower)
  ) {
    selected.push(locClean);
  }

  return selected.join(' ').trim() || cleanedTitle.slice(0, 70);
}

export interface ExpandedFollowUp {
  intentLabel: string;
  nlTerms: string[];
  enTerms: string[];
  focusPatterns: RegExp[];
  searchSuffix: string;
}

const FOLLOW_UP_INTENTS: Array<{
  trigger: RegExp;
  label: string;
  nlTerms: string[];
  enTerms: string[];
  patterns: RegExp[];
}> = [
  {
    trigger: /\b(slachtoffer|doden|gewond|casualt|killed|injured|hoeveel\s+mensen|overleden)\b/i,
    label: 'Slachtoffers & medische impact',
    nlTerms: ['slachtoffers', 'doden', 'gewonden', 'ziekenhuis'],
    enTerms: ['casualties', 'killed', 'injured', 'dead'],
    patterns: [/\b(\d+\s*(?:dod|gewond|slachtoffer|killed|dead|injured|wounded)|slachtoffer|doden|gewonden|zwaargewond|ziekenhuis|om het leven|overleden)\b/i],
  },
  {
    trigger: /\b(dader|verdacht|wie\s+(?:zit|eist|heeft)|opge[eë]ist|claim|verantwoordelijk|motief|arrestat|aangehouden)\b/i,
    label: 'Daders, opeising & arrestaties',
    nlTerms: ['dader', 'verdachte', 'opgeëist', 'aangehouden', 'motief'],
    enTerms: ['suspect', 'claimed responsibility', 'arrested', 'attacker', 'motive'],
    patterns: [/\b(dader|verdacht|opge[eë]ist|claim|verantwoordelijk|motief|aangehouden|arrestat|gearresteerd|isis|hezbollah|suspect|claimed|arrested)\b/i],
  },
  {
    trigger: /\b(weg|wegen|verkeer|afzet|afgezet|luchthaven|trein|vlucht|evacuat|ontruim|bereikbaar|schade|stroom|infra)\b/i,
    label: 'Bereikbaarheid, afzettingen & infrastructuur',
    nlTerms: ['afgezet', 'ontruiming', 'wegen', 'verkeer', 'vluchten', 'schade'],
    enTerms: ['closed', 'evacuation', 'roads', 'airport', 'flights', 'damage', 'power'],
    patterns: [/\b(afgezet|afzetting|ontruim|evacuat|weg|wegen|verkeer|trein|luchthaven|vlucht|haven|stroom|schade|gesloten|blokkade|cordon|closed|disrupt)\b/i],
  },
  {
    trigger: /\b(politie|leger|defensie|reactie|overheid|burgemeester|maatregel|noodbevel|onderzoek|hulpdienst)\b/i,
    label: 'Reactie autoriteiten & veiligheidsmaatregelen',
    nlTerms: ['politie', 'onderzoek', 'maatregelen', 'noodbevel', 'reactie'],
    enTerms: ['police', 'authorities', 'response', 'investigation', 'security measures'],
    patterns: [/\b(politie|burgemeester|minister|regering|autoriteiten|onderzoek|noodbevel|maatregel|defensie|leger|hulpdienst|police|authorities|investigation|statement)\b/i],
  },
  {
    trigger: /\b(oorzaak|aanleiding|waarom|hoe\s+(?:is|kon)|ontstaan|achtergrond)\b/i,
    label: 'Oorzaak & aanleiding',
    nlTerms: ['oorzaak', 'aanleiding', 'onderzoek', 'ontstaan'],
    enTerms: ['cause', 'trigger', 'investigation', 'why'],
    patterns: [/\b(oorzaak|aanleiding|ontstaan|vermoedelijk|volgens\s+onderzoek|na\s+een|als\s+reactie\s+op|wraak|vergeld|cause|triggered|sparked|following)\b/i],
  },
  {
    trigger: /\b(laatste|actueel|status|nu\s+gaande|afgelopen|voorbij|update|ontwikkeling)\b/i,
    label: 'Actuele status & laatste updates',
    nlTerms: ['update', 'laatste', 'status', 'situatie'],
    enTerms: ['latest', 'update', 'ongoing', 'situation'],
    patterns: [/\b(update|laatste|inmiddels|op\s+dit\s+moment|nog\s+altijd|onder\s+controle|voorbij|opgeheven|latest|ongoing|under\s+control)\b/i],
  },
];

export function expandFollowUpQuestion(question: string): ExpandedFollowUp {
  const clean = question.replace(/[?!;,"'()[\]]+/g, ' ').replace(/\s+/g, ' ').trim();
  const nlTerms: string[] = [];
  const enTerms: string[] = [];
  const focusPatterns: RegExp[] = [];
  const labels: string[] = [];

  for (const intent of FOLLOW_UP_INTENTS) {
    if (intent.trigger.test(clean)) {
      labels.push(intent.label);
      nlTerms.push(...intent.nlTerms);
      enTerms.push(...intent.enTerms);
      focusPatterns.push(...intent.patterns);
    }
  }

  const customWords = clean
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !QUERY_STOPWORDS.has(w.toLowerCase()));

  for (const w of customWords) {
    if (!nlTerms.includes(w.toLowerCase())) nlTerms.push(w);
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    focusPatterns.push(new RegExp(escaped, 'i'));
  }

  const searchSuffix = Array.from(new Set([...customWords.slice(0, 4), ...nlTerms.slice(0, 2)])).join(' ');

  return {
    intentLabel: labels[0] || 'Gerichte verdieping',
    nlTerms: Array.from(new Set(nlTerms)).slice(0, 8),
    enTerms: Array.from(new Set(enTerms)).slice(0, 6),
    focusPatterns,
    searchSuffix: searchSuffix || clean,
  };
}

function inferQueryLocationFallback(query: string): {
  name: string;
  lat?: number;
  lng?: number;
  precision: 'exact' | 'regional' | 'inferred';
} {
  const det = detectRegionAndLocation(query);
  if (det) {
    return { name: det.name, lat: det.lat, lng: det.lng, precision: 'inferred' };
  }
  return { name: 'Locatie in bericht', precision: 'inferred' };
}

function selectRelevantMonitorHits(
  query: string,
  monitorItems: OsintItem[],
  seedItem?: OsintItem | null
): IncidentSearchHit[] {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !QUERY_STOPWORDS.has(w));

  const phrase = query.toLowerCase().trim();
  const hits: IncidentSearchHit[] = [];
  const includedIds = new Set<string>();

  const pushMonitorItem = (item: OsintItem) => {
    if (includedIds.has(item.id)) return;
    includedIds.add(item.id);
    hits.push({
      id: `mon_${item.id}`,
      title: item.title,
      origTitle: item.origTitle,
      desc: item.desc || item.title,
      timestamp: item.timestamp,
      pubDate: `${item.date} ${item.time}`,
      source: item.sources[0] || 'Live Monitor',
      channel: 'Live Incidentenmonitor',
      sourceType:
        /\b(telegram|bluesky|x:|x\s|@)/i.test(item.sources[0] || '') || /\b(t\.me|x\.com|bsky\.app)\b/i.test(item.url || '')
          ? 'social'
          : 'monitor',
      url: sanitizeExternalUrl(item.url),
      origLang: item.origLang || 'nl',
      autoTranslated: item.autoTranslated,
      imageUrl: item.imageUrl,
      fromMonitor: true,
      reliability: getItemReliability(item),
      monitorLocation: item.location,
      monitorLat: item.lat,
      monitorLng: item.lng,
    });
  };

  if (seedItem) {
    pushMonitorItem(seedItem);
  }

  for (const item of monitorItems) {
    if (includedIds.has(item.id)) continue;
    const hay = `${item.title} ${item.desc} ${item.location} ${item.origTitle || ''}`.toLowerCase();
    if (phrase.length >= 4 && hay.includes(phrase)) {
      pushMonitorItem(item);
      continue;
    }
    if (tokens.length > 0) {
      let matched = 0;
      for (const t of tokens) {
        if (hay.includes(t)) matched++;
      }
      const threshold = tokens.length === 1 ? 1 : Math.min(2, tokens.length);
      if (matched >= threshold) {
        pushMonitorItem(item);
      }
    }
  }

  return hits.slice(0, 18);
}

function estimateSourceReliability(sourceName: string, explicit?: ReliabilityLevel): ReliabilityLevel {
  if (explicit) return explicit;
  return getItemReliability({ reliability: undefined as unknown as ReliabilityLevel, sources: [sourceName] });
}

function cleanDisplayText(raw: string): string {
  return (raw || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\bpic\.twitter\.com\/\S+/gi, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/(?:^|\s)(?:Volg ons live verslag|Follow our live coverage|Read more|Lees meer|Watch live|LIVE BLOG|LIVE UPDATES?)\s*:?/gi, ' ')
    .replace(/#\s+([A-Za-zÀ-ÿ0-9_]+)/g, '$1')
    .replace(/#([A-Za-zÀ-ÿ0-9_]+)/g, '$1')
    .replace(/\s*(?:[-–—|]\s*(?:X|Twitter|Bluesky|Telegram))\s*$/i, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanSnippetInfo(title: string, desc: string, sourceName = ''): string {
  const cleanTitle = cleanDisplayText(title);
  let cleanDesc = cleanDisplayText(desc);
  if (sourceName && sourceName.length >= 2) {
    const esc = sourceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    cleanDesc = cleanDesc.replace(new RegExp(`\\s*[-–—|]?\\s*${esc}\\s*$`, 'i'), '').trim();
  }
  const normT = cleanTitle.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');
  const normD = cleanDesc.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]/g, '');
  if (!cleanDesc || normD === normT || (normT.length >= 18 && normD.startsWith(normT) && normD.length <= normT.length + 22)) {
    return cleanTitle;
  }
  return cleanDesc.slice(0, 340);
}

export function synthesizeIncidentDossier(params: {
  query: string;
  rawHits: IncidentSearchHit[];
  monitorItems: OsintItem[];
  seedItem?: OsintItem | null;
  window: IncidentSearchWindow;
}): SynthesizedIncidentDossier {
  const { query, rawHits, monitorItems, seedItem, window } = params;
  const monitorHits = selectRelevantMonitorHits(query, monitorItems, seedItem);
  const queryLocFallback = inferQueryLocationFallback(query);

  // Merge monitor hits + live search hits
  const combined: IncidentSearchHit[] = [];
  const seenUrls = new Set<string>();
  for (const h of [...monitorHits, ...rawHits]) {
    const normUrl = (h.url || '').replace(/^https?:\/\/(www\.)?/, '').split('?')[0].toLowerCase();
    if (normUrl && seenUrls.has(normUrl) && !h.fromMonitor) continue;
    if (normUrl) seenUrls.add(normUrl);
    combined.push(h);
  }

  combined.sort((a, b) => b.timestamp - a.timestamp);

  // Cluster vergelijkbare berichten tot eenduidige tijdlijn-entries met bronbevestigingen
  const entries: IncidentTimelineEntry[] = [];

  for (const hit of combined) {
    const cleanUrl = sanitizeExternalUrl(hit.url);
    const cleanedTitle = cleanDisplayText(hit.title);
    if (cleanedTitle.length < 10) continue;
    const cleanedInfo = cleanSnippetInfo(cleanedTitle, hit.desc, hit.source || hit.channel);
    const dt = formatRegionalDateTime(hit.timestamp || Date.now(), 'Europe/Amsterdam');

    const detectedLoc = detectRegionAndLocation(cleanedTitle, undefined, cleanedInfo, cleanUrl);
    const locName =
      detectedLoc?.name ||
      (hit.monitorLocation && !hit.monitorLocation.includes('(Regio)') ? hit.monitorLocation : undefined) ||
      queryLocFallback.name;
    const locLat = detectedLoc?.lat ?? hit.monitorLat ?? queryLocFallback.lat;
    const locLng = detectedLoc?.lng ?? hit.monitorLng ?? queryLocFallback.lng;
    const locPrecision: 'exact' | 'regional' | 'inferred' = detectedLoc
      ? detectedLoc.precision
      : hit.monitorLocation
        ? 'regional'
        : 'inferred';

    const cat = classifyText(`${cleanedTitle} ${cleanedInfo}`);
    const pmesiiInfo = classifyPmesii(`${cleanedTitle} ${cleanedInfo}`, cat === 'ci', cat);
    const reliability = estimateSourceReliability(hit.source, hit.reliability);

    const resolvedSourceType: IncidentSourceType =
      hit.sourceType ||
      (/\b(telegram|bluesky|x\s*\/\s*twitter|x:|@)/i.test(`${hit.channel} ${hit.source}`) ||
      /\b(t\.me|x\.com|twitter\.com|bsky\.app)\b/i.test(cleanUrl)
        ? 'social'
        : hit.fromMonitor
          ? 'monitor'
          : 'news');

    const sourceLink: IncidentSourceLink = {
      source: hit.source || hit.channel,
      channel: hit.channel,
      sourceType: resolvedSourceType,
      url: cleanUrl,
      time: dt.time,
      title: cleanedTitle,
      fromMonitor: hit.fromMonitor,
    };

    const existing = entries.find(
      (e) =>
        Math.abs(e.timestamp - hit.timestamp) < 24 * 3600_000 &&
        titleSimilarity(e.title, cleanedTitle) >= 0.5
    );

    if (existing) {
      const alreadyHasSource = existing.confirmations.some(
        (c) =>
          c.source.toLowerCase() === sourceLink.source.toLowerCase() ||
          (cleanUrl && c.url === cleanUrl)
      );
      if (!alreadyHasSource) {
        existing.confirmations.push(sourceLink);
      }
      if (hit.fromMonitor) existing.fromMonitor = true;
      if (resolvedSourceType === 'social' && existing.sourceType !== 'social') {
        existing.sourceType = 'social';
      }
      if (existing.locationPrecision !== 'exact' && locPrecision === 'exact') {
        existing.location = locName;
        existing.lat = locLat;
        existing.lng = locLng;
        existing.locationPrecision = 'exact';
      }
      if (cleanedInfo && cleanedInfo.length > existing.info.length + 30) {
        existing.info = cleanedInfo;
      }
      if (reliability === 'high') existing.reliability = 'high';
      continue;
    }

    entries.push({
      id: hit.id,
      timestamp: hit.timestamp || Date.now(),
      date: dt.date,
      time: dt.time,
      location: locName,
      lat: locLat,
      lng: locLng,
      locationPrecision: locPrecision,
      title: cleanedTitle,
      origTitle: hit.origTitle ? cleanDisplayText(hit.origTitle) : undefined,
      origLang: hit.origLang || 'nl',
      info: cleanedInfo,
      category: cat,
      pmesii: pmesiiInfo.primary,
      pmesiiDomains: pmesiiInfo.domains,
      primarySource: sourceLink.source,
      primaryUrl: cleanUrl,
      channel: hit.channel,
      sourceType: resolvedSourceType,
      confirmations: [sourceLink],
      reliability,
      fromMonitor: hit.fromMonitor,
      imageUrl: hit.imageUrl,
    });
  }

  entries.sort((a, b) => b.timestamp - a.timestamp);

  // Unieke bronnen verzamelen
  const sourceMap = new Map<string, SynthesizedSource>();
  for (const e of entries) {
    for (const c of e.confirmations) {
      const key = c.source.trim().toLowerCase();
      if (!key) continue;
      const cur = sourceMap.get(key);
      if (cur) {
        cur.count += 1;
        if (!cur.latestUrl && c.url) cur.latestUrl = c.url;
        if (c.fromMonitor) cur.fromMonitor = true;
      } else {
        sourceMap.set(key, {
          name: c.source.trim(),
          count: 1,
          latestUrl: c.url,
          channel: c.channel,
          reliability: estimateSourceReliability(c.source),
          fromMonitor: Boolean(c.fromMonitor),
        });
      }
    }
  }
  const uniqueSources = Array.from(sourceMap.values()).sort((a, b) => b.count - a.count);

  // Locaties groeperen
  const locMap = new Map<string, SynthesizedLocation>();
  for (const e of entries) {
    if (!e.location || e.location === 'Locatie in bericht') continue;
    const key = e.location.toLowerCase();
    const cur = locMap.get(key);
    if (cur) {
      cur.count += 1;
      if (cur.precision !== 'exact' && e.locationPrecision === 'exact') {
        cur.precision = 'exact';
        cur.lat = e.lat;
        cur.lng = e.lng;
      }
    } else {
      locMap.set(key, {
        name: e.location,
        count: 1,
        lat: e.lat,
        lng: e.lng,
        precision: e.locationPrecision,
      });
    }
  }
  const detectedLocations = Array.from(locMap.values()).sort((a, b) => {
    if (a.precision === 'exact' && b.precision !== 'exact') return -1;
    if (b.precision === 'exact' && a.precision !== 'exact') return 1;
    return b.count - a.count;
  });

  // Actoren detecteren
  const actorCounts = new Map<string, number>();
  for (const e of entries) {
    const text = `${e.title} ${e.info}`;
    for (const actor of KNOWN_ACTORS) {
      if (actor.rx.test(text)) {
        actorCounts.set(actor.label, (actorCounts.get(actor.label) || 0) + 1);
      }
    }
  }
  const detectedActors = Array.from(actorCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  // PMESII verdeling
  const pmesiiCounts: Record<PmesiiDomain, number> = {
    P: 0,
    M: 0,
    E: 0,
    S: 0,
    I_infra: 0,
    I_info: 0,
  };
  for (const e of entries) {
    pmesiiCounts[e.pmesii] = (pmesiiCounts[e.pmesii] || 0) + 1;
  }

  // Samenvattingsfeiten: sorteer op bevestigingsgraad + betrouwbaarheid + versheid
  const rankedForSummary = [...entries].sort((a, b) => {
    const scoreA =
      a.confirmations.length * 10 +
      (a.reliability === 'high' ? 5 : a.reliability === 'medium' ? 2 : 0) +
      (a.fromMonitor ? 3 : 0);
    const scoreB =
      b.confirmations.length * 10 +
      (b.reliability === 'high' ? 5 : b.reliability === 'medium' ? 2 : 0) +
      (b.fromMonitor ? 3 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.timestamp - a.timestamp;
  });

  const summaryBullets: SynthesizedBullet[] = rankedForSummary.slice(0, 5).map((e) => ({
    text: e.title,
    date: e.date,
    time: e.time,
    location: e.location,
    source: e.primarySource,
    url: e.primaryUrl,
    confirmationsCount: e.confirmations.length,
  }));

  // Specifieke impact- en slachtofferfeiten extraheren
  const impactFacts: SynthesizedBullet[] = entries
    .filter((e) => IMPACT_FACT_RX.test(`${e.title} ${e.info}`))
    .slice(0, 5)
    .map((e) => ({
      text: e.info.length > e.title.length + 25 ? `${e.title} — ${e.info.slice(0, 170)}` : e.title,
      date: e.date,
      time: e.time,
      location: e.location,
      source: e.primarySource,
      url: e.primaryUrl,
      confirmationsCount: e.confirmations.length,
    }));

  const multiConfirmedCount = entries.filter((e) => e.confirmations.length >= 2).length;
  const lastEntry = entries[0] || null;
  const firstEntry = entries[entries.length - 1] || null;
  const primaryLocation = detectedLocations[0] || null;

  // Helder Nederlandstalig situatiebeeld (zonder LLM-hallucinatie, 100% gebaseerd op opgehaalde bronnen)
  let executiveLead = '';
  if (entries.length === 0) {
    executiveLead = `Geen openbare meldingen gevonden voor "${query}" binnen het gekozen tijdvenster. Verruim het tijdvenster naar 3d of 7d, of gebruik bredere kernwoorden.`;
  } else {
    const topDomains = PMESII_ORDER.filter((d) => pmesiiCounts[d] > 0)
      .sort((a, b) => pmesiiCounts[b] - pmesiiCounts[a])
      .slice(0, 2)
      .map((d) => PMESII_META[d].label);
    const locFragment = primaryLocation ? ` met zwaartepunt rond ${primaryLocation.name}` : '';
    const confirmFragment =
      multiConfirmedCount > 0
        ? `, waarvan ${multiConfirmedCount} ontwikkelingen door meerdere onafhankelijke bronnen zijn bevestigd`
        : '';
    const domainFragment = topDomains.length > 0 ? ` Belangrijkste dimensies: ${topDomains.join(' & ')}.` : '';
    executiveLead = `${entries.length} gebundelde meldingen uit ${uniqueSources.length} unieke bronnen${locFragment}${confirmFragment}. Laatste melding op ${lastEntry.date} om ${lastEntry.time}.${domainFragment}`;
  }

  const socialEntryCount = entries.filter(
    (e) => e.sourceType === 'social' || e.confirmations.some((c) => c.sourceType === 'social')
  ).length;

  return {
    query,
    window,
    totalRawHits: combined.length,
    monitorMatchCount: monitorHits.length,
    socialEntryCount,
    entries,
    uniqueSources,
    multiConfirmedCount,
    firstSeen: firstEntry ? { date: firstEntry.date, time: firstEntry.time, timestamp: firstEntry.timestamp } : null,
    lastUpdated: lastEntry ? { date: lastEntry.date, time: lastEntry.time, timestamp: lastEntry.timestamp } : null,
    summaryBullets,
    impactFacts,
    detectedLocations,
    detectedActors,
    pmesiiCounts,
    primaryLocation,
    executiveLead,
  };
}

export function evaluateFollowUpQuestion(
  question: string,
  entries: IncidentTimelineEntry[]
): IncidentFollowUpResult {
  const expanded = expandFollowUpQuestion(question);
  const askedAt = new Date().toLocaleTimeString('nl-NL', {
    timeZone: 'Europe/Amsterdam',
    hour: '2-digit',
    minute: '2-digit',
  });

  const scored = entries
    .map((entry) => {
      const hay = `${entry.title} ${entry.info} ${entry.location} ${entry.primarySource}`;
      let score = 0;
      for (const rx of expanded.focusPatterns) {
        if (rx.test(hay)) score += 4;
      }
      for (const term of [...expanded.nlTerms, ...expanded.enTerms]) {
        if (hay.toLowerCase().includes(term.toLowerCase())) score += 2;
      }
      if (score > 0 && entry.confirmations.length >= 2) score += 2;
      return { entry, score };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.entry.timestamp - a.entry.timestamp));

  const matches = scored.slice(0, 6).map((s) => s.entry);
  let summary = '';

  if (matches.length === 0) {
    summary = `In de huidige ${entries.length} verzamelde bronberichten zijn nog geen directe aanwijzingen gevonden voor "${question}". Probeer een ander tijdvenster of specifieker trefwoord.`;
  } else {
    const uniqueSrcNames = Array.from(new Set(matches.map((m) => m.primarySource))).slice(0, 4);
    summary = `${expanded.intentLabel}: ${matches.length} relevante meldingen gevonden (o.a. ${uniqueSrcNames.join(', ')}). Meest recente relevante ontwikkeling (${matches[0].date} ${matches[0].time}, ${matches[0].location}): ${matches[0].title}.`;
  }

  return {
    id: `fu_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    question,
    askedAt,
    expandedTerms: Array.from(new Set([...expanded.nlTerms, ...expanded.enTerms])).slice(0, 8),
    summary,
    matches,
  };
}

const EXTENDED_IMPACT_RX =
  /\b(\d+\s*(?:dod|gewond|slachtoffer|arrestat|aangehouden|verdacht|ontheem|evacu|raket|drone|luchtaanval|killed|dead|injured|wounded|casualt|arrested|detained|displaced)|doden|gewonden|slachtoffers|zwaargewond|om\s+het\s+leven|aangehouden|verdachte|opge[eë]ist|afgezet|afgesloten|blokkade|geblokkeerd|wegblokkade|traangas|branden|fakkels|brandstichting|ontruimd|evacuatie|noodbevel|stroomuitval|vluchten\s+geannuleerd|luchthaven|treinverkeer|wegen\s+dicht|schade|verwoest)\b/i;

const ACTOR_RESPONSE_RX =
  /\b(leger|laf|politie|veiligheidsdienst|regering|minister|burgemeester|autoriteiten|unifil|idf|defensie|marechaussee|me\b|traangas|ingrijp|arrestat|aangehouden|verklaar|statement|onderzoek|waarschuwt|opgeroepen)\b/i;

function pickDistinctEntries(
  list: IncidentTimelineEntry[],
  limit: number,
  similarityThreshold = 0.46
): IncidentTimelineEntry[] {
  const chosen: IncidentTimelineEntry[] = [];
  for (const item of list) {
    if (chosen.length >= limit) break;
    const isDup = chosen.some((c) => titleSimilarity(c.title, item.title) >= similarityThreshold);
    if (!isDup) chosen.push(item);
  }
  return chosen;
}

function ensureSentence(text: string): string {
  const clean = cleanDisplayText(text).replace(/^Foto's:\s*/i, '').trim();
  if (!clean) return '';
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

export function buildLocalOsintBriefing(
  dossier: SynthesizedIncidentDossier,
  fallbackReason?: string
): IncidentAiAnalysis {
  if (dossier.entries.length === 0) {
    const emptyText = `Voor "${dossier.query}" zijn binnen het gekozen tijdvenster (${dossier.window}) nog geen openbare berichten gevonden in de geraadpleegde nieuws- en socialbronnen. Verruim het tijdvenster naar 3 dagen of 7 dagen, of probeer een kortere zoekterm.`;
    return {
      mode: 'local',
      narrative: emptyText,
      summary: emptyText,
      keyFindings: [],
      casualtiesAndImpact: '',
      actorsAndStatus: '',
      uncertainties: '',
      suggestedQuestions: [
        'Wat is de laatste stand van zaken?',
        'Welke wegen of locaties zijn getroffen?',
        'Zijn er officiële verklaringen van autoriteiten?',
      ],
      groundingSources: [],
      generatedAt: Date.now(),
      fallbackReason,
    };
  }

  // Mapping van entry-ID naar het exacte bronnummer [1]..[18] in de bronnenlijst
  const sourceNumById = new Map<string, number>();
  dossier.entries.slice(0, 18).forEach((e, idx) => sourceNumById.set(e.id, idx + 1));
  const cite = (e: IncidentTimelineEntry): string => {
    const num = sourceNumById.get(e.id);
    return num ? ` [${num}]` : '';
  };

  // Rangschik meldingen op informatieve waarde: bevestigingen + versheid + betrouwbaarheid
  const ranked = [...dossier.entries].sort((a, b) => {
    const recencyBoostA = Date.now() - a.timestamp < 6 * 3600_000 ? 6 : Date.now() - a.timestamp < 24 * 3600_000 ? 3 : 0;
    const recencyBoostB = Date.now() - b.timestamp < 6 * 3600_000 ? 6 : Date.now() - b.timestamp < 24 * 3600_000 ? 3 : 0;
    const scoreA =
      a.confirmations.length * 9 +
      (a.reliability === 'high' ? 4 : a.reliability === 'medium' ? 2 : 0) +
      recencyBoostA +
      (a.sourceType === 'news' ? 2 : 0);
    const scoreB =
      b.confirmations.length * 9 +
      (b.reliability === 'high' ? 4 : b.reliability === 'medium' ? 2 : 0) +
      recencyBoostB +
      (b.sourceType === 'news' ? 2 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return b.timestamp - a.timestamp;
  });

  const distinctTop = pickDistinctEntries(ranked, 6, 0.42);
  const topLocs = dossier.detectedLocations.slice(0, 3).map((l) => l.name);
  const locPhrase = topLocs.length > 0 ? ` met het zwaartepunt rond ${topLocs.join(', ')}` : '';

  // Alinea 1: Wat speelt er nu (lopende tekst met bronnummers)
  const lead = distinctTop[0];
  const second = distinctTop[1];
  const p1Sentences: string[] = [
    `Op basis van ${dossier.entries.length} gebundelde meldingen uit ${dossier.uniqueSources.length} openbare bronnen speelt er rond "${dossier.query}" een actuele ontwikkeling${locPhrase}.`,
  ];
  if (lead) {
    const leadBody =
      lead.info && lead.info.length > lead.title.length + 25 ? lead.info : lead.title;
    p1Sentences.push(
      `De meest prominente recente melding (${lead.date} om ${lead.time}) beschrijft het volgende: ${ensureSentence(leadBody).replace(/\.$/, '')}${cite(lead)}.`
    );
  }
  if (second) {
    p1Sentences.push(
      `Aanvullende berichtgeving uit ${second.location} (${second.time}) meldt daarnaast: ${ensureSentence(second.title).replace(/\.$/, '')}${cite(second)}.`
    );
  }

  // Alinea 2: Impact, blokkades, slachtoffers en betrokken partijen
  const impactMatches = pickDistinctEntries(
    dossier.entries.filter((e) => EXTENDED_IMPACT_RX.test(`${e.title} ${e.info}`) && e.id !== lead?.id),
    2,
    0.45
  );
  const responseMatches = pickDistinctEntries(
    dossier.entries.filter(
      (e) =>
        ACTOR_RESPONSE_RX.test(`${e.title} ${e.info}`) &&
        e.id !== lead?.id &&
        !impactMatches.some((im) => im.id === e.id)
    ),
    2,
    0.45
  );

  const p2Sentences: string[] = [];
  if (impactMatches.length > 0) {
    p2Sentences.push(
      `Wat betreft de directe gevolgen op straat en infrastructuur melden bronnen onder meer: ${impactMatches
        .map((m) => `${ensureSentence(m.title).replace(/\.$/, '')}${cite(m)}`)
        .join(', en ')}.`
    );
  } else {
    p2Sentences.push(
      'In de tot nu toe binnengekomen meldingen worden nog geen bevestigde aantallen slachtoffers of grootschalige schade genoemd.'
    );
  }
  if (dossier.detectedActors.length > 0) {
    const actorNames = dossier.detectedActors.slice(0, 4).map((a) => a.name).join(', ');
    p2Sentences.push(`In de berichtgeving komen vooral ${actorNames} naar voren als betrokken partijen.`);
  }
  if (responseMatches.length > 0) {
    p2Sentences.push(
      `Over de reactie van autoriteiten en betrokken partijen wordt gemeld: ${ensureSentence(responseMatches[0].title).replace(/\.$/, '')}${cite(responseMatches[0])}.`
    );
  }

  // Alinea 3: Verificatiestatus & onzekerheden
  const unconfirmedSocial = dossier.entries.filter(
    (e) => e.sourceType === 'social' && e.confirmations.length === 1
  ).length;
  const p3Sentences: string[] = [];
  if (dossier.multiConfirmedCount > 0) {
    p3Sentences.push(
      `${dossier.multiConfirmedCount} ontwikkelingen in dit dossier worden door meerdere onafhankelijke bronnen tegelijk bevestigd.`
    );
  } else {
    p3Sentences.push(
      'Veel meldingen zijn nog afkomstig uit afzonderlijke bronnen, waardoor aanvullende verificatie via de links hieronder raadzaam blijft.'
    );
  }
  if (unconfirmedSocial > 0) {
    p3Sentences.push(
      `Daarnaast bevatten de resultaten ${unconfirmedSocial} snelle socialmediameldingen die mogelijk nog niet door persbureaus of officiële instanties zijn bevestigd.`
    );
  }

  const narrative = [p1Sentences.join(' '), p2Sentences.join(' '), p3Sentences.join(' ')]
    .filter(Boolean)
    .join('\n\n');

  const keyFindings = distinctTop.slice(0, 5).map((e) => {
    const numTag = cite(e);
    return `${e.date} ${e.time} (${e.location}): ${ensureSentence(e.title).replace(/\.$/, '')}${numTag}`;
  });

  const casualtiesAndImpact =
    impactMatches.length > 0
      ? impactMatches.map((e) => `${ensureSentence(e.title).replace(/\.$/, '')}${cite(e)}`).join(' ')
      : 'Geen bevestigde slachtofferaantallen of grootschalige schade gemeld in de huidige bronnen.';

  const actorsAndStatus = [
    dossier.detectedActors.length > 0
      ? `Betrokken partijen: ${dossier.detectedActors.slice(0, 4).map((a) => a.name).join(', ')}.`
      : '',
    responseMatches.length > 0
      ? `${ensureSentence(responseMatches[0].title).replace(/\.$/, '')}${cite(responseMatches[0])}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  const queryLower = dossier.query.toLowerCase();
  const isProtest = /\b(protest|demonstrat|blokkade|rellen|staking|opstand)\b/i.test(queryLower);
  const suggestedQuestions = isProtest
    ? [
        'Welke wegen, wijken of luchthavens zijn geblokkeerd?',
        'Hoe reageren het leger, de politie en de regering?',
        'Zijn er gewonden, arrestaties of slachtoffers gemeld?',
      ]
    : [
        'Zijn er slachtoffers, gewonden of evacuaties gemeld?',
        'Wie is verantwoordelijk of welke actoren zijn betrokken?',
        'Welke wegen, vluchten of infrastructuur zijn geraakt?',
      ];

  const groundingSources = distinctTop
    .filter((e) => Boolean(e.primaryUrl))
    .slice(0, 6)
    .map((e) => ({
      title: `${e.primarySource}: ${e.title.slice(0, 72)}`,
      url: e.primaryUrl,
    }));

  return {
    mode: 'local',
    narrative,
    summary: p1Sentences.join(' '),
    keyFindings,
    casualtiesAndImpact,
    actorsAndStatus,
    uncertainties: p3Sentences.join(' '),
    suggestedQuestions,
    groundingSources,
    generatedAt: Date.now(),
    fallbackReason,
  };
}

export function buildLocalFollowUpAnswer(
  question: string,
  evalResult: IncidentFollowUpResult,
  dossier: SynthesizedIncidentDossier
): string {
  const isLatestAsk = /\b(laatste|actueel|update|nu gaande|hoofdpunt|samenvat|overzicht|stand van zaken)\b/i.test(
    question
  );

  const sourceNumById = new Map<string, number>();
  dossier.entries.slice(0, 18).forEach((e, idx) => sourceNumById.set(e.id, idx + 1));
  const cite = (e: IncidentTimelineEntry): string => {
    const num = sourceNumById.get(e.id);
    return num ? ` [${num}]` : '';
  };

  const candidateMatches =
    evalResult.matches.length > 0
      ? evalResult.matches
      : isLatestAsk
        ? dossier.entries.slice(0, 5)
        : [];

  const distinct = pickDistinctEntries(candidateMatches, 4, 0.45);

  if (distinct.length === 0) {
    return `In de ${dossier.entries.length} verzamelde bronnen rond "${dossier.query}" zijn op dit moment nog geen concrete details gevonden die direct antwoord geven op "${question}". Verruim eventueel het tijdvenster naar 3 of 7 dagen, of stel de vraag met een specifieke plaatsnaam of organisatie.`;
  }

  const first = distinct[0];
  const rest = distinct.slice(1, 3);
  const parts: string[] = [
    `Volgens de meest recente relevante bron (${first.date} om ${first.time}, ${first.location}) geldt het volgende: ${ensureSentence(first.info.length > first.title.length + 25 ? first.info : first.title).replace(/\.$/, '')}${cite(first)}.`,
  ];
  if (rest.length > 0) {
    parts.push(
      `Andere bronnen vullen aan dat ${rest
        .map((m) => `${ensureSentence(m.title).replace(/\.$/, '')}${cite(m)}`)
        .join(', terwijl ')}.`
    );
  }
  return parts.join(' ');
}

export function formatDossierBriefingText(
  dossier: SynthesizedIncidentDossier,
  aiAnalysis?: IncidentAiAnalysis | null
): string {
  const lines: string[] = [];
  lines.push(`OSINT INCIDENTDOSSIER: ${dossier.query.toUpperCase()}`);
  lines.push(`Gegenereerd: ${new Date().toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' })} | Venster: ${dossier.window}`);
  if (aiAnalysis?.narrative || aiAnalysis?.summary) {
    lines.push('');
    lines.push('SAMENVATTING:');
    lines.push(aiAnalysis.narrative || aiAnalysis.summary);
  } else {
    lines.push(`Situatiebeeld: ${dossier.executiveLead}`);
  }
  lines.push('');

  if (dossier.detectedLocations.length > 0) {
    lines.push(
      `Locaties: ${dossier.detectedLocations
        .slice(0, 5)
        .map((l) => `${l.name} (${l.count}x)`)
        .join(', ')}`
    );
  }
  if (dossier.detectedActors.length > 0) {
    lines.push(
      `Betrokken actoren: ${dossier.detectedActors
        .slice(0, 6)
        .map((a) => a.name)
        .join(', ')}`
    );
  }
  lines.push('');
  lines.push('BELANGRIJKSTE MELDINGEN (DATUM · TIJD · PLAATS · INFORMATIE · BRON):');
  for (const e of dossier.entries.slice(0, 15)) {
    const confirmTag = e.confirmations.length > 1 ? ` [${e.confirmations.length} bronnen]` : '';
    lines.push(
      `- ${e.date} ${e.time} | ${e.location} | ${e.title}${confirmTag} (${e.primarySource}${e.primaryUrl ? ` — ${e.primaryUrl}` : ''})`
    );
  }
  return lines.join('\n');
}

function escapeCsvCell(val: string): string {
  const clean = (val || '').replace(/\r?\n/g, ' ').trim();
  const safe = /^[=+\-@\t\r]/.test(clean) ? `'${clean}` : clean;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function downloadDossierCsv(dossier: SynthesizedIncidentDossier): void {
  const header = [
    'Datum',
    'Tijd',
    'Plaats',
    'Categorie',
    'PMESII',
    'Titel',
    'Informatie',
    'Bevestigingen',
    'Primaire Bron',
    'Bron-URL',
  ];
  const rows = dossier.entries.map((e) => [
    e.date,
    e.time,
    e.location,
    CATEGORY_META[e.category]?.label || e.category,
    PMESII_META[e.pmesii]?.shortLabel || e.pmesii,
    e.title,
    e.info,
    String(e.confirmations.length),
    e.primarySource,
    e.primaryUrl,
  ]);
  const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(escapeCsvCell).join(';')).join('\n');
  const slug = dossier.query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  downloadTextFile(
    `osint-dossier-${slug || 'incident'}-${new Date().toISOString().slice(0, 10)}.csv`,
    csv,
    'text/csv;charset=utf-8'
  );
}
