import type {
  CategoryId,
  ItemRegion,
  MonitorSource,
  MonitoredAsset,
  MonitoredRoute,
  NetworkZone,
  OsintItem,
  PmesiiDomain,
  RegionConfigEntry,
  RegionId,
  RegionThreatAssessment,
  RegionTravelAdvisory,
  ReliabilityLevel,
  ReviewStatus,
} from '../types/osint';

export const MENA_REGIONS = new Set<string>(['lebanon', 'iraq', 'syria', 'iran', 'mena_other']);

export const REGION_ORDER: RegionId[] = [
  'all',
  'mena_all',
  'lebanon',
  'iraq',
  'syria',
  'iran',
  'mena_other',
  'ukraine',
  'netherlands',
];

export const REGION_CONFIG: Record<RegionId | 'intl', RegionConfigEntry> = {
  all: {
    id: 'all',
    label: "Wereldwijd overzicht (Alle regio's)",
    shortLabel: 'Alles',
    center: [41.0, 26.0],
    zoom: 3,
    tz: 'Europe/Amsterdam',
    tzLabel: 'NL / CET',
  },
  mena_all: {
    id: 'mena_all',
    label: 'Midden-Oosten (Totaal)',
    shortLabel: 'Midden-Oosten',
    center: [31.5, 42.5],
    zoom: 5,
    tz: 'Asia/Beirut',
    tzLabel: 'Beiroet',
  },
  lebanon: {
    id: 'lebanon',
    label: 'Libanon',
    shortLabel: 'Libanon',
    center: [33.88, 35.51],
    zoom: 11,
    tz: 'Asia/Beirut',
    tzLabel: 'Beiroet',
  },
  iraq: {
    id: 'iraq',
    label: 'Irak',
    shortLabel: 'Irak',
    center: [33.31, 44.36],
    zoom: 6,
    tz: 'Asia/Baghdad',
    tzLabel: 'Bagdad',
  },
  syria: {
    id: 'syria',
    label: 'Syrië',
    shortLabel: 'Syrië',
    center: [34.8, 38.99],
    zoom: 7,
    tz: 'Asia/Damascus',
    tzLabel: 'Damascus',
  },
  iran: {
    id: 'iran',
    label: 'Iran',
    shortLabel: 'Iran',
    center: [32.42, 53.68],
    zoom: 5,
    tz: 'Asia/Tehran',
    tzLabel: 'Teheran',
  },
  mena_other: {
    id: 'mena_other',
    label: 'Overig Midden-Oosten',
    shortLabel: 'Overig MENA',
    center: [29.5, 39.0],
    zoom: 5,
    tz: 'Asia/Riyadh',
    tzLabel: 'Riyad',
  },
  ukraine: {
    id: 'ukraine',
    label: 'Oekraïne-oorlog',
    shortLabel: 'Oekraïne',
    center: [49.0, 31.5],
    zoom: 6,
    tz: 'Europe/Kyiv',
    tzLabel: 'Kiev',
  },
  netherlands: {
    id: 'netherlands',
    label: 'Nederland',
    shortLabel: 'Nederland',
    center: [52.15, 5.25],
    zoom: 7,
    tz: 'Europe/Amsterdam',
    tzLabel: 'Nederland',
  },
  intl: {
    id: 'intl',
    label: 'Internationaal',
    shortLabel: 'Internat.',
    center: [35.0, 20.0],
    zoom: 3,
    tz: 'Europe/Amsterdam',
    tzLabel: 'NL / CET',
  },
};

export const CATEGORY_META: Record<
  CategoryId,
  { label: string; shortLabel: string; color: string; textClass: string; dotClass: string }
> = {
  news: {
    label: 'Actueel Nieuws',
    shortLabel: 'Nieuws',
    color: '#10b981',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-500',
  },
  incident: {
    label: 'Incident',
    shortLabel: 'Incidenten',
    color: '#ef4444',
    textClass: 'text-red-400',
    dotClass: 'bg-red-500',
  },
  threat: {
    label: 'Bedreiging',
    shortLabel: 'Bedreigingen',
    color: '#a855f7',
    textClass: 'text-purple-400',
    dotClass: 'bg-purple-500',
  },
  protest: {
    label: 'Protest / Blokkade',
    shortLabel: 'Protesten',
    color: '#f59e0b',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-500',
  },
  security: {
    label: 'Leger / Veiligheid',
    shortLabel: 'Leger',
    color: '#3b82f6',
    textClass: 'text-blue-400',
    dotClass: 'bg-blue-500',
  },
  ci: {
    label: 'Contra-inlichtingen',
    shortLabel: 'Contra-Inl.',
    color: '#ec4899',
    textClass: 'text-pink-400',
    dotClass: 'bg-pink-500',
  },
};

export const PMESII_ORDER: PmesiiDomain[] = ['P', 'M', 'E', 'S', 'I_infra', 'I_info'];

export const PMESII_META: Record<
  PmesiiDomain,
  {
    code: string;
    label: string;
    shortLabel: string;
    fullLabel: string;
    desc: string;
    color: string;
    textClass: string;
    dotClass: string;
    borderClass: string;
  }
> = {
  P: {
    code: 'P',
    label: 'Politiek',
    shortLabel: 'P · Politiek',
    fullLabel: 'P — Politiek & Bestuur',
    desc: 'Diplomatie, regering, sanctiebesluiten, verkiezingen, noodtoestand en geopolitiek beleid.',
    color: '#818cf8',
    textClass: 'text-indigo-300',
    dotClass: 'bg-indigo-400',
    borderClass: 'border-indigo-500/40 bg-indigo-500/10',
  },
  M: {
    code: 'M',
    label: 'Militair',
    shortLabel: 'M · Militair',
    fullLabel: 'M — Militair & Veiligheid',
    desc: 'Strijdkrachten, luchtaanvallen, raketten, drones, grensincidenten, milities en defensie.',
    color: '#f87171',
    textClass: 'text-red-300',
    dotClass: 'bg-red-400',
    borderClass: 'border-red-500/40 bg-red-500/10',
  },
  E: {
    code: 'E',
    label: 'Economisch',
    shortLabel: 'E · Economisch',
    fullLabel: 'E — Economisch & Sancties',
    desc: 'Handelsroutes, sancties, energieprijzen, scheepvaartverstoring, boycots en financiële risico’s.',
    color: '#fbbf24',
    textClass: 'text-amber-300',
    dotClass: 'bg-amber-400',
    borderClass: 'border-amber-500/40 bg-amber-500/10',
  },
  S: {
    code: 'S',
    label: 'Sociaal',
    shortLabel: 'S · Sociaal',
    fullLabel: 'S — Sociaal & Humanitair',
    desc: 'Protesten, stakingen, ontheemding, burgerbevolking, openbare orde en humanitaire nood.',
    color: '#34d399',
    textClass: 'text-emerald-300',
    dotClass: 'bg-emerald-400',
    borderClass: 'border-emerald-500/40 bg-emerald-500/10',
  },
  I_infra: {
    code: 'I',
    label: 'Infrastructuur',
    shortLabel: 'I · Infra',
    fullLabel: 'I — Fysieke Infrastructuur',
    desc: 'Luchthavens, zeehavens, energienetten, water, spoor, bruggen en vitale knooppunten.',
    color: '#22d3ee',
    textClass: 'text-cyan-300',
    dotClass: 'bg-cyan-400',
    borderClass: 'border-cyan-500/40 bg-cyan-500/10',
  },
  I_info: {
    code: 'I',
    label: 'Informatie / CI',
    shortLabel: 'I · Info/CI',
    fullLabel: 'I — Informatie, Cyber & CI',
    desc: 'Cyberaanvallen, datalekken, spionage, GPS/EW-verstoring, propaganda en desinformatie.',
    color: '#f472b6',
    textClass: 'text-pink-300',
    dotClass: 'bg-pink-400',
    borderClass: 'border-pink-500/40 bg-pink-500/10',
  },
};

export const RELIABILITY_META: Record<
  ReliabilityLevel,
  { label: string; short: string; rank: number; dotClass: string; textClass: string }
> = {
  high: {
    label: 'Hoog betrouwbaar',
    short: 'Hoog',
    rank: 3,
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-400',
  },
  medium: {
    label: 'Gemiddeld betrouwbaar',
    short: 'Gemiddeld',
    rank: 2,
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-300',
  },
  low: {
    label: 'Laag / Ongeverifieerd',
    short: 'Laag',
    rank: 1,
    dotClass: 'bg-red-400',
    textClass: 'text-red-400',
  },
};

export const REVIEW_META: Record<
  ReviewStatus,
  { label: string; next: ReviewStatus; textClass: string; borderClass: string }
> = {
  new: {
    label: 'Nieuw',
    next: 'checked',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-500/40 bg-sky-500/10 hover:bg-sky-500/20',
  },
  checked: {
    label: 'Gecontroleerd',
    next: 'escalate',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20',
  },
  escalate: {
    label: 'Escalatie',
    next: 'new',
    textClass: 'text-red-300',
    borderClass: 'border-red-500/50 bg-red-500/15 hover:bg-red-500/25',
  },
};

export const LANGUAGE_LABELS: Record<string, { code: string; name: string }> = {
  nl: { code: 'NL', name: 'Nederlands' },
  en: { code: 'EN', name: 'Engels' },
  ar: { code: 'AR', name: 'Arabisch' },
  uk: { code: 'UK', name: 'Oekraïens' },
  ru: { code: 'RU', name: 'Russisch' },
  fa: { code: 'FA', name: 'Perzisch' },
  fr: { code: 'FR', name: 'Frans' },
  he: { code: 'HE', name: 'Hebreeuws' },
  de: { code: 'DE', name: 'Duits' },
  tr: { code: 'TR', name: 'Turks' },
  es: { code: 'ES', name: 'Spaans' },
};

export function getLanguageMeta(code?: string): { code: string; name: string } {
  const norm = (code || 'en').toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_LABELS[norm] || { code: norm.toUpperCase() || '?', name: norm.toUpperCase() || 'Onbekend' };
}

export const MONITORED_ROUTES: MonitoredRoute[] = [
  {
    id: 'bey_center',
    name: 'Luchthaven Beiroet (BEY) → Centrum → Baabda',
    points: [
      [33.8209, 35.4884],
      [33.8547, 35.4883],
      [33.875, 35.495],
      [33.8966, 35.5037],
      [33.8336, 35.5419],
    ],
  },
  {
    id: 'bgd_green',
    name: 'Luchthaven Bagdad (BGW) → Green Zone',
    points: [
      [33.2625, 44.2346],
      [33.285, 44.31],
      [33.3022, 44.3853],
    ],
  },
  {
    id: 'erbil_route',
    name: 'Erbil Luchthaven → Centrum / Ankawa',
    points: [
      [36.2376, 43.9632],
      [36.215, 43.988],
      [36.1911, 44.0092],
    ],
  },
  {
    id: 'dam_airport',
    name: 'Luchthaven Damascus → Centrum',
    points: [
      [33.4115, 36.5156],
      [33.465, 36.395],
      [33.5138, 36.2765],
    ],
  },
  {
    id: 'thr_center',
    name: 'Teheran Imam Khomeini → Centrum',
    points: [
      [35.4161, 51.1522],
      [35.55, 51.27],
      [35.6892, 51.389],
    ],
  },
  {
    id: 'kyiv_lviv',
    name: 'Kiev Centrum → Zjytomyr → Lviv (West-corridor)',
    points: [
      [50.4501, 30.5234],
      [50.2547, 28.6587],
      [49.8397, 24.0297],
    ],
  },
  {
    id: 'kyiv_kharkiv',
    name: 'Kiev → Poltava → Charkov (Oost-corridor)',
    points: [
      [50.4501, 30.5234],
      [49.5883, 34.5514],
      [49.9935, 36.2304],
    ],
  },
  {
    id: 'odesa_port',
    name: 'Odessa Haven → Mykolajiv',
    points: [
      [46.4825, 30.7233],
      [46.975, 31.9946],
    ],
  },
  {
    id: 'nl_randstad',
    name: 'Schiphol → Den Haag (Binnenhof / Ambassades)',
    points: [
      [52.3105, 4.7683],
      [52.1601, 4.497],
      [52.0799, 4.3113],
    ],
  },
  {
    id: 'nl_rotterdam',
    name: 'Haven van Rotterdam → Utrecht (A15/A12)',
    points: [
      [51.9496, 4.1453],
      [51.9244, 4.4777],
      [52.0907, 5.1214],
    ],
  },
  {
    id: 'nl_eindhoven',
    name: 'Eindhoven Airport → Vliegbasis Volkel / Gilze-Rijen',
    points: [
      [51.4501, 5.3745],
      [51.6564, 5.7086],
      [51.5674, 4.9318],
    ],
  },
];

export const NETWORK_ZONES: NetworkZone[] = [
  {
    lat: 33.85,
    lng: 35.5,
    radiusMeters: 28000,
    color: '#ef4444',
    label: 'GPS-verstoring / Spoofing-risico (Beiroet & Zuid-Libanon) | GSM 4G: Goed | Sat: Beschikbaar',
  },
  {
    lat: 33.31,
    lng: 44.36,
    radiusMeters: 35000,
    color: '#f59e0b',
    label: 'Bagdad: GSM/4G hoog, lokaal EW/jamming rond Green Zone | Sat: Beschikbaar',
  },
  {
    lat: 33.51,
    lng: 36.28,
    radiusMeters: 30000,
    color: '#ef4444',
    label: 'Damascus: GPS-jamming frequent, GSM beperkt | Satelliet aanbevolen',
  },
  {
    lat: 27.18,
    lng: 56.26,
    radiusMeters: 55000,
    color: '#ef4444',
    label: 'Straat van Hormuz: Maritieme GPS/AIS-spoofing actief | Sat (Inmarsat/Iridium): Primair',
  },
  {
    lat: 35.69,
    lng: 51.39,
    radiusMeters: 32000,
    color: '#3b82f6',
    label: 'Teheran: GSM/4G stedelijk actief (internetfiltering), GPS lokaal verstoord',
  },
  {
    lat: 50.45,
    lng: 30.52,
    radiusMeters: 42000,
    color: '#ef4444',
    label: 'Kiev: Actieve GPS-spoofing tijdens luchtalarm | GSM/4G robuust | Starlink/Sat actief',
  },
  {
    lat: 49.99,
    lng: 36.23,
    radiusMeters: 45000,
    color: '#ef4444',
    label: 'Charkov & Frontlinie: Zware EW / GPS-jamming actief | GSM beperkt nabij front',
  },
  {
    lat: 46.48,
    lng: 30.72,
    radiusMeters: 40000,
    color: '#f59e0b',
    label: 'Odessa / Zwarte Zee: Maritieme GNSS-verstoring actief | Sat/VHF noodzakelijk',
  },
  {
    lat: 52.31,
    lng: 4.77,
    radiusMeters: 18000,
    color: '#10b981',
    label: 'Schiphol / Randstad: 4G/5G-dekking optimaal | Normale GNSS-ontvangst',
  },
  {
    lat: 51.95,
    lng: 4.15,
    radiusMeters: 22000,
    color: '#3b82f6',
    label: 'Haven van Rotterdam: 4G/5G & maritieme AIS/VHF volledig operationeel',
  },
];

export const DEFAULT_SOURCES: MonitorSource[] = [
  // Nederland — Lokale media, Vitale Infrastructuur & Actuele CI / Cyber
  {
    id: 's_nl_nos_bin',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'NOS Nieuws Binnenland (NL)',
    url: 'https://feeds.nos.nl/nosnieuwsbinnenland',
    active: true,
  },
  {
    id: 's_nl_nos_bui',
    region: 'all',
    reliability: 'high',
    lang: 'nl',
    name: 'NOS Nieuws Buitenland (NL)',
    url: 'https://feeds.nos.nl/nosnieuwsbuitenland',
    active: true,
  },
  {
    id: 's_nl_rtl',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'RTL Nieuws (NL)',
    url: 'https://www.rtlnieuws.nl/rss.xml',
    active: true,
  },
  {
    id: 's_nl_rijnmond',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Rijnmond — Haven & Regio Rotterdam (NL)',
    url: 'https://www.rijnmond.nl/rss/index.xml',
    active: true,
  },
  {
    id: 's_nl_brabant',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Omroep Brabant — Regio & Defensie (NL)',
    url: 'https://www.omroepbrabant.nl/rss',
    active: true,
  },
  {
    id: 's_nl_ncsc',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'NCSC Nederland — Beveiligingsadviezen (CI)',
    url: 'https://advisories.ncsc.nl/rss/advisories',
    active: true,
    isCiSource: true,
  },
  {
    id: 's_nl_securitynl',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Security.nl — Cyber & Spionage (CI)',
    url: 'https://www.security.nl/rss/headlines.xml',
    active: true,
    isCiSource: true,
  },
  {
    id: 's_ci_certeu',
    region: 'all',
    reliability: 'high',
    lang: 'en',
    name: 'CERT-EU — Europese Cyber & Beveiligingsadviezen (CI)',
    url: 'https://cert.europa.eu/publications/security-advisories-rss',
    active: true,
    isCiSource: true,
  },
  {
    id: 's_nl_tweakers',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Tweakers — Telecom, Infra & Security (NL)',
    url: 'https://feeds.feedburner.com/tweakers/nieuws',
    active: true,
  },
  {
    id: 's_nl_gn_breaking',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Breaking Incidenten NL (12u — 112, Aanslag, Brand & Protest)',
    url: 'https://news.google.com/rss/search?q=(aanslag+OR+explosie+OR+schietpartij+OR+steekpartij+OR+%22grote+brand%22+OR+ontruiming+OR+evacuatie+OR+%22NL-Alert%22+OR+slachtoffers+OR+dreiging+OR+demonstratie+OR+blokkade)+(Nederland+OR+Amsterdam+OR+Rotterdam+OR+%22Den+Haag%22+OR+Utrecht+OR+Eindhoven+OR+Schiphol)+when:12h&hl=nl&gl=NL&ceid=NL:nl',
    active: true,
  },
  {
    id: 's_nl_gn_infra',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Google Nieuws NL: Schiphol, Havens, Spoor & Energie (24u)',
    url: 'https://news.google.com/rss/search?q=(Schiphol+OR+Rotterdam+OR+Maasvlakte+OR+TenneT+OR+ProRail+OR+Eemshaven)+(storing+OR+brand+OR+incident+OR+drone+OR+dreiging+OR+sabotage+OR+ontruiming+OR+staking+OR+lek)+when:24h&hl=nl&gl=NL&ceid=NL:nl',
    active: true,
  },
  {
    id: 's_nl_gn_ci',
    region: 'netherlands',
    reliability: 'high',
    lang: 'nl',
    name: 'Google Nieuws NL: NCSC, NCTV, AIVD, MIVD & Cyber (24u CI)',
    url: 'https://news.google.com/rss/search?q=(NCSC+OR+NCTV+OR+AIVD+OR+MIVD+OR+spionage+OR+cyberaanval+OR+sabotage+OR+datalek+OR+DDoS+OR+ransomware)+when:24h&hl=nl&gl=NL&ceid=NL:nl',
    active: true,
    isCiSource: true,
  },

  // Europese & Onafhankelijke OSINT-netwerken (Bluesky, Bellingcat, Telegram)
  {
    id: 's_soc_bellingcat_bsky',
    region: 'all',
    reliability: 'high',
    lang: 'en',
    name: 'Bluesky OSINT: Bellingcat (@bellingcat.com)',
    url: 'https://bsky.app/profile/bellingcat.com/rss',
    active: true,
  },
  {
    id: 's_soc_osinttech',
    region: 'all',
    reliability: 'medium',
    lang: 'en',
    name: 'Bluesky OSINT: OSINTtechnical (@osinttechnical)',
    url: 'https://bsky.app/profile/osinttechnical.bsky.social/rss',
    active: true,
  },
  {
    id: 's_soc_faytuks',
    region: 'all',
    reliability: 'medium',
    lang: 'en',
    name: 'Bluesky Breaking OSINT: Faytuks Network (@faytuks)',
    url: 'https://bsky.app/profile/faytuks.bsky.social/rss',
    active: true,
  },
  {
    id: 's_osint_bellingcat',
    region: 'all',
    reliability: 'high',
    lang: 'en',
    name: 'Bellingcat Onderzoeksjournalistiek (OSINT)',
    url: 'https://www.bellingcat.com/feed/',
    active: true,
  },
  {
    id: 's_ci_gn_ew',
    region: 'all',
    reliability: 'medium',
    lang: 'en',
    name: 'Regionale EW / GPS-jamming & Spionage Monitor (24u CI)',
    url: 'https://news.google.com/rss/search?q=(%22GPS+jamming%22+OR+%22GPS+spoofing%22+OR+%22undersea+cable%22+OR+espionage+OR+sabotage+OR+ransomware)+when:24h&hl=en-GB&gl=GB&ceid=GB:en',
    active: true,
    isCiSource: true,
  },
  {
    id: 's_mena_gn_breaking',
    region: 'mena_all',
    reliability: 'high',
    lang: 'en',
    name: 'Breaking Incidenten Midden-Oosten (12u)',
    url: 'https://news.google.com/rss/search?q=(Beirut+OR+Lebanon+OR+Hezbollah+OR+Syria+OR+ISIS+OR+Damascus+OR+Iraq+OR+Baghdad+OR+Erbil+OR+Hormuz)+(attack+OR+strike+OR+explosion+OR+protest+OR+killed+OR+casualties+OR+drone+OR+missile)+when:12h&hl=en-GB&gl=GB&ceid=GB:en',
    active: true,
  },
  {
    id: 's_ua_gn_breaking',
    region: 'ukraine',
    reliability: 'high',
    lang: 'en',
    name: 'Breaking Oekraïne Luchtaanvallen & Front (12u)',
    url: 'https://news.google.com/rss/search?q=(Kyiv+OR+Kharkiv+OR+Odesa+OR+Dnipro+OR+Zaporizhzhia+OR+Sumy+OR+Lviv)+(strike+OR+drone+OR+missile+OR+attack+OR+shelling+OR+blackout+OR+casualties)+when:12h&hl=en-GB&gl=GB&ceid=GB:en',
    active: true,
  },

  // Oekraïne — Lokale media & Frontlinie Telegram OSINT (UK, RU, EN)
  {
    id: 's_ua_pravda',
    region: 'ukraine',
    reliability: 'high',
    lang: 'uk',
    name: 'Ukrainska Pravda (Oekraïens lokaal)',
    url: 'https://www.pravda.com.ua/rss/',
    active: true,
  },
  {
    id: 's_ua_ukrinform_uk',
    region: 'ukraine',
    reliability: 'high',
    lang: 'uk',
    name: 'Ukrinform (Oekraïens lokaal)',
    url: 'https://www.ukrinform.ua/rss/block-lastnews',
    active: true,
  },
  {
    id: 's_ua_nv',
    region: 'ukraine',
    reliability: 'high',
    lang: 'uk',
    name: 'NV.ua — Nieuwe Tijd Oekraïne (Oekraïens lokaal)',
    url: 'https://nv.ua/ukr/rss/all.xml',
    active: true,
  },
  {
    id: 's_ua_unian',
    region: 'ukraine',
    reliability: 'medium',
    lang: 'uk',
    name: 'UNIAN Persbureau (Oekraïens lokaal)',
    url: 'https://rss.unian.net/site/news_ukr.rss',
    active: true,
  },
  {
    id: 's_ua_censor',
    region: 'ukraine',
    reliability: 'medium',
    lang: 'uk',
    name: 'Censor.net (Oekraïens lokaal)',
    url: 'https://censor.net/includes/news_uk.xml',
    active: true,
  },
  {
    id: 's_ua_kyiv_ind',
    region: 'ukraine',
    reliability: 'high',
    lang: 'en',
    name: 'The Kyiv Independent (Kiev lokaal EN)',
    url: 'https://kyivindependent.com/news-archive/rss/',
    active: true,
  },
  {
    id: 's_ua_tg_deep',
    region: 'ukraine',
    reliability: 'low',
    lang: 'uk',
    name: 'Telegram OSINT: DeepStateUA (UK)',
    url: 'https://t.me/s/DeepStateUA',
    active: true,
  },
  {
    id: 's_ua_tg_air',
    region: 'ukraine',
    reliability: 'high',
    lang: 'uk',
    name: 'Telegram Alerts: Luchtmacht UA (UK)',
    url: 'https://t.me/s/kpszsu',
    active: true,
  },
  {
    id: 's_ua_tg_astra',
    region: 'ukraine',
    reliability: 'medium',
    lang: 'ru',
    name: 'Telegram OSINT: ASTRA (Russisch)',
    url: 'https://t.me/s/astrapress',
    active: true,
  },

  // Libanon — Lokale Libanese media (AR, FR, EN, NL)
  {
    id: 's_lb_lbci_ar',
    region: 'lebanon',
    reliability: 'high',
    lang: 'ar',
    name: 'LBCI Lebanon (Libanon lokaal AR)',
    url: 'https://www.lbcgroup.tv/Rss/latest-news/ar',
    active: true,
  },
  {
    id: 's_lb_annahar_ar',
    region: 'lebanon',
    reliability: 'high',
    lang: 'ar',
    name: 'Annahar (Beiroet lokaal AR)',
    url: 'https://www.annahar.com/rss',
    active: true,
  },
  {
    id: 's_lb_lbci_en',
    region: 'lebanon',
    reliability: 'high',
    lang: 'en',
    name: 'LBCI Lebanon (Libanon lokaal EN)',
    url: 'https://www.lbcgroup.tv/Rss/latest-news/en',
    active: true,
  },
  {
    id: 's_gn_lb_fr',
    region: 'lebanon',
    reliability: 'medium',
    lang: 'fr',
    name: 'Google Nieuws Libanon Incidenten (Frans, 24u)',
    url: 'https://news.google.com/rss/search?q=(Liban+OR+Beyrouth+OR+Sud-Liban+OR+FINUL+OR+Hezbollah)+(frappe+OR+attaque+OR+explosion+OR+manifestation+OR+blocus+OR+alerte+OR+tu%C3%A9)+when:24h&hl=fr&gl=LB&ceid=LB:fr',
    active: true,
  },
  {
    id: 's_gn_lb_nl',
    region: 'lebanon',
    reliability: 'high',
    lang: 'nl',
    name: 'Google Nieuws NL: Libanon, Hezbollah & UNIFIL (24u)',
    url: 'https://news.google.com/rss/search?q=(Libanon+OR+Beiroet+OR+UNIFIL+OR+Hezbollah)+when:24h&hl=nl&gl=NL&ceid=NL:nl',
    active: true,
  },

  // Irak — Lokale Iraakse media (AR, EN)
  {
    id: 's_iq_baghdadtoday',
    region: 'iraq',
    reliability: 'medium',
    lang: 'ar',
    name: 'Baghdad Today (Irak lokaal AR)',
    url: 'https://baghdadtoday.news/rss',
    active: true,
  },
  {
    id: 's_iq_news',
    region: 'iraq',
    reliability: 'medium',
    lang: 'en',
    name: 'Iraqi News (Irak lokaal EN)',
    url: 'https://www.iraqinews.com/feed/',
    active: true,
  },
  {
    id: 's_gn_iq_ar',
    region: 'iraq',
    reliability: 'medium',
    lang: 'ar',
    name: 'Google Nieuws Irak Incidenten (Arabisch, 24u)',
    url: 'https://news.google.com/rss/search?q=(العراق+OR+بغداد+OR+أربيل+OR+البصرة)+(هجوم+OR+انفجار+OR+قصف+OR+مسيرة+OR+مظاهرة+OR+داعش+OR+اغتيال)+when:24h&hl=ar&gl=IQ&ceid=IQ:ar',
    active: true,
  },

  // Syrië — Lokale Syrische bronnen (AR, EN)
  {
    id: 's_sy_enab_ar',
    region: 'syria',
    reliability: 'medium',
    lang: 'ar',
    name: 'Enab Baladi (Syrië lokaal AR)',
    url: 'https://www.enabbaladi.net/feed/',
    active: true,
  },
  {
    id: 's_sy_enab',
    region: 'syria',
    reliability: 'medium',
    lang: 'en',
    name: 'Enab Baladi (Syrië lokaal EN)',
    url: 'https://english.enabbaladi.net/feed/',
    active: true,
  },
  {
    id: 's_sy_npa',
    region: 'syria',
    reliability: 'medium',
    lang: 'en',
    name: 'North Press Agency — Noordoost-Syrië (EN)',
    url: 'https://npasyria.com/en/feed/',
    active: true,
  },
  {
    id: 's_sy_direct',
    region: 'syria',
    reliability: 'medium',
    lang: 'en',
    name: 'Syria Direct (Syrië lokaal EN)',
    url: 'https://syriadirect.org/feed/',
    active: true,
  },
  {
    id: 's_gn_sy_ar',
    region: 'syria',
    reliability: 'medium',
    lang: 'ar',
    name: 'Google Nieuws Syrië Incidenten (Arabisch, 24u)',
    url: 'https://news.google.com/rss/search?q=(سوريا+OR+دمشق+OR+حلب+OR+إدلب+OR+دير+الزور)+(هجوم+OR+تفجير+OR+قصف+OR+اشتباكات+OR+داعش+OR+مظاهرات+OR+غارة)+when:24h&hl=ar&gl=SY&ceid=SY:ar',
    active: true,
  },

  // Iran — Perzische/Iraanse & regionale bronnen (FA, EN)
  {
    id: 's_ir_gn_breaking',
    region: 'iran',
    reliability: 'high',
    lang: 'en',
    name: 'Breaking Iran & Perzische Golf (12u)',
    url: 'https://news.google.com/rss/search?q=(Iran+OR+Tehran+OR+IRGC+OR+Hormuz+OR+Isfahan+OR+tanker)+(strike+OR+attack+OR+explosion+OR+protest+OR+missile+OR+seized)+when:12h&hl=en-GB&gl=GB&ceid=GB:en',
    active: true,
  },
  {
    id: 's_ir_iranwire_fa',
    region: 'iran',
    reliability: 'medium',
    lang: 'fa',
    name: 'IranWire (Perzisch / Farsi)',
    url: 'https://iranwire.com/fa/feed/',
    active: true,
  },
  {
    id: 's_ir_intl_fa',
    region: 'iran',
    reliability: 'medium',
    lang: 'fa',
    name: 'Iran International (Perzisch / Farsi)',
    url: 'https://www.iranintl.com/fa/feed',
    active: true,
  },
  {
    id: 's_ir_bbc_fa',
    region: 'iran',
    reliability: 'high',
    lang: 'fa',
    name: 'BBC Persian (Perzisch / Farsi)',
    url: 'https://feeds.bbci.co.uk/persian/rss.xml',
    active: true,
  },

  // Midden-Oosten Regionaal & Europees (AR, FR, HE, DE, EN — geen VS-gestuurde edities)
  {
    id: 's_aawsat_ar',
    region: 'mena_all',
    reliability: 'high',
    lang: 'ar',
    name: 'Asharq Al-Awsat (Regionaal Arabisch)',
    url: 'https://aawsat.com/feed',
    active: true,
  },
  {
    id: 's_aj_ar',
    region: 'all',
    reliability: 'medium',
    lang: 'ar',
    name: 'Al Jazeera Arabisch (AR)',
    url: 'https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b135-bfdff8b8cab9',
    active: true,
  },
  {
    id: 's_bbc_ar',
    region: 'all',
    reliability: 'high',
    lang: 'ar',
    name: 'BBC Arabic (Arabisch)',
    url: 'https://feeds.bbci.co.uk/arabic/rss.xml',
    active: true,
  },
  {
    id: 's_sky_ar',
    region: 'all',
    reliability: 'medium',
    lang: 'ar',
    name: 'Sky News Arabia (Arabisch)',
    url: 'https://www.skynewsarabia.com/rss',
    active: true,
  },
  {
    id: 's_tg_alhadath',
    region: 'mena_all',
    reliability: 'medium',
    lang: 'ar',
    name: 'Telegram Al Hadath (Arabisch)',
    url: 'https://t.me/s/AlHadath',
    active: true,
  },
  {
    id: 's_mee_en',
    region: 'mena_all',
    reliability: 'medium',
    lang: 'en',
    name: 'Middle East Eye (Regionaal EN)',
    url: 'https://www.middleeasteye.net/rss',
    active: true,
  },
  {
    id: 's_fr_lemonde',
    region: 'mena_all',
    reliability: 'high',
    lang: 'fr',
    name: 'Le Monde Midden-Oosten (Frans)',
    url: 'https://www.lemonde.fr/proche-orient/rss_full.xml',
    active: true,
  },
  {
    id: 's_de_tagesschau',
    region: 'all',
    reliability: 'high',
    lang: 'de',
    name: 'Tagesschau ARD (Duits)',
    url: 'https://www.tagesschau.de/infoservices/alle-meldungen-100~rss2.xml',
    active: true,
  },
  {
    id: 's_bbc_me',
    region: 'all',
    reliability: 'high',
    lang: 'en',
    name: 'BBC Midden-Oosten (Europees EN)',
    url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml',
    active: true,
  },
  {
    id: 's_ynet_he',
    region: 'mena_other',
    reliability: 'medium',
    lang: 'he',
    name: 'Ynet Nieuws Israël & Regio (Hebreeuws)',
    url: 'https://www.ynet.co.il/Integration/StoryRss2.xml',
    active: true,
  },
];

export interface DutchMapLabel {
  lat: number;
  lng: number;
  name: string;
  kind: 'country' | 'city' | 'poi';
  minZoom: number;
  maxZoom?: number;
}

export const DUTCH_MAP_LABELS: DutchMapLabel[] = [
  // Landen & Zeeën (overzicht)
  { lat: 52.35, lng: 5.55, name: 'Nederland', kind: 'country', minZoom: 2, maxZoom: 6 },
  { lat: 49.0, lng: 31.3, name: 'Oekraïne', kind: 'country', minZoom: 2, maxZoom: 6 },
  { lat: 33.85, lng: 35.95, name: 'Libanon', kind: 'country', minZoom: 3, maxZoom: 7 },
  { lat: 35.0, lng: 38.6, name: 'Syrië', kind: 'country', minZoom: 3, maxZoom: 7 },
  { lat: 33.0, lng: 43.8, name: 'Irak', kind: 'country', minZoom: 3, maxZoom: 6 },
  { lat: 32.5, lng: 53.8, name: 'Iran', kind: 'country', minZoom: 3, maxZoom: 6 },
  { lat: 31.3, lng: 34.9, name: 'Israël & Gaza', kind: 'country', minZoom: 4, maxZoom: 7 },
  { lat: 31.2, lng: 36.8, name: 'Jordanië', kind: 'country', minZoom: 4, maxZoom: 7 },
  { lat: 24.5, lng: 45.0, name: 'Saoedi-Arabië', kind: 'country', minZoom: 3, maxZoom: 6 },
  { lat: 15.6, lng: 44.5, name: 'Jemen', kind: 'country', minZoom: 3, maxZoom: 6 },
  { lat: 18.5, lng: 39.5, name: 'Rode Zee', kind: 'country', minZoom: 3, maxZoom: 7 },
  { lat: 26.6, lng: 56.4, name: 'Straat van Hormuz', kind: 'poi', minZoom: 5, maxZoom: 9 },
  { lat: 43.6, lng: 34.0, name: 'Zwarte Zee', kind: 'country', minZoom: 4, maxZoom: 7 },
  // Steden & Knooppunten (Nederlands gespeld)
  { lat: 52.37, lng: 4.9, name: 'Amsterdam', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 52.31, lng: 4.77, name: 'Schiphol', kind: 'poi', minZoom: 8, maxZoom: 14 },
  { lat: 52.08, lng: 4.31, name: 'Den Haag', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 52.09, lng: 5.12, name: 'Utrecht', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 51.92, lng: 4.48, name: 'Rotterdam', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 51.95, lng: 4.14, name: 'Haven Rotterdam', kind: 'poi', minZoom: 8, maxZoom: 14 },
  { lat: 51.44, lng: 5.47, name: 'Eindhoven', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 53.22, lng: 6.57, name: 'Groningen', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 50.85, lng: 4.35, name: 'Brussel', kind: 'city', minZoom: 6, maxZoom: 12 },
  { lat: 50.45, lng: 30.52, name: 'Kiev', kind: 'city', minZoom: 5, maxZoom: 13 },
  { lat: 49.99, lng: 36.23, name: 'Charkov', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 46.48, lng: 30.72, name: 'Odessa', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 49.84, lng: 24.03, name: 'Lviv', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 48.46, lng: 35.05, name: 'Dnipro', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 47.84, lng: 35.14, name: 'Zaporizja', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 46.97, lng: 31.99, name: 'Mykolajiv', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 46.63, lng: 32.61, name: 'Cherson', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 44.95, lng: 34.1, name: 'Krim', kind: 'country', minZoom: 6, maxZoom: 9 },
  { lat: 48.28, lng: 37.18, name: 'Pokrovsk / Donbas', kind: 'poi', minZoom: 7, maxZoom: 13 },
  { lat: 33.89, lng: 35.5, name: 'Beiroet', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 33.82, lng: 35.49, name: 'Luchthaven Beiroet (BEY)', kind: 'poi', minZoom: 10, maxZoom: 15 },
  { lat: 33.903, lng: 35.52, name: 'Haven van Beiroet', kind: 'poi', minZoom: 10, maxZoom: 15 },
  { lat: 33.854, lng: 35.512, name: 'Dahieh (Zuid-Beiroet)', kind: 'poi', minZoom: 11, maxZoom: 15 },
  { lat: 34.43, lng: 35.84, name: 'Tripoli', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 33.56, lng: 35.37, name: 'Sidon', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 33.38, lng: 35.48, name: 'Nabatieh', kind: 'city', minZoom: 9, maxZoom: 13 },
  { lat: 33.27, lng: 35.2, name: 'Tyrus', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 34.0, lng: 36.21, name: 'Baalbek', kind: 'city', minZoom: 8, maxZoom: 13 },
  { lat: 33.51, lng: 36.28, name: 'Damascus', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 36.2, lng: 37.13, name: 'Aleppo', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 35.93, lng: 36.63, name: 'Idlib', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 34.73, lng: 36.71, name: 'Homs', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 35.96, lng: 39.01, name: 'Raqqa', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 35.34, lng: 40.14, name: 'Deir ez-Zor', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 33.31, lng: 44.37, name: 'Bagdad', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 36.19, lng: 44.01, name: 'Erbil', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 35.47, lng: 44.39, name: 'Kirkuk', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 36.35, lng: 43.16, name: 'Mosoel', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 32.62, lng: 44.02, name: 'Karbala', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 30.51, lng: 47.78, name: 'Basra', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 35.69, lng: 51.39, name: 'Teheran', kind: 'city', minZoom: 5, maxZoom: 13 },
  { lat: 36.26, lng: 59.62, name: 'Mashhad', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 38.1, lng: 46.27, name: 'Tabriz', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 33.51, lng: 51.92, name: 'Natanz', kind: 'poi', minZoom: 7, maxZoom: 13 },
  { lat: 32.65, lng: 51.67, name: 'Isfahan', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 27.18, lng: 56.27, name: 'Bandar Abbas', kind: 'city', minZoom: 6, maxZoom: 13 },
  { lat: 32.08, lng: 34.78, name: 'Tel Aviv', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 31.77, lng: 35.21, name: 'Jeruzalem', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 31.5, lng: 34.47, name: 'Gaza', kind: 'city', minZoom: 7, maxZoom: 13 },
  { lat: 15.37, lng: 44.19, name: 'Sanaa', kind: 'city', minZoom: 6, maxZoom: 13 },
];

export interface PlaceMatcher {
  region: ItemRegion;
  name: string;
  lat: number;
  lng: number;
  kw: string[];
  isBroadRegion?: boolean;
  isCapital?: boolean;
}

export const PLACE_MATCHERS: PlaceMatcher[] = [
  // Libanon (specifieke objecten zoals Luchthaven & Haven eerst, daarna wijken/steden)
  {
    region: 'lebanon',
    name: 'Luchthaven Beiroet (BEY)',
    lat: 33.8209,
    lng: 35.4884,
    kw: [
      'beirut airport',
      'beirut international airport',
      "beirut's airport",
      'rafic hariri',
      'rafik hariri',
      'hariri airport',
      'luchthaven beiroet',
      'luchthaven van beiroet',
      'vliegveld beiroet',
      'vliegveld van beiroet',
      'aéroport de beyrouth',
      'aeroport de beyrouth',
      'aéroport international de beyrouth',
      'flughafen beirut',
      'airport road beirut',
      'مطار بيروت',
      'مطار رفيق الحريري',
      'طريق المطار',
    ],
  },
  {
    region: 'lebanon',
    name: 'Haven van Beiroet',
    lat: 33.9022,
    lng: 35.5186,
    kw: [
      'beirut port',
      'port of beirut',
      "beirut's port",
      'haven van beiroet',
      'beiroetse haven',
      'port de beyrouth',
      'hafen von beirut',
      'مرفأ بيروت',
      'ميناء بيروت',
    ],
  },
  {
    region: 'lebanon',
    name: 'Grand Serail / Centrum Beiroet',
    lat: 33.8966,
    lng: 35.5037,
    kw: ['grand serail', 'serail', 'downtown beirut', 'riad al-solh', 'martyrs square', 'وسط بيروت', 'السراي الحكومي'],
  },
  {
    region: 'lebanon',
    name: 'Hamra / Achrafieh (Beiroet)',
    lat: 33.8942,
    lng: 35.4856,
    kw: ['hamra', 'achrafieh', 'ashrafieh', 'gemmayze', 'ras beirut', 'verdun beirut', 'الحمرا', 'الأشرفية'],
  },
  {
    region: 'lebanon',
    name: 'Salim Salam / Cola (Beiroet)',
    lat: 33.8842,
    lng: 35.4981,
    kw: ['salim salam', 'cola intersection', 'cola bridge', 'cola beirut', 'mazraa', 'سليم سلام', 'تقاطع الكولا'],
  },
  {
    region: 'lebanon',
    name: 'Dahieh / Haret Hreik (Zuid-Beiroet)',
    lat: 33.8548,
    lng: 35.5122,
    kw: ['dahieh', 'dahiyeh', 'haret hreik', 'ghobeiry', 'burj al-barajneh', 'chouaifet', 'الضاحية الجنوبية', 'حارة حريك', 'الغبيري'],
  },
  {
    region: 'lebanon',
    name: 'Tayyouneh / Baabda',
    lat: 33.8685,
    lng: 35.5262,
    kw: ['tayyouneh', 'tayouneh', 'baabda', 'chiyah', 'hadath beirut', 'hadath baabda', 'الشياح', 'بعبدا'],
  },
  { region: 'lebanon', name: 'Dahr al-Baydar / Bergpas', lat: 33.8114, lng: 35.7586, kw: ['dahr al-baydar', 'dahr el baidar', 'ضهر البيدر'] },
  { region: 'lebanon', name: 'Aley / Chouf (Libanon)', lat: 33.8053, lng: 35.6, kw: ['aley', 'chouf', 'shouf', 'beiteddine', 'عاليه', 'الشوف'] },
  { region: 'lebanon', name: 'Jounieh / Keserwan / Byblos', lat: 33.9808, lng: 35.6178, kw: ['jounieh', 'keserwan', 'jbeil', 'byblos', 'batroun', 'chekka', 'جونيه', 'جبيل', 'البترون'] },
  { region: 'lebanon', name: 'Tripoli / Noord-Libanon', lat: 34.4346, lng: 35.8362, kw: ['tripoli', 'akkar', 'halba', 'north lebanon', 'bcharre', 'طرابلس', 'عكار', 'حلبا'] },
  { region: 'lebanon', name: 'Zahle / Centraal Bekaa', lat: 33.8463, lng: 35.902, kw: ['zahle', 'chtaura', 'bar elias', 'rayak', 'anjar', 'زحلة', 'شتورة', 'رياق', 'البقاع الأوسط'] },
  { region: 'lebanon', name: 'Baalbek / Hermel / Arsal', lat: 34.0047, lng: 36.211, kw: ['baalbek', 'hermel', 'arsal', 'bekaa', 'بعلبك', 'الهرمل', 'عرسال', 'البقاع'] },
  { region: 'lebanon', name: 'Sidon / Saida / Zahrani', lat: 33.5571, lng: 35.3729, kw: ['sidon', 'saida', 'ain al-hilweh', 'zahrani', 'jezzine', 'صيدا', 'عين الحلوة', 'الزهراني'] },
  { region: 'lebanon', name: 'Nabatieh (Zuid-Libanon)', lat: 33.3772, lng: 35.4836, kw: ['nabatieh', 'nabatiyeh', 'kfar roman', 'ansar', 'النبطية'] },
  { region: 'lebanon', name: 'Tyrus / Sour (Zuid-Libanon)', lat: 33.2705, lng: 35.2038, kw: ['tyre', 'tyrus', 'sour lebanon', 'tyre lebanon', 'qana', 'مدينة صور', 'قضاء صور', 'قانا'] },
  { region: 'lebanon', name: 'Bint Jbeil / Marjayoun / Khiam', lat: 33.1208, lng: 35.4336, kw: ['bint jbeil', 'marjayoun', 'khiam', 'yaroun', 'aita al-shaab', 'kfar kila', 'odaisseh', 'markaba', 'بنت جبيل', 'مرجعيون', 'الخيام', 'كفركلا'] },
  { region: 'lebanon', name: 'Naqoura / UNIFIL Blauwe Lijn', lat: 33.1178, lng: 35.1394, kw: ['naqoura', 'unifil', 'finul', 'litani', 'alma al-shaab', 'الناقورة', 'اليونيفيل', 'الليطاني'] },
  { region: 'lebanon', name: 'Beiroet', lat: 33.8886, lng: 35.4955, kw: ['beirut', 'beiroet', 'beyrouth', 'بيروت'], isCapital: true },
  { region: 'lebanon', name: 'Libanon (Algemeen)', lat: 33.8547, lng: 35.8623, kw: ['lebanon', 'libanon', 'liban', 'lebanese', 'hezbollah', 'لبنان', 'اللبناني'], isBroadRegion: true },

  // Irak
  { region: 'iraq', name: 'Luchthaven Bagdad (BGW)', lat: 33.2625, lng: 44.2346, kw: ['baghdad airport', 'baghdad international airport', 'luchthaven bagdad', 'مطار بغداد'] },
  { region: 'iraq', name: 'Bagdad — Green Zone', lat: 33.3022, lng: 44.3853, kw: ['green zone', 'karrada', 'mansour', 'المنطقة الخضراء', 'الكرادة'] },
  { region: 'iraq', name: 'Bagdad', lat: 33.3152, lng: 44.3661, kw: ['baghdad', 'bagdad', 'sadr city', 'taji', 'بغداد'], isCapital: true },
  { region: 'iraq', name: 'Luchthaven Erbil (EBL)', lat: 36.2376, lng: 43.9632, kw: ['erbil airport', 'erbil international airport', 'luchthaven erbil', 'مطار أربيل'] },
  { region: 'iraq', name: 'Erbil / Ankawa (Koerdistan)', lat: 36.1911, lng: 44.0092, kw: ['erbil', 'irbil', 'ankawa', 'أربيل'] },
  { region: 'iraq', name: 'Sulaymaniyah / Duhok / Zakho', lat: 35.5613, lng: 45.4309, kw: ['sulaymaniyah', 'duhok', 'dohuk', 'zakho', 'halabja', 'السليمانية', 'دهوك', 'زاخو'] },
  { region: 'iraq', name: 'Kirkuk / Tuz Khurmatu', lat: 35.4681, lng: 44.3922, kw: ['kirkuk', 'hawija', 'tuz khurmatu', 'كركوك', 'الحويجة'] },
  { region: 'iraq', name: 'Mosoel / Nineveh / Sinjar', lat: 36.3489, lng: 43.1577, kw: ['mosul', 'mosoel', 'nineveh', 'sinjar', 'tal afar', 'الموصل', 'نينوى', 'سنجار'] },
  { region: 'iraq', name: 'Tikrit / Samarra / Salah al-Din', lat: 34.6158, lng: 43.6786, kw: ['tikrit', 'samarra', 'balad', 'salah al-din', 'salahuddin', 'تكريت', 'سامراء'] },
  { region: 'iraq', name: 'Baqubah / Diyala', lat: 33.7481, lng: 44.6056, kw: ['baqubah', 'diyala', 'khanaqin', 'jalawla', 'بعقوبة', 'ديالى'] },
  { region: 'iraq', name: 'Anbar / Al-Asad / Fallujah', lat: 33.4258, lng: 43.2992, kw: ['anbar', 'al-asad', 'ain al-asad', 'fallujah', 'ramadi', 'al-qaim', 'hit', 'haditha', 'الأنبار', 'الفلوجة', 'الرمادي'] },
  { region: 'iraq', name: 'Karbala / Najaf / Babil', lat: 32.616, lng: 44.0249, kw: ['karbala', 'najaf', 'hillah', 'babil', 'jurf al-sakhar', 'كربلاء', 'النجف', 'بابل'] },
  { region: 'iraq', name: 'Kut / Amarah / Nasiriyah', lat: 31.0439, lng: 46.2573, kw: ['kut', 'wasit', 'amarah', 'maysan', 'nasiriyah', 'dhi qar', 'diwaniyah', 'samawah', 'الناصرية', 'العمارة', 'الكوت'] },
  { region: 'iraq', name: 'Basra / Umm Qasr', lat: 30.5085, lng: 47.7804, kw: ['basra', 'umm qasr', 'البصرة', 'أم قصر'] },
  { region: 'iraq', name: 'Irak (Algemeen)', lat: 33.2232, lng: 43.6793, kw: ['iraq', 'irak', 'iraqi', 'hashd', 'العراق', 'العراقي'], isBroadRegion: true },

  // Syrië
  { region: 'syria', name: 'Luchthaven Damascus (DAM)', lat: 33.4115, lng: 36.5156, kw: ['damascus airport', 'damascus international airport', 'luchthaven damascus', 'مطار دمشق'] },
  { region: 'syria', name: 'Madaya / Zabadani / Qalamoun', lat: 33.6889, lng: 36.1031, kw: ['madaya', 'zabadani', 'qalamoun', 'yabrud', 'مضايا', 'الزبداني', 'القلمون'] },
  { region: 'syria', name: 'Damascus — Mezzeh / Ghouta', lat: 33.5015, lng: 36.2512, kw: ['mezzeh', 'mazzeh', 'sayyidah zaynab', 'douma', 'harasta', 'darayya', 'ghouta', 'المزة', 'دوما', 'الغوطة'] },
  { region: 'syria', name: 'Damascus', lat: 33.5138, lng: 36.2765, kw: ['damascus', 'damas', 'دمشق'], isCapital: true },
  { region: 'syria', name: 'Daraa / Quneitra / Sweida', lat: 32.6189, lng: 36.1021, kw: ['daraa', 'quneitra', 'sweida', 'suwayda', 'bosra', 'golan', 'درعا', 'القنيطرة', 'السويداء'] },
  { region: 'syria', name: 'Homs / Palmyra', lat: 34.7324, lng: 36.7137, kw: ['homs', 'palmyra', 'al-qusayr', 'sukhnah', 'حمص', 'تدمر', 'القصير'] },
  { region: 'syria', name: 'Hama / Masyaf', lat: 35.1318, lng: 36.7578, kw: ['hama', 'masyaf', 'حماة', 'مصياف'] },
  { region: 'syria', name: 'Latakia / Tartus (Kust Syrië)', lat: 35.5317, lng: 35.7901, kw: ['latakia', 'tartus', 'hmeimim', 'banyas', 'baniyas', 'jableh', 'qardaha', 'اللاذقية', 'طرطوس', 'جبلة'] },
  { region: 'syria', name: 'Aleppo / Azaz', lat: 36.2021, lng: 37.1343, kw: ['aleppo', 'azaz', 'حلب', 'أعزاز'] },
  { region: 'syria', name: 'Idlib / Saraqib', lat: 35.9306, lng: 36.6339, kw: ['idlib', 'saraqib', 'jisr al-shughur', 'ariha', 'maarat al-numan', 'إدلب', 'سراقب'] },
  { region: 'syria', name: 'Manbij / Kobani / Afrin', lat: 36.5282, lng: 37.9548, kw: ['manbij', 'kobani', 'afrin', 'al-bab', 'jarabulus', 'منبج', 'عين العرب', 'عفرين', 'جرابلس'] },
  { region: 'syria', name: 'Raqqa / Tabqa', lat: 35.9594, lng: 39.0094, kw: ['raqqa', 'tabqa', 'tell abyad', 'الرقة', 'الطبقة'] },
  { region: 'syria', name: 'Hasakah / Qamishli / Al-Hol', lat: 37.0533, lng: 41.2248, kw: ['hasakah', 'qamishli', 'derik', 'al-hol', 'ras al-ayn', 'shaddadi', 'الحسكة', 'القامشلي', 'الهول'] },
  { region: 'syria', name: 'Deir ez-Zor / Al-Bukamal', lat: 35.3359, lng: 40.1408, kw: ['deir ez-zor', 'deir ezzor', 'al-bukamal', 'albukamal', 'mayadin', 'al-tanf', 'دير الزور', 'البوكمال', 'الميادين'] },
  { region: 'syria', name: 'Syrië (Algemeen)', lat: 34.8021, lng: 38.9968, kw: ['syria', 'syrie', 'syrië', 'syrian', 'sdf', 'hts', 'سوريا', 'السوري'], isBroadRegion: true },

  // Iran
  { region: 'iran', name: 'Luchthaven Teheran (IKA)', lat: 35.4161, lng: 51.1522, kw: ['imam khomeini airport', 'mehrabad airport', 'tehran airport', 'luchthaven teheran', 'فرودگاه امام خمینی', 'مهرآباد'] },
  { region: 'iran', name: 'Teheran / Karaj / Parchin', lat: 35.6892, lng: 51.389, kw: ['tehran', 'teheran', 'parchin', 'karaj', 'تهران', 'طهران', 'کرج'], isCapital: true },
  { region: 'iran', name: 'Isfahan / Natanz', lat: 32.6546, lng: 51.668, kw: ['isfahan', 'esfahan', 'natanz', 'اصفهان', 'أصفهان', 'نطنز'] },
  { region: 'iran', name: 'Qom / Fordow / Arak', lat: 34.6416, lng: 50.8746, kw: ['qom', 'fordow', 'arak', 'قم', 'فوردو', 'أراك'] },
  { region: 'iran', name: 'Sanandaj / Kermanshah (Koerdistan IR)', lat: 35.3149, lng: 46.9988, kw: ['sanandaj', 'kermanshah', 'marivan', 'piranshahr', 'kurdistan iran', 'universiteit van koerdistan', 'سنندج', 'کرمانشاه', 'کردستان'] },
  { region: 'iran', name: 'Bushehr / Kharg', lat: 28.9234, lng: 50.8203, kw: ['bushehr', 'kharg', 'بوشهر', 'خارک'] },
  { region: 'iran', name: 'Bandar Abbas / Straat van Hormuz', lat: 27.1832, lng: 56.2666, kw: ['hormuz', 'bandar abbas', 'qeshm', 'chabahar', 'بندرعباس', 'هرمز', 'چابهار'] },
  { region: 'iran', name: 'Tabriz / Urmia (Noordwest-Iran)', lat: 38.0962, lng: 46.2738, kw: ['tabriz', 'urmia', 'ardabil', 'تبریز', 'ارومیه'] },
  { region: 'iran', name: 'Rasht / Sari / Gorgan (Noord-Iran)', lat: 37.2808, lng: 49.5832, kw: ['rasht', 'anzali', 'sari', 'gorgan', 'mazandaran', 'shahroud', 'semnan', 'رشت', 'ساری', 'گرگان'] },
  { region: 'iran', name: 'Mashhad / Khorasan (Noordoost-Iran)', lat: 36.2605, lng: 59.6168, kw: ['mashhad', 'khorasan', 'bojnord', 'birjand', 'مشهد', 'خراسان'] },
  { region: 'iran', name: 'Shiraz / Yazd / Kerman', lat: 29.5918, lng: 52.5837, kw: ['shiraz', 'yazd', 'kerman', 'zahedan', 'sistan', 'baluchestan', 'شیراز', 'یزد', 'کرمان', 'زاهدان'] },
  { region: 'iran', name: 'Ahvaz / Khuzestan / Abadan', lat: 31.3183, lng: 48.6706, kw: ['ahvaz', 'khuzestan', 'abadan', 'khorramshahr', 'mahshahr', 'dezful', 'khorramabad', 'اهواز', 'خوزستان', 'آبادان'] },
  { region: 'iran', name: 'Iran (Algemeen)', lat: 32.4279, lng: 53.688, kw: ['iran', 'iranian', 'irgc', 'khamenei', 'pezeshkian', 'ایران', 'إيران'], isBroadRegion: true },

  // Overig Midden-Oosten
  { region: 'mena_other', name: 'Amman / Jordanië', lat: 31.9454, lng: 35.9284, kw: ['jordan', 'jordanie', 'jordanië', 'amman', 'aqaba', 'zarqa', 'irbid', 'الأردن', 'عمان'] },
  { region: 'mena_other', name: 'Haifa Haven / Noord-Israël', lat: 32.8191, lng: 34.9983, kw: ['haifa port', 'port of haifa', 'haifa', 'tiberias', 'kiryat shmona', 'nahariya', 'acre', 'חיפה', 'حيفا'] },
  { region: 'mena_other', name: 'Tel Aviv / Ben Gurion (TLV)', lat: 32.0055, lng: 34.8854, kw: ['ben gurion', 'ben-gurion', 'luchthaven tel aviv', 'נתב״ג', 'مطار بن غوريون'] },
  { region: 'mena_other', name: 'Tel Aviv / Centraal-Israël', lat: 32.0853, lng: 34.7818, kw: ['tel aviv', 'herzliya', 'netanya', 'ashdod', 'ashkelon', 'beersheba', 'תל אביב', 'تل أبيب'], isCapital: true },
  { region: 'mena_other', name: 'Jeruzalem / Westelijke Jordaanoever', lat: 31.7683, lng: 35.2137, kw: ['jerusalem', 'jeruzalem', 'west bank', 'jenin', 'nablus', 'ramallah', 'hebron', 'tulkarm', 'bethlehem', 'القدس', 'الضفة', 'ירושלים'] },
  { region: 'mena_other', name: 'Gaza / Rafah / Khan Younis', lat: 31.5017, lng: 34.4668, kw: ['gaza', 'rafah', 'khan younis', 'jabalia', 'deir al-balah', 'غزة', 'رفح', 'עזה'] },
  { region: 'mena_other', name: 'Sanaa / Jemen', lat: 15.3694, lng: 44.191, kw: ['yemen', 'jemen', 'houthi', 'sanaa', 'marib', 'taiz', 'صنعاء', 'اليمن', 'الحوثي'] },
  { region: 'mena_other', name: 'Rode Zee / Hodeidah / Bab al-Mandab', lat: 14.7979, lng: 42.954, kw: ['hodeidah', 'aden', 'red sea', 'rode zee', 'bab al-mandab', 'ukmto', 'البحر الأحمر', 'الحديدة'] },
  { region: 'mena_other', name: 'Riyad / Saoedi-Arabië', lat: 24.7136, lng: 46.6753, kw: ['saudi', 'riyadh', 'riyad', 'jeddah', 'aramco', 'الرياض', 'السعودية'] },
  { region: 'mena_other', name: 'Dubai / Abu Dhabi / Golf', lat: 25.2048, lng: 55.2708, kw: ['uae', 'dubai', 'abu dhabi', 'qatar', 'doha', 'kuwait', 'bahrain', 'oman', 'muscat', 'دبي', 'أبوظبي', 'قطر', 'الدوحة'] },

  // Oekraïne
  { region: 'ukraine', name: 'Luchthaven Kiev-Boryspil', lat: 50.345, lng: 30.8947, kw: ['boryspil', 'zhuliany', 'бориспіль'] },
  { region: 'ukraine', name: 'Bucha / Irpin / Regio Kiev', lat: 50.5434, lng: 30.212, kw: ['bucha', 'irpin', 'hostomel', 'vasylkiv', 'bila tserkva', 'fastiv', 'vyshhorod', 'brovary', 'буча', 'ірпінь', 'біла церква'] },
  { region: 'ukraine', name: 'Kiev Centrum', lat: 50.4501, lng: 30.5234, kw: ['kyiv', 'kiev', 'київ', 'киев'], isCapital: true },
  { region: 'ukraine', name: 'Charkov / Kupiansk / Front', lat: 49.9935, lng: 36.2304, kw: ['kharkiv', 'charkov', 'kupiansk', 'vovchansk', 'izium', 'chuhuiv', 'balakliia', 'lozova', 'derhachi', 'харків', 'харьков', 'купʼянськ', 'чугуїв'] },
  { region: 'ukraine', name: 'Sumy / Tsjernihiv (Noord-Oekraïne)', lat: 50.9077, lng: 34.7981, kw: ['sumy', 'chernihiv', 'tsjernihiv', 'konotop', 'shostka', 'okhtyrka', 'nizhyn', 'pryluky', 'суми', 'чернігів', 'сумы'] },
  { region: 'ukraine', name: 'Poltava / Kremenchuk', lat: 49.5883, lng: 34.5514, kw: ['poltava', 'kremenchuk', 'lubny', 'mirhorod', 'полтава', 'кременчук'] },
  { region: 'ukraine', name: 'Zhytomyr / Vinnytsia / Cherkasy', lat: 49.2331, lng: 28.4682, kw: ['zhytomyr', 'zjytomyr', 'vinnytsia', 'cherkasy', 'uman', 'kropyvnytskyi', 'korosten', 'житомир', 'вінниця', 'черкаси'] },
  { region: 'ukraine', name: 'Dnipro / Kryvyi Rih / Pavlohrad', lat: 48.4647, lng: 35.0462, kw: ['dnipro', 'kryvyi rih', 'pavlohrad', 'nikopol', 'marhanets', 'kamianske', 'дніпро', 'кривий ріг', 'нікополь', 'днепр'] },
  { region: 'ukraine', name: 'Kerncentrale Zaporizja (ZNPP)', lat: 47.5122, lng: 34.5855, kw: ['zaporizhzhia nuclear', 'kerncentrale zaporizja', 'znpp', 'enerhodar', 'energodar', 'запорізька аес', 'енергодар'] },
  { region: 'ukraine', name: 'Zaporizja / Melitopol', lat: 47.8388, lng: 35.1396, kw: ['zaporizhzhia', 'zaporizja', 'orikhiv', 'huliaipole', 'tokmak', 'melitopol', 'berdiansk', 'запоріжжя', 'запорожье', 'мелітополь'] },
  { region: 'ukraine', name: 'Kramatorsk / Sloviansk (Noord-Donbas)', lat: 48.7389, lng: 37.5844, kw: ['kramatorsk', 'sloviansk', 'slovyansk', 'lyman', 'druzhkivka', 'izyum', 'краматорськ', 'словʼянськ'] },
  { region: 'ukraine', name: 'Pokrovsk / Donetsk / Frontlinie', lat: 48.282, lng: 37.1758, kw: ['pokrovsk', 'donetsk', 'chasiv yar', 'toretsk', 'bakhmut', 'kurakhove', 'vuhledar', 'kostiantynivka', 'mariupol', 'avdiivka', 'dobropillia', 'покровськ', 'донецьк', 'донецк', 'маріуполь'] },
  { region: 'ukraine', name: 'Haven van Odessa / Zwarte Zee', lat: 46.4986, lng: 30.7429, kw: ['odesa port', 'odessa port', 'port of odesa', 'port of odessa', 'haven van odessa', 'chornomorsk', 'yuzhne', 'izmail', 'reni', 'порт одеса'] },
  { region: 'ukraine', name: 'Odessa / Zwarte Zee', lat: 46.4825, lng: 30.7233, kw: ['odesa', 'odessa', 'black sea', 'zwarte zee', 'одеса', 'одесса', 'ізмаїл'] },
  { region: 'ukraine', name: 'Mykolajiv / Cherson', lat: 46.975, lng: 31.9946, kw: ['mykolaiv', 'mykolajiv', 'kherson', 'cherson', 'ochakov', 'beryslav', 'nova kakhovka', 'миколаїв', 'херсон', 'николаев'] },
  { region: 'ukraine', name: 'Krim / Sebastopol', lat: 44.6166, lng: 33.5254, kw: ['crimea', 'krim', 'sevastopol', 'kerch', 'simferopol', 'feodosia', 'dzhankoy', 'yalta', 'yevpatoria', 'belbek', 'крим', 'севастополь', 'крым'] },
  { region: 'ukraine', name: 'Lviv / West-Oekraïne', lat: 49.8397, lng: 24.0297, kw: ['lviv', 'ternopil', 'ivano-frankivsk', 'rivne', 'lutsk', 'khmelnytskyi', 'chernivtsi', 'uzhhorod', 'mukachevo', 'stryi', 'львів', 'тернопіль', 'чернівці', 'львов'] },
  { region: 'ukraine', name: 'Oekraïne (Algemeen)', lat: 49.0139, lng: 31.2858, kw: ['ukraine', 'oekraine', 'oekraïne', 'ukrainian', 'zelensky', 'afu', 'zsu', 'україна', 'украины'], isBroadRegion: true },

  // Nederland (fijnmazige steden, dorpen & vitale knooppunten)
  { region: 'netherlands', name: 'Den Haag / Binnenhof / A12', lat: 52.0799, lng: 4.3113, kw: ['den haag', 'the hague', 'binnenhof', 'nctv', 'aivd', 'mivd', 'a12', 'scheveningen', 'zoetermeer', 'rijswijk', 'delft', 'leiden', 'katwijk', 'alphen aan den rijn', 'ncsc'], isCapital: true },
  { region: 'netherlands', name: 'Schiphol / Haarlemmermeer', lat: 52.3105, lng: 4.7683, kw: ['schiphol', 'hoofddorp', 'haarlemmermeer', 'luchthaven schiphol', 'vliegveld schiphol'] },
  { region: 'netherlands', name: 'Amsterdam / Noordzeekanaal', lat: 52.3676, lng: 4.9041, kw: ['amsterdam', 'adyen', 'zaandam', 'ijmuiden', 'tata steel', 'noordzeekanaal', 'haarlem', 'alkmaar', 'hoorn', 'purmerend', 'amstelveen'] },
  { region: 'netherlands', name: 'Haven van Rotterdam / Maasvlakte', lat: 51.9496, lng: 4.1453, kw: ['maasvlakte', 'europoort', 'havenbedrijf', 'botlek', 'pernis', 'haven van rotterdam', 'rotterdam port', 'port of rotterdam'] },
  { region: 'netherlands', name: 'Rotterdam / Rijnmond / Gouda', lat: 51.9244, lng: 4.4777, kw: ['rotterdam', 'rijnmond', 'dordrecht', 'moerdijk', 'schiedam', 'vlaardingen', 'gouda', 'spijkenisse', 'gorinchem'] },
  { region: 'netherlands', name: 'Utrecht / Amersfoort / Hilversum', lat: 52.0907, lng: 5.1214, kw: ['utrecht', 'amersfoort', 'hilversum', 'prorail', 'soesterberg', 'nieuwegein', 'zeist', 'veenendaal'] },
  { region: 'netherlands', name: 'Dronten / Almere / Flevoland', lat: 52.5244, lng: 5.7186, kw: ['dronten', 'almere', 'lelystad', 'flevoland', 'emmeloord', 'zeewolde', 'urk'] },
  { region: 'netherlands', name: 'Vught / Den Bosch / Noordoost-Brabant', lat: 51.6544, lng: 5.2917, kw: ['vught', 'den bosch', 's-hertogenbosch', 'oss', 'uden', 'veghel', 'boxtel'] },
  { region: 'netherlands', name: 'Eindhoven / Vliegbasis Volkel', lat: 51.4416, lng: 5.4697, kw: ['eindhoven', 'eindhoven airport', 'volkel', 'asml', 'helmond', 'veldhoven', 'oirschot'] },
  { region: 'netherlands', name: 'Breda / Tilburg / Gilze-Rijen', lat: 51.5674, lng: 4.9318, kw: ['breda', 'tilburg', 'gilze-rijen', 'woensdrecht', 'roosendaal', 'bergen op zoom', 'waalwijk', 'oosterhout', 'brabant'] },
  { region: 'netherlands', name: 'Arnhem / Nijmegen / Gelderland', lat: 51.9851, lng: 5.8987, kw: ['arnhem', 'nijmegen', 'apeldoorn', 'ede', 'wageningen', 'doetinchem', 'zutphen', 'gelderland'] },
  { region: 'netherlands', name: 'Zwolle / Enschede / Overijssel', lat: 52.5168, lng: 6.083, kw: ['zwolle', 'enschede', 'hengelo', 'almelo', 'deventer', 'kampen', 'twente', 'overijssel'] },
  { region: 'netherlands', name: 'Groningen / Eemshaven / Ter Apel', lat: 53.2194, lng: 6.5665, kw: ['groningen', 'eemshaven', 'delfzijl', 'gasunie', 'ter apel', 'veendam', 'winschoten', 'assen', 'emmen', 'hoogeveen', 'drenthe'] },
  { region: 'netherlands', name: 'Leeuwarden / Friesland', lat: 53.2012, lng: 5.7999, kw: ['leeuwarden', 'friesland', 'fryslan', 'drachten', 'sneek', 'heerenveen'] },
  { region: 'netherlands', name: 'Den Helder / Noordzee', lat: 52.9563, lng: 4.7608, kw: ['den helder', 'noordzee', 'north sea', 'texel', 'waddenzee', 'marnewaard'] },
  { region: 'netherlands', name: 'Vlissingen / Borssele / Zeeland', lat: 51.4426, lng: 3.5708, kw: ['vlissingen', 'terneuzen', 'westerschelde', 'borssele', 'zeeland', 'middelburg', 'goes'] },
  { region: 'netherlands', name: 'Maastricht / Venlo / Limburg', lat: 50.8514, lng: 5.691, kw: ['maastricht', 'venlo', 'roermond', 'weert', 'sittard', 'geleen', 'chemelot', 'heerlen', 'kerkrade', 'limburg', 'maastricht aachen'] },
  { region: 'netherlands', name: 'Nederland (Nationaal)', lat: 52.1326, lng: 5.2913, kw: ['nederland', 'netherlands', 'dutch', 'defensie', 'politie', 'marechaussee', 'rijkswaterstaat', 'tennet', 'nederlands'], isBroadRegion: true },

  // Internationaal (zodat buitenlandse meldingen op hun echte locatie komen en niet in NL/MENA worden gestapeld)
  { region: 'intl', name: 'Brussel / België', lat: 50.8503, lng: 4.3517, kw: ['brussel', 'brussels', 'belgie', 'belgië', 'belgium', 'belgen', 'belgisch', 'antwerpen', 'antwerp', 'gent', 'luik', 'charleroi', 'cert-eu', 'europese unie'] },
  { region: 'intl', name: 'Londen / Verenigd Koninkrijk', lat: 51.5074, lng: -0.1278, kw: ['londen', 'london', 'britain', 'british', 'verenigd koninkrijk', 'britse', 'manchester', 'birmingham', 'mi5', 'mi6', 'gchq'] },
  { region: 'intl', name: 'Parijs / Frankrijk', lat: 48.8566, lng: 2.3522, kw: ['parijs', 'paris', 'frankrijk', 'france', 'frans', 'marseille', 'lyon', 'macron'] },
  { region: 'intl', name: 'Berlijn / Duitsland', lat: 52.52, lng: 13.405, kw: ['berlijn', 'berlin', 'duitsland', 'germany', 'duits', 'duitse', 'duitsers', 'frankfurt', 'münchen', 'munich', 'hamburg', 'keulen', 'bundeswehr'] },
  { region: 'intl', name: 'Rome / Madrid / Zuid-Europa', lat: 41.9028, lng: 12.4964, kw: ['rome', 'italie', 'italië', 'italy', 'madrid', 'spanje', 'spain', 'athene', 'griekenland', 'greece'] },
  { region: 'intl', name: 'Warschau / Polen / Balticum', lat: 52.2297, lng: 21.0122, kw: ['warschau', 'warsaw', 'polen', 'poland', 'litouwen', 'letland', 'estland', 'vilnius', 'riga', 'tallinn', 'kaliningrad'] },
  { region: 'intl', name: 'Kopenhagen / Scandinavië', lat: 55.6761, lng: 12.5683, kw: ['kopenhagen', 'copenhagen', 'denemarken', 'zweden', 'stockholm', 'oslo', 'noorwegen', 'helsinki', 'finland', 'oostzee', 'baltic sea'] },
  { region: 'intl', name: 'Ankara / Istanbul / Turkije', lat: 39.9334, lng: 32.8597, kw: ['ankara', 'istanbul', 'turkije', 'turkey', 'turkse', 'erdogan', 'izmir', 'incirlik'] },
  { region: 'intl', name: 'Belgorod / Koersk (Grensregio RU)', lat: 50.5997, lng: 36.5983, kw: ['belgorod', 'kursk', 'koersk', 'bryansk', 'voronezh', 'rostov', 'krasnodar', 'novorossiysk', 'белгород', 'курск', 'ростов'] },
  { region: 'intl', name: 'Moskou / Rusland', lat: 55.7558, lng: 37.6173, kw: ['moskou', 'moscow', 'kremlin', 'rusland', 'russia', 'poetin', 'putin', 'sint-petersburg', 'st. petersburg', 'москва', 'россия'], isCapital: true },
  { region: 'intl', name: 'Caïro / Suezkanaal / Egypte', lat: 30.0444, lng: 31.2357, kw: ['cairo', 'caïro', 'egypte', 'egypt', 'suez', 'sinai', 'sinaï', 'sharm el-sheikh', 'القاهرة', 'مصر', 'السويس'] },
  { region: 'intl', name: 'Khartoem / Soedan', lat: 15.5007, lng: 32.5599, kw: ['soedan', 'sudan', 'khartoem', 'khartoum', 'darfur', 'rsf soedan', 'السودان', 'الخرطوم'] },
  { region: 'intl', name: 'Mogadishu / Somalië', lat: 2.0469, lng: 45.3182, kw: ['somalie', 'somalië', 'somalia', 'somalische', 'mogadishu', 'al-shabaab', 'الصومال'] },
  { region: 'intl', name: 'Abuja / Nigeria / Sahel', lat: 9.0765, lng: 7.3986, kw: ['nigeria', 'abuja', 'lagos', 'boko haram', 'sahel', 'mali', 'niger', 'burkina faso', 'نيجيريا'] },
  { region: 'intl', name: 'Libië / Tunesië / Noord-Afrika', lat: 32.8872, lng: 13.1913, kw: ['libie', 'libië', 'libya', 'benghazi', 'tunesie', 'tunesië', 'marokko', 'algerije', 'ليبيا'] },
  { region: 'intl', name: 'Washington / New York / VS', lat: 38.9072, lng: -77.0369, kw: ['washington', 'pentagon', 'witte huis', 'white house', 'new york', 'verenigde staten', 'united states', 'congreslid vs', 'trump', 'us military', 'amerikaanse'] },
  { region: 'intl', name: 'Peking / China', lat: 39.9042, lng: 116.4074, kw: ['peking', 'beijing', 'china', 'chinese', 'shanghai', 'zuid-chinese zee', 'south china sea', 'taiwan', 'taipei'] },
  { region: 'intl', name: 'Seoul / Zuid-Korea / Azië', lat: 37.5665, lng: 126.978, kw: ['seoul', 'zuid-korea', 'south korea', 'noord-korea', 'north korea', 'pyongyang', 'lg energy', 'tokio', 'tokyo', 'japan', 'india', 'pakistan'] },
];

export interface ManualLocationOption {
  region: Exclude<RegionId, 'all' | 'mena_all'>;
  groupLabel: string;
  lat: number;
  lng: number;
  name: string;
  label: string;
}

export const MANUAL_LOCATIONS: ManualLocationOption[] = [
  // Libanon
  { region: 'lebanon', groupLabel: 'Libanon', lat: 33.8966, lng: 35.5037, name: 'Grand Serail / Centrum Beiroet', label: 'Beiroet — Grand Serail' },
  { region: 'lebanon', groupLabel: 'Libanon', lat: 33.8895, lng: 35.5035, name: 'Salim Salam-laan / Ring Beiroet', label: 'Beiroet — Salim Salam / Ring' },
  { region: 'lebanon', groupLabel: 'Libanon', lat: 33.8547, lng: 35.4883, name: 'Luchthavenweg Beiroet (BEY)', label: 'Beiroet — Luchthavenweg (BEY)' },
  { region: 'lebanon', groupLabel: 'Libanon', lat: 33.8588, lng: 35.5122, name: 'Dahieh (Zuid-Beiroet)', label: 'Beiroet — Dahieh' },
  { region: 'lebanon', groupLabel: 'Libanon', lat: 34.4346, lng: 35.8362, name: 'Tripoli / Noord-Libanon', label: 'Libanon — Tripoli' },
  { region: 'lebanon', groupLabel: 'Libanon', lat: 33.8167, lng: 35.85, name: 'Bekaa / Baalbek', label: 'Libanon — Bekaa / Baalbek' },
  { region: 'lebanon', groupLabel: 'Libanon', lat: 33.5614, lng: 35.3758, name: 'Zuid-Libanon (Tyrus / Sidon)', label: 'Libanon — Zuid (Tyrus/Sidon)' },
  // Irak
  { region: 'iraq', groupLabel: 'Irak', lat: 33.3022, lng: 44.3853, name: 'Bagdad — Green Zone / Centrum', label: 'Irak — Bagdad Green Zone' },
  { region: 'iraq', groupLabel: 'Irak', lat: 33.2625, lng: 44.2346, name: 'Luchthaven Bagdad (BGW)', label: 'Irak — Luchthaven Bagdad' },
  { region: 'iraq', groupLabel: 'Irak', lat: 36.1911, lng: 44.0092, name: 'Erbil / Koerdische Regio', label: 'Irak — Erbil' },
  { region: 'iraq', groupLabel: 'Irak', lat: 30.5085, lng: 47.7804, name: 'Basra', label: 'Irak — Basra' },
  { region: 'iraq', groupLabel: 'Irak', lat: 36.3489, lng: 43.1577, name: 'Mosoel / Nineveh', label: 'Irak — Mosoel' },
  // Syrië
  { region: 'syria', groupLabel: 'Syrië', lat: 33.5138, lng: 36.2765, name: 'Damascus — Centrum', label: 'Syrië — Damascus' },
  { region: 'syria', groupLabel: 'Syrië', lat: 36.2021, lng: 37.1343, name: 'Aleppo', label: 'Syrië — Aleppo' },
  { region: 'syria', groupLabel: 'Syrië', lat: 34.7324, lng: 36.7137, name: 'Homs', label: 'Syrië — Homs' },
  { region: 'syria', groupLabel: 'Syrië', lat: 35.3359, lng: 40.1408, name: 'Deir ez-Zor', label: 'Syrië — Deir ez-Zor' },
  { region: 'syria', groupLabel: 'Syrië', lat: 35.9306, lng: 36.6339, name: 'Idlib', label: 'Syrië — Idlib' },
  // Iran
  { region: 'iran', groupLabel: 'Iran', lat: 35.6892, lng: 51.389, name: 'Teheran — Centrum', label: 'Iran — Teheran' },
  { region: 'iran', groupLabel: 'Iran', lat: 32.6546, lng: 51.668, name: 'Isfahan', label: 'Iran — Isfahan' },
  { region: 'iran', groupLabel: 'Iran', lat: 27.1832, lng: 56.2666, name: 'Bandar Abbas / Straat van Hormuz', label: 'Iran — Bandar Abbas / Hormuz' },
  { region: 'iran', groupLabel: 'Iran', lat: 36.2605, lng: 59.6168, name: 'Mashhad', label: 'Iran — Mashhad' },
  // Overig Midden-Oosten
  { region: 'mena_other', groupLabel: 'Overig Midden-Oosten', lat: 31.9454, lng: 35.9284, name: 'Amman (Jordanië)', label: 'Jordanië — Amman' },
  { region: 'mena_other', groupLabel: 'Overig Midden-Oosten', lat: 31.7683, lng: 35.2137, name: 'Jeruzalem / Westelijke Jordaanoever', label: 'Jeruzalem / Westbank' },
  { region: 'mena_other', groupLabel: 'Overig Midden-Oosten', lat: 15.3694, lng: 44.191, name: 'Sanaa / Rode Zee (Jemen)', label: 'Jemen — Sanaa / Rode Zee' },
  // Oekraïne
  { region: 'ukraine', groupLabel: 'Oekraïne-oorlog', lat: 50.4501, lng: 30.5234, name: 'Kiev — Centrum / Regeringswijk', label: 'Oekraïne — Kiev' },
  { region: 'ukraine', groupLabel: 'Oekraïne-oorlog', lat: 49.9935, lng: 36.2304, name: 'Charkov (Noordoost-front)', label: 'Oekraïne — Charkov' },
  { region: 'ukraine', groupLabel: 'Oekraïne-oorlog', lat: 46.4825, lng: 30.7233, name: 'Odessa / Zwarte Zee', label: 'Oekraïne — Odessa' },
  { region: 'ukraine', groupLabel: 'Oekraïne-oorlog', lat: 48.4647, lng: 35.0462, name: 'Dnipro / Zaporizja', label: 'Oekraïne — Dnipro / Zaporizja' },
  { region: 'ukraine', groupLabel: 'Oekraïne-oorlog', lat: 48.5889, lng: 37.9999, name: 'Donetsk / Pokrovsk / Kramatorsk', label: 'Oekraïne — Donbas / Frontlinie' },
  { region: 'ukraine', groupLabel: 'Oekraïne-oorlog', lat: 49.8397, lng: 24.0297, name: 'Lviv (West-Oekraïne)', label: 'Oekraïne — Lviv' },
  // Nederland
  { region: 'netherlands', groupLabel: 'Nederland', lat: 52.0799, lng: 4.3113, name: 'Den Haag — Binnenhof / Ambassades', label: 'Nederland — Den Haag' },
  { region: 'netherlands', groupLabel: 'Nederland', lat: 52.3105, lng: 4.7683, name: 'Schiphol / Amsterdam', label: 'Nederland — Schiphol / Amsterdam' },
  { region: 'netherlands', groupLabel: 'Nederland', lat: 51.9496, lng: 4.1453, name: 'Haven van Rotterdam / Maasvlakte', label: 'Nederland — Haven van Rotterdam' },
  { region: 'netherlands', groupLabel: 'Nederland', lat: 52.0907, lng: 5.1214, name: 'Utrecht — Knooppunt / Spoor', label: 'Nederland — Utrecht' },
  { region: 'netherlands', groupLabel: 'Nederland', lat: 51.4416, lng: 5.4697, name: 'Eindhoven / Defensie-regio Brabant', label: 'Nederland — Eindhoven / Brabant' },
  { region: 'netherlands', groupLabel: 'Nederland', lat: 53.2194, lng: 6.5665, name: 'Groningen / Eemshaven', label: 'Nederland — Groningen / Eemshaven' },
];

export const INITIAL_ITEMS: OsintItem[] = [
  {
    id: 'm_nl_1',
    region: 'netherlands',
    timestamp: Date.now() - 45 * 60 * 1000,
    date: formatRegionalDateTime(Date.now() - 45 * 60 * 1000, 'Europe/Amsterdam').date,
    time: formatRegionalDateTime(Date.now() - 45 * 60 * 1000, 'Europe/Amsterdam').time,
    category: 'ci',
    pmesii: 'I_info',
    pmesiiDomains: ['I_info', 'I_infra'],
    pmesiiReason: 'Informatie & Cyber (NCSC/DDoS) met directe impact op vitale energie- en haveninfrastructuur.',
    location: 'Den Haag / Binnenhof / A12',
    locationPrecision: 'exact',
    lat: 52.0799,
    lng: 4.3113,
    origLang: 'nl',
    title: 'NCSC & NCTV: Actuele cyber- en vitale-infrastructuurmonitoring voor overheid en energieketens',
    desc: 'Focus op beveiligingsadviezen voor netwerkapparatuur, DDoS-weerbaarheid van publieke diensten en bescherming van energie- en havenknooppunten.',
    sources: ['NCSC Nederland', 'NCTV'],
    reliability: 'high',
    url: 'https://www.ncsc.nl/',
    autoTranslated: false,
  },
  {
    id: 'm_ci_1',
    region: 'lebanon',
    timestamp: Date.now() - 90 * 60 * 1000,
    date: formatRegionalDateTime(Date.now() - 90 * 60 * 1000, 'Asia/Beirut').date,
    time: formatRegionalDateTime(Date.now() - 90 * 60 * 1000, 'Asia/Beirut').time,
    category: 'ci',
    pmesii: 'I_info',
    pmesiiDomains: ['I_info', 'M'],
    pmesiiReason: 'Elektronische oorlogsvoering (GPS-spoofing & IMSI-catchers) op het snijvlak van Informatie/CI en Militair.',
    location: 'Beiroet',
    locationPrecision: 'exact',
    lat: 33.8886,
    lng: 35.4955,
    origLang: 'nl',
    title: 'CI-waarschuwing: GPS-spoofing en GSM-onderschepping rond Beiroet en Zuid-Libanon',
    desc: 'Verhoogde elektronische verstoring (GPS-afwijkingen tot enkele kilometers) en verhoogd risico op IMSI-catchers nabij gevoelige locaties.',
    sources: ['OSINT Tech', 'OPS-NL'],
    reliability: 'high',
    url: 'https://www.google.com/search?q=GPS+spoofing+jamming+Beirut+Lebanon',
    autoTranslated: false,
  },
];

export function matchesRegion(itemRegion: string, activeRegion: RegionId): boolean {
  if (activeRegion === 'all') return true;
  if (activeRegion === 'mena_all') return MENA_REGIONS.has(itemRegion);
  return itemRegion === activeRegion;
}

const LATIN_KEYWORD_REGEX_CACHE = new Map<string, RegExp>();

function keywordMatchesText(textLower: string, keyword: string): boolean {
  if (/^[a-z0-9\s'-]+$/i.test(keyword)) {
    let rx = LATIN_KEYWORD_REGEX_CACHE.get(keyword);
    if (!rx) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      rx = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
      LATIN_KEYWORD_REGEX_CACHE.set(keyword, rx);
    }
    return rx.test(textLower);
  }
  return textLower.includes(keyword);
}

function matchSpecialFacility(
  textLower: string
): {
  region: Exclude<RegionId, 'all' | 'mena_all'>;
  name: string;
  lat: number;
  lng: number;
  precision: 'exact';
} | null {
  const hasBeirut =
    keywordMatchesText(textLower, 'beirut') ||
    keywordMatchesText(textLower, 'beiroet') ||
    keywordMatchesText(textLower, 'beyrouth') ||
    textLower.includes('بيروت');
  const hasAirportWord =
    keywordMatchesText(textLower, 'airport') ||
    keywordMatchesText(textLower, 'luchthaven') ||
    keywordMatchesText(textLower, 'vliegveld') ||
    keywordMatchesText(textLower, 'vliegbasis') ||
    keywordMatchesText(textLower, 'aéroport') ||
    keywordMatchesText(textLower, 'aeroport') ||
    keywordMatchesText(textLower, 'flughafen') ||
    keywordMatchesText(textLower, 'rafic hariri') ||
    keywordMatchesText(textLower, 'rafik hariri') ||
    textLower.includes('مطار') ||
    textLower.includes('فرودگاه');
  const hasPortWord =
    /(?<![a-z])(?:port|seaport|zeehaven|haven)(?![a-z])/i.test(textLower) ||
    textLower.includes('مرفأ') ||
    textLower.includes('ميناء') ||
    textLower.includes('נמל') ||
    textLower.includes('порт');

  if (
    keywordMatchesText(textLower, 'rafic hariri') ||
    keywordMatchesText(textLower, 'rafik hariri') ||
    (hasBeirut && hasAirportWord && !textLower.includes('port of beirut') && !textLower.includes('beirut port'))
  ) {
    return { region: 'lebanon', name: 'Luchthaven Beiroet (BEY)', lat: 33.8209, lng: 35.4884, precision: 'exact' };
  }

  if (hasBeirut && hasPortWord && !hasAirportWord) {
    return { region: 'lebanon', name: 'Haven van Beiroet', lat: 33.9022, lng: 35.5186, precision: 'exact' };
  }

  if (keywordMatchesText(textLower, 'schiphol')) {
    return { region: 'netherlands', name: 'Schiphol / Haarlemmermeer', lat: 52.3105, lng: 4.7683, precision: 'exact' };
  }

  if (keywordMatchesText(textLower, 'eindhoven') && hasAirportWord) {
    return { region: 'netherlands', name: 'Eindhoven Airport', lat: 51.4501, lng: 5.3745, precision: 'exact' };
  }

  if (keywordMatchesText(textLower, 'maastricht') && hasAirportWord) {
    return { region: 'netherlands', name: 'Maastricht Aachen Airport', lat: 50.9117, lng: 5.7701, precision: 'exact' };
  }

  const hasRotterdam = keywordMatchesText(textLower, 'rotterdam');
  if (hasRotterdam && hasAirportWord) {
    return { region: 'netherlands', name: 'Rotterdam The Hague Airport', lat: 51.9569, lng: 4.4372, precision: 'exact' };
  }
  if (hasRotterdam && hasPortWord && !hasAirportWord) {
    return {
      region: 'netherlands',
      name: 'Haven van Rotterdam / Maasvlakte',
      lat: 51.9496,
      lng: 4.1453,
      precision: 'exact',
    };
  }

  const hasBaghdad =
    keywordMatchesText(textLower, 'baghdad') || keywordMatchesText(textLower, 'bagdad') || textLower.includes('بغداد');
  if (hasBaghdad && hasAirportWord) {
    return { region: 'iraq', name: 'Luchthaven Bagdad (BGW)', lat: 33.2625, lng: 44.2346, precision: 'exact' };
  }

  const hasErbil =
    keywordMatchesText(textLower, 'erbil') || keywordMatchesText(textLower, 'irbil') || textLower.includes('أربيل');
  if (hasErbil && hasAirportWord) {
    return { region: 'iraq', name: 'Luchthaven Erbil (EBL)', lat: 36.2376, lng: 43.9632, precision: 'exact' };
  }

  const hasDamascus =
    keywordMatchesText(textLower, 'damascus') || keywordMatchesText(textLower, 'damas') || textLower.includes('دمشق');
  if (hasDamascus && hasAirportWord) {
    return { region: 'syria', name: 'Luchthaven Damascus (DAM)', lat: 33.4115, lng: 36.5156, precision: 'exact' };
  }

  const hasTehran =
    keywordMatchesText(textLower, 'tehran') || keywordMatchesText(textLower, 'teheran') || textLower.includes('تهران');
  if (
    keywordMatchesText(textLower, 'imam khomeini airport') ||
    keywordMatchesText(textLower, 'mehrabad airport') ||
    (hasTehran && hasAirportWord)
  ) {
    return { region: 'iran', name: 'Luchthaven Teheran (IKA)', lat: 35.4161, lng: 51.1522, precision: 'exact' };
  }

  if (keywordMatchesText(textLower, 'ben gurion') || keywordMatchesText(textLower, 'ben-gurion')) {
    return { region: 'mena_other', name: 'Tel Aviv / Ben Gurion (TLV)', lat: 32.0055, lng: 34.8854, precision: 'exact' };
  }

  if (
    (keywordMatchesText(textLower, 'haifa') || textLower.includes('חיפה') || textLower.includes('حيفا')) &&
    hasPortWord
  ) {
    return { region: 'mena_other', name: 'Haven van Haifa', lat: 32.8211, lng: 34.9964, precision: 'exact' };
  }

  if (
    (keywordMatchesText(textLower, 'odesa') ||
      keywordMatchesText(textLower, 'odessa') ||
      textLower.includes('одеса')) &&
    hasPortWord
  ) {
    return { region: 'ukraine', name: 'Haven van Odessa', lat: 46.4986, lng: 30.7429, precision: 'exact' };
  }

  if (
    keywordMatchesText(textLower, 'zaporizhzhia nuclear') ||
    keywordMatchesText(textLower, 'kerncentrale zaporizja') ||
    keywordMatchesText(textLower, 'znpp') ||
    textLower.includes('запорізька аес')
  ) {
    return { region: 'ukraine', name: 'Kerncentrale Zaporizja (ZNPP)', lat: 47.5122, lng: 34.5855, precision: 'exact' };
  }

  if (keywordMatchesText(textLower, 'strait of hormuz') || keywordMatchesText(textLower, 'straat van hormuz') || textLower.includes('مضيق هرمز')) {
    return { region: 'iran', name: 'Straat van Hormuz', lat: 26.5667, lng: 56.25, precision: 'exact' };
  }

  if (keywordMatchesText(textLower, 'bab al-mandab') || keywordMatchesText(textLower, 'bab el-mandeb') || textLower.includes('باب المندب')) {
    return { region: 'mena_other', name: 'Straat Bab al-Mandab', lat: 12.66, lng: 43.33, precision: 'exact' };
  }

  return null;
}

const PUBLISHER_BRAND_NOISE =
  /\b(?:kyiv independent|the kyiv independent|kyiv post|baghdad today|jerusalem post|the jerusalem post|tehran times|moscow times|beirut today|times of israel|the times of israel|middle east eye|lebanon24|syria direct|enab baladi|north press agency|asharq al-awsat)\b/gi;

function sanitizeLocationText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(PUBLISHER_BRAND_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findKeywordPosition(textLower: string, keyword: string): number {
  if (/^[a-z0-9\s'-]+$/i.test(keyword)) {
    let rx = LATIN_KEYWORD_REGEX_CACHE.get(keyword);
    if (!rx) {
      const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      rx = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
      LATIN_KEYWORD_REGEX_CACHE.set(keyword, rx);
    }
    const m = rx.exec(textLower);
    return m ? m.index : -1;
  }
  return textLower.indexOf(keyword);
}

function hasLocativePreposition(textLower: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rx = new RegExp(
    `\\b(?:in|te|bij|nabij|rond|op|aan|naar|vanuit|richting|tussen|near|at|around|off|toward|towards|dans|à)\\s+(?:het\\s+|de\\s+|den\\s+)?${escaped}\\b`,
    'i'
  );
  return rx.test(textLower);
}

function hasIncidentActionVerb(textLower: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const actionNearRx = new RegExp(
    `(?:aanval(?:len)?|luchtaanval(?:len)?|beschieting(?:en)?|raket(?:ten|inslag|aanval)?|drone(?:aanval)?|explosie|ontploffing|inslag|brand|evacuatie|protest(?:en)?|demonstratie|blokkade|storing|stroomstoring|aanhouding|schietpartij|luchtalarm|strike|strikes|airstrike|attack|hit|hits|target(?:ed|s)?|shelling|bombardment|blast|explosion|fire|outage|protest|raid|intercepted)\\s+(?:[a-z]+\\s+){0,3}(?:in|op|bij|nabij|rond|tegen|van|te|on|at|near|over|around)?\\s*(?:het\\s+|de\\s+)?${escaped}`,
    'i'
  );
  const reverseRx = new RegExp(
    `${escaped}\\s+(?:aangevallen|gebombardeerd|beschoten|getroffen|afgegrendeld|ontruimd|hit|struck|shelled|attacked|targeted|evacuated)`,
    'i'
  );
  const multiScriptRx = new RegExp(
    `(?:غارة|قصف|انفجار|هجوم|استهداف|حريق|مظاهرة|удар|вибух|обстріл|атака|влучання)\\s+[^.،,]{0,28}${escaped}`,
    'i'
  );
  return actionNearRx.test(textLower) || reverseRx.test(textLower) || multiScriptRx.test(textLower);
}

function isDatelineOrSpeaker(textLower: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startRx = new RegExp(`^\\s*(?:(?:uit|vanuit|in)\\s+)?${escaped}\\s*[:\\-—,]`, 'i');
  const verbRx = new RegExp(
    `\\b${escaped}\\s+(?:meldt|zegt|waarschuwt|dreigt|beweert|ontkent|veroordeelt|roept|belooft|reageert|sluit|eist|besluit|stemt|claims|says|warns|reports|threatens|accuses|condemns|denies|urges)\\b`,
    'i'
  );
  const attrRx = new RegExp(
    `\\b(?:volgens|namens|regering in|ministerie in|parlement in|ambassade in|officials in|government in|authorities in)\\s+(?:de\\s+|het\\s+)?${escaped}\\b`,
    'i'
  );
  return startRx.test(textLower) || verbRx.test(textLower) || attrRx.test(textLower);
}

export function detectRegionAndLocation(
  titleText: string,
  preferredRegion?: RegionId,
  bodyText?: string,
  urlText?: string
): {
  region: ItemRegion;
  name: string;
  lat: number;
  lng: number;
  precision: 'exact' | 'regional';
} | null {
  // Strip achtervoegsels zoals " - Jerusalem Post" of " | Kyiv Independent" en kranten-merknamen
  const titleWithoutOutlet = (titleText || '').replace(/\s[-–|]\s*[^-–|]{2,42}$/, '');
  const titleLower = sanitizeLocationText(titleWithoutOutlet);
  const bodyLower = sanitizeLocationText(bodyText || '');
  const urlSlug = sanitizeLocationText((urlText || '').replace(/[-_/]+/g, ' '));
  const fullLower = `${titleLower} ${bodyLower} ${urlSlug}`.trim();

  // 1. Samengestelde faciliteiten (luchthavens / havens / kerncentrales / zeestraten) eerst
  const titleSpecial = matchSpecialFacility(titleLower);
  if (titleSpecial) return titleSpecial;

  if (bodyLower || urlSlug) {
    const fullSpecial = matchSpecialFacility(fullLower);
    if (fullSpecial) return fullSpecial;
  }

  // 2. Contextuele scoring op alle specifieke plaatsen: incidenteel actie-werkwoord & voorzetsel wegen zwaarder dan datelines/sprekers
  let bestSpecific: { matcher: PlaceMatcher; score: number } | null = null;
  for (const p of PLACE_MATCHERS) {
    if (p.isBroadRegion) continue;
    let score = 0;
    for (const kw of p.kw) {
      let kwScore = 0;
      const titlePos = findKeywordPosition(titleLower, kw);
      if (titlePos !== -1) {
        kwScore += 30;
        if (hasIncidentActionVerb(titleLower, kw)) kwScore += 36;
        if (hasLocativePreposition(titleLower, kw)) kwScore += 22;
        if (isDatelineOrSpeaker(titleLower, kw)) {
          kwScore -= 28;
        } else if (titleLower.length > 0 && titlePos <= Math.floor(titleLower.length * 0.55)) {
          kwScore += 6;
        }
      }
      if (urlSlug && keywordMatchesText(urlSlug, kw)) {
        kwScore += 18;
      }
      if (bodyLower && keywordMatchesText(bodyLower, kw)) {
        kwScore += 12;
        if (hasIncidentActionVerb(bodyLower, kw)) kwScore += 18;
        if (hasLocativePreposition(bodyLower, kw)) kwScore += 12;
        if (isDatelineOrSpeaker(bodyLower, kw)) kwScore -= 14;
      }
      if (kwScore > score) score = kwScore;
    }
    if (score <= 0) continue;
    if (!p.isCapital) score += 8;
    if (p.region === preferredRegion) score += 3;

    if (!bestSpecific || score > bestSpecific.score) {
      bestSpecific = { matcher: p, score };
    }
  }

  if (bestSpecific) {
    const m = bestSpecific.matcher;
    return {
      region: m.region,
      name: m.name,
      lat: m.lat,
      lng: m.lng,
      precision: 'exact',
    };
  }

  // 3. Brede land/regio-match als er geen specifieke plaats of stad in het bericht staat
  for (const p of PLACE_MATCHERS) {
    if (!p.isBroadRegion) continue;
    if (p.kw.some((k) => keywordMatchesText(fullLower, k))) {
      return {
        region: p.region,
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        precision: 'regional',
      };
    }
  }

  if (preferredRegion && preferredRegion !== 'all') {
    const fallbackMap: Record<
      Exclude<RegionId, 'all'>,
      { region: ItemRegion; lat: number; lng: number; name: string }
    > = {
      mena_all: { region: 'mena_other', lat: 31.5, lng: 42.5, name: 'Midden-Oosten (Regio)' },
      lebanon: { region: 'lebanon', lat: 33.8547, lng: 35.8623, name: 'Libanon (Regio)' },
      iraq: { region: 'iraq', lat: 33.2232, lng: 43.6793, name: 'Irak (Regio)' },
      syria: { region: 'syria', lat: 34.8021, lng: 38.9968, name: 'Syrië (Regio)' },
      iran: { region: 'iran', lat: 32.4279, lng: 53.688, name: 'Iran (Regio)' },
      mena_other: { region: 'mena_other', lat: 29.5, lng: 39.0, name: 'Midden-Oosten (Regio)' },
      ukraine: { region: 'ukraine', lat: 49.0139, lng: 31.2858, name: 'Oekraïne (Regio)' },
      netherlands: { region: 'netherlands', lat: 52.1326, lng: 5.2913, name: 'Nederland (Nationaal)' },
    };
    const fb = fallbackMap[preferredRegion];
    return fb ? { ...fb, precision: 'regional' } : null;
  }

  return null;
}

const OFF_TOPIC_EXCLUSION_PATTERNS: RegExp[] = [
  /\b(eredivisie|keuken kampioen|champions league|europa league|conference league|premier league|bundesliga|la liga|serie a|voetbal|voetbalclub|voetbaltrainer|doelpunt|rode kaart|gele kaart|schwalbe|elftal|bondscoach|transfersom|transfermarkt|bekerfinale|knvb|uefa|fifa|barcelona|manchester city|real madrid|valencia|mourinho|ajax|feyenoord|psv)\b/i,
  /\b(formule 1|formula 1|grand prix|max verstappen|wielrennen|wielrenner|tour de france|giro d'italia|olympische spelen|schaatsen|tennis|tennisser|wimbledon|ijshockey|ijshockeyteam|hockey|wk ijshockey|nba|nhl|golf|boksen|ufc|atletiek|zwemmen|marathons|topscorer|play-offs|halve finale|kwartfinale)\b/i,
  /\b(songfestival|eurovisie|eurovision|filmreview|filmrecensie|bioscoop|netflix|televisieserie|talentenshow|actrice|acteur|popster|albumreview|kijkcijfers|showbizz|roddel|bruiloft|koningshuis|prinses|koning willem|muziekfestival|concertreview|documentaire|liefdesverhaal)\b/i,
  /\b(recept|kookboek|bakken|dineren|michelin|modeweek|kledinglijn|horoscoop|loterij|staatsloterij|kraslot|black friday|kortingscode|tuinieren|kamerplant|hondenvoer|kattenvoer|vakantietip|stedentrip|wijnproeverij|restauranttip|diabetes|insuline|psychotherapeut|appelboer|goudsmeden)\b/i,
  /\b(playstation|xbox|nintendo|videogame|review:\s*de nieuwe|smartphone-review|unboxing|iphone|samsung galaxy|huizenmarkt|hypotheekrente|belastingaangifte|kinderopvang|supermarkt|aanbieding)\b/i,
];

const SECURITY_OVERRIDE_SIGNALS: RegExp =
  /\b(aanval|aanslag|terroris|bom|explosie|raket|drone|luchtaanval|cyberaanval|ransomware|evacuatie|noodbevel|gijzeling|schietpartij|steekpartij|spionage|sabotage|oorlog|militair|defensie|ramp|treinongeluk|vliegtuigongeluk|instorting|grip\s?[1-4]|aardbeving|overstroming|mass\s+casualt|derailment|plane\s+crash)\b/i;

const SECURITY_RELEVANCE_SIGNALS: RegExp[] = [
  // Directe fysieke veiligheid, conflict, rampen & grote ongevallen (M)
  /\b(aanval|aanslag|luchtaanval|beschieting|raket|drone|explosie|ontploffing|bom|terroris|extremis|gewapend|schietpartij|steekincident|steekpartij|gijzeling|gedood|gewond|slachtoffer|oorlog|conflict|offensief|frontlinie|leger|defensie|militair|troepen|navo|nato|vn|unifil|staakt-het-vuren|ceasefire|grensincident|luchtalarm|evacuatie|ontruiming|veiligheidsregio|nl-alert|noodverordening|noodbevel|nctv|aivd|mivd|politieonderzoek|aanhouding|verdachte|wapen|ongeluk|ongeval|treinongeluk|vliegtuigongeluk|grote brand|zeer grote brand|instorting|ramp|grip\s?[1-4]|aardbeving|overstroming)\b/i,
  /\b(attack|strike|airstrike|missile|rocket|drone|explosion|blast|bomb|terror|armed|shooting|stabbing|hostage|killed|injured|casualt|war|clash|offensive|frontline|army|military|defense|defence|troops|security forces|ceasefire|shelling|artillery|incursion|air defense|raid|weapons|crash|derailment|disaster|collapse|major fire|earthquake|flood|evacuation)\b/i,
  // Politiek, bestuur & geopolitiek (P)
  /\b(regering|kabinet|minister|parlement|buitenlandse zaken|ambassade|consulaat|diplomatie|sanctie|akkoord|verdrag|resolutie|staatsgreep|noodtoestand|verkiezing|geopolitiek|premier|president|bevelhebber)\b/i,
  /\b(government|cabinet|minister|parliament|foreign ministry|embassy|diplomatic|sanction|treaty|resolution|coup|state of emergency|ceasefire talks|summit)\b/i,
  // Sociaal, openbare orde & humanitair (S)
  /\b(protest|demonstratie|rel|rellen|blokkade|staking|ontruimen|vluchteling|ontheemde|humanitair|noodhulp|burgerbevolking|avondklok|mensenrechten|asiel|azc)\b/i,
  /\b(protest|demonstration|riot|unrest|blockade|curfew|evacuat|displaced|refugee|humanitarian|aid convoy|civilian)\b/i,
  // Vitale infrastructuur & verstoringen (I_infra) + Energie/Economisch (E)
  /\b(luchthaven|vliegveld|luchtruim|schiphol|haven|scheepvaart|straat van hormuz|rode zee|olietanker|energiecentrale|elektriciteitsnet|stroomstoring|gasleiding|telecomstoring|spoor|treinverkeer stil|watervoorziening|kerncentrale|brandstof|handelsembargo|boycot|asml)\b/i,
  /\b(airport|airspace|port|maritime|shipping|tanker|power grid|blackout|outage|pipeline|nuclear plant|vital infrastructure|critical infrastructure|railways|energy supply|embargo)\b/i,
  // Informatie, Cyber & Contra-inlichtingen (I_info)
  /\b(cyber|hack|ransomware|malware|ddos|datalek|kwetsbaarheid|cve-|beveiligingsadvies|ncsc|cert-eu|spionage|spion|contra-inlichtingen|infiltratie|sabotage|gps-jamming|spoofing|imsi|desinformatie|propaganda|beïnvloeding)\b/i,
  /\b(vulnerability|advisory|phishing|espionage|surveillance|jamming|disinformation|cyberattack|sabotage)\b/i,
  // Meertalige directe veiligheidstermen (AR / FA / UK / RU / HE)
  /(هجوم|قصف|غارة|صاروخ|مسيّرة|مسيرة|جيش|أمن|احتجاج|مظاهر|انفجار|اعتقال|حرب|عسكري|سلاح|عقوبات|مطار|ميناء|حدود|حزب الله|حملة|موشک|پهپاد|اعتراض|سپاه|ارتش|تحریم|обстріл|дрон|ракет|вибух|атак|фронт|армі|зсу|тривог|наступ|санкц|ппо|מתקפה|טיל|פיצוץ|צבא|ביטחון)/i,
];

export function isSecurityRelevant(text: string, isCiSource = false, _sourceRegion?: RegionId): boolean {
  const t = (text || '').trim();
  if (!t) return false;

  const isOffTopic = OFF_TOPIC_EXCLUSION_PATTERNS.some((rx) => rx.test(t));
  if (isOffTopic && !SECURITY_OVERRIDE_SIGNALS.test(t)) {
    return false;
  }

  if (isCiSource) return true;
  if (SECURITY_RELEVANCE_SIGNALS.some((rx) => rx.test(t))) return true;

  return false;
}

const PMESII_RULES: Record<PmesiiDomain, Array<{ rx: RegExp; label: string; weight: number }>> = {
  M: [
    { rx: /\b(luchtaanval|airstrike|bombard|shelling|raket|missile|rocket)\b/i, label: 'raket/luchtaanval', weight: 3 },
    { rx: /\b(drone|uav|shahed|onderschep|luchtafweer|air defense|luchtalarm)\b/i, label: 'drone/luchtafweer', weight: 3 },
    { rx: /\b(leger|army|troepen|troops|militair|military|defensie|defense|defence|navo|nato|idf|laf|zsu|afu)\b/i, label: 'defensie/troepen', weight: 2 },
    { rx: /\b(hezbollah|hamas|houthi|militie|militia|pmf|hashd|frontlinie|frontline|gevecht|clash|offensief)\b/i, label: 'gewapende facties/front', weight: 2 },
    { rx: /\b(aanslag|explosie|ontploffing|explosion|blast|gedood|killed|gewapend|aanhouding|terroris)\b/i, label: 'incident/geweld', weight: 2 },
  ],
  I_info: [
    { rx: /\b(cyber|cyberaanval|cyberattack|ransomware|malware|ddos|phishing|datalek|hack)\b/i, label: 'cyberdreiging', weight: 3 },
    { rx: /\b(ncsc|cert-eu|cve-|kwetsbaarheid|vulnerability|beveiligingsadvies|advisory)\b/i, label: 'beveiligingsadvies', weight: 3 },
    { rx: /\b(spionage|espionage|spion|contra-inlichtingen|counterintelligence|infiltrat|surveillance)\b/i, label: 'spionage/CI', weight: 3 },
    { rx: /\b(gps|gnss|jamming|spoofing|imsi|elektronische oorlog|disinformat|propaganda|beïnvloeding)\b/i, label: 'EW/GPS/desinformatie', weight: 3 },
    { rx: /\b(sabotage|onderzeese kabel)\b/i, label: 'sabotage', weight: 2 },
  ],
  I_infra: [
    { rx: /\b(luchthaven|vliegveld|airport|luchtruim|airspace|schiphol|rafic hariri|rafik hariri)\b/i, label: 'luchtvaart/luchthaven', weight: 3 },
    { rx: /\b(haven|zeehaven|port of|port|maasvlakte|rotterdam port|scheepvaart|maritime)\b/i, label: 'haven/maritiem knooppunt', weight: 3 },
    { rx: /\b(stroomstoring|blackout|outage|elektriciteitsnet|power grid|kerncentrale|nuclear plant|zaporizhzhia)\b/i, label: 'energie/kerncentrale', weight: 3 },
    { rx: /\b(spoor|prorail|treinverkeer|snelweg|a12|brug|gasleiding|pipeline|telecomstoring|watervoorziening)\b/i, label: 'transport/nutsvoorziening', weight: 2 },
  ],
  P: [
    { rx: /\b(regering|kabinet|parlement|minister|premier|president|buitenlandse zaken|binnenhof)\b/i, label: 'overheid/bestuur', weight: 2 },
    { rx: /\b(diplomatie|diplomatic|ambassade|embassy|akkoord|verdrag|resolutie|staakt-het-vuren|ceasefire|vn|eu)\b/i, label: 'diplomatie/verdrag', weight: 2 },
    { rx: /\b(noodtoestand|state of emergency|noodverordening|noodbevel|staatsgreep|coup|verkiezing)\b/i, label: 'bestuurlijke maatregel', weight: 3 },
    { rx: /\b(wetgeving|ministerie|defensiebeleid|veiligheidsraad|security council)\b/i, label: 'veiligheidsbeleid', weight: 2 },
  ],
  E: [
    { rx: /\b(sanctie|sanctions|embargo|handelsoorlog|tarieven|boycot|bevriezing tegoeden)\b/i, label: 'sancties/embargo', weight: 3 },
    { rx: /\b(olieprijs|gasprijs|energiecrisis|olietanker|straat van hormuz|bab al-mandab|rode zee|asml|halfgeleider)\b/i, label: 'energie/strategische handel', weight: 2 },
    { rx: /\b(economie|inflatie|valutacrisis|bankencrisis|beurs|exportverbod|supply chain|bevoorrading)\b/i, label: 'economische verstoring', weight: 2 },
  ],
  S: [
    { rx: /\b(protest|demonstratie|demonstration|opstand|rellen|riot|unrest|wegblokkade|staking|strike)\b/i, label: 'protest/openbare orde', weight: 3 },
    { rx: /\b(evacuatie|evacuat|ontheemde|displaced|vluchteling|refugee|humanitair|humanitarian|noodhulp)\b/i, label: 'humanitair/evacuatie', weight: 3 },
    { rx: /\b(burgerbevolking|civilian|ziekenhuis|hospital|school|avondklok|curfew|mensenrechten)\b/i, label: 'burgerimpact', weight: 2 },
  ],
};

export function classifyPmesii(
  text: string,
  isCiSource = false,
  category?: CategoryId
): { primary: PmesiiDomain; domains: PmesiiDomain[]; reason: string } {
  const t = (text || '').toLowerCase();
  const scores: Record<PmesiiDomain, { score: number; labels: string[] }> = {
    P: { score: 0, labels: [] },
    M: { score: 0, labels: [] },
    E: { score: 0, labels: [] },
    S: { score: 0, labels: [] },
    I_infra: { score: 0, labels: [] },
    I_info: { score: isCiSource ? 3 : 0, labels: isCiSource ? ['CI/cyber-bron'] : [] },
  };

  if (category === 'ci') scores.I_info.score += 2;
  if (category === 'protest') scores.S.score += 2;
  if (category === 'incident' || category === 'threat' || category === 'security') scores.M.score += 1;

  for (const domain of PMESII_ORDER) {
    for (const rule of PMESII_RULES[domain]) {
      if (rule.rx.test(t)) {
        scores[domain].score += rule.weight;
        if (!scores[domain].labels.includes(rule.label)) {
          scores[domain].labels.push(rule.label);
        }
      }
    }
  }

  const ranked = [...PMESII_ORDER].sort((a, b) => scores[b].score - scores[a].score);
  const top = ranked[0];
  let primary: PmesiiDomain = top;
  if (scores[top].score === 0) {
    if (category === 'ci') primary = 'I_info';
    else if (category === 'protest') primary = 'S';
    else if (category === 'incident' || category === 'threat' || category === 'security') primary = 'M';
    else primary = 'P';
  }

  const domains: PmesiiDomain[] = [primary];
  for (const d of ranked) {
    if (d !== primary && scores[d].score >= 2 && domains.length < 3) {
      domains.push(d);
    }
  }

  const primaryMeta = PMESII_META[primary];
  const primaryIndicators = scores[primary].labels.slice(0, 3);
  const secParts = domains
    .slice(1)
    .map((d) => {
      const m = PMESII_META[d];
      const lbls = scores[d].labels.slice(0, 2).join(', ');
      return lbls ? `${m.shortLabel} (${lbls})` : m.shortLabel;
    });

  let reason = primaryIndicators.length
    ? `Primair ${primaryMeta.fullLabel} op basis van: ${primaryIndicators.join(', ')}.`
    : `Primair ${primaryMeta.fullLabel} op basis van berichtcontext en veiligheidsclassificatie.`;

  if (secParts.length > 0) {
    reason += ` Raakvlakken met: ${secParts.join(' · ')}.`;
  }

  return { primary, domains, reason };
}

export function getItemPmesii(item: Pick<OsintItem, 'pmesii' | 'pmesiiDomains' | 'pmesiiReason' | 'title' | 'desc' | 'origTitle' | 'category'>): {
  primary: PmesiiDomain;
  domains: PmesiiDomain[];
  reason: string;
} {
  if (item.pmesii && PMESII_META[item.pmesii]) {
    const domains =
      Array.isArray(item.pmesiiDomains) && item.pmesiiDomains.length > 0
        ? item.pmesiiDomains.filter((d) => Boolean(PMESII_META[d]))
        : [item.pmesii];
    return {
      primary: item.pmesii,
      domains: domains.length > 0 ? domains : [item.pmesii],
      reason:
        item.pmesiiReason ||
        `Ingedeeld onder ${PMESII_META[item.pmesii].fullLabel}.`,
    };
  }
  return classifyPmesii(
    `${item.title || ''} ${item.desc || ''} ${item.origTitle || ''}`,
    item.category === 'ci',
    item.category
  );
}

export function classifyText(text: string, isCiSource = false): CategoryId {
  const t = (text || '').toLowerCase();
  if (
    isCiSource ||
    t.includes('espionage') ||
    t.includes('spion') ||
    t.includes('jamming') ||
    t.includes('spoofing') ||
    t.includes('cyber') ||
    t.includes('hack') ||
    t.includes('kwetsbaarheid') ||
    t.includes('vulnerability') ||
    t.includes('beveiligingsadvies') ||
    t.includes('advisory') ||
    t.includes('ncsc') ||
    t.includes('cert-eu') ||
    t.includes('cve-') ||
    t.includes('ransomware') ||
    t.includes('malware') ||
    t.includes('datalek') ||
    t.includes('ddos') ||
    t.includes('phishing') ||
    t.includes('surveillance') ||
    t.includes('infiltrat') ||
    t.includes('counterintelligence') ||
    t.includes('contra-inl') ||
    t.includes('sabotage') ||
    t.includes('disinformat') ||
    t.includes('beïnvloeding') ||
    t.includes('wiretap') ||
    t.includes('imsi') ||
    t.includes('gnss') ||
    /\bgps\b/i.test(t)
  ) {
    return 'ci';
  }
  if (
    t.includes('threat') ||
    t.includes('warn') ||
    t.includes('dreig') ||
    t.includes('escalat') ||
    t.includes('waarschuw') ||
    t.includes('missile') ||
    t.includes('raket') ||
    t.includes('drone') ||
    t.includes('luchtalarm') ||
    t.includes('air alert')
  ) {
    return 'threat';
  }
  if (
    t.includes('protest') ||
    t.includes('block') ||
    t.includes('blokk') ||
    t.includes('demonstrat') ||
    t.includes('rally') ||
    t.includes('tire') ||
    t.includes('staking')
  ) {
    return 'protest';
  }
  if (
    t.includes('army') ||
    t.includes('leger') ||
    t.includes('laf') ||
    t.includes('troops') ||
    t.includes('troepen') ||
    t.includes('security forces') ||
    t.includes('patrol') ||
    t.includes('defensie') ||
    t.includes('nato') ||
    t.includes('navo')
  ) {
    return 'security';
  }
  if (
    t.includes('killed') ||
    t.includes('gedood') ||
    t.includes('slachtoffer') ||
    t.includes('casualt') ||
    t.includes('clash') ||
    t.includes('explosion') ||
    t.includes('explosie') ||
    t.includes('strike') ||
    t.includes('luchtaanval') ||
    t.includes('attack') ||
    t.includes('aanval') ||
    t.includes('aanslag') ||
    t.includes('schietpartij') ||
    t.includes('steekpartij') ||
    t.includes('ongeluk') ||
    t.includes('ongeval') ||
    t.includes('crash') ||
    t.includes('derailment') ||
    t.includes('instorting') ||
    t.includes('aardbeving') ||
    t.includes('grote brand') ||
    t.includes('incident') ||
    t.includes('stroomstoring')
  ) {
    return 'incident';
  }
  return 'news';
}

export function getItemReliability(item: Pick<OsintItem, 'reliability' | 'sources'>): ReliabilityLevel {
  if (item.reliability && RELIABILITY_META[item.reliability]) return item.reliability;
  const srcs = (item.sources || []).join(' ').toLowerCase();
  if (
    srcs.includes('reuters') ||
    srcs.includes('bbc') ||
    srcs.includes('ukmto') ||
    srcs.includes('nna') ||
    srcs.includes('ina') ||
    srcs.includes('nos') ||
    srcs.includes('ncsc') ||
    srcs.includes('kyiv independent') ||
    srcs.includes('ukrinform')
  ) {
    return 'high';
  }
  if (srcs.includes('telegram') || srcs.includes('@') || srcs.includes('x ')) return 'low';
  return 'medium';
}

export function formatRegionalDateTime(ts: number, tz: string): { date: string; time: string } {
  const dt = new Date(ts);
  try {
    const parts = new Intl.DateTimeFormat('sv-SE', {
      timeZone: tz || 'Europe/Amsterdam',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(dt)
      .split(' ');
    return { date: parts[0], time: parts[1] };
  } catch {
    return { date: dt.toISOString().slice(0, 10), time: dt.toTimeString().slice(0, 5) };
  }
}

export function formatRelativeAge(ts?: number): string {
  if (!ts || Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
  if (diffSec < 60) return 'zojuist';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min geleden`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 48) return `${diffHr} u geleden`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} d geleden`;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after',
  'naar', 'voor', 'met', 'van', 'een', 'het', 'bij', 'aan', 'in', 'on', 'at', 'to', 'of', 'is', 'are',
  'wordt', 'zijn', 'door', 'tegen', 'meldt', 'heeft', 'volgens', 'nieuwe', 'tijdens', 'onder',
  'tussen', 'uit', 'maar', 'ook', 'nog', 'werd', 'werden', 'meer', 'niet', 'alle', 'gaan', 'komt',
]);

export function titleSimilarity(a: string, b: string): number {
  const tok = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    );
  const sa = tok(a);
  const sb = tok(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  sa.forEach((w) => {
    if (sb.has(w)) inter++;
  });
  return inter / Math.min(sa.size, sb.size);
}

export function distPointToSegmentKm(
  lat: number,
  lng: number,
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  const px = lng * kx;
  const py = lat * ky;
  const x1 = lng1 * kx;
  const y1 = lat1 * ky;
  const x2 = lng2 * kx;
  const y2 = lat2 * ky;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function sanitizeExternalUrl(raw?: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export const PRESET_SOURCE_PACKS: Record<'ukraine' | 'netherlands', MonitorSource[]> = {
  ukraine: [
    {
      id: 'pre_ua_1',
      region: 'ukraine',
      reliability: 'medium',
      lang: 'uk',
      name: 'Google Nieuws UA: Frontlinie & Luchtalarm (Oekraïens)',
      url: 'https://news.google.com/rss/search?q=(Київ+OR+Харків+OR+Одеса+OR+Донецьк+OR+Запоріжжя)+when:2d&hl=uk&gl=UA&ceid=UA:uk',
      active: true,
    },
    {
      id: 'pre_ua_2',
      region: 'ukraine',
      reliability: 'high',
      lang: 'en',
      name: 'Ukrinform Defensie & Veiligheid (Kiev EN)',
      url: 'https://www.ukrinform.net/rss/block-lastnews',
      active: true,
    },
  ],
  netherlands: [
    {
      id: 'pre_nl_ncsc',
      region: 'netherlands',
      reliability: 'high',
      lang: 'nl',
      name: 'NCSC Nederland — Beveiligingsadviezen (CI)',
      url: 'https://advisories.ncsc.nl/rss/advisories',
      active: true,
      isCiSource: true,
    },
    {
      id: 'pre_nl_secnl',
      region: 'netherlands',
      reliability: 'high',
      lang: 'nl',
      name: 'Security.nl — Cyber & Spionage (CI)',
      url: 'https://www.security.nl/rss/headlines.xml',
      active: true,
      isCiSource: true,
    },
    {
      id: 'pre_nl_orde',
      region: 'netherlands',
      reliability: 'medium',
      lang: 'nl',
      name: 'Google Nieuws NL: Openbare Orde & Demonstraties',
      url: 'https://news.google.com/rss/search?q=(demonstratie+OR+wegblokkade+OR+noodbevel+OR+Den+Haag+OR+A12)+when:2d&hl=nl&gl=NL&ceid=NL:nl',
      active: true,
    },
  ],
};

const SEVERE_KINETIC_RX =
  /\b(luchtaanval|raketaanval|raketten|raket|drone-?aanval|drones|beschieting|bombardement|bomaanslag|aanslag|explosie|ontploffing|luchtalarm|airstrike|airstrikes|air strike|missile|ballistic|rocket|shelling|bombing|explosion|blast|drone strike|terror attack|mass shooting|casualties|doden|slachtoffers|gedood|killed|clashes|gevechten|frontlinie|tanker seized|gekaapt|gijzeling|hostage)\b/i;

const NL_ACUTE_TERROR_RX =
  /\b(terreuraanslag|terroristische aanslag|aanslag in (amsterdam|rotterdam|den haag|utrecht|eindhoven|schiphol|nederland)|gijzeling in (amsterdam|rotterdam|den haag|utrecht|eindhoven|schiphol|nederland)|nctv.*niveau\s*5|dreigingsniveau\s*5|dreigingsniveau.*kritiek)\b/i;

const NL_HISTORICAL_EXCLUDE_RX =
  /\b(rechtszaak|verdachte|veroordeeld|celstraf|herdenking|jaar geleden|terugblik|documentaire|boek|film|uitspraak|hoger beroep)\b/i;

export function computeRegionThreatAssessment(
  region: RegionId,
  itemsInRegion: OsintItem[]
): RegionThreatAssessment {
  const now = Date.now();
  const h24 = 24 * 3600 * 1000;
  const h12 = 12 * 3600 * 1000;

  const recent24h = itemsInRegion.filter((it) => it.timestamp && now - it.timestamp <= h24);
  const recentTotalCount = recent24h.length;

  const isSevereKinetic = (it: OsintItem): boolean => {
    const txt = `${it.title || ''} ${it.origTitle || ''} ${it.desc || ''}`;
    if (it.category === 'threat') return SEVERE_KINETIC_RX.test(txt);
    if (it.category === 'incident') return SEVERE_KINETIC_RX.test(txt);
    return false;
  };

  const recentSevere = recent24h.filter(isSevereKinetic);
  const recentSevereCount = recentSevere.length;

  // 1. Nederland — Officieel NCTV Dreigingsbeeld Terrorisme Nederland (DTN, schaal 1–5)
  if (region === 'netherlands') {
    const acuteNlCount = itemsInRegion.filter((it) => {
      if (!it.timestamp || now - it.timestamp > h12) return false;
      if (getItemReliability(it) !== 'high') return false;
      const titleTxt = `${it.title || ''} ${it.origTitle || ''}`;
      if (NL_HISTORICAL_EXCLUDE_RX.test(titleTxt)) return false;
      return NL_ACUTE_TERROR_RX.test(titleTxt);
    }).length;

    if (acuteNlCount >= 1) {
      return {
        level: 'critical',
        shortLabel: 'NCTV 5 · Kritiek',
        badgeLabel: 'NCTV Niveau 5 — Kritiek',
        scaleLabel: 'NCTV DTN (schaal 1–5)',
        nctvLevel: 5,
        tone: 'red',
        recentSevereCount: acuteNlCount,
        recentTotalCount,
        reason: `Acuut ernstig veiligheids- of terreursignaal in Nederland gedetecteerd in hoog-betrouwbare bronnen (laatste 12u). Verifieer direct via officiële NCTV/politie-kanalen.`,
      };
    }

    return {
      level: 'substantial',
      shortLabel: 'NCTV 4 · Substantieel',
      badgeLabel: 'NCTV Niveau 4 — Substantieel',
      scaleLabel: 'NCTV DTN (schaal 1–5)',
      nctvLevel: 4,
      tone: 'amber',
      recentSevereCount,
      recentTotalCount,
      reason: `Officiële NCTV-basislijn voor Nederland (niveau 4 van 5): de kans op een aanslag is reëel. Reguliere lokale 112-, brand- of cybermeldingen (${recentTotalCount} in 24u) verhogen Nederland niet naar Kritiek.`,
    };
  }

  // 2. Oekraïne — Actief oorlogsgebied met dagelijkse luchtaanvallen
  if (region === 'ukraine') {
    if (recentSevereCount >= 2) {
      return {
        level: 'critical',
        shortLabel: 'KRITIEK · Oorlog',
        badgeLabel: 'Kritiek — Actief oorlogsgebied',
        scaleLabel: 'Conflictregio-schaal',
        tone: 'red',
        recentSevereCount,
        recentTotalCount,
        reason: `Actief gewapend conflict met ${recentSevereCount} zware kinetische of luchtaanvalmeldingen in de afgelopen 24 uur (${recentTotalCount} meldingen totaal).`,
      };
    }
    return {
      level: 'high',
      shortLabel: 'HOOG · Oorlogsgebied',
      badgeLabel: 'Hoog — Actief oorlogsgebied',
      scaleLabel: 'Conflictregio-schaal',
      tone: 'red',
      recentSevereCount,
      recentTotalCount,
      reason: `Structureel hoog dreigingsniveau door aanhoudend militair conflict, luchtalarmen en frontactiviteit (${recentTotalCount} meldingen in 24u).`,
    };
  }

  // 3. Libanon & Syrië — Hoge structurele conflict- en escalatiedreiging
  if (region === 'lebanon' || region === 'syria') {
    const countryName = region === 'lebanon' ? 'Libanon' : 'Syrië';
    if (recentSevereCount >= 3) {
      return {
        level: 'critical',
        shortLabel: 'KRITIEK · Escalatie',
        badgeLabel: `Kritiek — Escalatie in ${countryName}`,
        scaleLabel: 'Conflictregio-schaal',
        tone: 'red',
        recentSevereCount,
        recentTotalCount,
        reason: `Directe militaire escalatie in ${countryName}: ${recentSevereCount} ernstige aanvallen, explosies of gevechtsmeldingen in de afgelopen 24 uur.`,
      };
    }
    return {
      level: 'high',
      shortLabel: 'HOOG · Conflictregio',
      badgeLabel: `Hoog — Instabiele conflictregio (${countryName})`,
      scaleLabel: 'Conflictregio-schaal',
      tone: 'orange',
      recentSevereCount,
      recentTotalCount,
      reason: `Structureel verhoogd conflict- en escalatierisico in ${countryName} (${recentSevereCount} zware incidenten op ${recentTotalCount} meldingen in 24u). Beduidend hoger dan West-Europa.`,
    };
  }

  // 4. Irak, Iran, Overig MENA & Midden-Oosten totaal
  if (region === 'iraq' || region === 'iran' || region === 'mena_other' || region === 'mena_all') {
    const regName = REGION_CONFIG[region]?.shortLabel || 'Midden-Oosten';
    if (recentSevereCount >= 6) {
      return {
        level: 'critical',
        shortLabel: 'KRITIEK · Escalatie',
        badgeLabel: `Kritiek — Zware escalatie (${regName})`,
        scaleLabel: 'Regionale veiligheidsschaal',
        tone: 'red',
        recentSevereCount,
        recentTotalCount,
        reason: `Hoge dichtheid aan militaire incidenten in ${regName}: ${recentSevereCount} zware kinetische meldingen in de afgelopen 24 uur.`,
      };
    }
    if (recentSevereCount >= 2 || region === 'mena_all') {
      return {
        level: 'high',
        shortLabel: 'HOOG · Gespannen',
        badgeLabel: `Hoog — Gespannen veiligheidssituatie (${regName})`,
        scaleLabel: 'Regionale veiligheidsschaal',
        tone: 'orange',
        recentSevereCount,
        recentTotalCount,
        reason: `Actieve regionale spanningen en gewapende incidenten in ${regName} (${recentSevereCount} zware meldingen op ${recentTotalCount} berichten in 24u).`,
      };
    }
    return {
      level: 'moderate',
      shortLabel: 'VERHOOGD · Alert',
      badgeLabel: `Verhoogd — Waakzaamheid (${regName})`,
      scaleLabel: 'Regionale veiligheidsschaal',
      tone: 'amber',
      recentSevereCount,
      recentTotalCount,
      reason: `Geopolitieke spanningen zonder grootschalige escalatie in de laatste 24 uur (${recentTotalCount} meldingen in ${regName}).`,
    };
  }

  // 5. Wereldwijd overzicht (all) — onderscheid maken tussen conflictzones en NL (NCTV 4)
  const conflictSevereCount = recentSevere.filter((it) => it.region !== 'netherlands').length;
  if (conflictSevereCount >= 4) {
    return {
      level: 'high',
      shortLabel: 'HOOG · Conflictregio’s',
      badgeLabel: 'Hoog in conflictregio’s · NL op NCTV 4',
      scaleLabel: 'Gecombineerd regio-overzicht',
      tone: 'orange',
      recentSevereCount: conflictSevereCount,
      recentTotalCount,
      reason: `${conflictSevereCount} zware kinetische meldingen in conflictregio’s (Oekraïne / Midden-Oosten) in de laatste 24u. Nederland blijft afzonderlijk op NCTV Niveau 4 (Substantieel).`,
    };
  }

  return {
    level: 'moderate',
    shortLabel: 'VERHOOGD · Regio-afh.',
    badgeLabel: 'Verhoogd · NL op NCTV 4 (Substantieel)',
    scaleLabel: 'Gecombineerd regio-overzicht',
    tone: 'amber',
    recentSevereCount: conflictSevereCount,
    recentTotalCount,
    reason: `Regio-afhankelijk beeld: conflictregio’s kennen structureel verhoogde activiteit; Nederland staat op de officiële NCTV-basislijn Niveau 4 (Substantieel).`,
  };
}

export function calcDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const REGION_TRAVEL_ADVISORIES: Partial<Record<RegionId, RegionTravelAdvisory>> = {
  lebanon: {
    color: 'red',
    colorLabel: 'Code Rood — Niet reizen',
    summary:
      'BuZa adviseert dringend niet naar Libanon te reizen en het land te verlaten vanwege onvoorspelbare gewapende escalatie en kans op luchtruimsluiting.',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies/libanon',
    airportCode: 'BEY',
    airportName: 'Luchthaven Beiroet (Rafic Hariri)',
    airportUrl: 'https://www.flightradar24.com/data/airports/bey',
  },
  syria: {
    color: 'red',
    colorLabel: 'Code Rood — Niet reizen',
    summary:
      'BuZa adviseert niet naar Syrië te reizen vanwege aanhoudende onveiligheid, gewapende groepen en ontbrekende consulaire bijstand.',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies/syrie',
    airportCode: 'DAM',
    airportName: 'Luchthaven Damascus',
    airportUrl: 'https://www.flightradar24.com/data/airports/dam',
  },
  iraq: {
    color: 'red',
    colorLabel: 'Code Rood / Oranje (Koerdistan)',
    summary:
      'Grote delen van Irak staan op Code Rood; voor delen van Iraaks-Koerdistan geldt Code Oranje (alleen noodzakelijke reizen).',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies/irak',
    airportCode: 'BGW',
    airportName: 'Luchthaven Bagdad (BGW)',
    airportUrl: 'https://www.flightradar24.com/data/airports/bgw',
  },
  iran: {
    color: 'red',
    colorLabel: 'Code Rood — Niet reizen',
    summary:
      'BuZa ontraadt alle reizen naar Iran vanwege verhoogd risico op willekeurige arrestatie en regionale militaire spanningen.',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies/iran',
    airportCode: 'IKA',
    airportName: 'Luchthaven Teheran (IKA)',
    airportUrl: 'https://www.flightradar24.com/data/airports/ika',
  },
  ukraine: {
    color: 'red',
    colorLabel: 'Code Rood — Niet reizen',
    summary:
      'Geheel Oekraïne staat op Code Rood vanwege de oorlog, dagelijkse lucht- en droneaanvallen en gesloten civiel luchtruim.',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies/oekraine',
    airportCode: 'KBP',
    airportName: 'Luchtruim Oekraïne (gesloten)',
    airportUrl: 'https://www.flightradar24.com/49.0,31.5/6',
  },
  mena_other: {
    color: 'orange',
    colorLabel: 'Code Oranje / Rood (regio-afhankelijk)',
    summary:
      'Sterk wisselend per land (Israël/Palestijnse gebieden/Jemen Rood; delen van Jordanië en Golfstaten Geel/Oranje). Raadpleeg altijd het actuele BuZa-kaartbeeld.',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies',
    airportCode: 'TLV',
    airportName: 'Luchthaven Tel Aviv (Ben Gurion)',
    airportUrl: 'https://www.flightradar24.com/data/airports/tlv',
  },
  mena_all: {
    color: 'red',
    colorLabel: 'Code Rood / Oranje (Midden-Oosten)',
    summary:
      'Voor Libanon, Syrië, Iran, Jemen en grote delen van Irak geldt Code Rood. Controleer voor elk afzonderlijk land het actuele BuZa-reisadvies en luchtvaartstatus.',
    url: 'https://www.nederlandwereldwijd.nl/reisadvies',
    airportCode: 'BEY',
    airportName: 'Regionale luchtvaartstatus (FR24)',
    airportUrl: 'https://www.flightradar24.com/33.5,39.0/6',
  },
  netherlands: {
    color: 'yellow',
    colorLabel: 'NCTV DTN 4 · Nationaal beeld',
    summary:
      'Voor Nederland is het officiële Dreigingsbeeld Terrorisme Nederland (NCTV) leidend (niveau 4 van 5: Substantieel). Controleer actuele waarschuwingen via NCTV en NCSC.',
    url: 'https://www.nctv.nl/onderwerpen/dtn',
    airportCode: 'AMS',
    airportName: 'Luchthaven Schiphol (AMS)',
    airportUrl: 'https://www.flightradar24.com/data/airports/ams',
  },
};

export const PRESET_ASSETS: Array<Omit<MonitoredAsset, 'id'>> = [
  {
    name: 'Nederlandse Ambassade Beiroet',
    category: 'embassy',
    lat: 33.8962,
    lng: 35.5131,
    radiusKm: 5,
    region: 'lebanon',
    note: 'Achrafieh / Beiroet — diplomatieke post',
  },
  {
    name: 'Luchthaven Beiroet (BEY)',
    category: 'airport',
    lat: 33.8209,
    lng: 35.4884,
    radiusKm: 6,
    region: 'lebanon',
    note: 'Evacuatie- en toegangsroute Zuid-Beiroet',
  },
  {
    name: 'Nederlandse Ambassade Bagdad',
    category: 'embassy',
    lat: 33.3028,
    lng: 44.3845,
    radiusKm: 6,
    region: 'iraq',
    note: 'Green Zone / Bagdad',
  },
  {
    name: 'Nederlandse Ambassade Kiev',
    category: 'embassy',
    lat: 50.4648,
    lng: 30.5173,
    radiusKm: 8,
    region: 'ukraine',
    note: 'Kontraktova / Centrum Kiev',
  },
  {
    name: 'Binnenhof & Ministeries Den Haag',
    category: 'office',
    lat: 52.0799,
    lng: 4.3113,
    radiusKm: 4,
    region: 'netherlands',
    note: 'Rijksoverheid / Den Haag',
  },
  {
    name: 'Luchthaven Schiphol (AMS)',
    category: 'airport',
    lat: 52.3105,
    lng: 4.7683,
    radiusKm: 8,
    region: 'netherlands',
    note: 'Vitale luchtvaartinfrastructuur',
  },
  {
    name: 'Haven van Rotterdam (Maasvlakte)',
    category: 'infrastructure',
    lat: 51.9496,
    lng: 4.1453,
    radiusKm: 12,
    region: 'netherlands',
    note: 'Vitale maritieme infrastructuur',
  },
];


