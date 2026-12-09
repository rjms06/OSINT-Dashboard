export type RegionId =
  | 'all'
  | 'mena_all'
  | 'lebanon'
  | 'iraq'
  | 'syria'
  | 'iran'
  | 'mena_other'
  | 'ukraine'
  | 'netherlands';

export type CategoryId = 'news' | 'incident' | 'threat' | 'protest' | 'security' | 'ci';

export type ReliabilityLevel = 'high' | 'medium' | 'low';

export type ReviewStatus = 'new' | 'checked' | 'escalate';

export type SourceStatus = 'ok' | 'empty' | 'error' | 'idle';

export type TimeWindowFilter = 'all' | '1h' | '24h' | '48h' | '7d';

export type ActiveTab = 'feed' | 'ci' | 'sources' | 'add';

export type PmesiiDomain = 'P' | 'M' | 'E' | 'S' | 'I_infra' | 'I_info';

export type ThemeMode = 'dark' | 'light';

export type ItemRegion = Exclude<RegionId, 'all' | 'mena_all'> | 'intl';

export interface BundledEntry {
  source: string;
  time: string;
  title: string;
  url?: string;
}

export interface OsintItem {
  id: string;
  region: ItemRegion;
  timestamp: number;
  date: string;
  time: string;
  category: CategoryId;
  pmesii?: PmesiiDomain;
  pmesiiDomains?: PmesiiDomain[];
  pmesiiReason?: string;
  location: string;
  lat: number;
  lng: number;
  origTitle?: string;
  origLang?: string;
  title: string;
  desc: string;
  sources: string[];
  bundledEntries?: BundledEntry[];
  reliability: ReliabilityLevel;
  url: string;
  imageUrl?: string;
  locationPrecision?: 'exact' | 'regional';
  autoTranslated?: boolean;
  isCustom?: boolean;
}

export interface TeamHighlight {
  id: string;
  itemId: string;
  item: OsintItem;
  author: string;
  note?: string;
  createdAt: number;
}

export interface MonitorSource {
  id: string;
  region: RegionId;
  reliability: ReliabilityLevel;
  lang?: string;
  name: string;
  url: string;
  active: boolean;
  lastStatus?: SourceStatus;
  lastCount?: number;
  lastChecked?: string;
  lastFreshAt?: string;
  lastError?: string;
  isCiSource?: boolean;
}

export interface RegionConfigEntry {
  id: RegionId | 'intl';
  label: string;
  shortLabel: string;
  center: [number, number];
  zoom: number;
  tz: string;
  tzLabel: string;
}

export interface MonitoredRoute {
  id: string;
  name: string;
  points: [number, number][];
}

export interface WeatherCurrent {
  temperature_2m?: number;
  wind_speed_10m?: number;
  visibility?: number;
  weather_code?: number;
}

export interface WeatherDaily {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  wind_speed_10m_max: number[];
}

export interface WeatherPayload {
  current: WeatherCurrent | null;
  daily: WeatherDaily | null;
  radarPath: string | null;
}

export interface FeedFetchItemRaw {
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
  autoTranslated?: boolean;
}

export interface FeedFetchResult {
  sourceId: string;
  status: 'ok' | 'empty' | 'error';
  count: number;
  checkedAt: string;
  freshAt?: string;
  error?: string;
  items: FeedFetchItemRaw[];
}

export interface NetworkZone {
  lat: number;
  lng: number;
  radiusMeters: number;
  color: string;
  label: string;
}

export type IncidentSearchWindow = '6h' | '24h' | '3d' | '7d';

export type IncidentSourceType = 'social' | 'news' | 'monitor' | 'grounding';

export interface IncidentSearchHit {
  id: string;
  title: string;
  origTitle?: string;
  desc: string;
  timestamp: number;
  pubDate: string;
  source: string;
  channel: string;
  sourceType?: IncidentSourceType;
  url: string;
  origLang: string;
  autoTranslated?: boolean;
  imageUrl?: string;
  fromMonitor?: boolean;
  reliability?: ReliabilityLevel;
  monitorLocation?: string;
  monitorLat?: number;
  monitorLng?: number;
}

export interface IncidentSearchResponse {
  query: string;
  effectiveQueries: string[];
  window: IncidentSearchWindow;
  fetchedAt: number;
  channelsUsed: string[];
  socialCount?: number;
  newsCount?: number;
  hits: IncidentSearchHit[];
  staticMode?: boolean;
}

export interface IncidentSourceLink {
  source: string;
  channel: string;
  sourceType?: IncidentSourceType;
  url: string;
  time: string;
  title: string;
  fromMonitor?: boolean;
}

export interface IncidentTimelineEntry {
  id: string;
  timestamp: number;
  date: string;
  time: string;
  location: string;
  lat?: number;
  lng?: number;
  locationPrecision: 'exact' | 'regional' | 'inferred';
  title: string;
  origTitle?: string;
  origLang: string;
  info: string;
  category: CategoryId;
  pmesii: PmesiiDomain;
  pmesiiDomains: PmesiiDomain[];
  primarySource: string;
  primaryUrl: string;
  channel: string;
  sourceType: IncidentSourceType;
  confirmations: IncidentSourceLink[];
  reliability: ReliabilityLevel;
  fromMonitor?: boolean;
  imageUrl?: string;
}

export interface IncidentGroundingSource {
  title: string;
  url: string;
}

export interface IncidentAiAnalysis {
  narrative?: string;
  summary: string;
  keyFindings: string[];
  casualtiesAndImpact: string;
  actorsAndStatus: string;
  uncertainties: string;
  suggestedQuestions: string[];
  groundingSources: IncidentGroundingSource[];
  generatedAt: number;
  mode?: 'ai' | 'local';
  modelUsed?: string;
  usedGrounding?: boolean;
  fallbackReason?: string;
}

export interface IncidentFollowUpResult {
  id: string;
  question: string;
  askedAt: string;
  expandedTerms: string[];
  summary: string;
  aiAnswer?: string;
  answerMode?: 'ai' | 'local';
  aiError?: string;
  groundingSources?: IncidentGroundingSource[];
  matches: IncidentTimelineEntry[];
}

export interface RegionThreatAssessment {
  level: 'low' | 'moderate' | 'substantial' | 'high' | 'critical';
  shortLabel: string;
  badgeLabel: string;
  scaleLabel: string;
  nctvLevel?: 1 | 2 | 3 | 4 | 5;
  reason: string;
  tone: 'emerald' | 'sky' | 'amber' | 'orange' | 'red';
  recentSevereCount: number;
  recentTotalCount: number;
}

export interface SpaceWeatherAlert {
  id: string;
  issuedAt: string;
  summary: string;
  category: 'geomagnetic' | 'radio' | 'radiation' | 'alert';
}

export interface SpaceWeatherPayload {
  fetchedAt: number;
  kpIndex: number;
  kpTimeTag: string;
  gScale: number;
  gText: string;
  rScale: number;
  rText: string;
  sScale: number;
  sText: string;
  subsolarLat: number;
  subsolarLng: number;
  auroraMinLat: number;
  impactSummary: string;
  gpsRisk: 'low' | 'moderate' | 'high';
  hfRisk: 'low' | 'moderate' | 'high';
  satRisk: 'low' | 'moderate' | 'high';
  recentAlerts: SpaceWeatherAlert[];
}

export interface MonitoredAsset {
  id: string;
  name: string;
  category: 'embassy' | 'airport' | 'office' | 'infrastructure' | 'custom';
  lat: number;
  lng: number;
  radiusKm: number;
  region?: ItemRegion;
  note?: string;
}

export interface PinnedDossier {
  id: string;
  title: string;
  query: string;
  window: IncidentSearchWindow;
  regionHint?: RegionId;
  pinnedAt: number;
  updatedAt: number;
  notes: string;
  hits: IncidentSearchHit[];
  channelsUsed: string[];
  aiAnalysis: IncidentAiAnalysis | null;
  followUps: IncidentFollowUpResult[];
}

export interface ShiftLogEntry {
  id: string;
  createdAt: number;
  author: string;
  severity: 'info' | 'attention' | 'critical';
  title: string;
  note: string;
  region?: ItemRegion | RegionId;
  location?: string;
  linkedItemId?: string;
  linkedUrl?: string;
}

export interface RegionTravelAdvisory {
  color: 'red' | 'orange' | 'yellow' | 'green';
  colorLabel: string;
  summary: string;
  url: string;
  airportCode?: string;
  airportName?: string;
  airportUrl?: string;
}

export interface DossierMapPoint {
  id: string;
  title: string;
  location: string;
  lat: number;
  lng: number;
  date: string;
  time: string;
  source: string;
  url: string;
  category: CategoryId;
}



