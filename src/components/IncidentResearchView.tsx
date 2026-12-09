import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Check,
  Clock,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Globe,
  HelpCircle,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageSquareText,
  Pin,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  CATEGORY_META,
  PMESII_META,
  PMESII_ORDER,
  REGION_CONFIG,
  detectRegionAndLocation,
  formatRelativeAge,
  sanitizeExternalUrl,
} from '../data/osintConfig';
import type {
  DossierMapPoint,
  IncidentAiAnalysis,
  IncidentFollowUpResult,
  IncidentSearchHit,
  IncidentSearchWindow,
  ItemRegion,
  OsintItem,
  PinnedDossier,
  RegionId,
  ThemeMode,
} from '../types/osint';
import {
  requestIncidentAiAnalysis,
  requestIncidentAiFollowUp,
  searchIncidentWithFallback,
} from '../utils/clientFallback';
import { printBriefingAsPdf } from '../utils/exports';
import {
  buildLocalFollowUpAnswer,
  buildLocalOsintBriefing,
  downloadDossierCsv,
  evaluateFollowUpQuestion,
  expandFollowUpQuestion,
  formatDossierBriefingText,
  synthesizeIncidentDossier,
} from '../utils/incidentSynthesis';
import { IncidentMiniMap } from './IncidentMiniMap';
import { ActivitySparkChart, OsintVerifyBar } from './OsintWidgets';

const STORAGE_RECENT_QUERIES_KEY = 'osint_recent_incident_queries_v1';

const WINDOW_OPTIONS: Array<{ id: IncidentSearchWindow; label: string; desc: string }> = [
  { id: '6h', label: '6 uur', desc: 'Breaking / nu gaande' },
  { id: '24h', label: '24 uur', desc: 'Afgelopen etmaal' },
  { id: '3d', label: '3 dagen', desc: 'Lopend incident' },
  { id: '7d', label: '7 dagen', desc: 'Bredere tijdlijn' },
];

const EXAMPLE_CASES: Array<{ label: string; query: string; window: IncidentSearchWindow }> = [
  { label: 'Protesten Hezbollah Libanon', query: 'protesten Hezbollah Libanon', window: '3d' },
  { label: 'Aanslag ISIS Syrië', query: 'aanslag ISIS Syrië', window: '7d' },
  { label: 'Incident / aanslag Amsterdam', query: 'aanslag of schietpartij Amsterdam', window: '3d' },
  { label: 'Luchtaanval Oekraïne infrastructuur', query: 'luchtaanval Oekraïne energie infrastructuur', window: '24h' },
];

const DEFAULT_QUICK_FOLLOW_UPS: string[] = [
  'Zijn er slachtoffers of gewonden?',
  'Wie is verantwoordelijk of heeft het opgeëist?',
  'Welke wegen, vluchten of gebieden zijn afgesloten?',
  'Wat melden politie, leger of autoriteiten?',
  'Wat is de oorzaak of directe aanleiding?',
];

export interface IncidentResearchSeed {
  query: string;
  seedItem?: OsintItem | null;
  autoRunId: number;
}

interface IncidentResearchViewProps {
  theme: ThemeMode;
  monitorItems: OsintItem[];
  activeRegion: RegionId;
  seed: IncidentResearchSeed | null;
  pinnedDossiers: PinnedDossier[];
  onSavePinnedDossier: (dossier: PinnedDossier) => void;
  onRemovePinnedDossier: (id: string) => void;
  onUpdatePinnedNotes: (id: string, notes: string) => void;
  onPlotOnMainMap: (query: string, points: DossierMapPoint[]) => void;
  onBackToMonitor: () => void;
  onTrackAsLiveSource: (query: string) => void;
  onNotify: (text: string, tone?: 'info' | 'warn' | 'error') => void;
}

function detectTargetRegionFromQuery(query: string): { region: ItemRegion; label: string } | null {
  const q = query.toLowerCase();
  if (/\b(libanon|lebanon|beiroet|beirut|hezbollah|dahieh|sidon|tripoli|nabatieh|unifil)\b/.test(q)) {
    return { region: 'lebanon', label: 'Libanon' };
  }
  if (/\b(syri[eë]|syria|damascus|aleppo|idlib|raqqa|deir ez-zor|isis syri)\b/.test(q)) {
    return { region: 'syria', label: 'Syrië' };
  }
  if (/\b(irak|iraq|bagdad|baghdad|erbil|mosoel|mosul|basra)\b/.test(q)) {
    return { region: 'iraq', label: 'Irak' };
  }
  if (/\b(iran|teheran|tehran|isfahan|hormuz|irgc)\b/.test(q)) {
    return { region: 'iran', label: 'Iran' };
  }
  if (/\b(oekra[iï]ne|ukraine|kiev|kyiv|charkov|kharkiv|odessa|odesa|lviv|donbas)\b/.test(q)) {
    return { region: 'ukraine', label: 'Oekraïne' };
  }
  if (/\b(nederland|netherlands|amsterdam|rotterdam|den haag|utrecht|schiphol|eindhoven)\b/.test(q)) {
    return { region: 'netherlands', label: 'Nederland' };
  }
  return null;
}

function loadRecentQueries(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_RECENT_QUERIES_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.filter((q): q is string => typeof q === 'string' && q.trim().length > 1).slice(0, 6);
    }
  } catch {
    // negeer opslagfout
  }
  return [];
}

function saveRecentQuery(q: string): string[] {
  const clean = q.trim();
  const prev = loadRecentQueries().filter((x) => x.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...prev].slice(0, 6);
  try {
    localStorage.setItem(STORAGE_RECENT_QUERIES_KEY, JSON.stringify(next));
  } catch {
    // negeer
  }
  return next;
}

/** Render een tekstsegment met subtiele vetgedrukte termen en klikbare inline [1] bronverwijzingen */
function renderInlineWithCitations(
  segment: string,
  onClickCitation?: (num: number) => void,
  maxCitation = 18
) {
  const cleaned = segment.replace(/^#{1,3}\s+/gm, '');
  // Splits op [1], [2], [1, 3], [1][2]
  const parts = cleaned.split(/(\[\d+(?:\s*,\s*\d+)*\])/g);

  return parts.map((part, idx) => {
    const match = part.match(/^\[(\d+(?:\s*,\s*\d+)*)\]$/);
    if (match) {
      const nums = match[1]
        .split(',')
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= maxCitation);

      if (nums.length > 0) {
        return (
          <span key={`cit-${idx}`} className="inline-flex items-center gap-0.5 mx-0.5 align-baseline">
            {nums.map((num, nIdx) => (
              <button
                key={`c-${idx}-${nIdx}`}
                type="button"
                onClick={() => onClickCitation?.(num)}
                title={`Spring naar bron [${num}]`}
                className="inline-flex items-center justify-center rounded border border-sky-500/35 bg-sky-500/15 hover:bg-sky-500/30 px-1 py-0 text-[11px] font-mono font-semibold text-sky-300 leading-tight cursor-pointer transition-colors"
              >
                [{num}]
              </button>
            ))}
          </span>
        );
      }
    }

    // Verwerk eventuele **nadruk** en *cursief* netjes zonder raw sterretjes
    const styledParts = part.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*)/g);
    return (
      <span key={`txt-${idx}`}>
        {styledParts.map((bp, bIdx) => {
          if (bp.startsWith('**') && bp.endsWith('**') && bp.length > 4) {
            return (
              <strong key={bIdx} className="font-semibold text-slate-50">
                {bp.slice(2, -2)}
              </strong>
            );
          }
          if (bp.startsWith('*') && bp.endsWith('*') && bp.length > 2) {
            return (
              <em key={bIdx} className="italic text-slate-200">
                {bp.slice(1, -1)}
              </em>
            );
          }
          return bp.replace(/\*\*/g, '');
        })}
      </span>
    );
  });
}

/** Rustige, goed leesbare formatter voor lopende AI-tekst met klikbare [1] bronverwijzingen */
function FormattedAiProse({
  text,
  onClickCitation,
  maxCitation = 18,
  size = 'lg',
}: {
  text: string;
  onClickCitation?: (num: number) => void;
  maxCitation?: number;
  size?: 'lg' | 'md';
}) {
  const blocks = (text || '')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const textClass =
    size === 'lg'
      ? 'space-y-3.5 text-[14px] sm:text-[14.5px] text-slate-100 leading-[1.72]'
      : 'space-y-2.5 text-[13px] sm:text-[13.5px] text-slate-100 leading-[1.65]';

  return (
    <div className={textClass}>
      {blocks.map((block, bIdx) => {
        const lines = block
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const isBulletList = lines.length > 0 && lines.every((l) => /^[-*•]\s+/.test(l));
        if (isBulletList) {
          return (
            <ul key={bIdx} className="space-y-1.5 pl-4 list-disc marker:text-sky-400">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="text-slate-200">
                  {renderInlineWithCitations(line.replace(/^[-*•]\s+/, ''), onClickCitation, maxCitation)}
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={bIdx} className="text-slate-100 whitespace-pre-line">
            {renderInlineWithCitations(block, onClickCitation, maxCitation)}
          </p>
        );
      })}
    </div>
  );
}

export function IncidentResearchView({
  theme,
  monitorItems,
  activeRegion,
  seed,
  pinnedDossiers,
  onSavePinnedDossier,
  onRemovePinnedDossier,
  onUpdatePinnedNotes,
  onPlotOnMainMap,
  onBackToMonitor,
  onTrackAsLiveSource,
  onNotify,
}: IncidentResearchViewProps) {
  const [queryInput, setQueryInput] = useState(seed?.query || '');
  const [activeQuery, setActiveQuery] = useState(seed?.query || '');
  const [searchWindow, setSearchWindow] = useState<IncidentSearchWindow>('24h');
  const [activeSeedItem, setActiveSeedItem] = useState<OsintItem | null>(seed?.seedItem || null);
  const [activePinnedId, setActivePinnedId] = useState<string | null>(null);

  const [rawHits, setRawHits] = useState<IncidentSearchHit[]>([]);
  const [channelsUsed, setChannelsUsed] = useState<string[]>([]);
  const [effectiveQueries, setEffectiveQueries] = useState<string[]>([]);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [staticFallbackUsed, setStaticFallbackUsed] = useState(false);

  // Dossier tab-indeling: rustige hoofdpagina ('briefing') vs. volledige tabel & kaart ('details')
  const [dossierTab, setDossierTab] = useState<'briefing' | 'details'>('briefing');
  const [highlightedSourceNum, setHighlightedSourceNum] = useState<number | null>(null);
  const [showKeyFindings, setShowKeyFindings] = useState(false);

  // AI Samenvatting (Gemini + artikelcontext + live webverificatie)
  const [aiAnalysis, setAiAnalysis] = useState<IncidentAiAnalysis | null>(null);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState(false);

  // Vervolgvragen met direct lopend AI-antwoord
  const [followUpInput, setFollowUpInput] = useState('');
  const [isAskingFollowUp, setIsAskingFollowUp] = useState(false);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [followUpResults, setFollowUpResults] = useState<IncidentFollowUpResult[]>([]);

  // Tabelweergave filters & live dossier-volgen
  const [liveFollowEnabled, setLiveFollowEnabled] = useState(false);
  const [strictRegionOnly, setStrictRegionOnly] = useState(false);
  const [tableFilter, setTableFilter] = useState('');
  const [onlySocial, setOnlySocial] = useState(false);
  const [onlyMultiConfirmed, setOnlyMultiConfirmed] = useState(false);
  const [onlyMonitor, setOnlyMonitor] = useState(false);
  const [sortOrder, setSortOrder] = useState<'newest' | 'chronological'>('newest');
  const [copiedBriefing, setCopiedBriefing] = useState(false);
  const [recentQueries, setRecentQueries] = useState<string[]>(() => loadRecentQueries());

  const activePinnedRecord = useMemo(
    () =>
      pinnedDossiers.find(
        (d) =>
          d.id === activePinnedId ||
          (activeQuery.trim() && d.query.toLowerCase() === activeQuery.trim().toLowerCase())
      ) || null,
    [activePinnedId, activeQuery, pinnedDossiers]
  );

  const lastAutoRunRef = useRef<number>(0);
  const searchRunTokenRef = useRef<number>(0);
  const rawHitsRef = useRef<IncidentSearchHit[]>(rawHits);
  const highlightTimerRef = useRef<number | null>(null);
  rawHitsRef.current = rawHits;

  const handleJumpToCitation = useCallback((num: number) => {
    setDossierTab('briefing');
    setHighlightedSourceNum(num);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`incident-source-${num}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSourceNum(null);
    }, 2600);
  }, []);

  const runAiSummary = useCallback(
    async (
      targetQuery: string,
      targetWindow: IncidentSearchWindow,
      hitsList: IncidentSearchHit[],
      seedOverride: OsintItem | null,
      runToken: number,
      forceLocalOnly = false
    ) => {
      const snapshot = synthesizeIncidentDossier({
        query: targetQuery,
        rawHits: hitsList,
        monitorItems,
        seedItem: seedOverride,
        window: targetWindow,
      });

      if (forceLocalOnly) {
        if (searchRunTokenRef.current === runToken) {
          setAiAnalysis(
            buildLocalOsintBriefing(
              snapshot,
              'Statische weergave (GitHub Pages) — opgeschoonde bronnenbundeling actief.'
            )
          );
          setIsAnalyzingAi(false);
        }
        return;
      }

      // Toon direct een opgeschoonde voorlopige bundeling terwijl Gemini de volledige lopende tekst opstelt
      const previewBriefing = buildLocalOsintBriefing(snapshot);
      if (searchRunTokenRef.current === runToken) {
        setAiAnalysis(previewBriefing);
        setIsAnalyzingAi(true);
      }

      try {
        const analysis = await requestIncidentAiAnalysis({
          query: targetQuery,
          window: targetWindow,
          entries: snapshot.entries,
        });
        if (searchRunTokenRef.current === runToken) {
          setAiAnalysis({ ...analysis, mode: 'ai', fallbackReason: undefined });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        const reason = msg.includes('429')
          ? 'AI-limiet tijdelijk bereikt — opgeschoonde bronnenbundeling getoond.'
          : 'AI-samenvatting tijdelijk niet bereikbaar — opgeschoonde bronnenbundeling getoond.';
        if (searchRunTokenRef.current === runToken) {
          setAiAnalysis(buildLocalOsintBriefing(snapshot, reason));
        }
      } finally {
        if (searchRunTokenRef.current === runToken) {
          setIsAnalyzingAi(false);
        }
      }
    },
    [monitorItems]
  );

  const runIncidentSearch = useCallback(
    async (
      targetQuery: string,
      targetWindow: IncidentSearchWindow,
      seedItemOverride?: OsintItem | null,
      forceRefresh = false
    ) => {
      const clean = targetQuery.trim();
      if (clean.length < 2) {
        onNotify('Voer een duidelijke onderzoeksvraag of onderwerp in (minimaal 2 tekens).', 'warn');
        return;
      }

      const runToken = ++searchRunTokenRef.current;
      const resolvedSeed = seedItemOverride !== undefined ? seedItemOverride : activeSeedItem;

      setQueryInput(clean);
      setActiveQuery(clean);
      setDossierTab('briefing');
      setShowKeyFindings(false);
      setSearchError(null);
      setIsSearching(true);
      setFollowUpResults([]);
      if (seedItemOverride !== undefined) {
        setActiveSeedItem(seedItemOverride);
      }
      if (clean.toLowerCase() !== activeQuery.trim().toLowerCase()) {
        setRawHits([]);
      }

      // Bouw op t=0ms alvast een voorlopig beeld uit eventuele Monitor-meldingen
      const instantSnapshot = synthesizeIncidentDossier({
        query: clean,
        rawHits: [],
        monitorItems,
        seedItem: resolvedSeed,
        window: targetWindow,
      });
      if (instantSnapshot.entries.length > 0) {
        setAiAnalysis(buildLocalOsintBriefing(instantSnapshot));
      } else {
        setAiAnalysis(null);
      }

      setRecentQueries(saveRecentQuery(clean));

      let fetchedHits: IncidentSearchHit[] = [];
      let usedStatic = false;
      try {
        const res = await searchIncidentWithFallback({
          query: clean,
          window: targetWindow,
          regionHint: activeRegion,
          force: forceRefresh,
          onPartialHits: (partialHits, partialChannels) => {
            if (searchRunTokenRef.current !== runToken) return;
            setRawHits(partialHits);
            setChannelsUsed(partialChannels);
            const partialSnap = synthesizeIncidentDossier({
              query: clean,
              rawHits: partialHits,
              monitorItems,
              seedItem: resolvedSeed,
              window: targetWindow,
            });
            if (partialSnap.entries.length > 0) {
              setAiAnalysis(buildLocalOsintBriefing(partialSnap));
            }
          },
        });
        if (searchRunTokenRef.current !== runToken) return;
        fetchedHits = res.hits || [];
        usedStatic = Boolean(res.staticMode);
        setRawHits(fetchedHits);
        setChannelsUsed(res.channelsUsed || []);
        setEffectiveQueries(res.effectiveQueries || []);
        setLastFetchedAt(res.fetchedAt || Date.now());
        setStaticFallbackUsed(usedStatic);
      } catch (err) {
        if (searchRunTokenRef.current !== runToken) return;
        const msg = err instanceof Error ? err.message : 'Zoekopdracht tijdelijk onbereikbaar';
        setSearchError(msg);
        onNotify('Openbare bronnen reageren traag — monitorberichten worden gebundeld.', 'warn');
      } finally {
        if (searchRunTokenRef.current === runToken) {
          setIsSearching(false);
        }
      }

      // Direct daarna AI-samenvatting in lopende tekst opstellen
      if (searchRunTokenRef.current === runToken) {
        void runAiSummary(clean, targetWindow, fetchedHits, resolvedSeed, runToken, usedStatic);
      }
    },
    [activeQuery, activeRegion, activeSeedItem, monitorItems, onNotify, runAiSummary]
  );

  // Stil op de achtergrond bijwerken wanneer "Live volgen (60s)" actief is
  const refreshLiveDossierQuietly = useCallback(async () => {
    const clean = activeQuery.trim();
    if (!clean || isSearching) return;
    const runToken = searchRunTokenRef.current;
    try {
      const res = await searchIncidentWithFallback({
        query: clean,
        window: searchWindow,
        regionHint: activeRegion,
      });
      if (searchRunTokenRef.current !== runToken) return;
      const incoming = res.hits || [];
      const prevHits = rawHitsRef.current;
      const existingKeys = new Set(
        prevHits.map((h) => h.url || h.title.toLowerCase().slice(0, 60))
      );
      const novel = incoming.filter((h) => {
        const k = h.url || h.title.toLowerCase().slice(0, 60);
        return k && !existingKeys.has(k);
      });
      setLastFetchedAt(Date.now());
      if (novel.length > 0) {
        const merged = [...novel, ...prevHits].slice(0, 60);
        setRawHits(merged);
        setChannelsUsed((prev) => Array.from(new Set([...prev, ...(res.channelsUsed || [])])));
        onNotify(`+${novel.length} nieuwe update(s) gebundeld voor "${clean}".`, 'info');
        void runAiSummary(clean, searchWindow, merged, activeSeedItem, runToken, Boolean(res.staticMode));
      }
    } catch {
      // negeer tijdelijke achtergrondfout
    }
  }, [activeQuery, activeRegion, activeSeedItem, isSearching, onNotify, runAiSummary, searchWindow]);

  useEffect(() => {
    if (!liveFollowEnabled || !activeQuery.trim()) return;
    const timer = setInterval(() => {
      void refreshLiveDossierQuietly();
    }, 60_000);
    return () => clearInterval(timer);
  }, [activeQuery, liveFollowEnabled, refreshLiveDossierQuietly]);

  // Start direct een onderzoek als de gebruiker vanuit een monitorbericht op "Onderzoek" klikte
  useEffect(() => {
    if (!seed || seed.autoRunId === lastAutoRunRef.current) return;
    lastAutoRunRef.current = seed.autoRunId;
    setActiveSeedItem(seed.seedItem || null);
    if (seed.query.trim().length >= 2) {
      const defaultWin: IncidentSearchWindow = '3d';
      setSearchWindow(defaultWin);
      void runIncidentSearch(seed.query, defaultWin, seed.seedItem || null);
    }
  }, [seed, runIncidentSearch]);

  // Synthetiseer gestructureerde tabel uit live social/news hits + monitorberichten
  const dossier = useMemo(() => {
    if (!activeQuery.trim()) return null;
    return synthesizeIncidentDossier({
      query: activeQuery,
      rawHits,
      monitorItems,
      seedItem: activeSeedItem,
      window: searchWindow,
    });
  }, [activeQuery, rawHits, monitorItems, activeSeedItem, searchWindow]);

  // Genummerde topbronnen [1]..[18] — komen 1-op-1 overeen met inline bronverwijzingen [1], [2] in de AI-tekst
  const numberedSources = useMemo(() => {
    if (!dossier) return [];
    return dossier.entries.slice(0, 18);
  }, [dossier]);

  // Gerichte vervolgvraag: extra social/news zoekslag + direct lopend AI-antwoord met [1] bronverwijzingen
  const handleAskFollowUp = useCallback(
    async (questionText: string) => {
      const cleanQ = questionText.trim();
      if (!cleanQ || !activeQuery.trim() || isAskingFollowUp) return;

      setIsAskingFollowUp(true);
      setPendingQuestion(cleanQ);
      setFollowUpInput('');
      const expanded = expandFollowUpQuestion(cleanQ);

      let mergedHits = rawHits;
      try {
        const extraRes = await searchIncidentWithFallback({
          query: activeQuery,
          followUp: expanded.searchSuffix || cleanQ,
          window: searchWindow,
          regionHint: activeRegion,
        });
        if (extraRes.hits && extraRes.hits.length > 0) {
          const existingUrls = new Set(rawHits.map((h) => h.url));
          const novel = extraRes.hits.filter((h) => !h.url || !existingUrls.has(h.url));
          if (novel.length > 0) {
            mergedHits = [...novel, ...rawHits];
            setRawHits(mergedHits);
            setChannelsUsed((prev) => Array.from(new Set([...prev, ...(extraRes.channelsUsed || [])])));
            setLastFetchedAt(Date.now());
          }
        }
      } catch {
        // Ga door met reeds verzamelde dossierberichten + AI-verificatie
      }

      const freshDossier = synthesizeIncidentDossier({
        query: activeQuery,
        rawHits: mergedHits,
        monitorItems,
        seedItem: activeSeedItem,
        window: searchWindow,
      });

      const localEval = evaluateFollowUpQuestion(cleanQ, freshDossier.entries);
      const history = followUpResults
        .filter((f) => Boolean(f.aiAnswer))
        .slice(0, 5)
        .reverse()
        .map((f) => ({ question: f.question, answer: f.aiAnswer || f.summary }));

      let aiAnswer: string | undefined;
      let answerMode: 'ai' | 'local' = 'ai';
      let groundingSources = [] as Array<{ title: string; url: string }>;

      if (!staticFallbackUsed) {
        try {
          const aiRes = await requestIncidentAiFollowUp({
            query: activeQuery,
            question: cleanQ,
            window: searchWindow,
            entries: freshDossier.entries,
            history,
          });
          aiAnswer = aiRes.answer;
          answerMode = 'ai';
          groundingSources = aiRes.groundingSources;
        } catch {
          // Val terug op opgeschoonde bronnenbundeling
        }
      }

      if (!aiAnswer) {
        aiAnswer = buildLocalFollowUpAnswer(cleanQ, localEval, freshDossier);
        answerMode = 'local';
        groundingSources = localEval.matches
          .filter((m) => Boolean(m.primaryUrl))
          .slice(0, 5)
          .map((m) => ({
            title: `${m.primarySource}: ${m.title.slice(0, 72)}`,
            url: m.primaryUrl,
          }));
      }

      const combinedResult: IncidentFollowUpResult = {
        ...localEval,
        aiAnswer,
        answerMode,
        groundingSources,
      };

      setFollowUpResults((prev) => [combinedResult, ...prev].slice(0, 10));
      setPendingQuestion(null);
      setIsAskingFollowUp(false);
    },
    [activeQuery, activeRegion, activeSeedItem, followUpResults, isAskingFollowUp, monitorItems, rawHits, searchWindow, staticFallbackUsed]
  );

  const targetRegionInfo = useMemo(() => detectTargetRegionFromQuery(activeQuery), [activeQuery]);

  const regionFilteredEntries = useMemo(() => {
    if (!dossier) return [];
    if (!strictRegionOnly || !targetRegionInfo) return dossier.entries;
    return dossier.entries.filter((e) => {
      const det = detectRegionAndLocation(`${e.location} ${e.title} ${e.info}`, 'all');
      if (det && det.region === targetRegionInfo.region) return true;
      const hay = `${e.location} ${e.title} ${e.info}`.toLowerCase();
      return hay.includes(targetRegionInfo.label.toLowerCase());
    });
  }, [dossier, strictRegionOnly, targetRegionInfo]);

  const strictHiddenCount = dossier ? dossier.entries.length - regionFilteredEntries.length : 0;

  const visibleEntries = useMemo(() => {
    const q = tableFilter.trim().toLowerCase();
    const list = regionFilteredEntries.filter((e) => {
      if (onlySocial && e.sourceType !== 'social' && !e.confirmations.some((c) => c.sourceType === 'social')) {
        return false;
      }
      if (onlyMultiConfirmed && e.confirmations.length < 2) return false;
      if (onlyMonitor && !e.fromMonitor) return false;
      if (q) {
        const hay = `${e.title} ${e.info} ${e.location} ${e.primarySource} ${e.confirmations.map((c) => c.source).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return sortOrder === 'chronological' ? [...list].reverse() : list;
  }, [onlyMonitor, onlyMultiConfirmed, onlySocial, regionFilteredEntries, sortOrder, tableFilter]);

  const dossierMapPoints = useMemo<DossierMapPoint[]>(() => {
    return visibleEntries
      .filter((e): e is typeof e & { lat: number; lng: number } => typeof e.lat === 'number' && typeof e.lng === 'number')
      .slice(0, 35)
      .map((e) => ({
        id: e.id,
        title: e.title,
        location: e.location,
        lat: e.lat,
        lng: e.lng,
        date: e.date,
        time: e.time,
        source: e.primarySource,
        url: e.primaryUrl,
        category: e.category,
      }));
  }, [visibleEntries]);

  const handlePinCurrentDossier = useCallback(() => {
    if (!activeQuery.trim()) return;
    const now = Date.now();
    const id = activePinnedRecord?.id || `pin_${now}_${Math.random().toString(36).slice(2, 6)}`;
    const record: PinnedDossier = {
      id,
      title: activeQuery.trim(),
      query: activeQuery.trim(),
      window: searchWindow,
      regionHint: activeRegion,
      pinnedAt: activePinnedRecord?.pinnedAt || now,
      updatedAt: now,
      notes: activePinnedRecord?.notes || '',
      hits: rawHits.slice(0, 50),
      channelsUsed: channelsUsed.slice(0, 12),
      aiAnalysis,
      followUps: followUpResults.slice(0, 8),
    };
    onSavePinnedDossier(record);
    setActivePinnedId(id);
    onNotify(`Dossier "${record.title}" vastgepind onder Lopende Zaken.`, 'info');
  }, [
    activePinnedRecord,
    activeQuery,
    activeRegion,
    aiAnalysis,
    channelsUsed,
    followUpResults,
    onNotify,
    onSavePinnedDossier,
    rawHits,
    searchWindow,
  ]);

  const handleLoadPinnedDossier = useCallback(
    (pin: PinnedDossier) => {
      searchRunTokenRef.current++;
      setIsSearching(false);
      setIsAnalyzingAi(false);
      setSearchError(null);
      setDossierTab('briefing');
      setActivePinnedId(pin.id);
      setQueryInput(pin.query);
      setActiveQuery(pin.query);
      setSearchWindow(pin.window);
      setRawHits(pin.hits || []);
      setChannelsUsed(pin.channelsUsed || []);
      setAiAnalysis(pin.aiAnalysis || null);
      setFollowUpResults(pin.followUps || []);
      setLastFetchedAt(pin.updatedAt);
      setActiveSeedItem(null);
      onNotify(`Vastgepind dossier "${pin.title}" geopend.`, 'info');
    },
    [onNotify]
  );

  const handlePrintDossierPdf = useCallback(() => {
    if (!dossier) return;
    const sections = [];
    if (aiAnalysis) {
      sections.push({
        heading: 'Samenvatting & Situatiebeeld',
        body: aiAnalysis.narrative || aiAnalysis.summary,
        bullets: aiAnalysis.keyFindings.map((kf) => ({ text: kf })),
      });
    } else {
      sections.push({
        heading: 'Situatiebeeld',
        body: dossier.executiveLead,
      });
    }

    if (activePinnedRecord?.notes?.trim()) {
      sections.push({
        heading: 'Analistennotities',
        body: activePinnedRecord.notes.trim(),
      });
    }

    if (followUpResults.length > 0) {
      sections.push({
        heading: 'Beantwoorde vervolgvragen',
        bullets: followUpResults.slice(0, 6).map((fu) => ({
          label: `Vraag (${fu.askedAt}): ${fu.question} —`,
          text: (fu.aiAnswer || fu.summary).replace(/\*\*/g, ''),
        })),
      });
    }

    sections.push({
      heading: `Bronvermelding (${numberedSources.length} hoofdbronnen)`,
      bullets: numberedSources.map((e, i) => ({
        label: `[${i + 1}] ${e.date} ${e.time} · ${e.location}`,
        text: e.title,
        meta: `Bronnen: ${e.confirmations.map((c) => c.source).join(', ')}${e.primaryUrl ? ` · ${e.primaryUrl}` : ''}`,
      })),
    });

    const ok = printBriefingAsPdf({
      title: `OSINT Incidentdossier: ${dossier.query}`,
      subtitle: `Tijdvenster: ${searchWindow} · ${visibleEntries.length} meldingen uit ${dossier.uniqueSources.length} bronnen · Zwaartepunt: ${dossier.primaryLocation?.name || 'Onbepaald'}`,
      badge: 'OSINT INCIDENTDOSSIER',
      sections,
    });
    if (!ok) {
      onNotify('Printdialoog kon niet worden geopend door de browser.', 'warn');
    }
  }, [activePinnedRecord, aiAnalysis, dossier, followUpResults, numberedSources, onNotify, searchWindow, visibleEntries.length]);

  const handleCopyBriefing = useCallback(() => {
    if (!dossier) return;
    const text = formatDossierBriefingText(dossier, aiAnalysis);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopiedBriefing(true);
          onNotify('Incidentbriefing gekopieerd naar klembord.', 'info');
          setTimeout(() => setCopiedBriefing(false), 2200);
        })
        .catch(() => onNotify('Kopiëren naar klembord geblokkeerd door browser.', 'warn'));
    }
  }, [aiAnalysis, dossier, onNotify]);

  const suggestedFollowUps =
    aiAnalysis?.suggestedQuestions && aiAnalysis.suggestedQuestions.length > 0
      ? aiAnalysis.suggestedQuestions
      : DEFAULT_QUICK_FOLLOW_UPS.slice(0, 4);

  const mainNarrativeText = aiAnalysis?.narrative || aiAnalysis?.summary || '';
  const nowTs = Date.now();

  return (
    <div className="flex-1 overflow-y-auto bg-[#070B14] text-slate-100">
      {/* Subheader navigatie & snelle dossieracties */}
      <div className="sticky top-0 z-20 border-b border-slate-800 bg-[#0B1120]/95 backdrop-blur-sm px-4 lg:px-6 py-2.5">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToMonitor}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Live Monitor
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
                <h1 className="text-sm sm:text-base font-semibold tracking-tight text-slate-100 truncate">
                  Incident Onderzoeker
                </h1>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Onderzoeksvraag · Lopende AI-samenvatting uit alle bronnen · Directe bronvermelding ter verificatie
              </p>
            </div>
          </div>

          {dossier && dossier.entries.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handlePinCurrentDossier}
                title="Bewaar dit dossier onder Vastgepinde Lopende Zaken"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  activePinnedRecord
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                    : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                }`}
              >
                <Pin className="w-3.5 h-3.5 text-amber-400" />
                {activePinnedRecord ? 'Bijwerken' : 'Pin dossier'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLiveFollowEnabled((prev) => {
                    const next = !prev;
                    onNotify(
                      next
                        ? `Live volgen actief: "${activeQuery}" wordt elke 60s automatisch ververst.`
                        : 'Live volgen gepauzeerd.',
                      'info'
                    );
                    return next;
                  });
                }}
                title="Ververs dit dossier elke 60s automatisch"
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  liveFollowEnabled
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${liveFollowEnabled ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                {liveFollowEnabled ? 'Live: AAN' : 'Live volgen'}
              </button>
              <button
                type="button"
                onClick={handlePrintDossierPdf}
                title="Exporteer dit dossier als schone A4 Print / PDF briefing"
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Printer className="w-3.5 h-3.5 text-sky-400" />
                PDF
              </button>
              <button
                type="button"
                onClick={handleCopyBriefing}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
              >
                {copiedBriefing ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedBriefing ? 'Gekopieerd' : 'Kopieer'}
              </button>
              <button
                type="button"
                onClick={() => downloadDossierCsv(dossier)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => onTrackAsLiveSource(activeQuery)}
                className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-500 px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                title="Voeg dit onderwerp toe als live nieuwsbron op de Incidentenmonitor"
              >
                <Plus className="w-3.5 h-3.5" />
                Volg op Monitor
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 lg:px-6 py-5 space-y-5">
        {/* Vastgepinde Dossiers ("Lopende Zaken") */}
        {pinnedDossiers.length > 0 && (
          <section className="max-w-[980px] mx-auto rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Pin className="w-3.5 h-3.5 text-amber-400" />
                <span>Lopende Zaken ({pinnedDossiers.length})</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Klik om een opgeslagen dossier direct te heropenen
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {pinnedDossiers.map((pin) => {
                const isCurrent = activePinnedRecord?.id === pin.id;
                return (
                  <div
                    key={pin.id}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                      isCurrent
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-100'
                        : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadPinnedDossier(pin)}
                      className="text-left font-medium cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="truncate max-w-[220px]">{pin.title}</span>
                      <span className="font-mono tabular-nums text-[10px] text-slate-400">
                        ({pin.hits.length})
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onRemovePinnedDossier(pin.id);
                        if (activePinnedId === pin.id) setActivePinnedId(null);
                      }}
                      title="Verwijder uit Lopende Zaken"
                      className="text-slate-500 hover:text-red-400 cursor-pointer ml-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* STAP 1: ONDERZOEKSVRAAG / ONDERWERP */}
        <section className="max-w-[980px] mx-auto rounded-lg border border-slate-800 bg-[#0B1120] p-4 sm:p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider font-semibold text-sky-400">
              1 · Onderzoeksvraag of onderwerp
            </span>
            <span className="text-[11px] text-slate-500 hidden sm:inline">
              Stel een vraag of typ een gebeurtenis, regio of organisatie
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runIncidentSearch(queryInput, searchWindow, null);
            }}
            className="flex flex-col md:flex-row gap-2.5"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Bijv. Wat speelt er nu bij de protesten in Libanon? Of: aanslag Syrië, schietpartij Amsterdam..."
                className="w-full rounded-md border border-slate-700 bg-slate-950 pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div
                className="inline-flex rounded-md border border-slate-700 bg-slate-950 p-0.5"
                role="group"
                aria-label="Zoekvenster"
              >
                {WINDOW_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.desc}
                    onClick={() => {
                      setSearchWindow(opt.id);
                      if (activeQuery.trim().length >= 2) {
                        void runIncidentSearch(activeQuery, opt.id);
                      }
                    }}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer transition-colors ${
                      searchWindow === opt.id
                        ? 'bg-sky-600 text-white'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={isSearching || queryInput.trim().length < 2}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
              >
                {isSearching ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Onderzoeken...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Onderzoek
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Voorbeeld-casussen & recente dossiers */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mr-1">
                Voorbeelden:
              </span>
              {EXAMPLE_CASES.map((ex) => (
                <button
                  key={ex.query}
                  type="button"
                  onClick={() => {
                    setSearchWindow(ex.window);
                    void runIncidentSearch(ex.query, ex.window, null);
                  }}
                  className="rounded border border-slate-800 bg-slate-900/80 hover:border-sky-500/50 hover:text-sky-300 px-2 py-1 text-[11px] text-slate-300 cursor-pointer transition-colors"
                >
                  {ex.label}
                </button>
              ))}
            </div>

            {recentQueries.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold mr-1">
                  Recent:
                </span>
                {recentQueries.map((rq) => (
                  <button
                    key={rq}
                    type="button"
                    onClick={() => void runIncidentSearch(rq, searchWindow, null)}
                    className="text-[11px] text-slate-400 hover:text-sky-300 underline decoration-slate-700 underline-offset-2 cursor-pointer transition-colors"
                  >
                    {rq}
                  </button>
                ))}
              </div>
            )}
          </div>

          {activeSeedItem && (
            <div className="flex items-start justify-between gap-3 rounded-md border border-sky-500/30 bg-sky-950/20 px-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-sky-300">Gestart vanuit Live Monitor:</span>{' '}
                <span className="text-slate-200">{activeSeedItem.title}</span>
                <span className="text-slate-400">
                  {' '}
                  · {activeSeedItem.date} {activeSeedItem.time} · {activeSeedItem.location}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSeedItem(null)}
                className="text-[11px] text-slate-400 hover:text-slate-200 whitespace-nowrap cursor-pointer"
              >
                Loskoppelen
              </button>
            </div>
          )}
        </section>

        {/* Startscherm */}
        {!activeQuery && !isSearching && (
          <section className="max-w-[980px] mx-auto rounded-lg border border-slate-800 bg-[#0B1120] p-6 sm:p-8 text-center space-y-3">
            <div className="w-10 h-10 rounded-lg border border-sky-500/30 bg-sky-500/10 flex items-center justify-center mx-auto">
              <Sparkles className="w-5 h-5 text-sky-400" />
            </div>
            <h2 className="text-base font-semibold text-slate-100">
              Eén helder antwoord uit tientallen nieuws- en socialbronnen
            </h2>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl mx-auto leading-relaxed">
              Typ hierboven wat je wilt onderzoeken. De onderzoeker verzamelt en schoont actuele meldingen van
              internationale nieuwsmedia, Telegram-kanalen, X en Bluesky, vat het geheel samen in één leesbare
              Nederlandse tekst met klikbare bronnummers <span className="font-mono text-sky-300">[1]</span> en zet alle
              verifieerbare bronnen er direct onder.
            </p>
          </section>
        )}

        {/* Laadstatus bij eerste zoekslag */}
        {isSearching && !dossier?.entries.length && (
          <section className="max-w-[980px] mx-auto rounded-lg border border-slate-800 bg-[#0B1120] p-8 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 text-sky-400 animate-spin" />
            <div className="text-sm font-medium text-slate-200">
              Nieuwsmedia, Telegram, X en Bluesky worden doorzocht voor “{activeQuery}”...
            </div>
            <div className="text-xs text-slate-400">
              Direct daarna schrijft de AI één samenhangende Nederlandse samenvatting met bronvermelding.
            </div>
          </section>
        )}

        {searchError && (
          <div className="max-w-[980px] mx-auto rounded-md border border-amber-500/40 bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-2">
            <span>Melding: {searchError}</span>
            <button
              type="button"
              onClick={() => void runIncidentSearch(activeQuery, searchWindow)}
              className="inline-flex items-center gap-1 underline text-amber-300 hover:text-amber-200 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Opnieuw proberen
            </button>
          </div>
        )}

        {/* DOSSIER INHOUD */}
        {dossier && (
          <div className="space-y-5">
            {/* Overzichtelijke 2-tabs balk: Samenvatting & Bronnen (hoofdpagina) vs. Alle berichten & Kaart */}
            <div className="max-w-[980px] mx-auto flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDossierTab('briefing')}
                  className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    dossierTab === 'briefing'
                      ? 'bg-sky-600 text-white'
                      : 'border border-slate-800 bg-[#0B1120] text-slate-300 hover:text-slate-100 hover:border-slate-700'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Samenvatting &amp; Bronnen
                </button>
                <button
                  type="button"
                  onClick={() => setDossierTab('details')}
                  className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    dossierTab === 'details'
                      ? 'bg-sky-600 text-white'
                      : 'border border-slate-800 bg-[#0B1120] text-slate-300 hover:text-slate-100 hover:border-slate-700'
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  Onderliggende berichten &amp; Kaart
                  <span className="font-mono tabular-nums text-[11px] opacity-80">({dossier.entries.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                {lastFetchedAt && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Bijgewerkt {formatRelativeAge(lastFetchedAt)}
                  </span>
                )}
                <button
                  type="button"
                  disabled={isSearching || isAnalyzingAi}
                  onClick={() => void runIncidentSearch(activeQuery, searchWindow, undefined, true)}
                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isSearching || isAnalyzingAi ? 'animate-spin' : ''}`} />
                  Verversen
                </button>
              </div>
            </div>

            {/* =============================================================== */}
            {/* TAB 1: RUSTIGE 3-STAPS WEERGAVE (SAMENVATTING -> VERVOLG -> BRONNEN) */}
            {/* =============================================================== */}
            {dossierTab === 'briefing' && (
              <div className="max-w-[980px] mx-auto space-y-5">
                {/* STAP 2: LOPENDE AI-SAMENVATTING UIT ALLE BRONNEN */}
                <section className="rounded-lg border border-slate-800 bg-[#0B1120] overflow-hidden">
                  {/* Kop + compacte feitenregel */}
                  <div className="px-5 sm:px-6 py-4 border-b border-slate-800 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] uppercase tracking-wider font-semibold text-sky-400">
                          2 · Samenvatting uit alle bronnen
                        </span>
                        {aiAnalysis && (
                          <span
                            className={`text-[10.5px] font-medium rounded border px-1.5 py-0.5 whitespace-nowrap ${
                              aiAnalysis.mode === 'ai'
                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                            }`}
                          >
                            {aiAnalysis.mode === 'ai'
                              ? aiAnalysis.usedGrounding
                                ? 'AI-samenvatting · live geverifieerd'
                                : 'AI-samenvatting uit bronnen'
                              : 'Bronnenbundeling'}
                          </span>
                        )}
                      </div>

                      {aiAnalysis?.mode === 'local' && !staticFallbackUsed && !isAnalyzingAi && (
                        <button
                          type="button"
                          onClick={() =>
                            void runAiSummary(
                              activeQuery,
                              searchWindow,
                              rawHits,
                              activeSeedItem,
                              searchRunTokenRef.current,
                              false
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 px-2 py-0.5 text-[11px] font-medium text-sky-300 cursor-pointer transition-colors"
                        >
                          <Sparkles className="w-3 h-3" />
                          Opnieuw met AI
                        </button>
                      )}
                    </div>

                    <h2 className="text-base sm:text-lg font-semibold text-slate-50 leading-snug">
                      {dossier.query}
                    </h2>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 tabular-nums">
                      <span>
                        <strong className="text-slate-200 font-medium">{dossier.entries.length}</strong> meldingen uit{' '}
                        <strong className="text-slate-200 font-medium">{dossier.uniqueSources.length}</strong> bronnen
                      </span>
                      {dossier.socialEntryCount > 0 && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>{dossier.socialEntryCount} social / Telegram</span>
                        </>
                      )}
                      {dossier.primaryLocation && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>
                            Zwaartepunt: <strong className="text-slate-200 font-medium">{dossier.primaryLocation.name}</strong>
                          </span>
                        </>
                      )}
                      {dossier.lastUpdated && (
                        <>
                          <span className="text-slate-600">·</span>
                          <span>
                            Laatste melding: {dossier.lastUpdated.date} {dossier.lastUpdated.time}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Lopende Nederlandse tekst */}
                  <div className="p-5 sm:p-6 space-y-5">
                    {isSearching && (
                      <div className="rounded-md border border-sky-500/30 bg-sky-950/20 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-sky-200">
                        <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
                        <span>Actuele berichten van nieuwsmedia, Telegram, X en Bluesky worden opgehaald...</span>
                      </div>
                    )}

                    {!isSearching && isAnalyzingAi && (
                      <div className="rounded-md border border-sky-500/30 bg-sky-950/20 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-sky-200">
                        <Loader2 className="w-3.5 h-3.5 text-sky-400 animate-spin shrink-0" />
                        <span>AI-analist schrijft een samenhangende Nederlandse samenvatting uit alle bronnen...</span>
                      </div>
                    )}

                    {aiAnalysis?.fallbackReason && !isAnalyzingAi && (
                      <div className="rounded-md border border-amber-500/30 bg-amber-950/20 px-3.5 py-2 text-xs text-amber-200 flex items-center gap-2">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>{aiAnalysis.fallbackReason}</span>
                      </div>
                    )}

                    {mainNarrativeText ? (
                      <FormattedAiProse
                        text={mainNarrativeText}
                        onClickCitation={handleJumpToCitation}
                        maxCitation={numberedSources.length}
                        size="lg"
                      />
                    ) : (
                      !isSearching &&
                      !isAnalyzingAi && (
                        <p className="text-sm text-slate-300 leading-relaxed">{dossier.executiveLead}</p>
                      )
                    )}

                    {/* Optionele inklapbare kernpunten — houdt de lopende tekst rustig als hoofdweergave */}
                    {aiAnalysis && aiAnalysis.keyFindings.length > 0 && (
                      <div className="pt-3 border-t border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => setShowKeyFindings((v) => !v)}
                          className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                        >
                          {showKeyFindings
                            ? 'Verberg losse kernpunten'
                            : `Toon ${aiAnalysis.keyFindings.length} korte kernpunten`}
                        </button>
                        {showKeyFindings && (
                          <ul className="mt-2.5 space-y-1.5 pl-4 list-disc marker:text-sky-400 text-[13px] text-slate-200 leading-relaxed">
                            {aiAnalysis.keyFindings.map((kf, idx) => (
                              <li key={idx}>
                                {renderInlineWithCitations(kf, handleJumpToCitation, numberedSources.length)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                </section>

                {/* AANVULLENDE VRAAG STELLEN (DIRECT ONDER DE SAMENVATTING) */}
                <section className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 sm:p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquareText className="w-4 h-4 text-sky-400 shrink-0" />
                      <h3 className="text-sm font-semibold text-slate-100">Aanvullende vraag stellen</h3>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Vraag door op details — antwoord in lopende tekst met bronverwijzingen
                    </span>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleAskFollowUp(followUpInput);
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      type="text"
                      value={followUpInput}
                      onChange={(e) => setFollowUpInput(e.target.value)}
                      placeholder="Bijv. Welke wegen zijn geblokkeerd? Zijn er slachtoffers? Hoe reageert de regering?"
                      className="flex-1 rounded-md border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isAskingFollowUp || followUpInput.trim().length < 2}
                      className="inline-flex items-center justify-center gap-1.5 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {isAskingFollowUp ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Beantwoorden...
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          Vraag stellen
                        </>
                      )}
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 mr-1 inline-flex items-center gap-1">
                      <HelpCircle className="w-3 h-3" />
                      Suggesties:
                    </span>
                    {suggestedFollowUps.slice(0, 4).map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={isAskingFollowUp}
                        onClick={() => void handleAskFollowUp(q)}
                        className="rounded border border-slate-800 bg-slate-900 hover:border-sky-500/50 hover:text-sky-300 disabled:opacity-50 px-2.5 py-1 text-[11px] text-slate-300 cursor-pointer transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>

                  {isAskingFollowUp && pendingQuestion && (
                    <div className="rounded-md border border-sky-500/35 bg-sky-950/20 p-3 flex items-center gap-2.5 text-xs text-sky-200">
                      <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                      <span>Beantwoordt “{pendingQuestion}” op basis van het dossier en aanvullende bronnen...</span>
                    </div>
                  )}

                  {followUpResults.length > 0 && (
                    <div className="space-y-3 pt-2 border-t border-slate-800">
                      {followUpResults.map((fu) => (
                        <article
                          key={fu.id}
                          className="rounded-md border border-slate-700/80 bg-slate-950/75 overflow-hidden"
                        >
                          <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/60 flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-sky-300">{fu.question}</div>
                            <span className="text-[11px] text-slate-500 tabular-nums shrink-0">{fu.askedAt}</span>
                          </div>
                          <div className="p-4 space-y-3">
                            <FormattedAiProse
                              text={fu.aiAnswer || fu.summary}
                              onClickCitation={handleJumpToCitation}
                              maxCitation={numberedSources.length}
                              size="md"
                            />
                            {fu.groundingSources && fu.groundingSources.length > 0 && (
                              <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                                <span className="text-slate-500 font-semibold">Bronnen:</span>
                                {fu.groundingSources.map((gs, idx) => {
                                  const safe = sanitizeExternalUrl(gs.url);
                                  if (!safe) return null;
                                  return (
                                    <a
                                      key={`${fu.id}-gs-${idx}`}
                                      href={safe}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline"
                                    >
                                      <span>{gs.title}</span>
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    </a>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>

                {/* STAP 3: GENUMMERDE BRONVERMELDING TER VERIFICATIE */}
                <section className="rounded-lg border border-slate-800 bg-[#0B1120] overflow-hidden">
                  <div className="px-5 sm:px-6 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] uppercase tracking-wider font-semibold text-sky-400">
                        3 · Bronvermelding ter verificatie
                      </span>
                      <p className="text-xs text-slate-400 mt-0.5">
                        De nummers <span className="font-mono text-sky-300">[1]</span>–
                        <span className="font-mono text-sky-300">[{numberedSources.length || 1}]</span> verwijzen direct
                        naar de citaten in de samenvatting hierboven.
                      </p>
                    </div>
                    {dossier.entries.length > numberedSources.length && (
                      <button
                        type="button"
                        onClick={() => setDossierTab('details')}
                        className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer whitespace-nowrap"
                      >
                        Alle {dossier.entries.length} meldingen bekijken →
                      </button>
                    )}
                  </div>

                  {numberedSources.length === 0 ? (
                    <div className="p-6 text-xs text-slate-400 text-center">
                      Nog geen bronnen gevonden binnen het gekozen tijdvenster ({searchWindow}). Probeer een ruimer
                      tijdvenster zoals{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setSearchWindow('7d');
                          void runIncidentSearch(activeQuery, '7d');
                        }}
                        className="text-sky-400 underline cursor-pointer"
                      >
                        7 dagen
                      </button>
                      .
                    </div>
                  ) : (
                    <ol className="divide-y divide-slate-800/80">
                      {numberedSources.map((entry, idx) => {
                        const num = idx + 1;
                        const isHighlighted = highlightedSourceNum === num;
                        const safePrimaryUrl = sanitizeExternalUrl(entry.primaryUrl);
                        const isSocialEntry =
                          entry.sourceType === 'social' || entry.confirmations.some((c) => c.sourceType === 'social');
                        const extraConfirmations = entry.confirmations.slice(1, 4);

                        return (
                          <li
                            key={entry.id}
                            id={`incident-source-${num}`}
                            className={`px-5 sm:px-6 py-3.5 transition-colors ${
                              isHighlighted
                                ? 'bg-sky-500/15 ring-1 ring-inset ring-sky-400/60'
                                : 'hover:bg-slate-900/45'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <span
                                className={`mt-0.5 inline-flex items-center justify-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold shrink-0 tabular-nums ${
                                  isHighlighted
                                    ? 'border-sky-400 bg-sky-500/30 text-white'
                                    : 'border-slate-700 bg-slate-900 text-sky-300'
                                }`}
                              >
                                [{num}]
                              </span>

                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <div className="text-[13px] font-medium text-slate-100 leading-snug">
                                    {safePrimaryUrl ? (
                                      <a
                                        href={safePrimaryUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="hover:text-sky-300 hover:underline transition-colors"
                                      >
                                        {entry.title}
                                      </a>
                                    ) : (
                                      entry.title
                                    )}
                                  </div>

                                  {safePrimaryUrl && (
                                    <a
                                      href={safePrimaryUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 hover:border-sky-500/50 hover:text-sky-300 px-2 py-0.5 text-[11px] font-medium text-slate-300 whitespace-nowrap shrink-0 transition-colors"
                                    >
                                      Open bron
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] text-slate-400 tabular-nums">
                                  <span className="font-medium text-slate-200">{entry.primarySource}</span>
                                  <span>·</span>
                                  <span className={isSocialEntry ? 'text-amber-400' : 'text-slate-400'}>
                                    {isSocialEntry ? 'Social / OSINT' : 'Nieuwsbron'}
                                  </span>
                                  <span>·</span>
                                  <span>
                                    {entry.date} {entry.time}
                                  </span>
                                  {entry.location && entry.location !== 'Onbepaald' && (
                                    <>
                                      <span>·</span>
                                      <span>{entry.location}</span>
                                    </>
                                  )}
                                  {entry.origTitle && (
                                    <>
                                      <span>·</span>
                                      <span
                                        className="text-slate-500"
                                        title={`Originele titel (${entry.origLang.toUpperCase()}): ${entry.origTitle}`}
                                      >
                                        Vertaald uit {entry.origLang.toUpperCase()}
                                      </span>
                                    </>
                                  )}
                                </div>

                                {extraConfirmations.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-emerald-400/90">
                                    <span>Ook bevestigd door:</span>
                                    {extraConfirmations.map((c, cIdx) => {
                                      const cUrl = sanitizeExternalUrl(c.url);
                                      return cUrl ? (
                                        <a
                                          key={`${entry.id}-ec-${cIdx}`}
                                          href={cUrl}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-0.5 text-sky-400 hover:underline"
                                        >
                                          {c.source}
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </a>
                                      ) : (
                                        <span key={`${entry.id}-ec-${cIdx}`} className="text-slate-300">
                                          {c.source}
                                        </span>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {/* Aanvullende live webverificatie-bronnen uit Gemini Grounding */}
                  {aiAnalysis && aiAnalysis.groundingSources.length > 0 && (
                    <div className="px-5 sm:px-6 py-3.5 border-t border-slate-800 bg-slate-950/40 space-y-1.5">
                      <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                        Aanvullend geraadpleegde webbronnen bij verificatie ({aiAnalysis.groundingSources.length})
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
                        {aiAnalysis.groundingSources.map((gs, idx) => {
                          const safe = sanitizeExternalUrl(gs.url);
                          if (!safe) return null;
                          return (
                            <a
                              key={`${safe}-${idx}`}
                              href={safe}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline"
                            >
                              <span>{gs.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Voettekst naar gedetailleerde tabel & kaart */}
                  {dossier.entries.length > 0 && (
                    <div className="px-5 sm:px-6 py-3 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">
                        Wil je filteren op social media, tijdslijn, kaartlocaties of verificatietools?
                      </span>
                      <button
                        type="button"
                        onClick={() => setDossierTab('details')}
                        className="inline-flex items-center gap-1.5 font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        Open alle {dossier.entries.length} berichten &amp; dossierkaart →
                      </button>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* =============================================================== */}
            {/* TAB 2: ALLE ONDERLIGGENDE BERICHTEN, FILTERS & DOSSIERKAART      */}
            {/* =============================================================== */}
            {dossierTab === 'details' && (
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                {/* Linker hoofdkolom (8/12): Gestructureerde incident-tabel */}
                <div className="xl:col-span-8 space-y-5 min-w-0">
                  <section className="rounded-lg border border-slate-800 bg-[#0B1120] overflow-hidden">
                    <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                      <div>
                        <h2 className="text-sm font-semibold text-slate-100">
                          Alle onderliggende berichten ({visibleEntries.length})
                        </h2>
                        <p className="text-[11px] text-slate-400">
                          Datum · Tijd (NL) · Plaats · Informatie · Bron &amp; Verificatie
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="relative">
                          <Filter className="w-3 h-3 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={tableFilter}
                            onChange={(e) => setTableFilter(e.target.value)}
                            placeholder="Filter in dossier..."
                            className="w-36 sm:w-44 rounded border border-slate-700 bg-slate-950 pl-7 pr-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setOnlySocial((v) => !v)}
                          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            onlySocial
                              ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          <Zap className="w-3 h-3 text-amber-400" />
                          Social ({dossier.socialEntryCount})
                        </button>
                        {targetRegionInfo && (
                          <button
                            type="button"
                            onClick={() => setStrictRegionOnly((v) => !v)}
                            title={`Focus strikt op ${targetRegionInfo.label}`}
                            className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                              strictRegionOnly
                                ? 'border-purple-500/60 bg-purple-500/20 text-purple-200'
                                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            <MapPin className="w-3 h-3 text-purple-400" />
                            Alleen {targetRegionInfo.label}
                            {strictRegionOnly && strictHiddenCount > 0 ? ` (-${strictHiddenCount})` : ''}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setOnlyMultiConfirmed((v) => !v)}
                          className={`rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            onlyMultiConfirmed
                              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Meervoudig bevestigd
                        </button>
                        <button
                          type="button"
                          onClick={() => setOnlyMonitor((v) => !v)}
                          className={`rounded border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                            onlyMonitor
                              ? 'border-sky-500/50 bg-sky-500/15 text-sky-300'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Monitor
                        </button>
                        <button
                          type="button"
                          onClick={() => setSortOrder((s) => (s === 'newest' ? 'chronological' : 'newest'))}
                          className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-300 whitespace-nowrap cursor-pointer"
                        >
                          <ArrowUpDown className="w-3 h-3" />
                          {sortOrder === 'newest' ? 'Nieuwste' : 'Chronologisch'}
                        </button>
                      </div>
                    </div>

                    {visibleEntries.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-400">
                        Geen meldingen binnen de huidige filterinstellingen. Verruim het tijdvenster (bijv. naar{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setSearchWindow('7d');
                            void runIncidentSearch(activeQuery, '7d');
                          }}
                          className="text-sky-400 underline cursor-pointer"
                        >
                          7 dagen
                        </button>
                        ) of wis een filter.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="border-b border-slate-800 bg-slate-950/60 text-[11px] uppercase tracking-wider text-slate-400">
                              <th className="py-2.5 pl-4 pr-3 font-semibold whitespace-nowrap">Datum · Tijd</th>
                              <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Plaats</th>
                              <th className="py-2.5 px-3 font-semibold">Informatie</th>
                              <th className="py-2.5 pl-3 pr-4 font-semibold whitespace-nowrap">Bron &amp; Verificatie</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-800/80 text-xs">
                            {visibleEntries.map((entry) => {
                              const isFresh = nowTs - entry.timestamp < 90 * 60_000;
                              const isSocialEntry =
                                entry.sourceType === 'social' ||
                                entry.confirmations.some((c) => c.sourceType === 'social');
                              const catMeta = CATEGORY_META[entry.category];
                              const pmesiiMeta = PMESII_META[entry.pmesii];
                              const mapsUrl =
                                entry.lat !== undefined && entry.lng !== undefined
                                  ? `https://www.google.com/maps?q=${entry.lat.toFixed(4)},${entry.lng.toFixed(4)}`
                                  : null;

                              return (
                                <tr key={entry.id} className="hover:bg-slate-900/50 transition-colors align-top">
                                  <td className="py-3 pl-4 pr-3 whitespace-nowrap tabular-nums">
                                    <div className="font-medium text-slate-200">{entry.date}</div>
                                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                      <span>{entry.time}</span>
                                      {isFresh && (
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                          VERS
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td className="py-3 px-3 whitespace-nowrap">
                                    <div className="font-medium text-slate-200 flex items-center gap-1">
                                      <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                                      <span>{entry.location}</span>
                                    </div>
                                    {mapsUrl && (
                                      <a
                                        href={mapsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[11px] text-sky-400 hover:text-sky-300 hover:underline inline-flex items-center gap-0.5 mt-0.5"
                                      >
                                        Kaart
                                        <ExternalLink className="w-2.5 h-2.5" />
                                      </a>
                                    )}
                                  </td>

                                  <td className="py-3 px-3 min-w-[260px]">
                                    <div className="font-semibold text-slate-100 leading-snug">{entry.title}</div>
                                    {entry.info && entry.info.toLowerCase() !== entry.title.toLowerCase() && (
                                      <p className="mt-1 text-[11px] text-slate-400 leading-relaxed line-clamp-3">
                                        {entry.info}
                                      </p>
                                    )}
                                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                      {isSocialEntry && (
                                        <>
                                          <span className="text-amber-400 font-semibold">Social / OSINT</span>
                                          <span>·</span>
                                        </>
                                      )}
                                      <span className={catMeta?.textClass || 'text-slate-400'}>
                                        {catMeta?.shortLabel || entry.category}
                                      </span>
                                      <span>·</span>
                                      <span>{pmesiiMeta?.shortLabel || entry.pmesii}</span>
                                      {entry.fromMonitor && (
                                        <>
                                          <span>·</span>
                                          <span className="text-sky-400 font-medium">Live Monitor</span>
                                        </>
                                      )}
                                      {entry.origTitle && (
                                        <>
                                          <span>·</span>
                                          <span className="text-slate-500" title={`Origineel: ${entry.origTitle}`}>
                                            Vertaald ({entry.origLang.toUpperCase()})
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    {entry.lat !== undefined && entry.lng !== undefined && (
                                      <div className="mt-1.5">
                                        <OsintVerifyBar
                                          lat={entry.lat}
                                          lng={entry.lng}
                                          title={entry.origTitle || entry.title}
                                          location={entry.location}
                                          compact
                                        />
                                      </div>
                                    )}
                                  </td>

                                  <td className="py-3 pl-3 pr-4 min-w-[175px]">
                                    <div className="space-y-1">
                                      {entry.confirmations.slice(0, 4).map((conf, idx) => {
                                        const safeHref = sanitizeExternalUrl(conf.url);
                                        return (
                                          <div key={`${entry.id}-c-${idx}`} className="flex items-center gap-1.5">
                                            {safeHref ? (
                                              <a
                                                href={safeHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 hover:underline font-medium break-words"
                                              >
                                                <span>{conf.source}</span>
                                                <ExternalLink className="w-3 h-3 shrink-0" />
                                              </a>
                                            ) : (
                                              <span className="text-slate-300 font-medium">{conf.source}</span>
                                            )}
                                          </div>
                                        );
                                      })}
                                      {entry.confirmations.length >= 2 && (
                                        <div className="text-[11px] text-emerald-400 font-medium">
                                          {entry.confirmations.length} onafhankelijke bronnen
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>

                {/* Rechter context- & verificatiekolom (4/12) */}
                <aside className="xl:col-span-4 space-y-5">
                  <ActivitySparkChart
                    timestamps={visibleEntries.map((e) => e.timestamp)}
                    label="Meldingen in dossier (laatste 24u)"
                  />

                  <section className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MapIcon className="w-4 h-4 text-sky-400" />
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                          Dossierkaart ({dossierMapPoints.length} punten)
                        </h3>
                      </div>
                      {dossierMapPoints.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPlotOnMainMap(activeQuery, dossierMapPoints)}
                          className="inline-flex items-center gap-1 rounded border border-purple-500/50 bg-purple-500/15 hover:bg-purple-500/25 px-2 py-1 text-[11px] font-semibold text-purple-200 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <MapPin className="w-3 h-3" />
                          Toon op hoofdkaart
                        </button>
                      )}
                    </div>

                    {dossierMapPoints.length > 0 ? (
                      <IncidentMiniMap points={dossierMapPoints} theme={theme} />
                    ) : (
                      <p className="text-xs text-slate-400">
                        Nog geen geo-gelokaliseerde meldingen in dit dossier om op de kaart te plotten.
                      </p>
                    )}
                  </section>

                  {activePinnedRecord && (
                    <section className="rounded-lg border border-amber-500/30 bg-[#0B1120] p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                          Analistennotities (opgeslagen)
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {REGION_CONFIG[activePinnedRecord.regionHint || 'all']?.shortLabel}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        value={activePinnedRecord.notes}
                        onChange={(e) => onUpdatePinnedNotes(activePinnedRecord.id, e.target.value)}
                        placeholder="Noteer eigen bevindingen, opvolgacties of verificatiestatus..."
                        className="w-full rounded-md border border-slate-800 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500/60 focus:outline-none"
                      />
                    </section>
                  )}

                  {/* Actoren & PMESII overzicht */}
                  {(dossier.detectedActors.length > 0 || dossier.entries.length > 0) && (
                    <section className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 space-y-2.5 text-xs">
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Actoren &amp; PMESII-verdeling
                      </div>
                      {dossier.detectedActors.length > 0 && (
                        <div className="text-slate-300 leading-relaxed">
                          <span className="text-slate-500 mr-1.5">Actoren:</span>
                          {dossier.detectedActors.map((a) => `${a.name} (${a.count})`).join(' · ')}
                        </div>
                      )}
                      <div className="text-slate-400 tabular-nums leading-relaxed">
                        <span className="text-slate-500 mr-1.5">PMESII:</span>
                        {PMESII_ORDER.filter((d) => dossier.pmesiiCounts[d] > 0)
                          .map((d) => `${PMESII_META[d].label} ${dossier.pmesiiCounts[d]}`)
                          .join(' · ') || '—'}
                      </div>
                    </section>
                  )}

                  <section className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-sky-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Gedetecteerde locaties ({dossier.detectedLocations.length})
                      </h3>
                    </div>

                    {dossier.detectedLocations.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        Nog geen specifieke plaatsnamen herkend in de opgehaalde berichten.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-800/80">
                        {dossier.detectedLocations.slice(0, 8).map((loc) => (
                          <div key={loc.name} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-100 truncate">{loc.name}</div>
                              <div className="text-[11px] text-slate-400 tabular-nums">
                                {loc.count} {loc.count === 1 ? 'vermelding' : 'vermeldingen'}
                              </div>
                            </div>
                            {loc.lat !== undefined && loc.lng !== undefined && (
                              <div className="flex items-center gap-2 text-[11px] shrink-0">
                                <a
                                  href={`https://www.google.com/maps?q=${loc.lat.toFixed(4)},${loc.lng.toFixed(4)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sky-400 hover:text-sky-300 hover:underline whitespace-nowrap"
                                >
                                  Maps
                                </a>
                                <span className="text-slate-600">·</span>
                                <a
                                  href={`https://www.google.com/maps/@${loc.lat.toFixed(4)},${loc.lng.toFixed(4)},14z/data=!3m1!1e3`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-slate-300 hover:text-sky-300 hover:underline whitespace-nowrap"
                                >
                                  Satelliet
                                </a>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-sky-400" />
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                        Geraadpleegde bronnen ({dossier.uniqueSources.length})
                      </h3>
                    </div>

                    {dossier.uniqueSources.length === 0 ? (
                      <p className="text-xs text-slate-400">Nog geen bronnen gevonden.</p>
                    ) : (
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/80 pr-1">
                        {dossier.uniqueSources.map((src) => {
                          const safeUrl = sanitizeExternalUrl(src.latestUrl);
                          return (
                            <div key={src.name} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                {safeUrl ? (
                                  <a
                                    href={safeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 hover:underline max-w-full"
                                  >
                                    <span className="truncate">{src.name}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  <div className="text-xs font-medium text-slate-200 truncate">{src.name}</div>
                                )}
                                <div className="text-[11px] text-slate-500">
                                  {src.fromMonitor ? 'Live Monitor' : src.channel}
                                </div>
                              </div>
                              <span className="text-[11px] font-medium text-slate-400 tabular-nums shrink-0">
                                {src.count}×
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="rounded-lg border border-slate-800 bg-[#0B1120] p-4 space-y-2.5 text-[11px] text-slate-400">
                    <div className="flex items-center gap-2 text-slate-300 font-semibold uppercase tracking-wider text-[11px]">
                      <Radio className="w-3.5 h-3.5 text-emerald-400" />
                      Actieve kanalen (Social &amp; Nieuws)
                    </div>
                    <div className="leading-relaxed">
                      {channelsUsed.length > 0
                        ? channelsUsed.join(' · ')
                        : staticFallbackUsed
                          ? 'Browser-zoekmodus (Bing Nieuws & X/OSINT)'
                          : 'Live Incidentenmonitor'}
                    </div>
                    {effectiveQueries.length > 0 && (
                      <div className="pt-1.5 border-t border-slate-800/80">
                        <span className="text-slate-500">Zoeksleutels: </span>
                        <span className="text-slate-300">{effectiveQueries.join('  |  ')}</span>
                      </div>
                    )}
                    <div className="pt-1.5 border-t border-slate-800/80 flex items-center gap-1.5 text-slate-500">
                      <ShieldAlert className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>AI-samenvatting en vervolgvragen combineren opgeschoonde bronnen met live webverificatie.</span>
                    </div>
                  </section>
                </aside>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
