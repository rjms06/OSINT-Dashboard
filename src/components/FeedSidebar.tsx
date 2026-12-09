import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  FilterX,
  Flag,
  Languages,
  Pause,
  Play,
  Plus,
  RefreshCw,
  ScanSearch,
  Search,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ActivitySparkChart } from './OsintWidgets';
import {
  CATEGORY_META,
  MANUAL_LOCATIONS,
  PMESII_META,
  PMESII_ORDER,
  REGION_CONFIG,
  REGION_ORDER,
  RELIABILITY_META,
  REVIEW_META,
  formatRelativeAge,
  getItemPmesii,
  getItemReliability,
  getLanguageMeta,
  sanitizeExternalUrl,
} from '../data/osintConfig';
import type {
  ActiveTab,
  CategoryId,
  MonitorSource,
  OsintItem,
  PmesiiDomain,
  RegionId,
  ReliabilityLevel,
  ReviewStatus,
  TeamHighlight,
  TimeWindowFilter,
} from '../types/osint';

interface FeedSidebarProps {
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  activeRegion: RegionId;
  mobileView?: 'overview' | 'map' | 'feed';
  feedStatusText: string;
  isRefreshing: boolean;
  hasLoadedOnce: boolean;
  onRefresh: () => void;
  escalationCount: number;
  onQuickFilterEscalations: () => void;
  // Filters & Zoekwoorden
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  watchlistKeywords: string[];
  keywordFilterActive: boolean;
  onToggleKeywordFilter: () => void;
  onAddWatchlistKeyword: (kw: string) => void;
  onRemoveWatchlistKeyword: (kw: string) => void;
  categoryFilter: 'all' | CategoryId;
  onChangeCategoryFilter: (cat: 'all' | CategoryId) => void;
  pmesiiFilter: 'all' | PmesiiDomain;
  onChangePmesiiFilter: (dom: 'all' | PmesiiDomain) => void;
  pmesiiCounts: Record<'all' | PmesiiDomain, number>;
  reliabilityFilter: 'all' | ReliabilityLevel;
  onChangeReliabilityFilter: (rel: 'all' | ReliabilityLevel) => void;
  langFilter: string;
  onChangeLangFilter: (lang: string) => void;
  availableLangs: string[];
  dateFilter: string;
  onChangeDateFilter: (d: string) => void;
  availableDates: string[];
  windowFilter: TimeWindowFilter;
  onChangeWindowFilter: (w: TimeWindowFilter) => void;
  reviewFilter: 'all' | ReviewStatus;
  onChangeReviewFilter: (r: 'all' | ReviewStatus) => void;
  hiddenIds: Set<string>;
  showHidden: boolean;
  onToggleShowHidden: () => void;
  onToggleHideItem: (id: string) => void;
  teamHighlights: TeamHighlight[];
  onFlagForTeam: (item: OsintItem) => void;
  onOpenHighlightedItem: (hl: TeamHighlight) => void;
  onOpenTeamModal: () => void;
  onResetFilters: () => void;
  // Data
  categoryCounts: Record<'all' | CategoryId, number>;
  visibleItems: OsintItem[];
  ciItems: OsintItem[];
  selectedId: string | null;
  onSelectItem: (id: string, panMap?: boolean) => void;
  onOpenDetail: (id: string) => void;
  onResearchItem: (item: OsintItem) => void;
  onVerifyWithLens: (id: string) => void;
  onAddToShiftLog: (item: OsintItem) => void;
  previousVisitTs: number | null;
  onlyNewSinceVisit: boolean;
  newSinceVisitCount: number;
  onToggleOnlyNewSinceVisit: () => void;
  regionActivityTimestamps: number[];
  reviewStateMap: Record<string, ReviewStatus>;
  onCycleReviewStatus: (id: string) => void;
  onCopyItem: (item: OsintItem) => void;
  // CI
  onOpenCiModal: () => void;
  onDownloadCiExcel: () => void;
  // Sources
  sources: MonitorSource[];
  onSetSourceReliability: (id: string, rel: ReliabilityLevel) => void;
  onToggleSource: (id: string) => void;
  onRemoveSource: (id: string) => void;
  onPauseFailingSources: () => void;
  onEnableAllSources: () => void;
  onAddPresetPack: (pack: 'ukraine' | 'netherlands') => void;
  onAddSource: (payload: {
    name: string;
    region: RegionId;
    type: 'keyword' | 'telegram' | 'bluesky' | 'x' | 'rss';
    value: string;
    reliability: ReliabilityLevel;
  }) => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  // Manual Add
  onAddManualItem: (payload: {
    category: CategoryId;
    locationKey: string;
    title: string;
    desc: string;
    source: string;
    reliability: ReliabilityLevel;
    url: string;
  }) => void;
  onNotify: (msg: string, tone?: 'info' | 'warn' | 'error') => void;
}

const TIME_WINDOW_OPTIONS: Array<{ id: TimeWindowFilter; label: string; short: string }> = [
  { id: '1h', label: 'Laatste uur', short: '1u' },
  { id: '24h', label: '24 uur', short: '24u' },
  { id: '48h', label: '48 uur', short: '48u' },
  { id: '7d', label: '7 dagen', short: '7d' },
  { id: 'all', label: 'Alles', short: 'Alles' },
];

type SourceInputType = 'keyword' | 'telegram' | 'bluesky' | 'x' | 'rss';

const SOURCE_TYPE_OPTIONS: Array<{
  id: SourceInputType;
  label: string;
  placeholder: string;
  helper: string;
}> = [
  {
    id: 'keyword',
    label: 'Zoekwoord',
    placeholder: 'Bijv. Bagdad OR Erbil, of "Schiphol" drone',
    helper: 'Zoekt automatisch lokaal veiligheidsnieuws op trefwoord of plaatsnaam.',
  },
  {
    id: 'x',
    label: 'X-account',
    placeholder: 'Bijv. @GeoConfirmed of https://x.com/OSINTtechnical',
    helper: 'Leest openbare X-tijdlijnen uit zonder API-sleutel.',
  },
  {
    id: 'telegram',
    label: 'Telegram',
    placeholder: 'Bijv. noel_reports of https://t.me/s/DeepStateUA',
    helper: 'Leest openbare Telegram-kanalen (t.me/s/...).',
  },
  {
    id: 'bluesky',
    label: 'Bluesky',
    placeholder: 'Bijv. bellingcat.com of https://bsky.app/profile/...',
    helper: 'Gebruikt de openbare Bluesky RSS-feed van het profiel.',
  },
  {
    id: 'rss',
    label: 'Website / RSS',
    placeholder: 'Bijv. https://nos.nl, nu.nl of https://www.security.nl/rss/headlines.xml',
    helper: 'Werkt met gewone nieuwswebsites (zoekt automatisch de feed) én directe RSS-URLs.',
  },
];

const QUICK_ADD_OSINT_SOURCES: Array<{
  label: string;
  name: string;
  type: SourceInputType;
  value: string;
  region: RegionId;
  reliability: ReliabilityLevel;
  matchUrlHint: string;
}> = [
  {
    label: '@GeoConfirmed (X)',
    name: 'X OSINT: GeoConfirmed',
    type: 'x',
    value: 'GeoConfirmed',
    region: 'all',
    reliability: 'high',
    matchUrlHint: 'x.com/geoconfirmed',
  },
  {
    label: 'NOELreports (TG)',
    name: 'Telegram OSINT: NOELreports',
    type: 'telegram',
    value: 'noel_reports',
    region: 'ukraine',
    reliability: 'medium',
    matchUrlHint: 't.me/s/noel_reports',
  },
  {
    label: 'Reisadvies & Evacuatie (NL)',
    name: 'NL Reisadvies & Evacuatie',
    type: 'keyword',
    value: 'reisadvies OR evacuatie OR "Buitenlandse Zaken"',
    region: 'netherlands',
    reliability: 'high',
    matchUrlHint: 'reisadvies',
  },
  {
    label: 'Hormuz & Rode Zee',
    name: 'Hormuz & Rode Zee Maritiem',
    type: 'keyword',
    value: '"Strait of Hormuz" OR "Red Sea" OR "Bab el-Mandeb" OR tanker',
    region: 'mena_other',
    reliability: 'medium',
    matchUrlHint: 'hormuz',
  },
  {
    label: 'Beiroet Airport & Haven',
    name: 'Beiroet Airport & Haven',
    type: 'keyword',
    value: '"Beirut airport" OR "Port of Beirut" OR Nabatieh OR Tyre',
    region: 'lebanon',
    reliability: 'medium',
    matchUrlHint: 'beirut%20airport',
  },
];

function detectSourceInputType(raw: string): { type: SourceInputType; hint: string } {
  const val = raw.trim();
  if (/^https?:\/\/(www\.|mobile\.)?(x\.com|twitter\.com)\//i.test(val)) {
    return { type: 'x', hint: 'Automatisch herkend als X-profiel' };
  }
  if (/^https?:\/\/t\.me\//i.test(val) || /^telegram:/i.test(val)) {
    return { type: 'telegram', hint: 'Automatisch herkend als Telegram-kanaal' };
  }
  if (/^https?:\/\/bsky\.app\/profile\//i.test(val) || /^[a-z0-9.-]+\.bsky\.social$/i.test(val)) {
    return { type: 'bluesky', hint: 'Automatisch herkend als Bluesky-profiel' };
  }
  if (/^https?:\/\//i.test(val)) {
    return { type: 'rss', hint: 'Automatisch herkend als website / RSS-feed' };
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(val) && !val.includes(' ')) {
    return { type: 'rss', hint: 'Automatisch herkend als nieuwswebsite' };
  }
  if (val.startsWith('@')) {
    if (val.includes('.')) {
      return { type: 'bluesky', hint: 'Automatisch herkend via domeinnaam als Bluesky-profiel' };
    }
    return { type: 'x', hint: 'Automatisch herkend via @ als X-profiel' };
  }
  return { type: 'keyword', hint: 'Zoekt als trefwoord of plaatsnaam in lokaal nieuws' };
}

export function FeedSidebar(props: FeedSidebarProps) {
  const {
    activeTab,
    onChangeTab,
    activeRegion,
    mobileView = 'overview',
    feedStatusText,
    isRefreshing,
    hasLoadedOnce,
    onRefresh,
    escalationCount,
    onQuickFilterEscalations,
    searchQuery,
    onChangeSearch,
    watchlistKeywords,
    keywordFilterActive,
    onToggleKeywordFilter,
    onAddWatchlistKeyword,
    onRemoveWatchlistKeyword,
    categoryFilter,
    onChangeCategoryFilter,
    pmesiiFilter,
    onChangePmesiiFilter,
    pmesiiCounts,
    reliabilityFilter,
    onChangeReliabilityFilter,
    langFilter,
    onChangeLangFilter,
    availableLangs,
    dateFilter,
    onChangeDateFilter,
    availableDates,
    windowFilter,
    onChangeWindowFilter,
    reviewFilter,
    onChangeReviewFilter,
    hiddenIds,
    showHidden,
    onToggleShowHidden,
    onToggleHideItem,
    teamHighlights,
    onFlagForTeam,
    onOpenHighlightedItem,
    onOpenTeamModal,
    onResetFilters,
    categoryCounts,
    visibleItems,
    ciItems,
    selectedId,
    onSelectItem,
    onOpenDetail,
    onResearchItem,
    onVerifyWithLens,
    onAddToShiftLog,
    previousVisitTs,
    onlyNewSinceVisit,
    newSinceVisitCount,
    onToggleOnlyNewSinceVisit,
    regionActivityTimestamps,
    reviewStateMap,
    onCycleReviewStatus,
    onCopyItem,
    onOpenCiModal,
    onDownloadCiExcel,
    sources,
    onSetSourceReliability,
    onToggleSource,
    onRemoveSource,
    onPauseFailingSources,
    onEnableAllSources,
    onAddPresetPack,
    onAddSource,
    onExportJson,
    onImportJson,
    onAddManualItem,
    onNotify,
  } = props;

  // Filters standaard ingeklapt zodat een bezoeker direct rustig aan de slag kan
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [briefingOpen, setBriefingOpen] = useState(true);
  const [newKeywordInput, setNewKeywordInput] = useState('');
  const [expandedOrigIds, setExpandedOrigIds] = useState<Record<string, boolean>>({});

  // Top 3 belangrijkste actuele ontwikkelingen voor 1-oogopslag overzicht ("Nu Actueel")
  const topHighlights = useMemo(() => {
    const nowTs = Date.now();
    const catWeight: Record<CategoryId, number> = {
      threat: 36,
      incident: 30,
      protest: 24,
      ci: 22,
      security: 18,
      news: 8,
    };
    const scored = visibleItems
      .filter((it) => !hiddenIds.has(it.id))
      .map((it) => {
        const ageHours = it.timestamp ? Math.max(0, (nowTs - it.timestamp) / 3600_000) : 72;
        const recencyBonus = ageHours <= 2 ? 26 : ageHours <= 6 ? 19 : ageHours <= 18 ? 11 : ageHours <= 36 ? 5 : 0;
        const multiBonus = Math.min(28, Math.max(0, it.sources.length - 1) * 14);
        const relBonus = getItemReliability(it) === 'high' ? 6 : 0;
        const escBonus = reviewStateMap[it.id] === 'escalate' ? 20 : 0;
        const score = (catWeight[it.category] || 8) + recencyBonus + multiBonus + relBonus + escBonus;
        return { item: it, score };
      })
      .sort((a, b) => b.score - a.score || (b.item.timestamp || 0) - (a.item.timestamp || 0));

    const picked: OsintItem[] = [];
    const usedPrefixes = new Set<string>();
    for (const entry of scored) {
      const prefix = entry.item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 26);
      if (prefix && usedPrefixes.has(prefix)) continue;
      if (prefix) usedPrefixes.add(prefix);
      picked.push(entry.item);
      if (picked.length >= 3) break;
    }
    return picked;
  }, [hiddenIds, reviewStateMap, visibleItems]);

  // Bron toevoegen formulierstate
  const [srcName, setSrcName] = useState('');
  const [srcRegion, setSrcRegion] = useState<RegionId>('all');
  const [srcType, setSrcType] = useState<SourceInputType>('keyword');
  const [srcTypeAuto, setSrcTypeAuto] = useState(true);
  const [srcValue, setSrcValue] = useState('');
  const [srcRel, setSrcRel] = useState<ReliabilityLevel>('medium');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Handmatige melding formulierstate
  const [manCat, setManCat] = useState<CategoryId>('news');
  const [manLocIdx, setManLocIdx] = useState<string>('0');
  const [manTitle, setManTitle] = useState('');
  const [manDesc, setManDesc] = useState('');
  const [manSource, setManSource] = useState('');
  const [manRel, setManRel] = useState<ReliabilityLevel>('medium');
  const [manUrl, setManUrl] = useState('');

  const toggleOrigTitle = (id: string) => {
    setExpandedOrigIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const activeFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (reliabilityFilter !== 'all' ? 1 : 0) +
    (langFilter !== 'all' ? 1 : 0) +
    (dateFilter !== 'all' ? 1 : 0) +
    (reviewFilter !== 'all' ? 1 : 0) +
    (keywordFilterActive && watchlistKeywords.length > 0 ? 1 : 0) +
    (onlyNewSinceVisit ? 1 : 0) +
    (showHidden ? 1 : 0);

  const highlightByItemId = new Map<string, TeamHighlight>();
  for (const hl of teamHighlights) {
    highlightByItemId.set(hl.itemId, hl);
    if (hl.item.url) highlightByItemId.set(`url:${hl.item.url}`, hl);
  }
  const getHighlightForItem = (it: OsintItem): TeamHighlight | undefined =>
    highlightByItemId.get(it.id) || (it.url ? highlightByItemId.get(`url:${it.url}`) : undefined);

  const groupedManualLocations = MANUAL_LOCATIONS.reduce<
    Record<string, Array<{ idx: number; label: string }>>
  >((acc, loc, idx) => {
    if (!acc[loc.groupLabel]) acc[loc.groupLabel] = [];
    acc[loc.groupLabel].push({ idx, label: loc.label });
    return acc;
  }, {});

  const handlePrefillCi = () => {
    setManCat('ci');
    onChangeTab('add');
  };

  const submitSource = (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcValue.trim()) {
      onNotify('Plak een link, @kanaal, feed-URL of typ een zoekwoord/stad.', 'warn');
      return;
    }
    onAddSource({
      name: srcName.trim(),
      region: srcRegion,
      type: srcType,
      value: srcValue.trim(),
      reliability: srcRel,
    });
    setSrcName('');
    setSrcValue('');
    setSrcTypeAuto(true);
    setSrcType('keyword');
  };

  const activeSourceTypeMeta =
    SOURCE_TYPE_OPTIONS.find((opt) => opt.id === srcType) || SOURCE_TYPE_OPTIONS[0];
  const detectedMeta = srcValue.trim() ? detectSourceInputType(srcValue) : null;

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manTitle.trim()) {
      onNotify('Vul minimaal een korte titel in.', 'warn');
      return;
    }
    onAddManualItem({
      category: manCat,
      locationKey: manLocIdx,
      title: manTitle.trim(),
      desc: manDesc.trim(),
      source: manSource.trim() || 'Team-melding',
      reliability: manRel,
      url: manUrl.trim(),
    });
    setManTitle('');
    setManDesc('');
    setManSource('');
    setManUrl('');
  };

  const activeSourcesCount = sources.filter((s) => s.active).length;
  const okSourcesCount = sources.filter((s) => s.lastStatus === 'ok').length;
  const errSourcesCount = sources.filter((s) => s.lastStatus === 'error').length;

  return (
    <aside
      className={`${
        mobileView === 'map' ? 'hidden lg:flex' : 'flex'
      } w-full lg:flex-1 lg:min-w-[300px] shrink-0 flex-col lg:h-full bg-[#0A0F1D] lg:overflow-hidden`}
    >
      {/* 4 Strakke Werkruimte-tabs */}
      <nav className="flex items-stretch border-b border-slate-800/90 bg-[#0D1322] shrink-0">
        <button
          type="button"
          onClick={() => onChangeTab('feed')}
          className={`flex-1 py-2.5 px-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap text-center ${
            activeTab === 'feed'
              ? 'border-sky-400 text-white bg-[#0A0F1D]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Tijdlijn <span className="font-mono tabular-nums text-slate-400">({visibleItems.length})</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('ci')}
          className={`flex-1 py-2.5 px-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap text-center ${
            activeTab === 'ci'
              ? 'border-pink-400 text-pink-100 bg-[#0A0F1D]'
              : 'border-transparent text-pink-300/80 hover:text-pink-200'
          }`}
        >
          <span className="sm:hidden">CI</span>
          <span className="hidden sm:inline">Contra-Inl.</span>{' '}
          <span className="font-mono tabular-nums">({categoryCounts.ci})</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('sources')}
          className={`flex-1 py-2.5 px-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap text-center ${
            activeTab === 'sources'
              ? 'border-sky-400 text-white bg-[#0A0F1D]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Bronnen <span className="font-mono tabular-nums text-slate-400">({activeSourcesCount})</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTab('add')}
          className={`flex-1 py-2.5 px-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap text-center ${
            activeTab === 'add'
              ? 'border-sky-400 text-white bg-[#0A0F1D]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          + Melding
        </button>
      </nav>

      {/* Overzichtelijke 2-rijs Werkbalk voor Tijdlijn */}
      {activeTab === 'feed' && (
        <div className="border-b border-slate-800/90 bg-[#0D1322]/70 shrink-0">
          {/* Rij 1: Zoeken + Snelle periode (1u/24u/Alles) + Filters + Ververs */}
          <div className="px-3.5 py-2 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[150px]">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onChangeSearch(e.target.value)}
                placeholder="Zoek melding, locatie of bron..."
                className="w-full bg-slate-950/85 border border-slate-800 focus:border-sky-500/60 focus:outline-none rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>

            <div className="hidden sm:inline-flex items-center p-0.5 rounded-md bg-slate-950 border border-slate-800 shrink-0">
              {(
                [
                  ['1h', '1u'],
                  ['24h', '24u'],
                  ['all', 'Alles'],
                ] as const
              ).map(([id, lbl]) => {
                const isAct = windowFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeWindowFilter(id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      isAct ? 'bg-sky-500/20 text-sky-100' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filtersOpen || activeFilterCount > 0
                  ? 'border-sky-500/50 bg-sky-500/15 text-sky-100'
                  : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              {filtersOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title={feedStatusText}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-800 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">{isRefreshing ? 'Scannen...' : 'Ververs'}</span>
            </button>
          </div>

          {/* Rij 2: PMESII-grondlaag in één strakke balk */}
          <div className="px-3.5 py-1.5 flex items-center gap-1.5 border-t border-slate-800/60 overflow-x-auto bg-[#090E1B]/75">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mr-0.5 shrink-0">
              PMESII
            </span>
            <button
              type="button"
              onClick={() => onChangePmesiiFilter('all')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                pmesiiFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Alle <span className="font-mono tabular-nums text-slate-500">{pmesiiCounts.all ?? 0}</span>
            </button>
            {PMESII_ORDER.map((dom) => {
              const pm = PMESII_META[dom];
              const isAct = pmesiiFilter === dom;
              return (
                <button
                  key={dom}
                  type="button"
                  onClick={() => onChangePmesiiFilter(isAct ? 'all' : dom)}
                  title={`${pm.fullLabel} — ${pm.desc}`}
                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    isAct
                      ? `${pm.borderClass} ${pm.textClass} font-semibold`
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-900/70 font-medium'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${pm.dotClass}`} />
                  <span>{pm.shortLabel}</span>
                  <span className="font-mono tabular-nums opacity-75">{pmesiiCounts[dom] ?? 0}</span>
                </button>
              );
            })}
          </div>

          {/* Compacte 24-uurs escalatiegrafiek + "Nieuw sinds laatste bezoek" schakelaar */}
          {(regionActivityTimestamps.length > 0 || newSinceVisitCount > 0 || onlyNewSinceVisit) && (
            <div className="px-3.5 py-2 border-t border-slate-800/60 bg-[#080D1A]/75 flex flex-col gap-2">
              {regionActivityTimestamps.length > 0 && (
                <ActivitySparkChart
                  timestamps={regionActivityTimestamps}
                  label="Meldingen afgelopen 24u"
                  compact
                />
              )}
              {(newSinceVisitCount > 0 || onlyNewSinceVisit) && (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={onToggleOnlyNewSinceVisit}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border font-medium cursor-pointer transition-colors ${
                      onlyNewSinceVisit
                        ? 'border-emerald-500/55 bg-emerald-500/20 text-emerald-200'
                        : 'border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>
                      {onlyNewSinceVisit
                        ? `Filter actief: nieuw sinds vorig bezoek (${newSinceVisitCount})`
                        : `Nieuw sinds vorig bezoek (${newSinceVisitCount})`}
                    </span>
                  </button>
                  {onlyNewSinceVisit && (
                    <button
                      type="button"
                      onClick={onToggleOnlyNewSinceVisit}
                      className="text-slate-400 hover:text-slate-100 cursor-pointer"
                    >
                      Toon alles
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Geordende Filter-, Zoekwoorden- en Oogje-lade (uitgeklapt op aanvraag) */}
          {filtersOpen && (
            <div className="px-3.5 py-3 space-y-3 border-t border-slate-800/80 bg-[#080D1A]">
              {/* Groep 1: Periode & Categorie */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-300">Tijdvenster &amp; Categorie</span>
                  {escalationCount > 0 && (
                    <button
                      type="button"
                      onClick={onQuickFilterEscalations}
                      className="inline-flex items-center gap-1 text-red-300 hover:text-red-200 font-medium cursor-pointer"
                    >
                      <AlertTriangle className="w-3 h-3" />
                      <span>Toon {escalationCount} escalatie(s)</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {TIME_WINDOW_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeWindowFilter(opt.id)}
                      className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                        windowFilter === opt.id
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-100'
                          : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 'news', 'incident', 'threat', 'protest', 'security', 'ci'] as const).map((cat) => {
                    const label = cat === 'all' ? 'Alle typen' : CATEGORY_META[cat].shortLabel;
                    const isAct = categoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => onChangeCategoryFilter(cat)}
                        className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                          isAct
                            ? 'bg-sky-500/20 border-sky-500/50 text-sky-100'
                            : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label} <span className="font-mono tabular-nums opacity-75">{categoryCounts[cat] ?? 0}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Groep 2: Eigenschappen */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                <select
                  aria-label="Filter op betrouwbaarheid"
                  value={reliabilityFilter}
                  onChange={(e) => onChangeReliabilityFilter(e.target.value as 'all' | ReliabilityLevel)}
                  className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[11px] text-slate-300"
                >
                  <option value="all">Bron: Alle</option>
                  <option value="high">Hoog</option>
                  <option value="medium">Gemiddeld</option>
                  <option value="low">Laag</option>
                </select>

                <select
                  aria-label="Filter op originele taal"
                  value={langFilter}
                  onChange={(e) => onChangeLangFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[11px] text-slate-300"
                >
                  <option value="all">Taal: Alle</option>
                  {availableLangs.map((code) => {
                    const lm = getLanguageMeta(code);
                    return (
                      <option key={code} value={code}>
                        {lm.name} ({lm.code})
                      </option>
                    );
                  })}
                </select>

                <select
                  aria-label="Filter op datum"
                  value={dateFilter}
                  onChange={(e) => onChangeDateFilter(e.target.value)}
                  className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[11px] text-slate-300 font-mono tabular-nums"
                >
                  <option value="all">Datum: Alle</option>
                  {availableDates.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter op beoordelingsstatus"
                  value={reviewFilter}
                  onChange={(e) => onChangeReviewFilter(e.target.value as 'all' | ReviewStatus)}
                  className="bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[11px] text-slate-300"
                >
                  <option value="all">Status: Alle</option>
                  <option value="new">Nieuw</option>
                  <option value="checked">Gecontroleerd</option>
                  <option value="escalate">Escalatie</option>
                </select>
              </div>

              {/* Groep 3: Specifieke zoekwoorden (Watchlist) */}
              <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Zoekwoorden-watchlist
                  </span>
                  {watchlistKeywords.length > 0 && (
                    <button
                      type="button"
                      onClick={onToggleKeywordFilter}
                      className={`px-2 py-0.5 rounded border text-[10.5px] font-medium cursor-pointer ${
                        keywordFilterActive
                          ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {keywordFilterActive ? 'Watchlist: AAN' : 'Watchlist: UIT'}
                    </button>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newKeywordInput.trim()) return;
                    onAddWatchlistKeyword(newKeywordInput);
                    setNewKeywordInput('');
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    placeholder="Voeg trefwoord toe (bijv. drone, Schiphol, GPS)..."
                    className="flex-1 min-w-0 bg-slate-950 border border-slate-800 focus:border-emerald-500/60 focus:outline-none rounded px-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white cursor-pointer shrink-0"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Voeg toe</span>
                  </button>
                </form>

                {watchlistKeywords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {watchlistKeywords.map((kw) => (
                      <span
                        key={kw}
                        className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded border border-slate-700 bg-slate-900 text-[11px] text-slate-200"
                      >
                        <span>{kw}</span>
                        <button
                          type="button"
                          onClick={() => onRemoveWatchlistKeyword(kw)}
                          title={`Verwijder "${kw}"`}
                          className="p-0.5 rounded hover:bg-red-500/20 hover:text-red-300 text-slate-400 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Groep 4: Verborgen berichten (oogje) & Reset */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={onToggleShowHidden}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                    showHidden
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                      : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  <span>
                    {showHidden
                      ? `Verborgen berichten zichtbaar (${hiddenIds.size})`
                      : `Toon verborgen berichten (${hiddenIds.size})`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-800 bg-slate-900 hover:bg-slate-800 text-[11px] text-slate-300 cursor-pointer"
                >
                  <FilterX className="w-3 h-3" />
                  <span>Reset alles</span>
                </button>
              </div>
            </div>
          )}

          {/* Compacte contextstrip (alleen zichtbaar bij Team-attentie, actief filter of verborgen berichten) */}
          {(teamHighlights.length > 0 || (keywordFilterActive && watchlistKeywords.length > 0) || pmesiiFilter !== 'all' || showHidden) && (
            <div className="px-3.5 py-1.5 border-t border-slate-800/60 bg-[#070B14]/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {teamHighlights.length > 0 && (
                <button
                  type="button"
                  onClick={() => onOpenHighlightedItem(teamHighlights[0])}
                  className="inline-flex items-center gap-1.5 text-amber-200 hover:text-amber-100 min-w-0 truncate cursor-pointer"
                >
                  <Flag className="w-3 h-3 text-amber-400 shrink-0" />
                  <span className="truncate">
                    <strong>Team-tip ({teamHighlights.length}):</strong> {teamHighlights[0].author} wees op &ldquo;
                    {teamHighlights[0].item.title}&rdquo;
                  </span>
                </button>
              )}
              <div className="flex items-center gap-2 ml-auto shrink-0">
                {teamHighlights.length > 1 && (
                  <button
                    type="button"
                    onClick={onOpenTeamModal}
                    className="text-sky-400 hover:text-sky-300 underline cursor-pointer"
                  >
                    Alle tips
                  </button>
                )}
                {showHidden && (
                  <button
                    type="button"
                    onClick={onToggleShowHidden}
                    className="text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    Verberg uitgezette weer
                  </button>
                )}
                {(pmesiiFilter !== 'all' || (keywordFilterActive && watchlistKeywords.length > 0)) && (
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Wis filters
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: CHRONOLOGISCHE TIJDLIJN */}
      {activeTab === 'feed' && (
        <div className="flex-1 lg:overflow-y-auto divide-y divide-slate-800/70">
          {!hasLoadedOnce && isRefreshing && visibleItems.length <= 2 ? (
            <div className="p-4 space-y-3">
              {[0, 1, 2, 3].map((n) => (
                <div key={n} className="rounded-lg border border-slate-800/70 bg-slate-900/40 p-3.5 space-y-2 animate-pulse">
                  <div className="h-3 w-44 bg-slate-800 rounded" />
                  <div className="h-4 w-5/6 bg-slate-800 rounded" />
                  <div className="h-3 w-full bg-slate-800/70 rounded" />
                </div>
              ))}
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm font-medium text-slate-200">
                {windowFilter === '1h'
                  ? 'Geen meldingen in het laatste uur voor deze selectie.'
                  : 'Geen meldingen gevonden voor deze regio of filters.'}
              </p>
              <p className="text-xs text-slate-400">
                Schakel over naar 24 uur of Alles, wis de actieve filters of ververs de bronnen.
              </p>
              <div className="flex items-center justify-center gap-2">
                {windowFilter === '1h' && (
                  <button
                    type="button"
                    onClick={() => onChangeWindowFilter('24h')}
                    className="px-3 py-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-medium text-sky-200 cursor-pointer"
                  >
                    Bekijk laatste 24u
                  </button>
                )}
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Filters resetten
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white cursor-pointer"
                >
                  Nu verversen
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 1-Oogopslag Situatieoverzicht: Nu Actueel — Hoofdpunten */}
              {topHighlights.length > 0 && !searchQuery.trim() && (
                <section
                  aria-label="Nu actueel hoofdpunten"
                  className="bg-[#0B1120] border-b border-slate-800/90 px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" aria-hidden="true" />
                      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 truncate">
                        Nu actueel · {(REGION_CONFIG[activeRegion] || REGION_CONFIG.all).shortLabel}
                      </h2>
                      <span className="text-[10.5px] text-slate-500 font-mono tabular-nums">
                        ({topHighlights.length} hoofdpunten)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBriefingOpen((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-100 cursor-pointer shrink-0"
                    >
                      <span>{briefingOpen ? 'Inklappen' : 'Toon'}</span>
                      {briefingOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                  </div>

                  {briefingOpen && (
                    <ol className="mt-2 space-y-1.5">
                      {topHighlights.map((hl) => {
                        const hlMeta = CATEGORY_META[hl.category] || CATEGORY_META.news;
                        const hlAge = formatRelativeAge(hl.timestamp);
                        return (
                          <li
                            key={`hl_${hl.id}`}
                            className="group rounded-md border border-slate-800/80 bg-slate-950/65 hover:border-sky-500/40 px-2.5 py-2 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectItem(hl.id, true);
                                  onOpenDetail(hl.id);
                                }}
                                className="text-left min-w-0 flex-1 cursor-pointer"
                              >
                                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-slate-400">
                                  <span className={`inline-flex items-center gap-1 font-semibold ${hlMeta.textClass}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${hlMeta.dotClass}`} />
                                    {hlMeta.shortLabel}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-300 truncate max-w-[140px]">{hl.location}</span>
                                  {hlAge && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono tabular-nums">{hlAge}</span>
                                    </>
                                  )}
                                  {hl.sources.length > 1 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-emerald-300 font-medium">
                                        {hl.sources.length} bronnen
                                      </span>
                                    </>
                                  )}
                                </div>
                                <p className="text-xs font-medium text-slate-100 group-hover:text-sky-200 leading-snug line-clamp-2 mt-0.5">
                                  {hl.title}
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onResearchItem(hl);
                                }}
                                title="Start direct een OSINT-dossier over dit punt"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/25 text-[10.5px] font-semibold text-sky-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                              >
                                <ScanSearch className="w-3 h-3" />
                                <span>Dossier</span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              )}

              {visibleItems.map((item) => {
              const meta = CATEGORY_META[item.category] || CATEGORY_META.news;
              const pmesiiInfo = getItemPmesii(item);
              const pmesiiMeta = PMESII_META[pmesiiInfo.primary];
              const isSel = item.id === selectedId;
              const relKey = getItemReliability(item);
              const rel = RELIABILITY_META[relKey];
              const revKey = reviewStateMap[item.id] || 'new';
              const rev = REVIEW_META[revKey];
              const relAge = formatRelativeAge(item.timestamp);
              const safeUrl = sanitizeExternalUrl(item.url);
              const regShort = (REGION_CONFIG[item.region] || REGION_CONFIG.all).shortLabel;
              const langMeta = getLanguageMeta(item.origLang || 'nl');
              const isForeign = (item.origLang || 'nl') !== 'nl';
              const hasDifferentOrig = Boolean(
                item.origTitle && item.origTitle.trim().toLowerCase() !== item.title.trim().toLowerCase()
              );
              const showOrig = Boolean(expandedOrigIds[item.id]);

              const isHiddenItem = hiddenIds.has(item.id);
              const itemHighlight = getHighlightForItem(item);

              return (
                <article
                  key={item.id}
                  onClick={() => {
                    onSelectItem(item.id, false);
                    onOpenDetail(item.id);
                  }}
                  className={`px-4 py-3.5 cursor-pointer transition-colors ${
                    isHiddenItem
                      ? 'opacity-55 bg-slate-950/70'
                      : isSel
                        ? 'bg-slate-800/55'
                        : 'hover:bg-slate-900/50'
                  }`}
                >
                  {/* Bovenregel: Links categorie + PMESII-domein + regio + tijd · Rechts klein taal + status + Team + Oogje */}
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400 min-w-0">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                        {meta.shortLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${pmesiiMeta.textClass}`} title={pmesiiInfo.reason}>
                        {pmesiiMeta.shortLabel}
                        {pmesiiInfo.domains.length > 1
                          ? `+${pmesiiInfo.domains
                              .slice(1)
                              .map((d) => PMESII_META[d].code)
                              .join('')}`
                          : ''}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">{regShort}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-300">
                        {item.time}
                      </span>
                      {Date.now() - (item.timestamp || 0) < 90 * 60_000 && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                          VERS
                        </span>
                      )}
                      {previousVisitTs && (item.timestamp || 0) > previousVisitTs && (
                        <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                          NIEUW
                        </span>
                      )}
                      {relAge && (
                        <span className="text-slate-500">({relAge})</span>
                      )}
                    </div>

                    {/* Hoekje rechtsboven: taal · status · team-vlag · oogje */}
                    <div className="flex items-center gap-2 shrink-0">
                      {hasDifferentOrig ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleOrigTitle(item.id);
                          }}
                          title={`Vertaald uit ${langMeta.name} — klik om originele tekst te bekijken`}
                          className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-sky-300 cursor-pointer transition-colors"
                        >
                          <Languages className="w-3 h-3 opacity-75" />
                          <span>{isForeign ? `${langMeta.code} → NL` : langMeta.code}</span>
                        </button>
                      ) : (
                        <span
                          title={`Originele taal: ${langMeta.name}`}
                          className="text-[10px] font-mono text-slate-500"
                        >
                          {isForeign ? `${langMeta.code} → NL` : langMeta.code}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onCycleReviewStatus(item.id);
                        }}
                        title="Klik om beoordelingsstatus te wijzigen"
                        className={`text-[10.5px] font-semibold cursor-pointer transition-colors ${rev.textClass} hover:underline`}
                      >
                        {rev.label}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFlagForTeam(item);
                        }}
                        title={
                          itemHighlight
                            ? `Aangewezen voor team door ${itemHighlight.author}`
                            : 'Wijs collega’s in Team Sync op dit bericht'
                        }
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          itemHighlight
                            ? 'text-amber-300 bg-amber-500/20'
                            : 'text-slate-500 hover:text-amber-300 hover:bg-slate-800'
                        }`}
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleHideItem(item.id);
                        }}
                        title={
                          isHiddenItem
                            ? 'Oogje aan: zet dit bericht weer aan'
                            : 'Oogje uit: verberg irrelevant bericht'
                        }
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isHiddenItem
                            ? 'text-emerald-300 bg-emerald-500/20'
                            : 'text-slate-500 hover:text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {isHiddenItem ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Titel */}
                  <h3 className="text-[13.5px] font-semibold text-slate-100 leading-snug">
                    {item.title}
                  </h3>

                  {/* Uitgeklapte originele kop */}
                  {showOrig && item.origTitle && (
                    <div
                      dir="auto"
                      className="mt-1.5 px-2.5 py-1.5 rounded-md border border-slate-800 bg-slate-950/80 text-[11.5px] text-slate-300 leading-snug"
                    >
                      <span className="text-[10px] font-mono text-slate-500 mr-1.5">
                        [{langMeta.name}]
                      </span>
                      {item.origTitle}
                    </div>
                  )}

                  {/* Korte toelichting */}
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {item.desc}
                  </p>

                  {itemHighlight && (
                    <div className="mt-1.5 text-[11px] text-amber-200/95">
                      <span className="font-semibold">Team-tip ({itemHighlight.author})</span>
                      {itemHighlight.note ? `: "${itemHighlight.note}"` : ''}
                    </div>
                  )}

                  {isHiddenItem && (
                    <div className="mt-1 text-[10.5px] font-mono text-emerald-300/90">
                      Uitgezet (oogje) — klik op het oogje om weer mee te nemen
                    </div>
                  )}

                  {/* Gebundelde bronnen */}
                  {item.bundledEntries && item.bundledEntries.length > 0 && (
                    <div className="mt-2 rounded-md bg-slate-950/60 border border-slate-800/80 px-2.5 py-1.5 space-y-0.5 text-[11px] text-slate-400">
                      {item.bundledEntries.slice(0, 2).map((b, idx) => (
                        <div key={idx} className="truncate">
                          <span className="font-mono tabular-nums text-slate-500">{b.time}</span>{' '}
                          <span className="text-slate-300 font-medium">{b.source}:</span> {b.title}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Onderregel: Locatie + precisie, Bron & Compacte Acties */}
                  <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
                    <div className="text-slate-400 truncate min-w-0 flex-1">
                      <span className="text-sky-300/90">{item.location}</span>
                      {item.locationPrecision === 'regional' && (
                        <span
                          title="Algemene regiolocatie — gebruik Google Lens of Kaart om exact punt te prikken"
                          className="ml-1 text-[10px] font-mono text-amber-300/90"
                        >
                          (~regio)
                        </span>
                      )}
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className={rel.textClass}>{rel.short}</span>
                      <span className="mx-1.5 text-slate-600">·</span>
                      <span className="text-slate-400">{item.sources[0]}</span>
                      {item.sources.length > 1 && (
                        <span className="text-sky-400 font-mono"> +{item.sources.length - 1}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onResearchItem(item);
                        }}
                        title="Open OSINT Incident Onderzoeker en verzamel direct alle bronnen over dit incident"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-medium cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Search className="w-3 h-3" />
                        <span>Onderzoek</span>
                      </button>
                      {(item.imageUrl || item.locationPrecision === 'regional') && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onVerifyWithLens(item.id);
                          }}
                          title="Locatie controleren of herleiden met Google Lens"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 cursor-pointer transition-colors"
                        >
                          <ScanSearch className="w-3 h-3" />
                          <span>Lens</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectItem(item.id, true);
                        }}
                        title="Toon op kaart"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-800 bg-slate-900/90 hover:bg-slate-800 text-slate-200 cursor-pointer transition-colors"
                      >
                        <Crosshair className="w-3 h-3 text-sky-400" />
                        <span>Kaart</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddToShiftLog(item);
                        }}
                        title="Voeg melding toe aan het Dienstlogboek voor ploegoverdracht"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-800 bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-slate-100 cursor-pointer transition-colors"
                      >
                        <ClipboardList className="w-3 h-3 text-emerald-400" />
                        <span className="hidden xl:inline">Logboek</span>
                      </button>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Open originele bron"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 font-medium transition-colors"
                        >
                          <span>Bron</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
            </>
          )}
        </div>
      )}

      {/* TAB 2: CONTRA-INLICHTINGEN (CI / OPSEC) */}
      {activeTab === 'ci' && (
        <div className="flex-1 lg:overflow-y-auto p-3.5 space-y-3">
          <div className="rounded-lg border border-pink-500/30 bg-pink-950/15 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-pink-200">
                <Shield className="w-4 h-4 text-pink-400 shrink-0" />
                <span>Contra-Inlichtingen &amp; OPSEC Monitor</span>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-pink-500/40 bg-pink-500/15 hover:bg-pink-500/25 disabled:opacity-60 text-[11px] font-medium text-pink-100 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Scannen...' : 'Ververs CI'}</span>
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Actuele meldingen (nieuwste eerst) via o.a. NCSC NL, Security.nl, CERT-EU en regionale feeds voor spionage, GPS-jamming, cyber &amp; sabotage in{' '}
              {(REGION_CONFIG[activeRegion] || REGION_CONFIG.all).label}.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handlePrefillCi}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-pink-500/50 bg-pink-500/20 hover:bg-pink-500/30 text-xs font-medium text-pink-100 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Nieuwe CI</span>
              </button>
              <button
                type="button"
                onClick={onOpenCiModal}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span>CI-briefing</span>
              </button>
              <button
                type="button"
                onClick={onDownloadCiExcel}
                className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-medium text-emerald-200 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                <span>CI Excel</span>
              </button>
            </div>
          </div>

          {ciItems.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-5 text-xs text-slate-400 text-center">
              Geen contra-inlichtingen meldingen in {(REGION_CONFIG[activeRegion] || REGION_CONFIG.all).label}.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-lg overflow-hidden">
              {ciItems.map((item) => {
                const rel = RELIABILITY_META[getItemReliability(item)];
                const pmesiiInfo = getItemPmesii(item);
                const pmesiiMeta = PMESII_META[pmesiiInfo.primary];
                const safeUrl = sanitizeExternalUrl(item.url);
                const langMeta = getLanguageMeta(item.origLang || 'nl');
                const isForeign = (item.origLang || 'nl') !== 'nl';
                const hasDifferentOrig = Boolean(
                  item.origTitle && item.origTitle.trim().toLowerCase() !== item.title.trim().toLowerCase()
                );
                const showOrig = Boolean(expandedOrigIds[`ci_${item.id}`]);

                const itemHighlight = getHighlightForItem(item);
                const isHiddenItem = hiddenIds.has(item.id);

                return (
                  <article
                    key={item.id}
                    onClick={() => {
                      onSelectItem(item.id, false);
                      onOpenDetail(item.id);
                    }}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isHiddenItem
                        ? 'opacity-55 bg-slate-950/70'
                        : item.id === selectedId
                          ? 'bg-slate-800/60'
                          : 'bg-slate-950/30 hover:bg-slate-900/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 mb-1">
                      <span className="text-pink-300 font-semibold truncate">
                        {(REGION_CONFIG[item.region] || REGION_CONFIG.all).shortLabel} ·{' '}
                        <span className={pmesiiMeta.textClass}>{pmesiiMeta.shortLabel}</span> ·{' '}
                        <span className={rel.textClass}>{rel.short}</span> ·{' '}
                        <span className="font-mono tabular-nums text-slate-400">
                          {item.date} {item.time} ({formatRelativeAge(item.timestamp)})
                        </span>
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasDifferentOrig ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleOrigTitle(`ci_${item.id}`);
                            }}
                            title={`Vertaald uit ${langMeta.name} — klik voor origineel`}
                            className="inline-flex items-center gap-1 text-[10px] font-mono text-slate-400 hover:text-pink-300 cursor-pointer"
                          >
                            <Languages className="w-3 h-3 opacity-75" />
                            <span>{isForeign ? `${langMeta.code} → NL` : langMeta.code}</span>
                          </button>
                        ) : (
                          <span
                            title={`Originele taal: ${langMeta.name}`}
                            className="text-[10px] font-mono text-slate-500"
                          >
                            {isForeign ? `${langMeta.code} → NL` : langMeta.code}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onFlagForTeam(item);
                          }}
                          title="Wijs team op deze CI-melding"
                          className={`p-1 rounded cursor-pointer ${
                            itemHighlight ? 'text-amber-300 bg-amber-500/20' : 'text-slate-500 hover:text-amber-300'
                          }`}
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleHideItem(item.id);
                          }}
                          title={isHiddenItem ? 'Zet bericht weer aan' : 'Oogje uit: verberg bericht'}
                          className={`p-1 rounded cursor-pointer ${
                            isHiddenItem ? 'text-emerald-300 bg-emerald-500/20' : 'text-slate-500 hover:text-slate-200'
                          }`}
                        >
                          {isHiddenItem ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>

                    <h4 className="text-xs font-semibold text-slate-100 leading-snug">{item.title}</h4>
                    {showOrig && item.origTitle && (
                      <div
                        dir="auto"
                        className="mt-1.5 px-2.5 py-1.5 rounded border border-slate-800 bg-slate-950/80 text-[11.5px] text-slate-300 leading-snug"
                      >
                        <span className="text-[10px] font-mono text-slate-500 mr-1.5">[{langMeta.name}]</span>
                        {item.origTitle}
                      </div>
                    )}
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed line-clamp-2">{item.desc}</p>

                    {itemHighlight && (
                      <div className="mt-1.5 text-[11px] text-amber-200/95">
                        <span className="font-semibold">Team-tip ({itemHighlight.author})</span>
                        {itemHighlight.note ? `: "${itemHighlight.note}"` : ''}
                      </div>
                    )}

                    {item.bundledEntries && item.bundledEntries.length > 0 && (
                      <div className="mt-2 rounded-md bg-slate-950/60 border border-slate-800/80 px-2.5 py-1.5 space-y-0.5 text-[11px] text-slate-400">
                        {item.bundledEntries.slice(0, 2).map((b, idx) => (
                          <div key={idx} className="truncate">
                            <span className="font-mono tabular-nums text-slate-500">{b.time}</span>{' '}
                            <span className="text-slate-300 font-medium">{b.source}:</span> {b.title}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 pt-2 border-t border-slate-800/70 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 truncate min-w-0 flex-1">
                        <span className="text-pink-300/85">{item.location}</span> · {item.sources.join(' · ')}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onResearchItem(item);
                          }}
                          title="Open OSINT Incident Onderzoeker voor dit bericht"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-medium cursor-pointer whitespace-nowrap"
                        >
                          <Search className="w-3 h-3" />
                          <span>Onderzoek</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectItem(item.id, true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
                        >
                          <Crosshair className="w-3 h-3 text-pink-400" />
                          <span>Kaart</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCopyItem(item);
                          }}
                          title="Kopieer CI-melding"
                          className="p-1.5 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {safeUrl && (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-pink-500/40 bg-pink-500/15 hover:bg-pink-500/25 text-pink-200 font-medium"
                          >
                            <span>Bron</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: BRONNEN & GEZONDHEID */}
      {activeTab === 'sources' && (
        <div className="flex-1 lg:overflow-y-auto p-3.5 space-y-3.5">
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-200">Brongezondheid &amp; Herstelacties</h4>
              <span className="text-[10.5px] font-mono text-slate-400">Auto-verversing: 60s</span>
            </div>
            <div className="text-xs text-slate-400 font-mono tabular-nums">
              Totaal <strong className="text-slate-200">{sources.length}</strong> · Actief{' '}
              <strong className="text-sky-300">{activeSourcesCount}</strong> · Werkend{' '}
              <strong className="text-emerald-400">{okSourcesCount}</strong> · Fout{' '}
              <strong className="text-red-400">{errSourcesCount}</strong>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Bij een tijdelijke storing blijven eerder opgehaalde berichten bewaard. Gebruik{' '}
              <strong className="text-slate-200">Herprobeer &amp; activeer alle</strong> om bronnen opnieuw te koppelen.
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-60 text-[11px] font-medium text-sky-200 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                <span>{isRefreshing ? 'Scannen...' : 'Ververs bronnen'}</span>
              </button>
              <button
                type="button"
                onClick={onEnableAllSources}
                className="px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-[11px] font-medium text-emerald-200 cursor-pointer"
              >
                Herprobeer &amp; activeer alle
              </button>
              <button
                type="button"
                onClick={onPauseFailingSources}
                className="px-2.5 py-1 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
              >
                Pauzeer falende bronnen
              </button>
              <button
                type="button"
                onClick={() => onAddPresetPack('ukraine')}
                className="px-2.5 py-1 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
              >
                + Preset Oekraïne
              </button>
              <button
                type="button"
                onClick={() => onAddPresetPack('netherlands')}
                className="px-2.5 py-1 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 cursor-pointer"
              >
                + Preset Nederland
              </button>
            </div>
          </div>

          <form onSubmit={submitSource} className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-200">Nieuwe bron toevoegen</h4>
              <span className="text-[10.5px] text-sky-300 font-medium">
                {detectedMeta && srcTypeAuto ? detectedMeta.hint : activeSourceTypeMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap gap-1">
              {SOURCE_TYPE_OPTIONS.map((opt) => {
                const selected = srcType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSrcType(opt.id);
                      setSrcTypeAuto(false);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                        : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <input
                type="text"
                value={srcValue}
                onChange={(e) => {
                  const val = e.target.value;
                  setSrcValue(val);
                  const trimmed = val.trim();
                  if (
                    srcTypeAuto ||
                    /^https?:\/\//i.test(trimmed) ||
                    trimmed.startsWith('@') ||
                    /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(trimmed)
                  ) {
                    const detected = detectSourceInputType(val);
                    setSrcType(detected.type);
                    if (!trimmed) setSrcTypeAuto(true);
                  }
                }}
                placeholder={activeSourceTypeMeta.placeholder}
                className="w-full bg-slate-950 border border-slate-700 focus:border-sky-500 focus:outline-none rounded-md px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <p className="text-[10.5px] text-slate-400">{activeSourceTypeMeta.helper}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={srcName}
                onChange={(e) => setSrcName(e.target.value)}
                placeholder="Naam (optioneel)"
                className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <select
                aria-label="Regio nieuwe bron"
                value={srcRegion}
                onChange={(e) => setSrcRegion(e.target.value as RegionId)}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
              >
                {REGION_ORDER.map((r) => (
                  <option key={r} value={r}>
                    {REGION_CONFIG[r].label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Betrouwbaarheid nieuwe bron"
                value={srcRel}
                onChange={(e) => setSrcRel(e.target.value as ReliabilityLevel)}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-xs text-slate-200"
              >
                <option value="high">Hoog betrouwbaar</option>
                <option value="medium">Gemiddeld</option>
                <option value="low">Laag / Ongeverifieerd</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Bron toevoegen &amp; direct uitlezen</span>
            </button>

            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[10.5px] font-medium text-slate-400">
                Snel toevoegen (1 klik):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ADD_OSINT_SOURCES.map((qa) => {
                  const alreadyAdded = sources.some((s) =>
                    s.url.toLowerCase().includes(qa.matchUrlHint.toLowerCase())
                  );
                  return (
                    <button
                      key={qa.label}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() =>
                        onAddSource({
                          name: qa.name,
                          region: qa.region,
                          type: qa.type,
                          value: qa.value,
                          reliability: qa.reliability,
                        })
                      }
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10.5px] transition-colors ${
                        alreadyAdded
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300 cursor-default'
                          : 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer'
                      }`}
                    >
                      {alreadyAdded ? <Check className="w-2.5 h-2.5" /> : <Plus className="w-2.5 h-2.5" />}
                      <span>{qa.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </form>

          <div className="rounded-lg border border-slate-800 bg-slate-900/30 overflow-hidden">
            <div className="px-3 py-2 border-b border-slate-800 text-xs font-semibold text-slate-200">
              Geconfigureerde bronnen ({sources.length})
            </div>
            <div className="divide-y divide-slate-800/80">
              {sources.map((src) => {
                const rLabel = (REGION_CONFIG[src.region] || REGION_CONFIG.all).shortLabel;
                const srcLang = getLanguageMeta(src.lang || 'en');
                return (
                  <div key={src.id} className="px-3 py-2.5 flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`font-medium truncate ${
                            src.active ? 'text-slate-100' : 'text-slate-500 line-through'
                          }`}
                        >
                          {src.name}
                        </span>
                        <span className="text-[10.5px] text-slate-400">· {rLabel}</span>
                        <span className="text-[10.5px] font-mono text-slate-400">· {srcLang.code}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] font-mono tabular-nums">
                        {src.lastStatus === 'ok' && (
                          <span className="text-emerald-400 inline-flex items-center gap-1">
                            <Check className="w-3 h-3" /> {src.lastCount ?? 0} items
                            {src.lastFreshAt ? ` · ${src.lastFreshAt}` : ''}
                          </span>
                        )}
                        {src.lastStatus === 'empty' && (
                          <span className="text-amber-300">0 items · {src.lastChecked || ''}</span>
                        )}
                        {src.lastStatus === 'error' && (
                          <span className="text-red-400" title={src.lastError || ''}>
                            Fout ({src.lastError || 'onbereikbaar'}) · {src.lastChecked || ''}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5" title={src.url}>
                        {src.url}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        aria-label={`Betrouwbaarheid ${src.name}`}
                        value={src.reliability || 'medium'}
                        onChange={(e) => onSetSourceReliability(src.id, e.target.value as ReliabilityLevel)}
                        className="bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-[10.5px] text-slate-300"
                      >
                        <option value="high">Hoog</option>
                        <option value="medium">Gem.</option>
                        <option value="low">Laag</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onToggleSource(src.id)}
                        title={src.active ? 'Pauzeer bron' : 'Activeer bron'}
                        className="p-1 rounded border border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-300 cursor-pointer"
                      >
                        {src.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 text-emerald-400" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveSource(src.id)}
                        title="Verwijder bron"
                        className="p-1 rounded border border-slate-800 bg-slate-900 hover:bg-red-950/60 hover:border-red-500/40 text-slate-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 space-y-2">
            <h4 className="text-xs font-semibold text-slate-200">Team-backup (JSON Export / Import)</h4>
            <p className="text-[11px] text-slate-400">
              Exporteer of importeer extra bronnen, betrouwbaarheden, beoordelingsstatussen en handmatige meldingen.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exporteer JSON</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importeer JSON</span>
              </button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJson(f);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}

      {/* TAB 4: HANDMATIGE MELDING */}
      {activeTab === 'add' && (
        <div className="flex-1 lg:overflow-y-auto p-3.5">
          <form onSubmit={submitManual} className="rounded-lg border border-slate-800 bg-slate-900/40 p-3.5 space-y-3">
            <div>
              <h4 className="text-xs font-semibold text-slate-100">Eigen waarneming of OSINT-melding toevoegen</h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Wordt direct chronologisch in de tijdlijn en op de kaart geplaatst en gesynchroniseerd met het team.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                aria-label="Categorie"
                value={manCat}
                onChange={(e) => setManCat(e.target.value as CategoryId)}
                className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              >
                {(Object.keys(CATEGORY_META) as CategoryId[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Locatie"
                value={manLocIdx}
                onChange={(e) => setManLocIdx(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              >
                {Object.entries(groupedManualLocations).map(([group, opts]) => (
                  <optgroup key={group} label={group}>
                    {opts.map((o) => (
                      <option key={o.idx} value={String(o.idx)}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={manTitle}
              onChange={(e) => setManTitle(e.target.value)}
              placeholder="Korte titel van de melding"
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
            />

            <textarea
              rows={3}
              value={manDesc}
              onChange={(e) => setManDesc(e.target.value)}
              placeholder="Omschrijving, omstandigheden of waargenomen impact..."
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={manSource}
                onChange={(e) => setManSource(e.target.value)}
                placeholder="Bron (bijv. X @account / Telegram)"
                className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <select
                aria-label="Betrouwbaarheid"
                value={manRel}
                onChange={(e) => setManRel(e.target.value as ReliabilityLevel)}
                className="bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="high">Hoog betrouwbaar</option>
                <option value="medium">Gemiddeld betrouwbaar</option>
                <option value="low">Laag / Ongeverifieerd</option>
              </select>
            </div>

            <input
              type="url"
              value={manUrl}
              onChange={(e) => setManUrl(e.target.value)}
              placeholder="Bronlink https://... (optioneel)"
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
            />

            <button
              type="submit"
              className="w-full py-2 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              Toevoegen aan kaart &amp; tijdlijn
            </button>
          </form>
        </div>
      )}
    </aside>
  );
}
