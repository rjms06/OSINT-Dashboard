import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Clock,
  ExternalLink,
  FileText,
  GripVertical,
  Menu,
  Plane,
  Search,
  ShieldAlert,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';
import { FeedSidebar } from './components/FeedSidebar';
import { IncidentResearchView, type IncidentResearchSeed } from './components/IncidentResearchView';
import { LeftToolRail } from './components/LeftToolRail';
import {
  AssetsModal,
  CiBriefingModal,
  ItemDetailModal,
  ManualModal,
  ShareModal,
  ShiftLogModal,
  SitrepModal,
  TeamSyncModal,
} from './components/Modals';
import { OsintMap } from './components/OsintMap';
import {
  DEFAULT_SOURCES,
  INITIAL_ITEMS,
  MANUAL_LOCATIONS,
  MENA_REGIONS,
  PMESII_ORDER,
  PRESET_SOURCE_PACKS,
  REGION_CONFIG,
  REGION_ORDER,
  REGION_TRAVEL_ADVISORIES,
  REVIEW_META,
  classifyPmesii,
  classifyText,
  computeRegionThreatAssessment,
  detectRegionAndLocation,
  formatRegionalDateTime,
  formatRelativeAge,
  getItemPmesii,
  getItemReliability,
  getLanguageMeta,
  haversineKm,
  isSecurityRelevant,
  matchesRegion,
  sanitizeExternalUrl,
  titleSimilarity,
} from './data/osintConfig';
import type {
  ActiveTab,
  CategoryId,
  DossierMapPoint,
  FeedFetchResult,
  ItemRegion,
  MonitoredAsset,
  MonitorSource,
  OsintItem,
  PinnedDossier,
  PmesiiDomain,
  RegionId,
  RegionThreatAssessment,
  ReliabilityLevel,
  ReviewStatus,
  ShiftLogEntry,
  TeamHighlight,
  ThemeMode,
  TimeWindowFilter,
} from './types/osint';
import { refreshFeedsWithFallback } from './utils/clientFallback';
import {
  buildShareableUrl,
  decodeCompactState,
  downloadCiExcel,
  downloadOsintExcel,
  downloadStandaloneHtml,
  downloadTextFile,
  playAlertBeep,
} from './utils/exports';
import { buildQueryFromMonitorItem } from './utils/incidentSynthesis';

const STORAGE_SOURCES_KEY = 'mena_osint_sources_v6';
const LEGACY_SOURCES_KEY = 'mena_osint_sources_v5';
const STORAGE_CUSTOM_KEY = 'mena_osint_custom_v2';
const STORAGE_REVIEW_KEY = 'mena_osint_review_v2';
const STORAGE_TEAM_KEY = 'mena_osint_team_room_v2';
const STORAGE_KEYWORDS_KEY = 'mena_osint_keywords_v1';
const STORAGE_HIDDEN_KEY = 'mena_osint_hidden_v1';
const STORAGE_ANALYST_KEY = 'mena_osint_analyst_v1';
const STORAGE_HIGHLIGHTS_KEY = 'mena_osint_highlights_v1';
const STORAGE_MAP_WIDTH_KEY = 'mena_osint_map_width_v1';
const STORAGE_MOBILE_MAP_H_KEY = 'mena_osint_mobile_map_h_v1';
const STORAGE_THEME_KEY = 'mena_osint_theme_v1';
const STORAGE_RAIL_COLLAPSED_KEY = 'mena_osint_rail_collapsed_v1';
const STORAGE_ASSETS_KEY = 'mena_osint_assets_v1';
const STORAGE_PINNED_DOSSIERS_KEY = 'mena_osint_pinned_dossiers_v1';
const STORAGE_SHIFT_LOG_KEY = 'mena_osint_shift_log_v1';
const STORAGE_LAST_VISIT_KEY = 'mena_osint_last_visit_v1';
const STORAGE_LIVE_CACHE_KEY = 'mena_osint_live_cache_v1';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'warn' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

function loadInitialState(): {
  region: RegionId;
  teamRoom: string;
  sources: MonitorSource[];
  items: OsintItem[];
  reviewMap: Record<string, ReviewStatus>;
} {
  let region: RegionId = 'all';
  let teamRoom = '';
  let sources: MonitorSource[] = DEFAULT_SOURCES.map((s) => ({ ...s }));
  let items: OsintItem[] = INITIAL_ITEMS.map((it) => ({ ...it }));
  let reviewMap: Record<string, ReviewStatus> = {};

  try {
    teamRoom = localStorage.getItem(STORAGE_TEAM_KEY) || '';
    const revRaw = JSON.parse(localStorage.getItem(STORAGE_REVIEW_KEY) || '{}');
    if (revRaw && typeof revRaw === 'object') reviewMap = revRaw as Record<string, ReviewStatus>;
  } catch {
    // negeer opslagfout
  }

  try {
    const hash = window.location.hash || '';
    if (hash.startsWith('#s=')) {
      const parsed = decodeCompactState(hash.slice(3)) as {
        r?: RegionId;
        t?: string;
        s?: Array<[string, string, RegionId?, ReliabilityLevel?]>;
        c?: Array<
          [
            ItemRegion,
            number,
            string,
            string,
            CategoryId,
            string,
            number,
            number,
            string,
            string,
            string,
            string,
            ReliabilityLevel?,
          ]
        >;
      };

      if (parsed.r && REGION_CONFIG[parsed.r]) region = parsed.r;
      if (parsed.t) teamRoom = parsed.t;

      if (Array.isArray(parsed.s)) {
        const seen = new Set(sources.map((x) => x.url));
        parsed.s.forEach((arr, i) => {
          if (arr[1] && !seen.has(arr[1])) {
            sources.unshift({
              id: `sh_src_${i}`,
              name: arr[0] || 'Gedeelde bron',
              url: arr[1],
              region: arr[2] || 'all',
              reliability: arr[3] || 'medium',
              active: true,
            });
            seen.add(arr[1]);
          }
        });
      }

      if (Array.isArray(parsed.c)) {
        parsed.c.forEach((arr, i) => {
          items.unshift({
            id: `sh_c_${i}`,
            region: arr[0] || 'lebanon',
            timestamp: Math.min(arr[1] || Date.now(), Date.now()),
            date: arr[2] || new Date().toISOString().slice(0, 10),
            time: arr[3] || 'LIVE',
            category: arr[4] || 'news',
            location: arr[5] || 'Midden-Oosten',
            lat: arr[6] || 33.8886,
            lng: arr[7] || 35.4955,
            title: arr[8] || '',
            desc: arr[9] || arr[8] || '',
            sources: [arr[10] || 'Gedeelde melding'],
            url: arr[11] || '',
            reliability: arr[12] || 'medium',
            isCustom: true,
          });
        });
      }
    } else {
      const savedSrc = JSON.parse(localStorage.getItem(STORAGE_SOURCES_KEY) || 'null');
      const isBrokenLegacyUrl = (u?: string) =>
        !u || u.includes('nu.nl/rss/Algemeen') || u.includes('gl=IL&ceid=IL:he') || u.includes('gl=US&ceid=US:en');

      if (Array.isArray(savedSrc) && savedSrc.length > 0) {
        const defaultById = new Map(DEFAULT_SOURCES.map((d) => [d.id, d]));
        const cleaned = savedSrc
          .filter((s: MonitorSource) => s && !isBrokenLegacyUrl(s.url))
          .map((s: MonitorSource) => {
            const latestDef = defaultById.get(s.id);
            return {
              ...s,
              ...(latestDef
                ? {
                    url: latestDef.url,
                    name: latestDef.name,
                    lang: latestDef.lang,
                    region: latestDef.region,
                  }
                : {}),
              lastStatus: s.lastStatus === 'error' ? undefined : s.lastStatus,
              lastError: undefined,
            };
          });
        const seenIds = new Set(cleaned.map((s: MonitorSource) => s.id));
        const seenUrls = new Set(cleaned.map((s: MonitorSource) => s.url));
        const missingDefaults = DEFAULT_SOURCES.filter((d) => !seenIds.has(d.id) && !seenUrls.has(d.url));
        sources = [...cleaned, ...missingDefaults];
      } else {
        // Migreer eigen toegevoegde bronnen uit v5 zonder geblokkeerde oude feeds mee te nemen
        const legacySrc = JSON.parse(localStorage.getItem(LEGACY_SOURCES_KEY) || 'null');
        if (Array.isArray(legacySrc) && legacySrc.length > 0) {
          const defaultUrls = new Set(DEFAULT_SOURCES.map((d) => d.url));
          const customLegacy = legacySrc.filter(
            (s: MonitorSource) =>
              s &&
              typeof s.url === 'string' &&
              !defaultUrls.has(s.url) &&
              !isBrokenLegacyUrl(s.url) &&
              String(s.id || '').startsWith('src_')
          );
          if (customLegacy.length > 0) {
            sources = [...customLegacy, ...sources];
          }
        }
      }
      const savedCustom = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_KEY) || '[]');
      if (Array.isArray(savedCustom) && savedCustom.length > 0) {
        items = [...savedCustom, ...items];
      }
      // Herstel recente live-meldingen (< 8 uur) direct uit cache voor 0ms opstarttijd
      const cachedLive = JSON.parse(localStorage.getItem(STORAGE_LIVE_CACHE_KEY) || 'null') as
        | { savedAt?: number; items?: OsintItem[] }
        | null;
      if (
        cachedLive &&
        typeof cachedLive.savedAt === 'number' &&
        Date.now() - cachedLive.savedAt < 8 * 3600_000 &&
        Array.isArray(cachedLive.items) &&
        cachedLive.items.length > 0
      ) {
        const seenIds = new Set(items.map((x) => x.id));
        const seenUrls = new Set(items.map((x) => x.url).filter(Boolean));
        const freshCached = cachedLive.items.filter(
          (it) => it && it.id && it.title && !seenIds.has(it.id) && (!it.url || !seenUrls.has(it.url))
        );
        if (freshCached.length > 0) {
          items = [...freshCached, ...items];
        }
      }
    }
  } catch {
    // negeer ongeldige hash/localStorage
  }

  items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  return { region, teamRoom, sources, items, reviewMap };
}

function loadInitialKeywords(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYWORDS_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.filter((k): k is string => typeof k === 'string' && k.trim().length > 0).slice(0, 30);
    }
  } catch {
    // negeer
  }
  return [];
}

function loadInitialHiddenIds(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_HIDDEN_KEY) || '[]');
    if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === 'string');
  } catch {
    // negeer
  }
  return [];
}

function loadInitialAnalystName(): string {
  try {
    return localStorage.getItem(STORAGE_ANALYST_KEY) || 'Analist';
  } catch {
    return 'Analist';
  }
}

function loadInitialHighlights(): TeamHighlight[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_HIGHLIGHTS_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.filter((h): h is TeamHighlight => Boolean(h && h.id && h.item));
    }
  } catch {
    // negeer
  }
  return [];
}

function loadInitialMapWidthPct(): number {
  try {
    const raw = Number(localStorage.getItem(STORAGE_MAP_WIDTH_KEY));
    if (Number.isFinite(raw) && raw >= 25 && raw <= 75) return Math.round(raw);
  } catch {
    // negeer
  }
  return 50;
}

function loadInitialMobileMapHeight(): number {
  try {
    const raw = Number(localStorage.getItem(STORAGE_MOBILE_MAP_H_KEY));
    if (Number.isFinite(raw) && raw >= 150 && raw <= 520) return Math.round(raw);
  } catch {
    // negeer
  }
  return 260;
}

function loadInitialTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
  } catch {
    // negeer
  }
  return 'dark';
}

function loadInitialRailCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_RAIL_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

function loadInitialAssets(): MonitoredAsset[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_ASSETS_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.filter(
        (a): a is MonitoredAsset =>
          Boolean(a && a.id && a.name && Number.isFinite(a.lat) && Number.isFinite(a.lng))
      );
    }
  } catch {
    // negeer
  }
  return [];
}

function loadInitialPinnedDossiers(): PinnedDossier[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_PINNED_DOSSIERS_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.filter((d): d is PinnedDossier => Boolean(d && d.id && d.query)).slice(0, 20);
    }
  } catch {
    // negeer
  }
  return [];
}

function loadInitialShiftLog(): ShiftLogEntry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_SHIFT_LOG_KEY) || '[]');
    if (Array.isArray(raw)) {
      return raw.filter((e): e is ShiftLogEntry => Boolean(e && e.id && e.title)).slice(0, 120);
    }
  } catch {
    // negeer
  }
  return [];
}

function loadPreviousVisitTs(): number | null {
  try {
    const raw = Number(localStorage.getItem(STORAGE_LAST_VISIT_KEY));
    if (Number.isFinite(raw) && raw > 0 && Date.now() - raw > 2 * 60 * 1000) {
      return raw;
    }
  } catch {
    // negeer
  }
  return null;
}

function buildRegionClockMap(): Record<RegionId, string> {
  const now = new Date();
  const out = {} as Record<RegionId, string>;
  for (const r of REGION_ORDER) {
    const cfg = REGION_CONFIG[r] || REGION_CONFIG.all;
    try {
      out[r] = new Intl.DateTimeFormat('nl-NL', {
        timeZone: cfg.tz,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(now);
    } catch {
      out[r] = now.toTimeString().slice(0, 5);
    }
  }
  return out;
}

function formatLiveZoneClock(tz: string): string {
  try {
    return new Date().toLocaleTimeString('nl-NL', { timeZone: tz, hour12: false });
  } catch {
    return new Date().toLocaleTimeString('nl-NL', { hour12: false });
  }
}

function LiveZoneClock({ tz, className }: { tz: string; className?: string }) {
  const [text, setText] = useState(() => formatLiveZoneClock(tz));

  useEffect(() => {
    const tick = () => setText(formatLiveZoneClock(tz));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [tz]);

  return <strong className={className}>{text}</strong>;
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const initialKeywords = useMemo(() => loadInitialKeywords(), []);
  const initialHidden = useMemo(() => loadInitialHiddenIds(), []);
  const initialAnalyst = useMemo(() => loadInitialAnalystName(), []);
  const initialHighlights = useMemo(() => loadInitialHighlights(), []);
  const initialMapWidth = useMemo(() => loadInitialMapWidthPct(), []);
  const initialMobileMapH = useMemo(() => loadInitialMobileMapHeight(), []);
  const initialTheme = useMemo(() => loadInitialTheme(), []);
  const initialRailCollapsed = useMemo(() => loadInitialRailCollapsed(), []);
  const initialAssets = useMemo(() => loadInitialAssets(), []);
  const initialPinnedDossiers = useMemo(() => loadInitialPinnedDossiers(), []);
  const initialShiftLog = useMemo(() => loadInitialShiftLog(), []);
  const previousVisitTs = useMemo(() => loadPreviousVisitTs(), []);

  const [theme, setTheme] = useState<ThemeMode>(initialTheme);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(initialRailCollapsed);
  const [mobileRailOpen, setMobileRailOpen] = useState(false);
  const [threatPopoverOpen, setThreatPopoverOpen] = useState(false);
  const [activePage, setActivePage] = useState<'monitor' | 'research'>('monitor');
  const [researchSeed, setResearchSeed] = useState<IncidentResearchSeed | null>(null);
  const [quickResearchInput, setQuickResearchInput] = useState('');
  const [activeRegion, setActiveRegion] = useState<RegionId>(initial.region);
  const activeRegionRef = useRef<RegionId>(initial.region);
  useEffect(() => {
    activeRegionRef.current = activeRegion;
  }, [activeRegion]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('feed');
  const [mobileView, setMobileView] = useState<'overview' | 'map' | 'feed'>('overview');
  const [mapWidthPct, setMapWidthPct] = useState<number>(initialMapWidth);
  const [mobileMapHeightPx, setMobileMapHeightPx] = useState<number>(initialMobileMapH);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const mainSplitRef = useRef<HTMLElement | null>(null);
  const [sources, setSources] = useState<MonitorSource[]>(initial.sources);
  const [items, setItems] = useState<OsintItem[]>(initial.items);
  const [reviewMap, setReviewMap] = useState<Record<string, ReviewStatus>>(initial.reviewMap);
  const [hiddenIdList, setHiddenIdList] = useState<string[]>(initialHidden);
  const [showHidden, setShowHidden] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(initial.items[0]?.id || null);
  const [detailItemId, setDetailItemId] = useState<string | null>(null);
  const [panTrigger, setPanTrigger] = useState(0);
  const [lensOpenTrigger, setLensOpenTrigger] = useState(0);
  const [focusCoordsTrigger, setFocusCoordsTrigger] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const [dossierOverlay, setDossierOverlay] = useState<{
    query: string;
    points: DossierMapPoint[];
  } | null>(null);

  // Eigen objecten (Geofencing), Vastgepinde dossiers & Dienstlogboek
  const [monitoredAssets, setMonitoredAssets] = useState<MonitoredAsset[]>(initialAssets);
  const [pinnedDossiers, setPinnedDossiers] = useState<PinnedDossier[]>(initialPinnedDossiers);
  const [shiftLog, setShiftLog] = useState<ShiftLogEntry[]>(initialShiftLog);

  // Filters & Zoekwoorden-watchlist
  const [searchQuery, setSearchQuery] = useState('');
  const [watchlistKeywords, setWatchlistKeywords] = useState<string[]>(initialKeywords);
  const [keywordFilterActive, setKeywordFilterActive] = useState<boolean>(initialKeywords.length > 0);
  const [categoryFilter, setCategoryFilter] = useState<'all' | CategoryId>('all');
  const [pmesiiFilter, setPmesiiFilter] = useState<'all' | PmesiiDomain>('all');
  const [reliabilityFilter, setReliabilityFilter] = useState<'all' | ReliabilityLevel>('all');
  const [langFilter, setLangFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [windowFilter, setWindowFilter] = useState<TimeWindowFilter>('all');
  const [reviewFilter, setReviewFilter] = useState<'all' | ReviewStatus>('all');
  const [onlyNewSinceVisit, setOnlyNewSinceVisit] = useState(false);
  const [highRelOnly, setHighRelOnly] = useState(false);

  // Live refresh & klok
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [feedStatusText, setFeedStatusText] = useState('Live feeds voorbereiden...');
  const [regionClocks, setRegionClocks] = useState<Record<RegionId, string>>(() => buildRegionClockMap());

  // Team Sync & Modals
  const [teamRoom, setTeamRoom] = useState(initial.teamRoom);
  const [analystName, setAnalystName] = useState(initialAnalyst);
  const [teamHighlights, setTeamHighlights] = useState<TeamHighlight[]>(initialHighlights);
  const [sitrepOpen, setSitrepOpen] = useState(false);
  const [ciModalOpen, setCiModalOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [assetsModalOpen, setAssetsModalOpen] = useState(false);
  const [shiftLogOpen, setShiftLogOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const highlightsRef = useRef(teamHighlights);
  highlightsRef.current = teamHighlights;
  const analystNameRef = useRef(analystName);
  analystNameRef.current = analystName;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const isRefreshingRef = useRef(false);

  const hiddenIds = useMemo(() => new Set(hiddenIdList), [hiddenIdList]);

  const notify = useCallback(
    (
      text: string,
      tone: 'info' | 'warn' | 'error' = 'info',
      action?: { label: string; onAction: () => void }
    ) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToast({ id, text, tone, actionLabel: action?.label, onAction: action?.onAction });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, action ? 5200 : 3600);
    },
    []
  );

  // Regionale minuutklokken: update alleen wanneer een minuut echt omslaat (voorkomt 1x/sec full-app rerender)
  useEffect(() => {
    let lastMinuteKey = '';
    const syncMinutes = () => {
      const next = buildRegionClockMap();
      const key = Object.values(next).join('|');
      if (key !== lastMinuteKey) {
        lastMinuteKey = key;
        setRegionClocks(next);
      }
    };
    syncMinutes();
    const t = setInterval(syncMinutes, 10_000);
    return () => clearInterval(t);
  }, []);

  // Bewaar ingeklapte linker balk en herbereken Leaflet-kaartbreedte
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_RAIL_COLLAPSED_KEY, railCollapsed ? '1' : '0');
    } catch {
      // negeer
    }
    const t = setTimeout(() => {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('resize'));
    }, 180);
    return () => clearTimeout(t);
  }, [railCollapsed]);

  // Sluit dreigingspopover bij Escape
  useEffect(() => {
    if (!threatPopoverOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThreatPopoverOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [threatPopoverOpen]);

  // Bewaar bronnen, handmatige meldingen & reviewstatus lokaal
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SOURCES_KEY, JSON.stringify(sources));
    } catch {
      // negeer
    }
  }, [sources]);

  useEffect(() => {
    try {
      const customOnly = items.filter((x) => x.isCustom).slice(0, 60);
      localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(customOnly));
    } catch {
      // negeer
    }
    const timer = setTimeout(() => {
      try {
        const liveOnly = items
          .filter((x) => !x.isCustom && x.id.startsWith('live_'))
          .slice(0, 110);
        if (liveOnly.length > 0) {
          localStorage.setItem(
            STORAGE_LIVE_CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), items: liveOnly })
          );
        }
      } catch {
        // negeer opslagquota
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [items]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_REVIEW_KEY, JSON.stringify(reviewMap));
    } catch {
      // negeer
    }
  }, [reviewMap]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYWORDS_KEY, JSON.stringify(watchlistKeywords));
    } catch {
      // negeer
    }
  }, [watchlistKeywords]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HIDDEN_KEY, JSON.stringify(hiddenIdList));
    } catch {
      // negeer
    }
  }, [hiddenIdList]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ANALYST_KEY, analystName);
    } catch {
      // negeer
    }
  }, [analystName]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HIGHLIGHTS_KEY, JSON.stringify(teamHighlights.slice(0, 40)));
    } catch {
      // negeer
    }
  }, [teamHighlights]);

  useEffect(() => {
    const mainEl = mainSplitRef.current;
    if (mainEl) {
      mainEl.style.setProperty('--map-width', `${mapWidthPct}%`);
    }
    try {
      localStorage.setItem(STORAGE_MAP_WIDTH_KEY, String(mapWidthPct));
    } catch {
      // negeer
    }
  }, [mapWidthPct]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MOBILE_MAP_H_KEY, String(mobileMapHeightPx));
    } catch {
      // negeer
    }
  }, [mobileMapHeightPx]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme;
    }
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // negeer
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ASSETS_KEY, JSON.stringify(monitoredAssets.slice(0, 40)));
    } catch {
      // negeer
    }
  }, [monitoredAssets]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PINNED_DOSSIERS_KEY, JSON.stringify(pinnedDossiers.slice(0, 20)));
    } catch {
      // negeer
    }
  }, [pinnedDossiers]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SHIFT_LOG_KEY, JSON.stringify(shiftLog.slice(0, 120)));
    } catch {
      // negeer
    }
  }, [shiftLog]);

  useEffect(() => {
    const saveNow = () => {
      try {
        localStorage.setItem(STORAGE_LAST_VISIT_KEY, String(Date.now()));
      } catch {
        // negeer
      }
    };
    saveNow();
    const onVis = () => {
      if (document.visibilityState === 'hidden') saveNow();
    };
    window.addEventListener('beforeunload', saveNow);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('beforeunload', saveNow);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  // Live feeds ophalen via Express backend (met mutex tegen opstapeling)
  const refreshLiveFeeds = useCallback(
    async (force = false, overrideSources?: MonitorSource[]) => {
      if (isRefreshingRef.current && !overrideSources) {
        if (force) notify('Scan loopt al — even geduld...', 'info');
        return;
      }

      const targetSources = (overrideSources || sourcesRef.current).filter((s) => s.active);
      if (targetSources.length === 0) {
        setFeedStatusText('Geen actieve bronnen ingeschakeld.');
        setHasLoadedOnce(true);
        return;
      }

      isRefreshingRef.current = true;
      setIsRefreshing(true);
      setFeedStatusText(`0/${targetSources.length} bronnen scannen...`);

      const sourceById = new Map<string, MonitorSource>();
      targetSources.forEach((s) => sourceById.set(s.id, s));

      let totalAdded = 0;
      let totalBundled = 0;
      let anyHighAlert = false;
      let processedSources = 0;

      const ingestBatchResults = (batchResults: FeedFetchResult[]) => {
        if (!Array.isArray(batchResults) || batchResults.length === 0) return;

        const batchMap = new Map<string, FeedFetchResult>();
        batchResults.forEach((r) => batchMap.set(r.sourceId, r));
        processedSources += batchResults.length;

        setSources((prev) =>
          prev.map((s) => {
            const r = batchMap.get(s.id);
            if (!r) return s;
            return {
              ...s,
              lastStatus: r.status,
              lastCount: r.count,
              lastChecked: r.checkedAt,
              lastFreshAt: r.freshAt || s.lastFreshAt,
              lastError: r.error,
            };
          })
        );

        let batchAdded = 0;
        let batchBundled = 0;
        let batchHighAlert = false;

        setItems((prevItems) => {
          const nextItems: OsintItem[] = prevItems.map((it) => ({
            ...it,
            sources: [...it.sources],
            bundledEntries: it.bundledEntries ? [...it.bundledEntries] : undefined,
          }));

          const existingUrls = new Set(nextItems.map((x) => x.url).filter(Boolean));
          const existingByOrigTitle = new Map<string, OsintItem>();
          nextItems.forEach((x) => {
            const key = (x.origTitle || x.title).trim().toLowerCase();
            if (key && !existingByOrigTitle.has(key)) {
              existingByOrigTitle.set(key, x);
            }
          });

          for (const resEntry of batchResults) {
            const src = sourceById.get(resEntry.sourceId);
            if (!src || !Array.isArray(resEntry.items)) continue;

            for (let idx = 0; idx < resEntry.items.length; idx++) {
              const raw = resEntry.items[idx];
              const origTitle = (raw.title || '').replace(/\s+/g, ' ').trim();
              if (!origTitle) continue;
              const origKey = origTitle.toLowerCase();
              const safeItemUrl = sanitizeExternalUrl(raw.link);
              if (safeItemUrl && existingUrls.has(safeItemUrl)) continue;

              const sourceName = (raw.source || src.name).trim();
              const finalTitle = (raw.nlTitle || origTitle).trim();
              const finalDesc = (raw.nlDesc || raw.desc || `Live melding via ${sourceName}.`).trim();
              const origLang = (raw.origLang || src.lang || 'en').toLowerCase();

              const titleSearchable = `${finalTitle} ${origTitle}`.trim();
              const bodySearchable = `${finalDesc} ${raw.desc || ''}`.trim();
              const combinedSearchable = `${titleSearchable} ${bodySearchable}`.trim();

              if (!isSecurityRelevant(combinedSearchable, src.isCiSource, src.region)) continue;

              const detected = detectRegionAndLocation(titleSearchable, src.region, bodySearchable, raw.link);
              if (!detected) continue;

              const ts = Math.min(raw.timestamp || Date.now(), Date.now());
              const regCfg = REGION_CONFIG[detected.region] || REGION_CONFIG.all;
              const formatted = formatRegionalDateTime(ts, regCfg.tz);
              const cat = classifyText(combinedSearchable, src.isCiSource);
              const pmesiiInfo = classifyPmesii(combinedSearchable, src.isCiSource, cat);
              const imgUrl = sanitizeExternalUrl(raw.imageUrl) || undefined;

              const exactMatch = existingByOrigTitle.get(origKey);
              const similar =
                exactMatch ||
                nextItems.find((it) => {
                  if (it.region !== detected.region) return false;
                  if (Math.abs((it.timestamp || 0) - ts) > 18 * 3600 * 1000) return false;
                  return titleSimilarity(it.title, finalTitle) >= 0.58;
                });

              if (similar) {
                if (ts > (similar.timestamp || 0)) {
                  similar.timestamp = ts;
                  similar.date = formatted.date;
                  similar.time = formatted.time;
                }
                if (finalDesc.length > (similar.desc || '').length + 20) {
                  similar.desc = finalDesc;
                }
                if (!similar.imageUrl && imgUrl) similar.imageUrl = imgUrl;
                if (similar.locationPrecision !== 'exact' && detected.precision === 'exact') {
                  similar.locationPrecision = 'exact';
                  similar.location = detected.name;
                  similar.lat = detected.lat;
                  similar.lng = detected.lng;
                }
                if (!similar.pmesii) {
                  similar.pmesii = pmesiiInfo.primary;
                  similar.pmesiiDomains = pmesiiInfo.domains;
                  similar.pmesiiReason = pmesiiInfo.reason;
                }
                if (!similar.sources.includes(sourceName)) {
                  similar.sources.push(sourceName);
                  if (!similar.bundledEntries) similar.bundledEntries = [];
                  similar.bundledEntries.unshift({
                    source: sourceName,
                    time: formatted.time,
                    title: finalTitle,
                    url: safeItemUrl || undefined,
                  });
                  batchBundled++;
                }
                if (safeItemUrl) existingUrls.add(safeItemUrl);
                continue;
              }

              const newItem: OsintItem = {
                id: `live_${ts}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
                region: detected.region,
                timestamp: ts,
                date: formatted.date,
                time: formatted.time,
                category: cat,
                pmesii: pmesiiInfo.primary,
                pmesiiDomains: pmesiiInfo.domains,
                pmesiiReason: pmesiiInfo.reason,
                location: detected.name,
                locationPrecision: detected.precision,
                lat: detected.lat,
                lng: detected.lng,
                origTitle,
                origLang,
                title: finalTitle,
                desc: finalDesc,
                sources: [sourceName],
                reliability: src.reliability || 'medium',
                url: safeItemUrl,
                imageUrl: imgUrl,
                autoTranslated: Boolean(raw.autoTranslated),
              };
              nextItems.push(newItem);

              if (cat === 'threat' || cat === 'incident') batchHighAlert = true;
              existingByOrigTitle.set(origKey, newItem);
              if (safeItemUrl) existingUrls.add(safeItemUrl);
              batchAdded++;
            }
          }

          nextItems.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          return nextItems.slice(0, 480);
        });

        totalAdded += batchAdded;
        totalBundled += batchBundled;
        if (batchHighAlert) anyHighAlert = true;
        setHasLoadedOnce(true);
        const doneCount = Math.min(processedSources, targetSources.length);
        setFeedStatusText(`${doneCount}/${targetSources.length} bronnen geladen (+${totalAdded} nieuw)...`);
      };

      try {
        await refreshFeedsWithFallback(targetSources, force, {
          activeRegion: activeRegionRef.current,
          onBatchResults: (batch) => ingestBatchResults(batch),
        });

        if (totalAdded > 0 && anyHighAlert) {
          playAlertBeep(soundRef.current);
        }

        const nowStr = new Date().toLocaleTimeString('nl-NL', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        setFeedStatusText(`+${totalAdded} nieuw, ${totalBundled} gebundeld · ${nowStr}`);
      } catch {
        setFeedStatusText('Fout bij ophalen live feeds — probeer opnieuw.');
      } finally {
        isRefreshingRef.current = false;
        setIsRefreshing(false);
        setHasLoadedOnce(true);
      }
    },
    [notify]
  );

  // Initiële live-scan & 60s auto-verversing
  useEffect(() => {
    refreshLiveFeeds(false);
  }, [refreshLiveFeeds]);

  useEffect(() => {
    if (!autoRefreshEnabled) return;
    const id = setInterval(() => {
      refreshLiveFeeds(false);
    }, 60_000);
    return () => clearInterval(id);
  }, [autoRefreshEnabled, refreshLiveFeeds]);

  // Team Sync via Express /api/team/:room (REST + realtime SSE)
  const applyTeamPayload = useCallback(
    (data: { items?: OsintItem[]; sources?: MonitorSource[]; highlights?: TeamHighlight[] }, announceNew = false) => {
      if (Array.isArray(data.items) && data.items.length > 0) {
        setItems((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const merged = [...prev];
          let changed = false;
          data.items!.forEach((it) => {
            if (it && it.id && !seen.has(it.id)) {
              merged.unshift(it);
              seen.add(it.id);
              changed = true;
            }
          });
          if (!changed) return prev;
          merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
          return merged;
        });
      }

      if (Array.isArray(data.sources) && data.sources.length > 0) {
        setSources((prev) => {
          const seen = new Set(prev.map((s) => s.url));
          const merged = [...prev];
          let changed = false;
          data.sources!.forEach((s) => {
            if (
              s &&
              s.url &&
              !s.url.includes('nu.nl/rss/Algemeen') &&
              !s.url.includes('gl=IL&ceid=IL:he') &&
              !seen.has(s.url)
            ) {
              merged.unshift(s);
              seen.add(s.url);
              changed = true;
            }
          });
          return changed ? merged : prev;
        });
      }

      if (Array.isArray(data.highlights)) {
        const incoming = data.highlights.filter((h) => h && h.id && h.item);
        const existingKeys = new Set(highlightsRef.current.map((h) => `${h.id}:${h.createdAt}`));
        const myName = (analystNameRef.current || '').trim().toLowerCase();
        const newlyAdded = incoming.find(
          (h) => !existingKeys.has(`${h.id}:${h.createdAt}`) && h.author.trim().toLowerCase() !== myName
        );
        setTeamHighlights(incoming.slice(0, 40));
        if (announceNew && newlyAdded) {
          notify(`Team-tip van ${newlyAdded.author}: "${newlyAdded.item.title}"`, 'info');
          if (soundRef.current) playAlertBeep(true);
        }
      }
    },
    [notify]
  );

  const pushTeamState = useCallback(
    async (roomOverride?: string, nextItems?: OsintItem[], nextSources?: MonitorSource[]) => {
      const room = roomOverride ?? teamRoom;
      if (!room) return;
      const curItems = nextItems || itemsRef.current;
      const curSources = nextSources || sourcesRef.current;
      const defaultUrls = new Set(DEFAULT_SOURCES.map((x) => x.url));
      try {
        await fetch(`/api/team/${encodeURIComponent(room)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: curItems.filter((it) => it.isCustom).slice(0, 30),
            sources: curSources.filter((s) => !defaultUrls.has(s.url)).slice(0, 30),
            highlights: highlightsRef.current.slice(0, 40),
          }),
        });
      } catch {
        // negeer tijdelijke netwerkfout
      }
    },
    [teamRoom]
  );

  const pullTeamState = useCallback(
    async (room: string, announceNew = false) => {
      if (!room || (typeof window !== 'undefined' && window.location.protocol === 'file:')) return;
      try {
        const res = await fetch(`/api/team/${encodeURIComponent(room)}`);
        if (!res.ok || !(res.headers.get('content-type') || '').includes('application/json')) return;
        const data = (await res.json()) as {
          items?: OsintItem[];
          sources?: MonitorSource[];
          highlights?: TeamHighlight[];
        };
        applyTeamPayload(data, announceNew);
      } catch {
        // negeer
      }
    },
    [applyTeamPayload]
  );

  useEffect(() => {
    if (!teamRoom) return;
    pullTeamState(teamRoom, false);

    let es: EventSource | null = null;
    if (typeof window !== 'undefined' && window.location.protocol !== 'file:' && 'EventSource' in window) {
      try {
        es = new EventSource(`/api/team/${encodeURIComponent(teamRoom)}/stream`);
        es.addEventListener('sync', (evt) => {
          try {
            const payload = JSON.parse((evt as MessageEvent<string>).data) as {
              items?: OsintItem[];
              sources?: MonitorSource[];
              highlights?: TeamHighlight[];
            };
            applyTeamPayload(payload, true);
          } catch {
            // negeer
          }
        });
      } catch {
        es = null;
      }
    }

    const id = setInterval(() => pullTeamState(teamRoom, true), 20_000);
    return () => {
      clearInterval(id);
      if (es) es.close();
    };
  }, [teamRoom, pullTeamState, applyTeamPayload]);

  // Actieve items (uitgezette berichten met oogje tellen niet mee, tenzij verborgen weergave aan staat voor herstel)
  const activeItems = useMemo(
    () => items.filter((it) => !hiddenIds.has(it.id)),
    [hiddenIds, items]
  );

  // Afgeleide tellers & gefilterde meldingen
  const regionCounts = useMemo(() => {
    const counts: Record<RegionId, number> = {
      all: activeItems.length,
      mena_all: 0,
      lebanon: 0,
      iraq: 0,
      syria: 0,
      iran: 0,
      mena_other: 0,
      ukraine: 0,
      netherlands: 0,
    };
    activeItems.forEach((it) => {
      if (it.region !== 'intl' && counts[it.region] !== undefined) counts[it.region]++;
      if (MENA_REGIONS.has(it.region)) counts.mena_all++;
    });
    return counts;
  }, [activeItems]);

  const itemsInRegion = useMemo(
    () => activeItems.filter((it) => matchesRegion(it.region, activeRegion)),
    [activeItems, activeRegion]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | CategoryId, number> = {
      all: itemsInRegion.length,
      news: 0,
      incident: 0,
      threat: 0,
      protest: 0,
      security: 0,
      ci: 0,
    };
    itemsInRegion.forEach((it) => {
      counts[it.category] = (counts[it.category] || 0) + 1;
    });
    return counts;
  }, [itemsInRegion]);

  const pmesiiCounts = useMemo(() => {
    const counts: Record<'all' | PmesiiDomain, number> = {
      all: itemsInRegion.length,
      P: 0,
      M: 0,
      E: 0,
      S: 0,
      I_infra: 0,
      I_info: 0,
    };
    itemsInRegion.forEach((it) => {
      const info = getItemPmesii(it);
      for (const dom of PMESII_ORDER) {
        if (info.domains.includes(dom)) {
          counts[dom] = (counts[dom] || 0) + 1;
        }
      }
    });
    return counts;
  }, [itemsInRegion]);

  const availableDates = useMemo(() => {
    return Array.from(new Set(itemsInRegion.map((it) => it.date).filter(Boolean))).sort((a, b) =>
      b.localeCompare(a)
    );
  }, [itemsInRegion]);

  const availableLangs = useMemo(() => {
    return Array.from(
      new Set(itemsInRegion.map((it) => (it.origLang || 'nl').toLowerCase()).filter(Boolean))
    ).sort();
  }, [itemsInRegion]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeKws = keywordFilterActive
      ? watchlistKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean)
      : [];
    const nowTs = Date.now();
    const windowMsMap: Record<Exclude<TimeWindowFilter, 'all'>, number> = {
      '1h': 3600e3,
      '24h': 24 * 3600e3,
      '48h': 48 * 3600e3,
      '7d': 7 * 24 * 3600e3,
    };
    const maxAgeMs = windowFilter === 'all' ? 0 : windowMsMap[windowFilter];

    const pool = showHidden
      ? items.filter((it) => matchesRegion(it.region, activeRegion))
      : itemsInRegion;

    return pool
      .filter((it) => {
        if (categoryFilter !== 'all' && it.category !== categoryFilter) return false;
        if (pmesiiFilter !== 'all' && !getItemPmesii(it).domains.includes(pmesiiFilter)) return false;
        if (reliabilityFilter !== 'all' && getItemReliability(it) !== reliabilityFilter) return false;
        if (langFilter !== 'all' && (it.origLang || 'nl').toLowerCase() !== langFilter) return false;
        if (dateFilter !== 'all' && it.date !== dateFilter) return false;
        if (maxAgeMs > 0 && it.timestamp && nowTs - it.timestamp > maxAgeMs) return false;
        if (onlyNewSinceVisit && previousVisitTs && (it.timestamp || 0) <= previousVisitTs) return false;
        const rev = reviewMap[it.id] || 'new';
        if (reviewFilter !== 'all' && rev !== reviewFilter) return false;
        if (!q && activeKws.length === 0) return true;
        const haystack = `${it.title} ${it.origTitle || ''} ${it.desc} ${it.location} ${it.sources.join(' ')}`.toLowerCase();
        if (q && !haystack.includes(q)) return false;
        if (activeKws.length > 0 && !activeKws.some((kw) => haystack.includes(kw))) return false;
        return true;
      })
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [
    items,
    activeRegion,
    showHidden,
    itemsInRegion,
    categoryFilter,
    pmesiiFilter,
    reliabilityFilter,
    langFilter,
    dateFilter,
    windowFilter,
    onlyNewSinceVisit,
    previousVisitTs,
    reviewFilter,
    reviewMap,
    searchQuery,
    watchlistKeywords,
    keywordFilterActive,
  ]);

  const ciItems = useMemo(() => {
    const pool = showHidden
      ? items.filter((it) => matchesRegion(it.region, activeRegion))
      : itemsInRegion;
    return pool
      .filter((it) => it.category === 'ci')
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }, [activeRegion, items, itemsInRegion, showHidden]);

  const exportVisibleItems = useMemo(
    () => visibleItems.filter((it) => !hiddenIds.has(it.id)),
    [hiddenIds, visibleItems]
  );

  const exportCiItems = useMemo(
    () => ciItems.filter((it) => !hiddenIds.has(it.id)),
    [ciItems, hiddenIds]
  );

  const escalationCount = useMemo(
    () =>
      itemsInRegion.filter((it) => (reviewMap[it.id] || 'new') === 'escalate' || it.category === 'threat')
        .length,
    [itemsInRegion, reviewMap]
  );

  const selectedItem = useMemo(() => {
    if (selectedId) {
      const inVisible = visibleItems.find((x) => x.id === selectedId);
      if (inVisible) return inVisible;
      if (activeTab === 'ci') {
        const inCi = ciItems.find((x) => x.id === selectedId);
        if (inCi) return inCi;
      }
    }
    return exportVisibleItems[0] || activeItems[0] || null;
  }, [activeItems, activeTab, ciItems, exportVisibleItems, selectedId, visibleItems]);

  const regionThreats = useMemo(() => {
    const map = {} as Record<RegionId, RegionThreatAssessment>;
    for (const r of REGION_ORDER) {
      const inReg = activeItems.filter((it) => matchesRegion(it.region, r));
      map[r] = computeRegionThreatAssessment(r, inReg);
    }
    return map;
  }, [activeItems]);

  const activeThreat = regionThreats[activeRegion] || regionThreats.all;

  const regionActivityTimestamps = useMemo(
    () => itemsInRegion.map((it) => it.timestamp).filter((t): t is number => Boolean(t)),
    [itemsInRegion]
  );

  const newSinceVisitCount = useMemo(() => {
    if (!previousVisitTs) return 0;
    return itemsInRegion.filter((it) => (it.timestamp || 0) > previousVisitTs).length;
  }, [itemsInRegion, previousVisitTs]);

  const geofenceAlertCount = useMemo(() => {
    if (monitoredAssets.length === 0) return 0;
    const now = Date.now();
    const h24 = 24 * 3600 * 1000;
    const recentNonNews = activeItems.filter(
      (it) => it.category !== 'news' && (!it.timestamp || now - it.timestamp <= h24)
    );
    return monitoredAssets.filter((asset) =>
      recentNonNews.some((it) => haversineKm(asset.lat, asset.lng, it.lat, it.lng) <= asset.radiusKm)
    ).length;
  }, [activeItems, monitoredAssets]);

  // Handlers
  const handleSelectItem = useCallback((id: string, panMap = true) => {
    setSelectedId(id);
    if (panMap) {
      setPanTrigger((n) => n + 1);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileView((prev) => (prev === 'feed' ? 'overview' : prev));
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, []);

  const handleSelectRegion = useCallback(
    (reg: RegionId) => {
      setActiveRegion(reg);
      setDateFilter('all');
      const firstInReg = itemsRef.current.find((it) => matchesRegion(it.region, reg));
      if (firstInReg) setSelectedId(firstInReg.id);
    },
    []
  );

  const detailItem = useMemo(
    () => (detailItemId ? items.find((x) => x.id === detailItemId) || null : null),
    [detailItemId, items]
  );

  const handleCycleReview = useCallback((id: string) => {
    setReviewMap((prev) => {
      const cur = prev[id] || 'new';
      return { ...prev, [id]: REVIEW_META[cur].next };
    });
  }, []);

  const handleSetReviewStatus = useCallback((id: string, status: ReviewStatus) => {
    setReviewMap((prev) => ({ ...prev, [id]: status }));
  }, []);

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          notify(label, 'info');
          return;
        }
      } catch {
        // fallback onderaan
      }
      notify('Kopiëren naar klembord mislukt — selecteer de tekst handmatig.', 'warn');
    },
    [notify]
  );

  const handleCopyItem = useCallback(
    (it: OsintItem) => {
      const age = formatRelativeAge(it.timestamp);
      const lm = getLanguageMeta(it.origLang || 'nl');
      const txt = `[${it.date} ${it.time}${age ? ` · ${age}` : ''}] ${it.location} — ${it.title}\n${it.desc}\nOriginele taal: ${lm.name} (${lm.code})\nBronnen: ${it.sources.join(', ')}${it.url ? `\n${it.url}` : ''}`;
      handleCopyText(txt, 'Melding gekopieerd naar klembord.');
    },
    [handleCopyText]
  );

  const handleResetFilters = useCallback(() => {
    setSearchQuery('');
    setKeywordFilterActive(false);
    setCategoryFilter('all');
    setPmesiiFilter('all');
    setReliabilityFilter('all');
    setLangFilter('all');
    setHighRelOnly(false);
    setDateFilter('all');
    setWindowFilter('all');
    setReviewFilter('all');
    setOnlyNewSinceVisit(false);
    setShowHidden(false);
  }, []);

  // Mijn Objecten (Geofencing) handlers
  const handleAddAsset = useCallback(
    (asset: Omit<MonitoredAsset, 'id'>) => {
      const next: MonitoredAsset = {
        ...asset,
        id: `asset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      setMonitoredAssets((prev) => [next, ...prev].slice(0, 40));
      notify(`Object "${asset.name}" (${asset.radiusKm} km) toegevoegd aan de kaart.`);
    },
    [notify]
  );

  const handleRemoveAsset = useCallback(
    (id: string) => {
      setMonitoredAssets((prev) => prev.filter((a) => a.id !== id));
      notify('Bewaakt object verwijderd.');
    },
    [notify]
  );

  const handleUpdateAssetRadius = useCallback((id: string, radiusKm: number) => {
    setMonitoredAssets((prev) =>
      prev.map((a) => (a.id === id ? { ...a, radiusKm: Math.min(50, Math.max(1, radiusKm)) } : a))
    );
  }, []);

  const handleFocusAssetOnMap = useCallback((lat: number, lng: number) => {
    setActivePage('monitor');
    setFocusCoordsTrigger((prev) => ({ lat, lng, zoom: 12, seq: (prev?.seq || 0) + 1 }));
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileView('overview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Vastgepinde Dossiers ("Lopende Zaken") & Dossierkaart op hoofdkaart
  const handleSavePinnedDossier = useCallback(
    (dossier: PinnedDossier) => {
      setPinnedDossiers((prev) => {
        const exists = prev.some((d) => d.id === dossier.id);
        if (exists) {
          return prev.map((d) => (d.id === dossier.id ? dossier : d));
        }
        return [dossier, ...prev].slice(0, 20);
      });
    },
    []
  );

  const handleRemovePinnedDossier = useCallback(
    (id: string) => {
      setPinnedDossiers((prev) => prev.filter((d) => d.id !== id));
      notify('Vastgepind dossier verwijderd.');
    },
    [notify]
  );

  const handleUpdatePinnedNotes = useCallback((id: string, notes: string) => {
    setPinnedDossiers((prev) =>
      prev.map((d) => (d.id === id ? { ...d, notes, updatedAt: Date.now() } : d))
    );
  }, []);

  const handlePlotDossierOnMainMap = useCallback(
    (query: string, points: DossierMapPoint[]) => {
      if (points.length === 0) {
        notify('Geen coördinaten beschikbaar om op de hoofdkaart te tonen.', 'warn');
        return;
      }
      setDossierOverlay({ query, points });
      setActivePage('monitor');
      const first = points[0];
      setFocusCoordsTrigger((prev) => ({
        lat: first.lat,
        lng: first.lng,
        zoom: 8,
        seq: (prev?.seq || 0) + 1,
      }));
      notify(`${points.length} dossier-locatie(s) weergegeven op de hoofdkaart.`);
    },
    [notify]
  );

  // Dienstlogboek (Shift Handover) handlers
  const handleAddShiftLogEntry = useCallback(
    (entry: Omit<ShiftLogEntry, 'id' | 'createdAt' | 'author'>) => {
      const record: ShiftLogEntry = {
        ...entry,
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        author: analystName.trim() || 'Analist',
      };
      setShiftLog((prev) => [record, ...prev].slice(0, 120));
      notify('Toegevoegd aan het Dienstlogboek.');
    },
    [analystName, notify]
  );

  const handleAddItemToShiftLog = useCallback(
    (item: OsintItem) => {
      const severity: ShiftLogEntry['severity'] =
        item.category === 'threat' || item.category === 'incident'
          ? 'critical'
          : item.category === 'protest' || item.category === 'ci'
            ? 'attention'
            : 'info';
      const record: ShiftLogEntry = {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
        author: analystName.trim() || 'Analist',
        severity,
        title: item.title,
        note: `${item.location} · Bron: ${item.sources.join(', ')}`,
        region: item.region,
        location: item.location,
        linkedItemId: item.id,
        linkedUrl: item.url,
      };
      setShiftLog((prev) => {
        if (prev.some((e) => e.linkedItemId === item.id)) return prev;
        return [record, ...prev].slice(0, 120);
      });
      notify('Melding vastgelegd in het Dienstlogboek.', 'info', {
        label: 'Open logboek',
        onAction: () => setShiftLogOpen(true),
      });
    },
    [analystName, notify]
  );

  const handleRemoveShiftLogEntry = useCallback((id: string) => {
    setShiftLog((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const handleClearShiftLog = useCallback(() => {
    setShiftLog([]);
    notify('Dienstlogboek geleegd.');
  }, [notify]);

  const handleToggleHideItem = useCallback(
    (id: string) => {
      const wasHidden = hiddenIds.has(id);
      if (wasHidden) {
        setHiddenIdList((prev) => prev.filter((x) => x !== id));
        notify('Bericht weer ingeschakeld in kaart en tijdlijn.');
      } else {
        setHiddenIdList((prev) => [id, ...prev.filter((x) => x !== id)]);
        notify('Bericht uitgezet — wordt niet meer meegenomen.', 'info', {
          label: 'Ongedaan maken',
          onAction: () => {
            setHiddenIdList((prev) => prev.filter((x) => x !== id));
          },
        });
      }
    },
    [hiddenIds, notify]
  );

  const findHighlightForItem = useCallback(
    (it: OsintItem | null): TeamHighlight | undefined => {
      if (!it) return undefined;
      return teamHighlights.find(
        (h) => h.itemId === it.id || h.id === it.id || (it.url && h.item.url === it.url)
      );
    },
    [teamHighlights]
  );

  const handleFlagForTeam = useCallback(
    async (item: OsintItem, note?: string) => {
      const hlId = item.url ? `url:${item.url}` : item.id;
      const author = analystName.trim() || 'Analist';
      const cleanNote = note?.trim() || undefined;
      const record: TeamHighlight = {
        id: hlId,
        itemId: item.id,
        item,
        author,
        note: cleanNote,
        createdAt: Date.now(),
      };

      setTeamHighlights((prev) => [
        record,
        ...prev.filter((h) => h.id !== hlId && h.itemId !== item.id),
      ].slice(0, 40));

      if (!teamRoom) {
        notify('Gemarkeerd voor team. Koppel een teamcode om live te delen.', 'info', {
          label: 'Koppel Team Sync',
          onAction: () => setTeamModalOpen(true),
        });
        return;
      }

      try {
        const res = await fetch(`/api/team/${encodeURIComponent(teamRoom)}/highlight`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(record),
        });
        if (res.ok) {
          notify(`Collega’s in "${teamRoom}" geattendeerd op dit bericht.`);
        }
      } catch {
        notify('Team-tip lokaal bewaard (wordt gesynchroniseerd zodra server bereikbaar is).', 'warn');
      }
    },
    [analystName, notify, teamRoom]
  );

  const handleRemoveTeamHighlight = useCallback(
    async (highlightId: string) => {
      setTeamHighlights((prev) => prev.filter((h) => h.id !== highlightId && h.itemId !== highlightId));
      if (!teamRoom) return;
      try {
        await fetch(
          `/api/team/${encodeURIComponent(teamRoom)}/highlight/${encodeURIComponent(highlightId)}`,
          { method: 'DELETE' }
        );
      } catch {
        // negeer
      }
    },
    [teamRoom]
  );

  const handleOpenHighlightedItem = useCallback((hl: TeamHighlight) => {
    const existing = itemsRef.current.find(
      (it) => it.id === hl.itemId || (hl.item.url && it.url === hl.item.url)
    );
    const target = existing || hl.item;
    if (!existing) {
      setItems((prev) => [hl.item, ...prev].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)));
    }
    setHiddenIdList((prev) => prev.filter((id) => id !== target.id));
    setActiveRegion((cur) => (matchesRegion(target.region, cur) ? cur : 'all'));
    setSelectedId(target.id);
    setPanTrigger((n) => n + 1);
    setDetailItemId(target.id);
  }, []);

  const handleAddWatchlistKeyword = useCallback(
    (rawKw: string) => {
      const kw = rawKw.trim();
      if (!kw) return;
      setWatchlistKeywords((prev) => {
        if (prev.some((x) => x.toLowerCase() === kw.toLowerCase())) {
          notify(`Zoekwoord "${kw}" staat al in de lijst.`, 'info');
          return prev;
        }
        notify(`Zoekwoord "${kw}" toegevoegd aan filter.`, 'info');
        return [kw, ...prev].slice(0, 30);
      });
      setKeywordFilterActive(true);
    },
    [notify]
  );

  const handleRemoveWatchlistKeyword = useCallback((kw: string) => {
    setWatchlistKeywords((prev) => {
      const next = prev.filter((x) => x !== kw);
      if (next.length === 0) setKeywordFilterActive(false);
      return next;
    });
  }, []);

  const handleUpdateItemLocation = useCallback(
    (id: string, lat: number, lng: number, locationLabel?: string) => {
      setItems((prev) =>
        prev.map((it) =>
          it.id === id
            ? {
                ...it,
                lat: Number(lat.toFixed(5)),
                lng: Number(lng.toFixed(5)),
                location: locationLabel?.trim() || it.location,
                locationPrecision: 'exact',
              }
            : it
        )
      );
      setPanTrigger((n) => n + 1);
      notify('Exacte locatie van melding bijgewerkt op de kaart.', 'info');
    },
    [notify]
  );

  const handleVerifyWithLens = useCallback((id: string) => {
    setSelectedId(id);
    setPanTrigger((n) => n + 1);
    setLensOpenTrigger((n) => n + 1);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileView('overview');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleToggleHighRel = useCallback(() => {
    setHighRelOnly((prev) => {
      const next = !prev;
      setReliabilityFilter(next ? 'high' : 'all');
      return next;
    });
  }, []);

  const handleQuickFilterEscalations = useCallback(() => {
    const hasManualEsc = itemsInRegion.some((it) => (reviewMap[it.id] || 'new') === 'escalate');
    if (hasManualEsc) {
      setReviewFilter('escalate');
      setCategoryFilter('all');
    } else {
      setCategoryFilter('threat');
      setReviewFilter('all');
    }
    setActiveTab('feed');
  }, [itemsInRegion, reviewMap]);

  const handleAddSource = useCallback(
    (payload: {
      name: string;
      region: RegionId;
      type: 'keyword' | 'telegram' | 'bluesky' | 'x' | 'rss';
      value: string;
      reliability: ReliabilityLevel;
    }) => {
      const rawValue = payload.value.trim();
      if (!rawValue) {
        notify('Vul een zoekwoord, profielnaam of feed-URL in.', 'warn');
        return;
      }

      let finalUrl = rawValue;
      let inferredLang: string | undefined;
      let autoName = rawValue.slice(0, 48);

      if (payload.type === 'keyword') {
        const localeMap: Partial<Record<RegionId, { hl: string; gl: string; ceid: string; lang: string }>> = {
          netherlands: { hl: 'nl', gl: 'NL', ceid: 'NL:nl', lang: 'nl' },
          ukraine: { hl: 'uk', gl: 'UA', ceid: 'UA:uk', lang: 'uk' },
          lebanon: { hl: 'ar', gl: 'LB', ceid: 'LB:ar', lang: 'ar' },
          iraq: { hl: 'ar', gl: 'IQ', ceid: 'IQ:ar', lang: 'ar' },
          syria: { hl: 'ar', gl: 'SY', ceid: 'SY:ar', lang: 'ar' },
        };
        const loc = localeMap[payload.region] || { hl: 'en-GB', gl: 'GB', ceid: 'GB:en', lang: 'en' };
        inferredLang = loc.lang;
        finalUrl = `https://news.google.com/rss/search?q=(${encodeURIComponent(rawValue)})+when:2d&hl=${loc.hl}&gl=${loc.gl}&ceid=${loc.ceid}`;
        autoName = `Zoekwoord: ${rawValue.slice(0, 40)}`;
      } else if (payload.type === 'telegram') {
        const cleanHandle = rawValue
          .replace(/^telegram:/i, '')
          .replace(/^@/, '')
          .replace(/^https?:\/\/t\.me\/(s\/)?/i, '')
          .replace(/[/?#].*$/, '')
          .trim();
        if (!/^[a-zA-Z0-9_]{3,64}$/.test(cleanHandle)) {
          notify('Ongeldige Telegram-kanaalnaam (gebruik alleen letters, cijfers of _).', 'warn');
          return;
        }
        finalUrl = `https://t.me/s/${cleanHandle}`;
        autoName = `Telegram: ${cleanHandle}`;
      } else if (payload.type === 'bluesky') {
        const cleanBsky = rawValue
          .replace(/^@/, '')
          .replace(/^https?:\/\/bsky\.app\/profile\//i, '')
          .replace(/[/?#].*$/, '')
          .trim();
        if (!/^[a-zA-Z0-9.-]{3,128}$/.test(cleanBsky)) {
          notify('Ongeldige Bluesky-gebruikersnaam (bijv. bellingcat.com).', 'warn');
          return;
        }
        finalUrl = `https://bsky.app/profile/${cleanBsky}/rss`;
        autoName = `Bluesky: ${cleanBsky}`;
      } else if (payload.type === 'x') {
        const cleanX = rawValue
          .replace(/^https?:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\//i, '')
          .replace(/^@/, '')
          .replace(/[/?#].*$/, '')
          .trim();
        if (!/^[a-zA-Z0-9_]{1,15}$/.test(cleanX)) {
          notify('Ongeldige X-gebruikersnaam (gebruik @handle of https://x.com/naam).', 'warn');
          return;
        }
        finalUrl = `https://x.com/${cleanX}`;
        autoName = `X: @${cleanX}`;
      } else {
        const candidateUrl = /^https?:\/\//i.test(rawValue) ? rawValue : `https://${rawValue}`;
        if (!sanitizeExternalUrl(candidateUrl)) {
          notify('Gebruik een geldige website- of RSS-URL (bijv. https://nos.nl of nu.nl).', 'warn');
          return;
        }
        finalUrl = candidateUrl;
        try {
          const parsedHost = new URL(candidateUrl).hostname.replace(/^www\./, '');
          autoName = parsedHost;
          if (!inferredLang && /\.(nl|be)$/i.test(parsedHost)) {
            inferredLang = 'nl';
          }
        } catch {
          autoName = rawValue.slice(0, 40);
        }
      }

      const resolvedName = payload.name.trim() || autoName;
      const existing = sourcesRef.current.find((s) => s.url.toLowerCase() === finalUrl.toLowerCase());
      if (existing) {
        const updatedSources = sourcesRef.current.map((s) =>
          s.id === existing.id ? { ...s, active: true } : s
        );
        setSources(updatedSources);
        notify(`Bron "${existing.name}" staat al in de lijst en wordt direct ververst.`);
        refreshLiveFeeds(true, updatedSources);
        return;
      }

      const newSource: MonitorSource = {
        id: `src_${Date.now()}`,
        name: resolvedName,
        region: payload.region,
        lang: inferredLang,
        url: finalUrl,
        reliability: payload.reliability,
        active: true,
      };
      const nextSources = [newSource, ...sourcesRef.current];
      setSources(nextSources);
      pushTeamState(undefined, undefined, nextSources);
      notify(`Bron "${resolvedName}" toegevoegd en direct uitgelezen.`);
      refreshLiveFeeds(true, nextSources);
    },
    [notify, pushTeamState, refreshLiveFeeds]
  );

  const handleOpenIncidentResearch = useCallback((itemOrQuery?: OsintItem | string) => {
    if (typeof itemOrQuery === 'string') {
      setResearchSeed({
        query: itemOrQuery,
        seedItem: null,
        autoRunId: Date.now(),
      });
    } else if (itemOrQuery) {
      setResearchSeed({
        query: buildQueryFromMonitorItem(itemOrQuery),
        seedItem: itemOrQuery,
        autoRunId: Date.now(),
      });
    }
    setActivePage('research');
  }, []);

  const handleTrackIncidentAsLiveSource = useCallback(
    (query: string) => {
      const clean = query.trim();
      if (clean.length < 2) return;
      handleAddSource({
        name: `Dossier: ${clean.slice(0, 42)}`,
        type: 'keyword',
        value: clean,
        region: activeRegion,
        reliability: 'medium',
      });
      setActivePage('monitor');
    },
    [activeRegion, handleAddSource]
  );

  const handleAddPresetPack = useCallback(
    (pack: 'ukraine' | 'netherlands') => {
      const packItems = PRESET_SOURCE_PACKS[pack] || [];
      const seen = new Set(sourcesRef.current.map((s) => s.url));
      const toAdd = packItems.filter((s) => !seen.has(s.url));
      if (toAdd.length === 0) {
        notify('Alle bronnen uit deze preset zijn al actief.');
        return;
      }
      const nextSources = [...toAdd, ...sourcesRef.current];
      setSources(nextSources);
      notify(`${toAdd.length} preset-bron(nen) toegevoegd.`);
      refreshLiveFeeds(true, nextSources);
    },
    [notify, refreshLiveFeeds]
  );

  const handlePauseFailingSources = useCallback(() => {
    let paused = 0;
    setSources((prev) =>
      prev.map((s) => {
        if (s.active && (s.lastStatus === 'error' || s.lastStatus === 'empty')) {
          paused++;
          return { ...s, active: false };
        }
        return s;
      })
    );
    notify(`${paused} falende of lege bron(nen) gepauzeerd.`);
  }, [notify]);

  const handleEnableAllSources = useCallback(() => {
    const next = sourcesRef.current.map((s) => ({ ...s, active: true }));
    setSources(next);
    notify('Alle bronnen opnieuw geactiveerd.');
    refreshLiveFeeds(true, next);
  }, [notify, refreshLiveFeeds]);

  const handleAddManualItem = useCallback(
    (payload: {
      category: CategoryId;
      locationKey: string;
      title: string;
      desc: string;
      source: string;
      reliability: ReliabilityLevel;
      url: string;
    }) => {
      const loc = MANUAL_LOCATIONS[Number(payload.locationKey)] || MANUAL_LOCATIONS[0];
      const ts = Date.now();
      const cfg = REGION_CONFIG[loc.region] || REGION_CONFIG.all;
      const formatted = formatRegionalDateTime(ts, cfg.tz);

      const pmesiiInfo = classifyPmesii(
        `${payload.title} ${payload.desc || ''}`,
        payload.category === 'ci',
        payload.category
      );

      const newItem: OsintItem = {
        id: `custom_${ts}_${Math.random().toString(36).slice(2, 5)}`,
        region: loc.region,
        timestamp: ts,
        date: formatted.date,
        time: formatted.time,
        category: payload.category,
        pmesii: pmesiiInfo.primary,
        pmesiiDomains: pmesiiInfo.domains,
        pmesiiReason: pmesiiInfo.reason,
        location: loc.name,
        lat: loc.lat,
        lng: loc.lng,
        origLang: 'nl',
        title: payload.title,
        desc: payload.desc || payload.title,
        sources: [payload.source],
        reliability: payload.reliability,
        url: sanitizeExternalUrl(payload.url),
        isCustom: true,
      };

      const nextItems = [newItem, ...itemsRef.current].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      setItems(nextItems);
      setSelectedId(newItem.id);
      setPanTrigger((n) => n + 1);
      setActiveTab('feed');
      pushTeamState(undefined, nextItems, undefined);
      if (payload.category === 'threat' || payload.category === 'incident') {
        playAlertBeep(soundRef.current);
      }
      notify('Handmatige melding toegevoegd aan kaart en feed.');
    },
    [notify, pushTeamState]
  );

  const handleExportJson = useCallback(() => {
    const defaultUrls = new Set(DEFAULT_SOURCES.map((x) => x.url));
    const payload = {
      exportedAt: new Date().toISOString(),
      extraSources: sources.filter((s) => !defaultUrls.has(s.url)),
      customItems: items.filter((it) => it.isCustom),
      reviewState: reviewMap,
      monitoredAssets,
      pinnedDossiers,
      shiftLog,
    };
    downloadTextFile(
      `OSINT_Dashboard_Backup_${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8;'
    );
    notify('JSON team-backup gedownload (incl. objecten, dossiers & logboek).');
  }, [items, monitoredAssets, notify, pinnedDossiers, reviewMap, shiftLog, sources]);

  const handleImportJson = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result || '{}')) as {
            extraSources?: MonitorSource[];
            customItems?: OsintItem[];
            reviewState?: Record<string, ReviewStatus>;
            monitoredAssets?: MonitoredAsset[];
            pinnedDossiers?: PinnedDossier[];
            shiftLog?: ShiftLogEntry[];
          };

          if (Array.isArray(data.extraSources)) {
            setSources((prev) => {
              const seen = new Set(prev.map((s) => s.url));
              const added = data.extraSources!.filter((s) => s && s.url && !seen.has(s.url));
              return [...added, ...prev];
            });
          }

          if (Array.isArray(data.customItems)) {
            setItems((prev) => {
              const seen = new Set(prev.map((x) => x.id));
              const added = data.customItems!.filter((it) => it && it.id && !seen.has(it.id));
              const next = [...added, ...prev];
              next.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
              return next;
            });
          }

          if (data.reviewState && typeof data.reviewState === 'object') {
            setReviewMap((prev) => ({ ...prev, ...data.reviewState }));
          }

          if (Array.isArray(data.monitoredAssets)) {
            setMonitoredAssets((prev) => {
              const seen = new Set(prev.map((a) => a.name.toLowerCase()));
              const added = data.monitoredAssets!.filter(
                (a) => a && a.name && Number.isFinite(a.lat) && !seen.has(a.name.toLowerCase())
              );
              return [...added, ...prev].slice(0, 40);
            });
          }

          if (Array.isArray(data.pinnedDossiers)) {
            setPinnedDossiers((prev) => {
              const seen = new Set(prev.map((d) => d.id));
              const added = data.pinnedDossiers!.filter((d) => d && d.id && d.query && !seen.has(d.id));
              return [...added, ...prev].slice(0, 20);
            });
          }

          if (Array.isArray(data.shiftLog)) {
            setShiftLog((prev) => {
              const seen = new Set(prev.map((e) => e.id));
              const added = data.shiftLog!.filter((e) => e && e.id && e.title && !seen.has(e.id));
              return [...added, ...prev].slice(0, 120);
            });
          }

          notify('Team-backup succesvol geïmporteerd.');
        } catch {
          notify('Kon het JSON-bestand niet lezen.', 'error');
        }
      };
      reader.readAsText(file);
    },
    [notify]
  );

  const shareUrl = useMemo(
    () => buildShareableUrl(activeRegion, teamRoom, sources, DEFAULT_SOURCES, items),
    [activeRegion, teamRoom, sources, items]
  );

  const activeCfg = REGION_CONFIG[activeRegion] || REGION_CONFIG.all;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#070B14] text-slate-100 lg:overflow-hidden">
      {/* Zwevende melding (toast) ter vervanging van browser alerts */}
      {toast && (
        <div
          role="status"
          className={`fixed top-14 right-4 z-[1400] max-w-sm px-3.5 py-2.5 rounded-lg border text-xs font-medium shadow-2xl backdrop-blur-md flex items-center justify-between gap-3 ${
            toast.tone === 'error'
              ? 'bg-red-950/95 border-red-500/60 text-red-100'
              : toast.tone === 'warn'
                ? 'bg-amber-950/95 border-amber-500/60 text-amber-100'
                : 'bg-[#0B1120]/95 border-sky-500/50 text-slate-100'
          }`}
        >
          <span>{toast.text}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
              className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-semibold whitespace-nowrap cursor-pointer shrink-0"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}

      {/* Bovenste Commandobalk: Rustig overzicht + gekalibreerde dreigingsstatus + landen met lokale tijd */}
      <header className="bg-[#0B1120] border-b border-slate-800/90 shrink-0 relative z-[950]">
        <div className="px-3 lg:px-4 h-12 flex items-center justify-between gap-3">
          {/* Links: Mobiele rail-knop + Merk + Gekalibreerd Dreigingsbeeld (met NCTV-schaal voor NL) */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileRailOpen(true)}
              aria-label="Open opties en tools"
              className="lg:hidden p-1.5 rounded-md border border-slate-800 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
              <h1 className="text-sm sm:text-[15px] font-semibold tracking-tight text-slate-100 truncate">
                <span className="sm:hidden">OSINT Dashboard</span>
                <span className="hidden sm:inline">OSINT Veiligheidsdashboard</span>
              </h1>
            </div>

            <span className="hidden md:block h-4 w-px bg-slate-800 shrink-0" aria-hidden="true" />

            {/* Gekalibreerde dreigingsindicator met uitleg-popover */}
            <div className="relative hidden md:block">
              <button
                type="button"
                onClick={() => setThreatPopoverOpen((v) => !v)}
                title="Klik voor toelichting op het dreigingsniveau (NCTV-schaal voor Nederland vs. conflictregio’s)"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  activeThreat.tone === 'red'
                    ? 'border-red-500/45 bg-red-950/50 text-red-300 hover:bg-red-950/80'
                    : activeThreat.tone === 'orange'
                      ? 'border-orange-500/45 bg-orange-950/50 text-orange-300 hover:bg-orange-950/80'
                      : 'border-amber-500/45 bg-amber-950/45 text-amber-300 hover:bg-amber-950/75'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>{activeThreat.shortLabel}</span>
                <ChevronDown className="w-3 h-3 opacity-75" />
              </button>

              {threatPopoverOpen && (
                <>
                  <div
                    className="fixed inset-0 z-[1040]"
                    onClick={() => setThreatPopoverOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute left-0 mt-1.5 w-[360px] max-w-[90vw] rounded-lg border border-slate-700/90 bg-[#0B1120] shadow-2xl p-3.5 z-[1050] space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                          {activeThreat.scaleLabel} · {activeCfg.shortLabel}
                        </div>
                        <div
                          className={`text-sm font-bold mt-0.5 ${
                            activeThreat.tone === 'red'
                              ? 'text-red-300'
                              : activeThreat.tone === 'orange'
                                ? 'text-orange-300'
                                : 'text-amber-300'
                          }`}
                        >
                          {activeThreat.badgeLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setThreatPopoverOpen(false)}
                        aria-label="Sluit toelichting"
                        className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* NCTV DTN 1–5 visuele balk wanneer Nederland actief is */}
                    {activeRegion === 'netherlands' && activeThreat.nctvLevel && (
                      <div className="space-y-1">
                        <div className="grid grid-cols-5 gap-1">
                          {([1, 2, 3, 4, 5] as const).map((lvl) => {
                            const active = lvl === activeThreat.nctvLevel;
                            const filled = lvl <= activeThreat.nctvLevel!;
                            return (
                              <div
                                key={lvl}
                                className={`h-2 rounded-xs ${
                                  active
                                    ? lvl === 5
                                      ? 'bg-red-500'
                                      : 'bg-amber-400'
                                    : filled
                                      ? 'bg-amber-500/45'
                                      : 'bg-slate-800'
                                }`}
                              />
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono">
                          <span>1 Minimaal</span>
                          <span className="text-amber-300 font-semibold">4 Substantieel</span>
                          <span>5 Kritiek</span>
                        </div>
                      </div>
                    )}

                    <p className="text-xs leading-relaxed text-slate-300">{activeThreat.reason}</p>

                    {/* Officieel BuZa Reisadvies & Luchtvaartcontext */}
                    {REGION_TRAVEL_ADVISORIES[activeRegion] && (() => {
                      const adv = REGION_TRAVEL_ADVISORIES[activeRegion]!;
                      const colorCls =
                        adv.color === 'red'
                          ? 'border-red-500/40 bg-red-950/35 text-red-200'
                          : adv.color === 'orange'
                            ? 'border-orange-500/40 bg-orange-950/35 text-orange-200'
                            : 'border-amber-500/40 bg-amber-950/30 text-amber-200';
                      return (
                        <div className={`rounded-md border p-2.5 space-y-1.5 ${colorCls}`}>
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                            <span>BuZa / Reisadvies</span>
                            <span>{adv.colorLabel}</span>
                          </div>
                          <p className="text-[11px] leading-relaxed text-slate-200/90">{adv.summary}</p>
                          <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                            <a
                              href={adv.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 underline hover:text-white"
                            >
                              <span>NederlandWereldwijd / NCTV</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            {adv.airportUrl && adv.airportName && (
                              <a
                                href={adv.airportUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 underline hover:text-white"
                              >
                                <Plane className="w-3 h-3" />
                                <span>{adv.airportName}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="pt-2 border-t border-slate-800/90 space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Verhouding tussen regio’s
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                        {(['netherlands', 'lebanon', 'ukraine'] as const).map((rId) => {
                          const t = regionThreats[rId];
                          return (
                            <button
                              key={rId}
                              type="button"
                              onClick={() => {
                                handleSelectRegion(rId);
                                setActivePage('monitor');
                                setThreatPopoverOpen(false);
                              }}
                              className="p-1.5 rounded-md border border-slate-800 bg-slate-950/70 hover:bg-slate-800/80 text-left cursor-pointer transition-colors"
                            >
                              <div className="text-slate-300 font-medium truncate">
                                {REGION_CONFIG[rId].shortLabel}
                              </div>
                              <div
                                className={`text-[10px] font-semibold truncate mt-0.5 ${
                                  t.tone === 'red'
                                    ? 'text-red-400'
                                    : t.tone === 'orange'
                                      ? 'text-orange-300'
                                      : 'text-amber-300'
                                }`}
                              >
                                {t.shortLabel}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Midden: 1-klik directe incident-zoekbalk (typ elk onderwerp vanaf elke pagina) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = quickResearchInput.trim();
              if (q.length < 2) {
                setActivePage('research');
                return;
              }
              setResearchSeed({ query: q, seedItem: null, autoRunId: Date.now() });
              setActivePage('research');
              setQuickResearchInput('');
            }}
            className="hidden lg:flex items-center flex-1 max-w-sm mx-1"
          >
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quickResearchInput}
                onChange={(e) => setQuickResearchInput(e.target.value)}
                placeholder="Onderzoek direct elk incident (bijv. Beiroet, Schiphol)..."
                aria-label="Onderzoek direct een incident"
                className="w-full h-8 pl-8 pr-16 rounded-md bg-slate-950/90 border border-slate-800 hover:border-slate-700 focus:border-sky-500/70 focus:outline-none text-xs text-slate-100 placeholder:text-slate-500 transition-colors"
              />
              {quickResearchInput.trim().length >= 2 && (
                <button
                  type="submit"
                  className="absolute right-1 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-[10.5px] font-semibold text-white cursor-pointer transition-colors"
                >
                  Zoek
                </button>
              )}
            </div>
          </form>

          {/* Rechts: Actieve klok + Geofence-alert (indien actief) + 2 primaire knoppen */}
          <div className="flex items-center gap-2 shrink-0">
            {geofenceAlertCount > 0 && (
              <button
                type="button"
                onClick={() => setAssetsModalOpen(true)}
                title={`${geofenceAlertCount} eigen object(en) met recente incidentmelding binnen de straal`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-red-500/55 bg-red-950/65 hover:bg-red-900/70 text-[11.5px] font-semibold text-red-200 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Target className="w-3.5 h-3.5 text-red-400 shrink-0" />
                <span>Geofence ({geofenceAlertCount})</span>
              </button>
            )}

            <span className="hidden xl:inline-flex items-center gap-1.5 text-[11.5px] font-mono tabular-nums text-slate-300 pr-1 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-400">{activeCfg.tzLabel}</span>
              <LiveZoneClock tz={activeCfg.tz} className="text-slate-100 font-semibold" />
            </span>

            <button
              type="button"
              onClick={() => setActivePage((p) => (p === 'research' ? 'monitor' : 'research'))}
              title="Open de OSINT Incident Onderzoeker met AI-samenvatting & snelle social media bronnen"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                activePage === 'research'
                  ? 'border-sky-400 bg-sky-600 text-white'
                  : 'border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {activePage === 'research' ? 'Live Monitor' : 'Incident Onderzoeker'}
              </span>
              <span className="sm:hidden">
                {activePage === 'research' ? 'Monitor' : 'Onderzoek'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSitrepOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-sm"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">1-Klik SITREP</span>
              <span className="sm:hidden">SITREP</span>
            </button>
          </div>
        </div>

        {/* Landen- & Regiobalk met Local Time direct zichtbaar op elke tab */}
        <nav
          aria-label="Landen en lokale tijden"
          className="px-3 lg:px-4 bg-[#070B14] border-t border-slate-800/80 flex items-stretch gap-1 overflow-x-auto"
        >
          {REGION_ORDER.map((r) => {
            const cfg = REGION_CONFIG[r];
            const isAct = activeRegion === r && activePage === 'monitor';
            const threat = regionThreats[r];
            const dotColor =
              threat?.tone === 'red'
                ? 'bg-red-500'
                : threat?.tone === 'orange'
                  ? 'bg-orange-400'
                  : 'bg-amber-400';

            return (
              <button
                key={r}
                type="button"
                onClick={() => {
                  handleSelectRegion(r);
                  if (activePage !== 'monitor') setActivePage('monitor');
                }}
                title={`${cfg.label} · Lokale tijd (${cfg.tzLabel}): ${regionClocks[r] || '--:--'} · ${threat?.shortLabel || ''}`}
                className={`group flex flex-col items-start justify-center px-2.5 py-1.5 border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isAct
                    ? 'border-sky-400 bg-sky-500/10 text-white'
                    : 'border-transparent text-slate-300 hover:text-white hover:bg-slate-900/70'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium leading-tight">
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} aria-hidden="true" />
                  <span>{cfg.shortLabel}</span>
                  <span className="font-mono tabular-nums text-[10.5px] text-slate-500">
                    {regionCounts[r] ?? 0}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1 mt-0.5 pl-3 font-mono tabular-nums text-[10.5px] text-slate-400 leading-none">
                  <span>{regionClocks[r] || '--:--'}</span>
                  <span className="text-[9.5px] text-slate-500 font-sans">
                    {r === 'all' ? 'NL' : cfg.tzLabel}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Hoofd-layout: Linker optie- & toolbalk + Rechter werkruimte */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftToolRail
          collapsed={railCollapsed}
          onToggleCollapse={() => setRailCollapsed((v) => !v)}
          mobileOpen={mobileRailOpen}
          onCloseMobile={() => setMobileRailOpen(false)}
          activePage={activePage}
          onChangePage={setActivePage}
          pinnedDossiersCount={pinnedDossiers.length}
          monitoredAssetsCount={monitoredAssets.length}
          geofenceAlertCount={geofenceAlertCount}
          onOpenAssetsModal={() => setAssetsModalOpen(true)}
          shiftLogCount={shiftLog.length}
          onOpenShiftLog={() => setShiftLogOpen(true)}
          autoRefreshEnabled={autoRefreshEnabled}
          onToggleAutoRefresh={() => setAutoRefreshEnabled((v) => !v)}
          soundEnabled={soundEnabled}
          onToggleSound={() => {
            const next = !soundEnabled;
            setSoundEnabled(next);
            if (next) playAlertBeep(true);
          }}
          highRelOnly={highRelOnly}
          onToggleHighRel={handleToggleHighRel}
          mapWidthPct={mapWidthPct}
          onChangeMapWidthPct={setMapWidthPct}
          onOpenSitrep={() => setSitrepOpen(true)}
          onDownloadExcel={() => downloadOsintExcel(exportVisibleItems, activeRegion)}
          onDownloadHtml={() => downloadStandaloneHtml(notify)}
          onOpenShare={() => setShareModalOpen(true)}
          teamRoom={teamRoom}
          teamHighlightsCount={teamHighlights.length}
          onOpenTeamModal={() => setTeamModalOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenManual={() => setManualOpen(true)}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          {/* Compacte sticky mobiele weergaveschakelaar (< lg) */}
          {activePage === 'monitor' && (
            <div className="sticky top-0 z-[900] lg:hidden px-3.5 py-1.5 bg-[#0B1120]/95 backdrop-blur-md border-b border-slate-800/90 shrink-0">
              <div className="flex items-center justify-between gap-2 mb-1.5 text-[11px]">
                <span className="text-slate-400 truncate">
                  {activeCfg.shortLabel} · <LiveZoneClock tz={activeCfg.tz} className="font-mono text-slate-200" />
                </span>
                <span
                  className={`font-semibold whitespace-nowrap ${
                    activeThreat.tone === 'red'
                      ? 'text-red-400'
                      : activeThreat.tone === 'orange'
                        ? 'text-orange-300'
                        : 'text-amber-300'
                  }`}
                >
                  {activeThreat.shortLabel}
                </span>
              </div>
              <div className="grid grid-cols-3 p-0.5 rounded-lg bg-slate-950/90 border border-slate-800 gap-0.5">
                {(
                  [
                    ['overview', 'Overzicht'],
                    ['map', 'Kaart & Lagen'],
                    ['feed', 'Tijdlijn'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setMobileView(mode)}
                    className={`py-1 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      mobileView === mode
                        ? 'bg-sky-500/20 text-sky-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Hoofd-werkruimte: OF Incident Onderzoeker (volledige pagina) OF Live Monitor (Kaart + Tijdlijn) */}
          {activePage === 'research' ? (
            <IncidentResearchView
              theme={theme}
              monitorItems={items}
              activeRegion={activeRegion}
              seed={researchSeed}
              pinnedDossiers={pinnedDossiers}
              onSavePinnedDossier={handleSavePinnedDossier}
              onRemovePinnedDossier={handleRemovePinnedDossier}
              onUpdatePinnedNotes={handleUpdatePinnedNotes}
              onPlotOnMainMap={handlePlotDossierOnMainMap}
              onBackToMonitor={() => setActivePage('monitor')}
              onTrackAsLiveSource={handleTrackIncidentAsLiveSource}
              onNotify={notify}
            />
          ) : (
            <main
              ref={mainSplitRef}
              className={`flex-1 flex flex-col lg:flex-row lg:min-h-0 lg:overflow-hidden ${
                isResizingSplit ? 'select-none' : ''
              }`}
            >
        <OsintMap
          theme={theme}
          activeRegion={activeRegion}
          visibleItems={exportVisibleItems}
          allItems={activeItems}
          selectedItem={selectedItem}
          categoryCounts={categoryCounts}
          activeCategoryFilter={categoryFilter}
          onSelectCategoryFilter={setCategoryFilter}
          activePmesiiFilter={pmesiiFilter}
          onClearPmesiiFilter={() => setPmesiiFilter('all')}
          onSelectItem={handleSelectItem}
          onOpenDetail={(id) => setDetailItemId(id)}
          onToggleHideItem={handleToggleHideItem}
          isSelectedHidden={selectedItem ? hiddenIds.has(selectedItem.id) : false}
          selectedTeamHighlight={findHighlightForItem(selectedItem)}
          onFlagForTeam={(it) => handleFlagForTeam(it)}
          onUpdateItemLocation={handleUpdateItemLocation}
          lensOpenTrigger={lensOpenTrigger}
          panTrigger={panTrigger}
          onCenterToRegion={() => handleSelectRegion(activeRegion)}
          monitoredAssets={monitoredAssets}
          onOpenAssetsModal={() => setAssetsModalOpen(true)}
          focusCoordsTrigger={focusCoordsTrigger}
          dossierOverlay={dossierOverlay}
          onClearDossierOverlay={() => setDossierOverlay(null)}
          mobileView={mobileView}
          mobileMapHeightPx={mobileMapHeightPx}
          onChangeMobileMapHeightPx={(px) => setMobileMapHeightPx(Math.min(520, Math.max(150, px)))}
        />

        {/* Sleepbare verdelingsbalk tussen Kaart en Tekstvak (desktop) */}
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Sleep om kaart- en tekstbreedte aan te passen"
          aria-valuemin={25}
          aria-valuemax={75}
          aria-valuenow={mapWidthPct}
          title="Sleep horizontaal om kaart of tekstvak groter te maken (dubbelklik = 50/50)"
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsResizingSplit(true);
          }}
          onPointerMove={(e) => {
            if (!isResizingSplit || !mainSplitRef.current) return;
            const rect = mainSplitRef.current.getBoundingClientRect();
            if (rect.width <= 0) return;
            const rawPct = ((e.clientX - rect.left) / rect.width) * 100;
            const clamped = Math.round(Math.min(75, Math.max(25, rawPct)));
            mainSplitRef.current.style.setProperty('--map-width', `${clamped}%`);
            setMapWidthPct(clamped);
          }}
          onPointerUp={() => setIsResizingSplit(false)}
          onPointerCancel={() => setIsResizingSplit(false)}
          onDoubleClick={() => setMapWidthPct(50)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setMapWidthPct((v) => Math.max(25, v - 3));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setMapWidthPct((v) => Math.min(75, v + 3));
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setMapWidthPct(50);
            }
          }}
          className={`hidden lg:flex w-2.5 shrink-0 items-center justify-center border-x cursor-col-resize relative group transition-colors z-30 ${
            isResizingSplit
              ? 'bg-sky-500/25 border-sky-400/70'
              : 'bg-[#080D18] hover:bg-sky-500/15 border-slate-800/90'
          }`}
        >
          <div
            className={`py-3 px-0.5 rounded-full border transition-colors ${
              isResizingSplit
                ? 'bg-sky-500/30 border-sky-400 text-sky-100'
                : 'bg-slate-900 border-slate-700/80 text-slate-400 group-hover:border-sky-500/60 group-hover:text-sky-200'
            }`}
          >
            <GripVertical className="w-3 h-3" />
          </div>

          <span
            className={`pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 px-2 py-1 rounded bg-[#0B1120]/95 border border-slate-700 text-[10.5px] font-mono tabular-nums text-sky-200 whitespace-nowrap shadow-xl transition-opacity ${
              isResizingSplit ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            Kaart {mapWidthPct}% · Tekst {100 - mapWidthPct}%
          </span>
        </div>

        <FeedSidebar
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          activeRegion={activeRegion}
          mobileView={mobileView}
          feedStatusText={feedStatusText}
          isRefreshing={isRefreshing}
          hasLoadedOnce={hasLoadedOnce}
          onRefresh={() => refreshLiveFeeds(true)}
          escalationCount={escalationCount}
          onQuickFilterEscalations={handleQuickFilterEscalations}
          searchQuery={searchQuery}
          onChangeSearch={setSearchQuery}
          watchlistKeywords={watchlistKeywords}
          keywordFilterActive={keywordFilterActive}
          onToggleKeywordFilter={() => setKeywordFilterActive((v) => !v)}
          onAddWatchlistKeyword={handleAddWatchlistKeyword}
          onRemoveWatchlistKeyword={handleRemoveWatchlistKeyword}
          categoryFilter={categoryFilter}
          onChangeCategoryFilter={setCategoryFilter}
          pmesiiFilter={pmesiiFilter}
          onChangePmesiiFilter={setPmesiiFilter}
          pmesiiCounts={pmesiiCounts}
          reliabilityFilter={reliabilityFilter}
          onChangeReliabilityFilter={(rel) => {
            setReliabilityFilter(rel);
            setHighRelOnly(rel === 'high');
          }}
          langFilter={langFilter}
          onChangeLangFilter={setLangFilter}
          availableLangs={availableLangs}
          dateFilter={dateFilter}
          onChangeDateFilter={setDateFilter}
          availableDates={availableDates}
          windowFilter={windowFilter}
          onChangeWindowFilter={setWindowFilter}
          reviewFilter={reviewFilter}
          onChangeReviewFilter={setReviewFilter}
          hiddenIds={hiddenIds}
          showHidden={showHidden}
          onToggleShowHidden={() => setShowHidden((v) => !v)}
          onToggleHideItem={handleToggleHideItem}
          teamHighlights={teamHighlights}
          onFlagForTeam={(it) => handleFlagForTeam(it)}
          onOpenHighlightedItem={handleOpenHighlightedItem}
          onOpenTeamModal={() => setTeamModalOpen(true)}
          onResetFilters={handleResetFilters}
          categoryCounts={categoryCounts}
          visibleItems={visibleItems}
          ciItems={ciItems}
          selectedId={selectedItem?.id || null}
          onSelectItem={handleSelectItem}
          onOpenDetail={(id) => setDetailItemId(id)}
          onResearchItem={(it) => handleOpenIncidentResearch(it)}
          onVerifyWithLens={handleVerifyWithLens}
          onAddToShiftLog={handleAddItemToShiftLog}
          previousVisitTs={previousVisitTs}
          onlyNewSinceVisit={onlyNewSinceVisit}
          newSinceVisitCount={newSinceVisitCount}
          onToggleOnlyNewSinceVisit={() => setOnlyNewSinceVisit((v) => !v)}
          regionActivityTimestamps={regionActivityTimestamps}
          reviewStateMap={reviewMap}
          onCycleReviewStatus={handleCycleReview}
          onCopyItem={handleCopyItem}
          onOpenCiModal={() => setCiModalOpen(true)}
          onDownloadCiExcel={() => downloadCiExcel(exportCiItems, activeRegion)}
          sources={sources}
          onSetSourceReliability={(id, rel) => {
            const next = sources.map((s) => (s.id === id ? { ...s, reliability: rel } : s));
            setSources(next);
            pushTeamState(undefined, undefined, next);
          }}
          onToggleSource={(id) => {
            const next = sources.map((s) => (s.id === id ? { ...s, active: !s.active } : s));
            setSources(next);
            pushTeamState(undefined, undefined, next);
          }}
          onRemoveSource={(id) => {
            const next = sources.filter((s) => s.id !== id);
            setSources(next);
            pushTeamState(undefined, undefined, next);
          }}
          onPauseFailingSources={handlePauseFailingSources}
          onEnableAllSources={handleEnableAllSources}
          onAddPresetPack={handleAddPresetPack}
          onAddSource={handleAddSource}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onAddManualItem={handleAddManualItem}
          onNotify={notify}
        />
            </main>
          )}
        </div>
      </div>

      {/* Modals */}
      <ItemDetailModal
        item={detailItem}
        onClose={() => setDetailItemId(null)}
        reviewStatus={detailItem ? reviewMap[detailItem.id] || 'new' : 'new'}
        onSetReviewStatus={handleSetReviewStatus}
        isHidden={detailItem ? hiddenIds.has(detailItem.id) : false}
        onToggleHideItem={handleToggleHideItem}
        teamRoom={teamRoom}
        teamHighlight={findHighlightForItem(detailItem)}
        onFlagForTeam={handleFlagForTeam}
        onRemoveTeamHighlight={handleRemoveTeamHighlight}
        onOpenTeamModal={() => setTeamModalOpen(true)}
        onSelectOnMap={(id) => handleSelectItem(id, true)}
        onVerifyWithLens={handleVerifyWithLens}
        onResearchItem={(it) => handleOpenIncidentResearch(it)}
        onAddToShiftLog={handleAddItemToShiftLog}
        onSelectPmesiiFilter={(dom) => {
          setPmesiiFilter(dom);
          setActiveTab('feed');
        }}
        onCopyItem={handleCopyItem}
      />

      <AssetsModal
        open={assetsModalOpen}
        onClose={() => setAssetsModalOpen(false)}
        assets={monitoredAssets}
        allItems={activeItems}
        onAddAsset={handleAddAsset}
        onRemoveAsset={handleRemoveAsset}
        onUpdateRadius={handleUpdateAssetRadius}
        onFocusOnMap={handleFocusAssetOnMap}
        onOpenDetail={(id) => setDetailItemId(id)}
        onSelectItem={handleSelectItem}
        onResearchItem={(it) => handleOpenIncidentResearch(it)}
        onNotify={notify}
      />

      <ShiftLogModal
        open={shiftLogOpen}
        onClose={() => setShiftLogOpen(false)}
        entries={shiftLog}
        analystName={analystName}
        activeRegion={activeRegion}
        onAddEntry={handleAddShiftLogEntry}
        onRemoveEntry={handleRemoveShiftLogEntry}
        onClearAll={handleClearShiftLog}
        onCopy={handleCopyText}
      />

      <SitrepModal
        open={sitrepOpen}
        onClose={() => setSitrepOpen(false)}
        activeRegion={activeRegion}
        items={exportVisibleItems}
        onCopy={handleCopyText}
      />

      <CiBriefingModal
        open={ciModalOpen}
        onClose={() => setCiModalOpen(false)}
        activeRegion={activeRegion}
        ciItems={exportCiItems}
        onCopy={handleCopyText}
      />

      <TeamSyncModal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        teamRoom={teamRoom}
        analystName={analystName}
        onChangeAnalystName={setAnalystName}
        teamHighlights={teamHighlights}
        onOpenHighlightedItem={handleOpenHighlightedItem}
        onRemoveHighlight={handleRemoveTeamHighlight}
        onConnectRoom={(room) => {
          setTeamRoom(room);
          try {
            localStorage.setItem(STORAGE_TEAM_KEY, room);
          } catch {
            // negeer
          }
          pushTeamState(room);
          notify(`Verbonden met team-ruimte "${room}".`);
        }}
        onDisconnectRoom={() => {
          setTeamRoom('');
          try {
            localStorage.removeItem(STORAGE_TEAM_KEY);
          } catch {
            // negeer
          }
          notify('Team-ruimte ontkoppeld.');
        }}
        onNotify={notify}
      />

      <ShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        shareUrl={shareUrl}
        activeRegion={activeRegion}
        items={exportVisibleItems}
        onCopy={handleCopyText}
        onDownloadExcel={() => downloadOsintExcel(exportVisibleItems, activeRegion)}
        onDownloadHtml={() => downloadStandaloneHtml(notify)}
        onExportJson={handleExportJson}
      />

      <ManualModal
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        onCopy={handleCopyText}
      />
    </div>
  );
}
