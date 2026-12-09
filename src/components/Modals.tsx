import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ClipboardList,
  Clock,
  Code2,
  Compass,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flag,
  HelpCircle,
  Languages,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  Printer,
  Radio,
  RefreshCw,
  ScanSearch,
  Search,
  Share2,
  ShieldCheck,
  Sun,
  Target,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  PMESII_META,
  PRESET_ASSETS,
  REGION_CONFIG,
  RELIABILITY_META,
  REVIEW_META,
  formatRelativeAge,
  getItemPmesii,
  getItemReliability,
  getLanguageMeta,
  haversineKm,
  sanitizeExternalUrl,
} from '../data/osintConfig';
import type {
  MonitoredAsset,
  OsintItem,
  PmesiiDomain,
  RegionId,
  ReviewStatus,
  ShiftLogEntry,
  TeamHighlight,
} from '../types/osint';
import {
  buildCiBriefingText,
  buildSitrepText,
  downloadTextFile,
  printBriefingAsPdf,
} from '../utils/exports';
import { OsintVerifyBar } from './OsintWidgets';

interface ItemDetailModalProps {
  item: OsintItem | null;
  onClose: () => void;
  reviewStatus: ReviewStatus;
  onSetReviewStatus: (id: string, status: ReviewStatus) => void;
  isHidden?: boolean;
  onToggleHideItem: (id: string) => void;
  teamRoom: string;
  teamHighlight?: TeamHighlight;
  onFlagForTeam: (item: OsintItem, note?: string) => void;
  onRemoveTeamHighlight: (highlightId: string) => void;
  onOpenTeamModal: () => void;
  onSelectOnMap: (id: string) => void;
  onVerifyWithLens: (id: string) => void;
  onResearchItem?: (item: OsintItem) => void;
  onAddToShiftLog?: (item: OsintItem) => void;
  onSelectPmesiiFilter: (domain: PmesiiDomain) => void;
  onCopyItem: (item: OsintItem) => void;
}

export function ItemDetailModal({
  item,
  onClose,
  reviewStatus,
  onSetReviewStatus,
  isHidden = false,
  onToggleHideItem,
  teamRoom,
  teamHighlight,
  onFlagForTeam,
  onRemoveTeamHighlight,
  onOpenTeamModal,
  onSelectOnMap,
  onVerifyWithLens,
  onResearchItem,
  onAddToShiftLog,
  onSelectPmesiiFilter,
  onCopyItem,
}: ItemDetailModalProps) {
  const [teamNote, setTeamNote] = useState('');

  useEffect(() => {
    setTeamNote(teamHighlight?.note || '');
  }, [item?.id, teamHighlight?.note]);

  useEffect(() => {
    if (!item) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [item, onClose]);

  if (!item) return null;

  const catMeta = CATEGORY_META[item.category] || CATEGORY_META.news;
  const regCfg = REGION_CONFIG[item.region] || REGION_CONFIG.all;
  const relMeta = RELIABILITY_META[getItemReliability(item)];
  const langMeta = getLanguageMeta(item.origLang || 'nl');
  const pmesiiInfo = getItemPmesii(item);
  const primaryPmesii = PMESII_META[pmesiiInfo.primary];
  const safeUrl = sanitizeExternalUrl(item.url);
  const safeImg = sanitizeExternalUrl(item.imageUrl);
  const relAge = formatRelativeAge(item.timestamp);
  const isForeign = (item.origLang || 'nl') !== 'nl';
  const hasDifferentOrig = Boolean(
    item.origTitle && item.origTitle.trim().toLowerCase() !== item.title.trim().toLowerCase()
  );

  return (
    <div
      className="fixed inset-0 z-[1300] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-modal-title"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#0D1322] border border-slate-700/90 rounded-xl shadow-2xl overflow-hidden"
      >
        {/* Top Metadata Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0B1120] flex items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 min-w-0">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${catMeta.textClass}`}>
              <span className={`w-2 h-2 rounded-full ${catMeta.dotClass}`} />
              <span>{catMeta.label}</span>
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-medium text-slate-200">{regCfg.label}</span>
            <span className="text-slate-600">·</span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-300">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>
                {item.date} {item.time}
              </span>
              {relAge && <span className="text-slate-400">({relAge})</span>}
            </span>
            <span className="text-slate-600">·</span>
            <span className={`font-medium ${relMeta.textClass}`}>{relMeta.label}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              title={`Originele taal: ${langMeta.name}`}
              className="px-1.5 py-0.5 rounded border border-slate-800 bg-slate-900 text-[10.5px] font-mono text-slate-300"
            >
              {isForeign ? `${langMeta.code} → NL` : langMeta.code}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Sluiten"
              className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Full Article & PMESII Analysis */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <h2 id="detail-modal-title" className="text-base sm:text-lg font-bold text-slate-50 leading-snug">
            {item.title}
          </h2>

          {/* PMESII Analyse-blok */}
          <div className="rounded-lg border border-slate-800 bg-slate-950/75 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Layers className="w-4 h-4 text-sky-400 shrink-0" />
                <span>PMESII-Indeling (Grondlaag)</span>
              </div>
              <span className="text-[11px] text-slate-400">Klik domein om hierop te filteren</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {pmesiiInfo.domains.map((domKey, idx) => {
                const dm = PMESII_META[domKey];
                const isPrimary = idx === 0;
                return (
                  <button
                    key={domKey}
                    type="button"
                    onClick={() => {
                      onSelectPmesiiFilter(domKey);
                      onClose();
                    }}
                    title={`${dm.desc} — Klik om te filteren`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs cursor-pointer transition-colors hover:brightness-110 ${
                      isPrimary
                        ? `${dm.borderClass} ${dm.textClass} font-semibold`
                        : 'border-slate-800 bg-slate-900/90 text-slate-300 font-medium'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${dm.dotClass}`} />
                    <span>{isPrimary ? dm.fullLabel : `Secundair: ${dm.shortLabel}`}</span>
                  </button>
                );
              })}
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {pmesiiInfo.reason}{' '}
              <span className="text-slate-400">({primaryPmesii.desc})</span>
            </p>
          </div>

          {/* Volledige Nederlandstalige berichttekst */}
          <div className="space-y-1.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Volledige berichtgeving
            </h3>
            <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
              {item.desc && item.desc.trim().length > 0 ? item.desc : item.title}
            </p>
          </div>

          {/* Beeldmateriaal (indien aanwezig) */}
          {safeImg && (
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 space-y-2">
              <img
                src={safeImg}
                alt={item.title}
                loading="lazy"
                className="w-full max-h-64 object-cover rounded-md bg-slate-900"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Beeldmateriaal uit bronbericht</span>
                <a
                  href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(safeImg)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-medium transition-colors"
                >
                  <ScanSearch className="w-3.5 h-3.5" />
                  <span>Analyseer beeld in Google Lens</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          )}

          {/* Originele kop/taal bij vertaling */}
          {(hasDifferentOrig || isForeign) && item.origTitle && (
            <div className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Languages className="w-3.5 h-3.5 text-slate-500" />
                <span>Originele brontekst ({langMeta.name})</span>
              </div>
              <p dir="auto" className="text-xs text-slate-300 leading-relaxed">
                {item.origTitle}
              </p>
            </div>
          )}

          {/* Locatie & Verificatie */}
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="font-semibold text-slate-100">{item.location}</span>
                {item.locationPrecision === 'regional' ? (
                  <span className="text-[11px] font-mono text-amber-300">(~regio-indicatie)</span>
                ) : (
                  <span className="text-[11px] font-mono text-emerald-400">(exacte locatie)</span>
                )}
              </div>
              <span className="font-mono tabular-nums text-[11px] text-slate-400">
                {Number(item.lat).toFixed(4)}, {Number(item.lng).toFixed(4)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onResearchItem && (
                <button
                  type="button"
                  onClick={() => {
                    onResearchItem(item);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>Onderzoek dit incident (OSINT Dossier)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onSelectOnMap(item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 cursor-pointer transition-colors"
              >
                <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                <span>Centreer op kaart</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onVerifyWithLens(item.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-500/45 bg-amber-500/15 hover:bg-amber-500/25 text-xs font-medium text-amber-200 cursor-pointer transition-colors"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>Verifieer / verplaats pin</span>
              </button>
              <a
                href={`https://www.google.com/maps/@${item.lat},${item.lng},16z/data=!3m1!1e3`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
              >
                <Compass className="w-3.5 h-3.5 text-emerald-400" />
                <span>Satellietbeeld</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href={`https://www.google.com/maps/@${item.lat},${item.lng},15z/data=!5m1!1e1`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 transition-colors"
              >
                <Navigation className="w-3.5 h-3.5 text-sky-400" />
                <span>Google Maps / Verkeer</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="pt-2 border-t border-slate-800/80">
              <OsintVerifyBar
                lat={item.lat}
                lng={item.lng}
                location={item.location}
                title={item.title}
              />
            </div>
          </div>

          {/* Bronnen & Gebundelde Bronberichten */}
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                <span className="text-slate-400">Primaire bron(nen): </span>
                <strong className="text-slate-100">{item.sources.join(' · ')}</strong>
              </div>
              {safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white transition-colors"
                >
                  <span>Open originele bron</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="text-[11px] text-slate-500">Geen directe URL beschikbaar</span>
              )}
            </div>

            {item.bundledEntries && item.bundledEntries.length > 0 && (
              <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-400">
                  Gebundelde bronmeldingen ({item.bundledEntries.length}):
                </div>
                <div className="space-y-1">
                  {item.bundledEntries.map((b, idx) => {
                    const bUrl = sanitizeExternalUrl(b.url);
                    return (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 rounded bg-slate-950/70 border border-slate-800/70 px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0 flex-1 text-slate-300">
                          <span className="font-mono tabular-nums text-[11px] text-slate-500 mr-1.5">
                            {b.time}
                          </span>
                          <span className="font-semibold text-slate-200">{b.source}:</span> {b.title}
                        </div>
                        {bUrl && (
                          <a
                            href={bUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 shrink-0"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Team Sync — Wijs collega's op dit bericht */}
          <div className="rounded-lg border border-slate-800 bg-slate-900/45 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <Flag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Team Sync: wijs collega&apos;s op dit bericht</span>
              </div>
              {teamRoom ? (
                <span className="text-[11px] font-mono text-emerald-300">Ruimte: {teamRoom}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenTeamModal();
                  }}
                  className="text-[11px] text-sky-400 hover:text-sky-300 underline cursor-pointer"
                >
                  Koppel teamcode
                </button>
              )}
            </div>

            {teamHighlight && (
              <div className="rounded-md border border-amber-500/40 bg-amber-950/25 px-3 py-2 flex items-start justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-amber-200 font-medium">
                    Aangewezen door <strong>{teamHighlight.author}</strong>{' '}
                    <span className="text-amber-300/75 font-mono text-[11px]">
                      ({formatRelativeAge(teamHighlight.createdAt) || 'zojuist'})
                    </span>
                  </div>
                  {teamHighlight.note && <p className="text-slate-200">{teamHighlight.note}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveTeamHighlight(teamHighlight.id)}
                  title="Verwijder team-attentie"
                  className="px-2 py-1 rounded border border-amber-500/35 hover:bg-amber-500/20 text-[11px] text-amber-200 cursor-pointer shrink-0"
                >
                  Afronden
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                onFlagForTeam(item, teamNote);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={teamNote}
                onChange={(e) => setTeamNote(e.target.value)}
                placeholder="Optionele aanwijzing voor collega's (bijv. check grens of vliegveld)..."
                className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500/60 focus:outline-none rounded-md px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-amber-500/50 bg-amber-500/20 hover:bg-amber-500/30 text-xs font-semibold text-amber-100 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{teamHighlight ? 'Notitie bijwerken' : 'Wijs team hierop'}</span>
              </button>
            </form>
          </div>
        </div>

        {/* Footer: Beoordelingsstatus + Oogje (verbergen) + Kopieer + Sluiten */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#0B1120] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Status:</span>
            {(['new', 'checked', 'escalate'] as ReviewStatus[]).map((st) => {
              const rm = REVIEW_META[st];
              const isAct = reviewStatus === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onSetReviewStatus(item.id, st)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                    isAct
                      ? `${rm.borderClass} ${rm.textClass}`
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {rm.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onToggleHideItem(item.id);
                if (!isHidden) onClose();
              }}
              title={isHidden ? 'Bericht weer opnemen in tijdlijn & kaart' : 'Verberg irrelevant bericht uit tijdlijn & kaart'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                isHidden
                  ? 'border-emerald-500/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300'
              }`}
            >
              {isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{isHidden ? 'Zet weer aan' : 'Verberg bericht'}</span>
            </button>
            {onAddToShiftLog && (
              <button
                type="button"
                onClick={() => onAddToShiftLog(item)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-emerald-500/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-medium text-emerald-200 cursor-pointer transition-colors"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Naar logboek</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onCopyItem(item)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopieer</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface SitrepModalProps {
  open: boolean;
  onClose: () => void;
  activeRegion: RegionId;
  items: OsintItem[];
  onCopy: (text: string, label: string) => void;
}

export function SitrepModal({ open, onClose, activeRegion, items, onCopy }: SitrepModalProps) {
  const [format, setFormat] = useState<'detailed' | 'compact'>('detailed');
  const [opsecOk, setOpsecOk] = useState(false);

  useEffect(() => {
    if (open) setOpsecOk(false);
  }, [open]);

  if (!open) return null;

  const regionLabel = (REGION_CONFIG[activeRegion] || REGION_CONFIG.all).label;
  const text = buildSitrepText(items, activeRegion, format);
  const waHref = `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#0F172A] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-semibold text-slate-100">1-Klik Situatierapport (SITREP)</h2>
          <div className="flex items-center gap-2">
            <select
              aria-label="SITREP-opmaak"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'detailed' | 'compact')}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
            >
              <option value="detailed">Uitgebreide dagrapportage</option>
              <option value="compact">Compacte veldbriefing (WhatsApp)</option>
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Sluiten"
              className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs text-slate-400">
            Automatisch opgebouwd briefing-overzicht voor <strong className="text-slate-200">{regionLabel}</strong>, gegroepeerd op urgentie en inclusief bronvermelding.
          </p>

          <textarea
            readOnly
            value={text}
            onClick={(e) => e.currentTarget.select()}
            className="w-full h-64 bg-slate-950 border border-slate-800 rounded-md p-3 text-xs font-mono text-slate-200 focus:outline-none"
          />

          <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-amber-500/35 bg-amber-950/25 text-xs text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={opsecOk}
              onChange={(e) => setOpsecOk(e.target.checked)}
              className="mt-0.5 accent-amber-400"
            />
            <span>
              OPSEC-check: ik heb gecontroleerd dat deze SITREP geen gevoelige interne notities of interne bronnamen bevat.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!opsecOk}
                onClick={() => onCopy(text, 'SITREP gekopieerd naar klembord.')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Kopieer SITREP</span>
              </button>
              <button
                type="button"
                disabled={!opsecOk}
                onClick={() =>
                  printBriefingAsPdf({
                    title: `SITREP — ${regionLabel}`,
                    subtitle: `Gegenereerd op ${new Date().toLocaleString('nl-NL')} · ${items.length} meldingen`,
                    badge: format === 'detailed' ? 'Uitgebreide dagrapportage' : 'Compacte veldbriefing',
                    sections: [
                      {
                        heading: 'Situatierapport',
                        body: text,
                      },
                    ],
                    footer: 'OSINT Veiligheidsdashboard — Alleen openbare bronnen (OPSEC gecontroleerd)',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
              <a
                href={opsecOk ? waHref : undefined}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (!opsecOk) e.preventDefault();
                }}
                aria-disabled={!opsecOk}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white ${
                  opsecOk
                    ? 'bg-emerald-600 hover:bg-emerald-500 cursor-pointer'
                    : 'bg-emerald-600/60 opacity-50 cursor-not-allowed'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Stuur via WhatsApp</span>
              </a>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface CiBriefingModalProps {
  open: boolean;
  onClose: () => void;
  activeRegion: RegionId;
  ciItems: OsintItem[];
  onCopy: (text: string, label: string) => void;
}

export function CiBriefingModal({ open, onClose, activeRegion, ciItems, onCopy }: CiBriefingModalProps) {
  const [format, setFormat] = useState<'detailed' | 'compact'>('detailed');
  const [opsecOk, setOpsecOk] = useState(false);

  useEffect(() => {
    if (open) setOpsecOk(false);
  }, [open]);

  if (!open) return null;

  const regionLabel = (REGION_CONFIG[activeRegion] || REGION_CONFIG.all).label;
  const text = buildCiBriefingText(ciItems, activeRegion, format);

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#0F172A] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-semibold text-pink-200">Contra-Inlichtingen &amp; OPSEC Briefing</h2>
          <div className="flex items-center gap-2">
            <select
              aria-label="CI-briefing opmaak"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'detailed' | 'compact')}
              className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
            >
              <option value="detailed">Uitgebreid rapport (details &amp; links)</option>
              <option value="compact">Compact veldbericht (WhatsApp)</option>
            </select>
            <button
              type="button"
              onClick={onClose}
              aria-label="Sluiten"
              className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs text-slate-400">
            Uitsluitend Contra-inlichtingen meldingen voor <strong className="text-slate-200">{regionLabel}</strong> — zonder live gebruikerslocaties.
          </p>

          <textarea
            readOnly
            value={text}
            onClick={(e) => e.currentTarget.select()}
            className="w-full h-64 bg-slate-950 border border-slate-800 rounded-md p-3 text-xs font-mono text-slate-200 focus:outline-none"
          />

          <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-amber-500/35 bg-amber-950/25 text-xs text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={opsecOk}
              onChange={(e) => setOpsecOk(e.target.checked)}
              className="mt-0.5 accent-amber-400"
            />
            <span>
              OPSEC-check: ik heb gecontroleerd dat deze CI-briefing geen gevoelige interne notities of interne bronnamen bevat.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!opsecOk}
                onClick={() => onCopy(text, 'CI-briefing gekopieerd naar klembord.')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-pink-600 hover:bg-pink-500 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Kopieer CI-briefing</span>
              </button>
              <button
                type="button"
                disabled={!opsecOk}
                onClick={() =>
                  downloadTextFile(
                    `OSINT_CI_Briefing_${activeRegion}_${new Date().toISOString().slice(0, 10)}.txt`,
                    text
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download .txt</span>
              </button>
              <button
                type="button"
                disabled={!opsecOk}
                onClick={() =>
                  printBriefingAsPdf({
                    title: `Contra-Inlichtingen Briefing — ${regionLabel}`,
                    subtitle: `Gegenereerd op ${new Date().toLocaleString('nl-NL')} · ${ciItems.length} CI-meldingen`,
                    badge: 'CI / OPSEC',
                    sections: [
                      {
                        heading: 'Contra-Inlichtingen Overzicht',
                        body: text,
                      },
                    ],
                    footer: 'OSINT Veiligheidsdashboard — OPSEC gecontroleerd',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-100 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / PDF</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TeamSyncModalProps {
  open: boolean;
  onClose: () => void;
  teamRoom: string;
  analystName: string;
  onChangeAnalystName: (name: string) => void;
  teamHighlights: TeamHighlight[];
  onOpenHighlightedItem: (hl: TeamHighlight) => void;
  onRemoveHighlight: (highlightId: string) => void;
  onConnectRoom: (room: string) => void;
  onDisconnectRoom: () => void;
  onNotify: (msg: string, tone?: 'info' | 'warn' | 'error') => void;
}

export function TeamSyncModal({
  open,
  onClose,
  teamRoom,
  analystName,
  onChangeAnalystName,
  teamHighlights,
  onOpenHighlightedItem,
  onRemoveHighlight,
  onConnectRoom,
  onDisconnectRoom,
  onNotify,
}: TeamSyncModalProps) {
  const [inputRoom, setInputRoom] = useState(teamRoom);
  const [nameInput, setNameInput] = useState(analystName);

  useEffect(() => {
    if (open) {
      setInputRoom(teamRoom);
      setNameInput(analystName);
    }
  }, [open, teamRoom, analystName]);

  if (!open) return null;

  const handleConnect = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputRoom.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
    if (clean.length < 3) {
      onNotify('Vul een teamcode van minimaal 3 tekens in (letters, cijfers of streepjes).', 'warn');
      return;
    }
    const cleanName = nameInput.trim() || 'Analist';
    onChangeAnalystName(cleanName);
    onConnectRoom(clean);
  };

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col bg-[#0F172A] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">Gedeelde Team-ruimte (Live Sync)</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <form onSubmit={handleConnect} className="space-y-3">
            <p className="text-xs text-slate-300 leading-relaxed">
              Kies een teamcode (bijv. <code className="font-mono text-sky-300">ops-team-2026</code>) en jouw naam of roepnaam. Collega&apos;s ontvangen elkaars aangewezen berichten, handmatige meldingen en extra bronnen direct live.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Jouw naam / roepnaam</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    onChangeAnalystName(e.target.value);
                  }}
                  placeholder="Bijv. Rik of Ops-1"
                  className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">Teamcode</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={inputRoom}
                    onChange={(e) => setInputRoom(e.target.value)}
                    placeholder="Bijv. mena-ops-2026"
                    className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    Koppel
                  </button>
                </div>
              </div>
            </div>

            <div className="text-xs px-3 py-2 rounded border border-slate-800 bg-slate-950/60 text-slate-300 flex items-center justify-between gap-2 flex-wrap">
              {teamRoom ? (
                <span className="text-emerald-300">
                  Verbonden met <strong className="font-mono">{teamRoom}</strong> (live team-sync actief)
                </span>
              ) : (
                <span className="text-slate-400">Status: Alleen lokale opslag actief.</span>
              )}
              {teamRoom && (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnectRoom();
                  }}
                  className="text-[11px] text-red-300 hover:text-red-200 underline cursor-pointer"
                >
                  Ontkoppel
                </button>
              )}
            </div>
          </form>

          {/* Aangewezen belangrijke berichten */}
          <div className="border-t border-slate-800 pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Flag className="w-3.5 h-3.5 text-amber-400" />
                <span>Aangewezen berichten voor het team ({teamHighlights.length})</span>
              </div>
            </div>

            {teamHighlights.length === 0 ? (
              <p className="text-xs text-slate-400 bg-slate-950/50 border border-slate-800/80 rounded-md p-3">
                Nog geen berichten gemarkeerd. Klik op het vlaggetje bij een melding in de tijdlijn of in het leesvenster om collega&apos;s direct te attenderen.
              </p>
            ) : (
              <div className="space-y-2">
                {teamHighlights.map((hl) => {
                  const pmesii = getItemPmesii(hl.item);
                  const pmMeta = PMESII_META[pmesii.primary];
                  return (
                    <div
                      key={hl.id}
                      className="rounded-lg border border-amber-500/35 bg-slate-950/75 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-amber-200 font-medium">
                          {hl.author} ·{' '}
                          <span className="font-mono text-slate-400">
                            {formatRelativeAge(hl.createdAt) || 'zojuist'}
                          </span>
                        </span>
                        <span className={`font-semibold ${pmMeta.textClass}`}>{pmMeta.shortLabel}</span>
                      </div>

                      <div className="text-xs font-semibold text-slate-100 leading-snug">
                        {hl.item.title}
                      </div>

                      {hl.note && (
                        <p className="text-xs text-amber-100/90 bg-amber-950/35 border border-amber-500/25 rounded px-2 py-1">
                          &ldquo;{hl.note}&rdquo;
                        </p>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                        <span className="truncate">{hl.item.location}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onOpenHighlightedItem(hl);
                              onClose();
                            }}
                            className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
                          >
                            Open bericht
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveHighlight(hl.id)}
                            title="Verwijder uit teamlijst"
                            className="p-1 rounded border border-slate-700 bg-slate-900 hover:bg-red-950/60 text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-slate-800 bg-[#0B1120] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
}

interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
  activeRegion: RegionId;
  items: OsintItem[];
  onCopy: (text: string, label: string) => void;
  onDownloadExcel: () => void;
  onDownloadHtml: () => void;
  onExportJson: () => void;
}

export function ShareModal({
  open,
  onClose,
  shareUrl,
  activeRegion,
  items,
  onCopy,
  onDownloadExcel,
  onDownloadHtml,
  onExportJson,
}: ShareModalProps) {
  const [opsecOk, setOpsecOk] = useState(false);

  useEffect(() => {
    if (open) setOpsecOk(false);
  }, [open]);

  if (!open) return null;

  const cfg = REGION_CONFIG[activeRegion] || REGION_CONFIG.all;
  const top5 = items
    .slice(0, 5)
    .map((it) => `• [${it.date} ${it.time}] ${it.location}: ${it.title}`)
    .join('\n');
  const waMsg = `*OSINT Veiligheidsdashboard — ${cfg.label}*\n\n${top5}\n\nOpen dashboard:\n${shareUrl}`;
  const mailBody = `Live overzicht (${cfg.label}):\n\n${items
    .slice(0, 10)
    .map((it) => `[${it.date} ${it.time}] (${it.location}) ${it.title} — Bronnen: ${it.sources.join(', ')}`)
    .join('\n')}\n\nOpen het dashboard:\n${shareUrl}`;

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'OSINT Veiligheidsdashboard', url: shareUrl });
        return;
      } catch {
        // gebruiker geannuleerd of niet beschikbaar
      }
    }
    onCopy(shareUrl, 'Deellink gekopieerd naar klembord.');
  };

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#0F172A] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">Deel Dashboard &amp; Live Overzicht</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-xs text-slate-400">
            De korte deellink neemt jouw actieve regio, gekoppelde team-ruimte, extra bronnen en handmatige meldingen direct mee.
          </p>

          <label className="flex items-start gap-2.5 p-2.5 rounded-md border border-amber-500/35 bg-amber-950/25 text-xs text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={opsecOk}
              onChange={(e) => setOpsecOk(e.target.checked)}
              className="mt-0.5 accent-amber-400"
            />
            <span className="inline-flex items-start gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <span>
                OPSEC-check: deellink en overzicht bevatten geen live gebruikerslocaties en zijn veilig om te delen met het team.
              </span>
            </span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={opsecOk ? `https://wa.me/?text=${encodeURIComponent(waMsg)}` : undefined}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                if (!opsecOk) e.preventDefault();
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold text-white ${
                opsecOk
                  ? 'bg-emerald-600 hover:bg-emerald-500 cursor-pointer'
                  : 'bg-emerald-600/60 opacity-50 cursor-not-allowed'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Deel via WhatsApp</span>
            </a>

            <a
              href={
                opsecOk
                  ? `mailto:?subject=${encodeURIComponent(`OSINT Veiligheidsdashboard — ${cfg.label}`)}&body=${encodeURIComponent(mailBody)}`
                  : undefined
              }
              onClick={(e) => {
                if (!opsecOk) e.preventDefault();
              }}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold text-white ${
                opsecOk
                  ? 'bg-sky-600 hover:bg-sky-500 cursor-pointer'
                  : 'bg-sky-600/60 opacity-50 cursor-not-allowed'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Deel via E-mail</span>
            </a>

            <button
              type="button"
              disabled={!opsecOk}
              onClick={() => onCopy(shareUrl, 'Korte deellink gekopieerd.')}
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-slate-100 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopieer korte link</span>
            </button>

            <button
              type="button"
              disabled={!opsecOk}
              onClick={onDownloadExcel}
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-emerald-200 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Download Excel (.xlsx)</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Systeem-deelmenu</span>
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Team-backup (.json)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onDownloadHtml}
            className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-md border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-semibold text-sky-100 cursor-pointer transition-colors"
          >
            <Code2 className="w-3.5 h-3.5 text-sky-400" />
            <span>Download los index.html (GitHub Pages)</span>
          </button>

          <div className="space-y-1">
            <label className="text-[11px] text-slate-400">
              Deelbare web-URL (<span className="font-mono tabular-nums">{shareUrl.length}</span> tekens):
            </label>
            <input
              type="text"
              readOnly
              value={shareUrl}
              onClick={(e) => e.currentTarget.select()}
              className="w-full bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5 text-[11px] font-mono text-slate-300"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
            >
              Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AssetsModalProps {
  open: boolean;
  onClose: () => void;
  assets: MonitoredAsset[];
  allItems: OsintItem[];
  onAddAsset: (asset: Omit<MonitoredAsset, 'id'>) => void;
  onRemoveAsset: (id: string) => void;
  onUpdateRadius: (id: string, radiusKm: number) => void;
  onFocusOnMap: (lat: number, lng: number) => void;
  onOpenDetail: (id: string) => void;
  onSelectItem: (id: string, panMap?: boolean) => void;
  onResearchItem?: (item: OsintItem) => void;
  onNotify: (msg: string, tone?: 'info' | 'warn' | 'error') => void;
}

const ASSET_CATEGORY_LABELS: Record<MonitoredAsset['category'], string> = {
  embassy: 'Ambassade / Post',
  airport: 'Luchthaven',
  office: 'Kantoor / Locatie',
  infrastructure: 'Infrastructuur',
  custom: 'Eigen object',
};

export function AssetsModal({
  open,
  onClose,
  assets,
  allItems,
  onAddAsset,
  onRemoveAsset,
  onUpdateRadius,
  onFocusOnMap,
  onOpenDetail,
  onSelectItem,
  onResearchItem,
  onNotify,
}: AssetsModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<MonitoredAsset['category']>('office');
  const [latStr, setLatStr] = useState('');
  const [lngStr, setLngStr] = useState('');
  const [radiusKm, setRadiusKm] = useState(10);
  const [note, setNote] = useState('');
  const [expandedAssetIds, setExpandedAssetIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const now = Date.now();
  const h24 = 24 * 3600 * 1000;
  const recentNonNews = allItems.filter(
    (it) => it.category !== 'news' && (!it.timestamp || now - it.timestamp <= h24)
  );
  const recentNews = allItems.filter(
    (it) => it.category === 'news' && (!it.timestamp || now - it.timestamp <= h24)
  );

  const getHitsForAsset = (asset: MonitoredAsset) =>
    recentNonNews
      .map((it) => ({ item: it, distKm: haversineKm(asset.lat, asset.lng, it.lat, it.lng) }))
      .filter((x) => x.distKm <= asset.radiusKm)
      .sort((a, b) => (b.item.timestamp || 0) - (a.item.timestamp || 0));

  const getNearbyNewsForAsset = (asset: MonitoredAsset) =>
    recentNews
      .map((it) => ({ item: it, distKm: haversineKm(asset.lat, asset.lng, it.lat, it.lng) }))
      .filter((x) => x.distKm <= asset.radiusKm)
      .sort((a, b) => (b.item.timestamp || 0) - (a.item.timestamp || 0));

  const existingNames = new Set(assets.map((a) => a.name.toLowerCase()));
  const availablePresets = PRESET_ASSETS.filter((p) => !existingNames.has(p.name.toLowerCase()));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const lat = Number(latStr.replace(',', '.'));
    const lng = Number(lngStr.replace(',', '.'));
    if (!cleanName) {
      onNotify('Vul een naam in voor het object.', 'warn');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      onNotify('Vul geldige coördinaten in (bijv. lat 52.3105, lng 4.7683).', 'warn');
      return;
    }
    onAddAsset({
      name: cleanName,
      category,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      radiusKm: Math.min(50, Math.max(1, radiusKm)),
      note: note.trim() || undefined,
    });
    setName('');
    setLatStr('');
    setLngStr('');
    setNote('');
  };

  return (
    <div
      className="fixed inset-0 z-[1250] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#0F172A] border border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0B1120] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Target className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              Mijn Objecten &amp; Geofencing ({assets.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <p className="text-xs text-slate-400 leading-relaxed">
            Bewaak eigen objecten zoals ambassades, kantoren, luchthavens of hotels met een vaste straal (geofence). Zodra er in de laatste 24 uur een incident, dreiging of protest binnen de straal valt, kleurt de ring op de kaart direct rood en verschijnt er een alert.
          </p>

          {/* Actieve bewaakte objecten */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Actieve bewaakte locaties ({assets.length})
            </div>

            {assets.length === 0 ? (
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 text-xs text-slate-400">
                Nog geen eigen objecten ingesteld. Kies hieronder een snelle preset (zoals Ambassade Beiroet of Schiphol) of voeg handmatig coördinaten toe.
              </div>
            ) : (
              <div className="space-y-2">
                {assets.map((asset) => {
                  const hits = getHitsForAsset(asset);
                  const nearbyNews = hits.length === 0 ? getNearbyNewsForAsset(asset) : [];
                  const hasAlert = hits.length > 0;
                  const isExpanded = Boolean(expandedAssetIds[asset.id]);
                  const shownHits = isExpanded ? hits : hits.slice(0, 5);
                  return (
                    <div
                      key={asset.id}
                      className={`rounded-lg border p-3.5 space-y-2.5 ${
                        hasAlert
                          ? 'border-red-500/45 bg-red-950/20'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs sm:text-[13px] font-semibold text-slate-100">{asset.name}</span>
                            <span className="text-[10.5px] text-slate-400">
                              {ASSET_CATEGORY_LABELS[asset.category]}
                            </span>
                            {hasAlert ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-300">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {hits.length} {hits.length === 1 ? 'melding' : 'meldingen'} binnen {asset.radiusKm} km
                              </span>
                            ) : (
                              <span className="text-[10.5px] text-emerald-400">
                                Rustig (0 veiligheidsmeldingen in 24u{nearbyNews.length > 0 ? ` · ${nearbyNews.length} nieuws` : ''})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                            {asset.lat.toFixed(4)}, {asset.lng.toFixed(4)}
                            {asset.note ? ` · ${asset.note}` : ''}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            aria-label={`Straal voor ${asset.name}`}
                            value={asset.radiusKm}
                            onChange={(e) => onUpdateRadius(asset.id, Number(e.target.value))}
                            className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-[11px] text-slate-200 font-mono"
                          >
                            {[2, 5, 10, 15, 25, 50].map((km) => (
                              <option key={km} value={km}>
                                {km} km
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              onFocusOnMap(asset.lat, asset.lng);
                              onClose();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-medium text-sky-200 cursor-pointer"
                          >
                            <Crosshair className="w-3 h-3" />
                            <span>Kaart</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveAsset(asset.id)}
                            title="Verwijder object"
                            className="p-1.5 rounded border border-slate-800 bg-slate-900 hover:bg-red-950/60 text-slate-400 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {hasAlert && (
                        <div className="pt-2 border-t border-red-500/25 space-y-2">
                          {shownHits.map(({ item: hit, distKm }) => {
                            const catMeta = CATEGORY_META[hit.category] || CATEGORY_META.news;
                            const safeUrl = sanitizeExternalUrl(hit.url);
                            const cleanDesc = (hit.desc || '').trim();
                            const showDesc =
                              cleanDesc.length > 0 &&
                              cleanDesc.toLowerCase() !== (hit.title || '').trim().toLowerCase();
                            const distLabel = distKm < 1 ? '< 1 km' : `${distKm.toFixed(1).replace('.', ',')} km`;
                            return (
                              <div
                                key={hit.id}
                                className="rounded-md border border-slate-800 bg-[#0B1120] p-2.5 space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-400">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className={`inline-flex items-center gap-1 font-semibold ${catMeta.textClass}`}>
                                      <span className={`w-1.5 h-1.5 rounded-full ${catMeta.dotClass}`} />
                                      {catMeta.shortLabel}
                                    </span>
                                    <span>·</span>
                                    <span className="font-mono tabular-nums text-slate-300">
                                      {hit.date} {hit.time}
                                    </span>
                                    <span>·</span>
                                    <span className="font-mono tabular-nums font-medium text-red-300">
                                      {distLabel}
                                    </span>
                                    <span>·</span>
                                    <span className="text-slate-300">{hit.location}</span>
                                  </div>
                                  <span className="text-[10.5px] text-slate-400 truncate max-w-[180px]">
                                    {hit.sources.slice(0, 2).join(', ')}
                                  </span>
                                </div>

                                <div className="text-xs font-semibold text-slate-100 leading-snug">
                                  {hit.title}
                                </div>

                                {showDesc ? (
                                  <p className="text-[11.5px] text-slate-300 leading-relaxed line-clamp-3">
                                    {cleanDesc}
                                  </p>
                                ) : (
                                  <p className="text-[11px] text-slate-400 leading-relaxed">
                                    Gemeld door {hit.sources.join(', ')} ({formatRelativeAge(hit.timestamp) || `${hit.date} ${hit.time}`}). Klik op “Lees volledig” of “Bron” voor het volledige artikel.
                                  </p>
                                )}

                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectItem(hit.id, true);
                                      onOpenDetail(hit.id);
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-semibold text-sky-200 cursor-pointer transition-colors"
                                  >
                                    <BookOpen className="w-3 h-3" />
                                    <span>Lees volledig</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectItem(hit.id, true);
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 cursor-pointer transition-colors"
                                  >
                                    <MapPin className="w-3 h-3 text-sky-400" />
                                    <span>Op kaart</span>
                                  </button>
                                  {onResearchItem && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onResearchItem(hit);
                                        onClose();
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 cursor-pointer transition-colors"
                                    >
                                      <Search className="w-3 h-3 text-sky-400" />
                                      <span>Onderzoek</span>
                                    </button>
                                  )}
                                  {safeUrl && (
                                    <a
                                      href={safeUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 transition-colors"
                                    >
                                      <span>Bron</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {hits.length > 5 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedAssetIds((prev) => ({ ...prev, [asset.id]: !prev[asset.id] }))
                              }
                              className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                            >
                              {isExpanded
                                ? 'Toon minder meldingen'
                                : `Toon alle ${hits.length} meldingen binnen ${asset.radiusKm} km`}
                            </button>
                          )}
                        </div>
                      )}

                      {!hasAlert && nearbyNews.length > 0 && (
                        <div className="pt-1.5 border-t border-slate-800 space-y-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedAssetIds((prev) => ({ ...prev, [asset.id]: !prev[asset.id] }))
                            }
                            className="text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                          >
                            {isExpanded
                              ? 'Verberg algemeen nieuws in de buurt'
                              : `Bekijk ${nearbyNews.length} algemene nieuwsbericht(en) binnen ${asset.radiusKm} km`}
                          </button>
                          {isExpanded && (
                            <div className="space-y-1.5">
                              {nearbyNews.slice(0, 5).map(({ item: hit, distKm }) => (
                                <div
                                  key={hit.id}
                                  className="rounded-md border border-slate-800 bg-[#0B1120] p-2 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-400">
                                    <span className="font-mono tabular-nums">
                                      {hit.date} {hit.time} · {distKm < 1 ? '< 1 km' : `${distKm.toFixed(1).replace('.', ',')} km`} · {hit.location}
                                    </span>
                                    <span className="truncate max-w-[140px]">{hit.sources[0]}</span>
                                  </div>
                                  <div className="text-xs font-medium text-slate-100 leading-snug">{hit.title}</div>
                                  {hit.desc && hit.desc.toLowerCase() !== hit.title.toLowerCase() && (
                                    <p className="text-[11px] text-slate-300 line-clamp-2">{hit.desc}</p>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onSelectItem(hit.id, true);
                                      onOpenDetail(hit.id);
                                      onClose();
                                    }}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:underline cursor-pointer"
                                  >
                                    <BookOpen className="w-3 h-3" />
                                    Lees volledig
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Snelle presets */}
          {availablePresets.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-800">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Snelle locaties toevoegen (1 klik)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availablePresets.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => onAddAsset(preset)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs text-slate-200 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3 h-3 text-sky-400" />
                    <span>{preset.name}</span>
                    <span className="text-[10px] font-mono text-slate-500">{preset.radiusKm}km</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Eigen locatie toevoegen */}
          <form onSubmit={handleSubmit} className="space-y-2.5 pt-3 border-t border-slate-800">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Eigen object of adres toevoegen
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Naam (bijv. Hotel / Regiokantoor)"
                className="bg-slate-950 border border-slate-700 focus:border-sky-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <select
                aria-label="Objectcategorie"
                value={category}
                onChange={(e) => setCategory(e.target.value as MonitoredAsset['category'])}
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200"
              >
                {Object.entries(ASSET_CATEGORY_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={latStr}
                onChange={(e) => setLatStr(e.target.value)}
                placeholder="Breedtegraad / Lat (bijv. 33.8938)"
                className="bg-slate-950 border border-slate-700 focus:border-sky-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-500"
              />
              <input
                type="text"
                value={lngStr}
                onChange={(e) => setLngStr(e.target.value)}
                placeholder="Lengtegraad / Lng (bijv. 35.5018)"
                className="bg-slate-950 border border-slate-700 focus:border-sky-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs font-mono text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optionele notitie (bijv. contactpersoon of evacuatiepunt)"
                className="flex-1 bg-slate-950 border border-slate-700 focus:border-sky-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label="Geofence straal"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="bg-slate-950 border border-slate-700 rounded px-2 py-1.5 text-xs font-mono text-slate-200"
                >
                  {[2, 5, 10, 15, 25, 50].map((km) => (
                    <option key={km} value={km}>
                      Straal: {km} km
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Toevoegen</span>
                </button>
              </div>
            </div>
          </form>
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#0B1120] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
}

interface ShiftLogModalProps {
  open: boolean;
  onClose: () => void;
  entries: ShiftLogEntry[];
  analystName: string;
  activeRegion: RegionId;
  onAddEntry: (entry: Omit<ShiftLogEntry, 'id' | 'createdAt' | 'author'>) => void;
  onRemoveEntry: (id: string) => void;
  onClearAll: () => void;
  onCopy: (text: string, label: string) => void;
}

const SHIFT_SEVERITY_META: Record<
  ShiftLogEntry['severity'],
  { label: string; borderClass: string; textClass: string }
> = {
  info: {
    label: 'Info',
    borderClass: 'border-sky-500/35 bg-sky-500/10',
    textClass: 'text-sky-300',
  },
  attention: {
    label: 'Aandacht',
    borderClass: 'border-amber-500/40 bg-amber-500/10',
    textClass: 'text-amber-300',
  },
  critical: {
    label: 'Prioriteit',
    borderClass: 'border-red-500/45 bg-red-500/12',
    textClass: 'text-red-300',
  },
};

export function ShiftLogModal({
  open,
  onClose,
  entries,
  analystName,
  activeRegion,
  onAddEntry,
  onRemoveEntry,
  onClearAll,
  onCopy,
}: ShiftLogModalProps) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [severity, setSeverity] = useState<ShiftLogEntry['severity']>('attention');
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const regionLabel = (REGION_CONFIG[activeRegion] || REGION_CONFIG.all).label;

  const buildHandoverText = (): string => {
    const header = `DIENSTOVERDRACHT / SHIFT LOGBOOK — ${regionLabel}\nAnalist: ${analystName || 'Analist'}\nTijdstip export: ${new Date().toLocaleString('nl-NL')}\nAantal items: ${entries.length}\n`;
    if (entries.length === 0) return `${header}\nGeen bijzonderheden geregistreerd.`;
    const body = entries
      .map((en, idx) => {
        const ts = new Date(en.createdAt).toLocaleString('nl-NL', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
        const sev = SHIFT_SEVERITY_META[en.severity]?.label.toUpperCase() || 'INFO';
        return `${idx + 1}. [${sev}] ${ts} (${en.author})${en.location ? ` · ${en.location}` : ''}\n   ${en.title}${en.note ? `\n   Toelichting: ${en.note}` : ''}${en.linkedUrl ? `\n   Bron: ${en.linkedUrl}` : ''}`;
      })
      .join('\n\n');
    return `${header}\n${body}`;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddEntry({
      title: title.trim(),
      note: note.trim(),
      severity,
      region: activeRegion,
    });
    setTitle('');
    setNote('');
  };

  const handlePrintPdf = () => {
    printBriefingAsPdf({
      title: `Dienstoverdracht — ${regionLabel}`,
      subtitle: `Analist: ${analystName || 'Analist'} · Opgesteld op ${new Date().toLocaleString('nl-NL')}`,
      badge: `${entries.length} logboekitems`,
      sections: [
        {
          heading: 'Overdrachtspunten & Incidenten',
          bullets:
            entries.length > 0
              ? entries.map((en) => {
                  const ts = new Date(en.createdAt).toLocaleTimeString('nl-NL', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                  const sev = SHIFT_SEVERITY_META[en.severity]?.label || 'Info';
                  return {
                    label: `[${sev}] ${ts}${en.location ? ` · ${en.location}` : ''}`,
                    text: en.title,
                    meta: en.note || undefined,
                  };
                })
              : [{ text: 'Geen bijzonderheden geregistreerd tijdens deze dienst.' }],
        },
      ],
      footer: 'OSINT Veiligheidsdashboard — Dienstlogboek / Shift Handover',
    });
  };

  return (
    <div
      className="fixed inset-0 z-[1250] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-[#0F172A] border border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0B1120] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardList className="w-4 h-4 text-emerald-400 shrink-0" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              Dienstlogboek &amp; Ploegoverdracht ({entries.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
          <form onSubmit={handleSubmit} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Nieuw overdrachtspunt of eigen observatie toevoegen
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Korte samenvatting of actiepunt voor de volgende dienst..."
                className="flex-1 bg-slate-950 border border-slate-700 focus:border-emerald-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <select
                aria-label="Prioriteit"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as ShiftLogEntry['severity'])}
                className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="info">Info</option>
                <option value="attention">Aandachtspunt</option>
                <option value="critical">Hoge prioriteit</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optionele toelichting, status of opvolgactie..."
                className="flex-1 bg-slate-950 border border-slate-700 focus:border-emerald-500/60 focus:outline-none rounded px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={!title.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Loggen</span>
              </button>
            </div>
          </form>

          {entries.length === 0 ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/50 p-4 text-xs text-slate-400">
              Het dienstlogboek is nog leeg. Voeg hierboven een observatie toe of klik bij een melding in de tijdlijn op <strong className="text-slate-200">Logboek</strong> om die direct vast te leggen voor de overdracht.
            </div>
          ) : (
            <div className="space-y-2">
              {entries.map((entry) => {
                const sm = SHIFT_SEVERITY_META[entry.severity] || SHIFT_SEVERITY_META.info;
                const safeUrl = sanitizeExternalUrl(entry.linkedUrl);
                return (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-slate-800 bg-slate-950/75 p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className={`px-1.5 py-0.5 rounded border font-semibold ${sm.borderClass} ${sm.textClass}`}>
                          {sm.label}
                        </span>
                        <span className="font-mono tabular-nums text-slate-400">
                          {new Date(entry.createdAt).toLocaleString('nl-NL', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-300 font-medium">{entry.author}</span>
                        {entry.location && (
                          <>
                            <span className="text-slate-500">·</span>
                            <span className="text-sky-300">{entry.location}</span>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveEntry(entry.id)}
                        title="Verwijder uit logboek"
                        className="p-1 rounded text-slate-500 hover:text-red-300 hover:bg-slate-800 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-xs font-semibold text-slate-100">{entry.title}</div>
                    {entry.note && <p className="text-xs text-slate-300 leading-relaxed">{entry.note}</p>}
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                      >
                        <span>Open bronbericht</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#0B1120] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onCopy(buildHandoverText(), 'Dienstoverdracht gekopieerd naar klembord.')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopieer overdracht</span>
            </button>
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / PDF</span>
            </button>
            {entries.length > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-2.5 py-1.5 rounded-md border border-red-500/35 bg-red-950/30 hover:bg-red-950/60 text-xs text-red-200 cursor-pointer"
              >
                Logboek legen
              </button>
            )}
            {confirmClear && (
              <div className="inline-flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-500 text-white font-semibold cursor-pointer"
                >
                  Bevestig legen
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-2 py-1 rounded border border-slate-700 text-slate-300 cursor-pointer"
                >
                  Annuleer
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            Sluiten
          </button>
        </div>
      </div>
    </div>
  );
}

interface ManualModalProps {
  open: boolean;
  onClose: () => void;
  onCopy: (text: string, label: string) => void;
}

type ManualTab = 'overview' | 'research' | 'map' | 'team';

const MANUAL_PLAIN_TEXT = `HANDLEIDING — OSINT VEILIGHEIDSDASHBOARD

1. WERKRUIMTE, DREIGINGSBEELD & TIJDLIJN
- Bovenbalk & Lokale Tijden: Elke regio (Alles, Midden-Oosten, Libanon, Irak, Syrië, Iran, Overig MENA, Oekraïne, Nederland) toont direct de actuele lokale tijd en meldingenteller.
- Gekalibreerd Dreigingsbeeld + BuZa Reisadvies: Nederland volgt de officiële NCTV DTN-schaal (1–5, standaard niveau 4 Substantieel). Conflictregio's zoals Libanon, Syrië en Oekraïne hebben een eigen conflict-schaal. Klik op de dreigingsindicator voor het bijbehorende BuZa-reisadvies (NederlandWereldwijd) en directe luchthavenstatus (Flightradar24).
- Linker Toolbalk: Alle opties staan overzichtelijk links (Live Monitor, Incident Onderzoeker, Mijn Objecten, Auto-verversing, Geluid, Alleen Hoog, Kaart/Tekst-verdeling, SITREP, Dienstlogboek, Excel, HTML, Deel & Backup, Team Sync, Donker/Licht thema en Handleiding).
- Live Berichtenpaneel onder de Kaart: Zodra je de kaart verschuift of inzoomt, toont het vak direct onder de kaart razendsnel de meest actuele meldingen binnen het zichtbare kaartbeeld ('Actueel in beeld'). Klik een bericht aan om direct de volledige details, bron en OSINT-verificatie te openen.
- 24-uurs Escalatiegrafiek & Nieuw sinds bezoek: Boven de tijdlijn toont een compacte uurgrafiek direct eventuele pieken in meldingen. De knop 'Nieuw sinds vorig bezoek' filtert alle berichten die zijn binnengekomen sinds je laatste sessie.
- PMESII, Filters & Oogje: Filter op Politiek, Militair, Economisch, Sociaal, Infrastructuur of Informatie/CI, gebruik een eigen trefwoorden-watchlist en verberg irrelevante ruis met het oog-icoon.

2. INCIDENT ONDERZOEKER (3-STAPS DOSSIERS)
- Duidelijke 3-staps indeling: (1) Onderzoeksvraag of onderwerp bovenaan, (2) één samenhangende lopende Nederlandse AI-samenvatting uit alle opgeschoonde bronnen met klikbare bronnummers [1], [2] en directe vervolgvragen, en (3) de genummerde bronvermelding er direct onder ter verificatie.
- Snelle Social Media & Nieuws: Doorzoekt parallel Telegram-kanalen, Bluesky OSINT-accounts, X/Twitter, Reddit, Google Nieuws (NL/EN/AR/FR/UK), GDELT en je eigen Live Monitor. Ruwe links en ruis worden automatisch opgeschoond. In de losse GitHub Pages HTML schakelt de site automatisch over op opgeschoonde browser-bundeling.
- Tweede tabblad 'Onderliggende berichten & Kaart': Alle losse berichten met filters (Social, Alleen [land], Meervoudig bevestigd), 24-uurs grafiek, interactieve dossierkaart ('Toon op hoofdkaart') en analistennotities staan rustig in een apart tabblad.
- Vastgepinde Dossiers ("Lopende Zaken"): Pin een lopend onderzoek met eigen analisten-notities en schakel later direct terug zonder resultaten te verliezen.

3. KAARTLAGEN, SPACE WEATHER, GEOFENCING & VERIFICATIE
- Kaartlagen (100% zonder API-sleutel): Esri donker/licht met OSM-reserve, Satelliet, Terrein, Weer/Buienradar (7-daagse verwachting), GPS/EW-jammingzones, Nederlandse plaatsnamen en Space Weather.
- Space Weather kaartlaag (NOAA SWPC live): Toont live zonnestorm- en ruimteweerdata (Kp-index, G/R/S-schalen), een aurorale GNSS/GPS-scintillatieband en de daglichtzone voor HF-radiostoringen — inclusief risico-inschatting voor GPS, HF-radio en satellietcommunicatie.
- Mijn Objecten & Geofencing: Beheer eigen locaties (ambassades, luchthavens, kantoren of eigen coördinaten) met een instelbare straal (2–50 km). Incidenten binnen de straal (24u) laten de ring op de kaart rood oplichten. Klik op het object of de ring om alle meldingen binnen de straal mét volledige inhoud, afstand in km en 1-klik links (Lees volledig, Op kaart, Onderzoek, Bron) te bekijken.
- 1-Klik OSINT Verificatie-strook & Google Lens: Open direct vanuit een melding of de Incident Onderzoeker NASA FIRMS (brand/inslag), Flightradar24, ADS-B Exchange, MarineTraffic (AIS), X Live en Google Lens, of verplaats een onnauwkeurige pin handmatig op de kaart.

4. DIENSTLOGBOEK, TEAM SYNC, PDF & GITHUB PAGES
- Dienstlogboek (Shift Handover): Log belangrijke meldingen met 1 klik vanuit de tijdlijn of voeg eigen actiepunten toe met prioriteit. Exporteer de ploegoverdracht direct naar klembord of Print/PDF.
- Print / PDF Briefings: Genereer nette A4 print- en PDF-rapporten vanuit SITREP, Contra-Inlichtingen, Dienstlogboek en Incident Onderzoeker.
- Team Sync & JSON-backup: Koppel een gezamenlijke teamcode om aangewezen meldingen, eigen bronnen en notities live te delen. De JSON-backup bewaart ook jouw eigen objecten, vastgepinde dossiers en dienstlogboek.
- Losse HTML voor GitHub Pages: Download één zelfstandig index.html-bestand dat zonder server of API-sleutels direct werkt inclusief live feeds, Space Weather, vertaling en dossier-bundeling.`;

export function ManualModal({ open, onClose, onCopy }: ManualModalProps) {
  const [tab, setTab] = useState<ManualTab>('overview');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1250] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-modal-title"
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-[#0F172A] border border-slate-700 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0B1120] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <HelpCircle className="w-4 h-4 text-sky-400 shrink-0" />
            <h2 id="manual-modal-title" className="text-sm sm:text-base font-semibold text-slate-100 truncate">
              Handleiding &amp; Informatievoorziening
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluiten"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="px-4 sm:px-5 border-b border-slate-800 bg-[#0B1120]/75 flex items-center gap-2 overflow-x-auto shrink-0">
          {(
            [
              ['overview', '1. Overzicht & Tijdlijn'],
              ['research', '2. Incident Onderzoeker'],
              ['map', '3. Kaart, Space Weather & Geofences'],
              ['team', '4. Logboek, PDF & GitHub'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2.5 px-2.5 text-xs font-semibold border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === id
                  ? 'border-sky-400 text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4 text-xs text-slate-300 leading-relaxed">
          {tab === 'overview' && (
            <>
              <p className="text-slate-300">
                Het <strong className="text-slate-100">OSINT Veiligheidsdashboard</strong> bundelt actuele veiligheidsmeldingen, geopolitieke spanningen, ruimteweer en eigen bewakingsobjecten in Nederland, Oekraïne en het Midden-Oosten — volledig zonder betaalde API-sleutels.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    <Radio className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>Bovenbalk, Lokale Tijden &amp; Linker Toolbalk</span>
                  </div>
                  <p className="text-slate-400">
                    Bovenaan staan alle landen en regio’s direct met hun eigen <strong className="text-slate-200">lokale tijd</strong> en meldingenteller. Alle knoppen, instellingen en exporttools staan overzichtelijk in de inklapbare <strong className="text-slate-200">linker toolbalk</strong>.
                  </p>
                  <p className="text-slate-400">
                    Sleep de verticale scheidingsbalk (of gebruik <strong className="text-slate-200">Kaart / 50/50 / Tekst</strong> links) om het scherm naar wens in te delen en wissel tussen <strong className="text-slate-200">Donker</strong> en <strong className="text-slate-200">Licht</strong>.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>NCTV-schaal, BuZa Reisadvies &amp; Luchtvaart</span>
                  </div>
                  <p className="text-slate-400">
                    Voor <strong className="text-slate-200">Nederland</strong> gebruikt de dreigingsindicator de officiële <strong className="text-slate-200">NCTV DTN-schaal (1–5)</strong> met basislijn niveau 4 (Substantieel), los van conflictgebieden zoals Libanon, Syrië of Oekraïne.
                  </p>
                  <p className="text-slate-400">
                    Klik op de dreigingsindicator bovenaan om het actuele <strong className="text-slate-200">BuZa-reisadvies (NederlandWereldwijd)</strong> en directe <strong className="text-slate-200">luchthavenstatus (Flightradar24)</strong> te openen.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>24u Escalatiegrafiek, Nieuw sinds bezoek &amp; PMESII</span>
                  </div>
                  <p className="text-slate-400">
                    Boven de tijdlijn toont de <strong className="text-slate-200">24-uurs activiteitengrafiek</strong> direct waar een plotse piek in meldingen optreedt. Met <strong className="text-slate-200">Nieuw sinds vorig bezoek</strong> filter je met 1 klik wat er nieuw is binnengekomen.
                  </p>
                  <p className="text-slate-400">
                    Elk bericht wordt ingedeeld op de <strong className="text-slate-200">PMESII-grondlaag</strong> (Politiek, Militair, Economisch, Sociaal, Infrastructuur, Informatie/CI) en automatisch vertaald naar het Nederlands.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 font-semibold text-slate-100">
                    <EyeOff className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Filters, Eigen Bronnen &amp; Ruis verbergen</span>
                  </div>
                  <p className="text-slate-400">
                    Onder <strong className="text-slate-200">Bronnen</strong> voeg je direct nieuwswebsites (zoals <span className="font-mono">nos.nl</span>), RSS-feeds, X-accounts, Telegram-kanalen, Bluesky-profielen of zoekwoorden toe.
                  </p>
                  <p className="text-slate-400">
                    Met het <strong className="text-slate-200">oog-icoon</strong> sluit je irrelevante berichten uit van kaart, tijdlijn en exports. Onder <strong className="text-slate-200">Contra-Inl.</strong> staan aparte cyber-, spionage- en EW-meldingen.
                  </p>
                </div>
              </div>
            </>
          )}

          {tab === 'research' && (
            <div className="space-y-3">
              <p className="text-slate-300">
                De <strong className="text-slate-100">Incident Onderzoeker</strong> is opgebouwd in een rustige <strong className="text-slate-100">3-staps indeling</strong>: onderzoeksvraag, lopende Nederlandse AI-samenvatting uit alle bronnen, en directe genummerde bronvermelding ter verificatie.
              </p>

              <ol className="space-y-2.5">
                <li className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-semibold text-slate-100 flex items-center gap-2">
                    <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>01. Onderzoeksvraag of 1-klik vanuit een melding</span>
                  </div>
                  <p className="text-slate-400">
                    Typ bovenaan jouw vraag of onderwerp (bijv. <em>“protesten Libanon”</em>) en kies het tijdvenster (6u, 24u, 3d, 7d), of klik bij elke melding op <strong className="text-slate-200">Onderzoek</strong>. Ruwe social-links en ruis worden automatisch opgeschoond.
                  </p>
                </li>

                <li className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-semibold text-slate-100 flex items-center gap-2">
                    <Languages className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>02. Lopende AI-samenvatting met klikbare [1]-verwijzingen &amp; vervolgvragen</span>
                  </div>
                  <p className="text-slate-400">
                    De onderzoeker doorzoekt parallel <strong className="text-slate-200">Telegram, Bluesky, X/Twitter, Reddit</strong>, internationale nieuwsmedia (<strong className="text-slate-200">NL/EN/AR/FR/UK</strong>), <strong className="text-slate-200">GDELT</strong> en de Live Monitor, en schrijft één lopende Nederlandse samenvatting. Klik op elk bronnummer <span className="font-mono text-sky-300">[1]</span> om direct naar die bron te springen. Direct onder de tekst stel je aanvullende vragen. Op GitHub Pages wordt automatisch de opgeschoonde browser-bundeling gebruikt.
                  </p>
                </li>

                <li className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-semibold text-slate-100">
                    03. Genummerde bronvermelding &amp; tabblad “Onderliggende berichten &amp; Kaart”
                  </div>
                  <p className="text-slate-400">
                    Direct onder de samenvatting staan alle genummerde bronnen <span className="font-mono text-sky-300">[1]–[18]</span> met directe <strong className="text-slate-200">Open bron</strong>-knoppen. In het tweede tabblad <strong className="text-slate-200">Onderliggende berichten &amp; Kaart</strong> vind je de volledige tabel met filters (<strong className="text-slate-200">Social</strong>, <strong className="text-slate-200">Alleen [land]</strong>, <strong className="text-slate-200">Meervoudig bevestigd</strong>), de 24-uurs grafiek, de <strong className="text-slate-200">Dossierkaart</strong> (<strong className="text-slate-200">Toon op hoofdkaart</strong>) en je analistennotities.
                  </p>
                </li>

                <li className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-1">
                  <div className="font-semibold text-slate-100 flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span>04. Vastgepinde Dossiers (“Lopende Zaken”) &amp; Live volgen</span>
                  </div>
                  <p className="text-slate-400">
                    Klik op <strong className="text-slate-200">Pin dossier</strong> om een zaak inclusief bronnen, samenvatting, vervolgvragen en eigen notities op te slaan, zet <strong className="text-slate-200">Live volgen</strong> aan voor automatische 60s-updates, of voeg het onderwerp met <strong className="text-slate-200">Volg op Monitor</strong> permanent toe aan de tijdlijn.
                  </p>
                </li>
              </ol>
            </div>
          )}

          {tab === 'map' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="font-semibold text-slate-100 flex items-center gap-2">
                  <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Direct mee-bewegend Berichtenpaneel onder de kaart</span>
                </div>
                <p className="text-slate-400">
                  Het tekstvak direct onder de kaart werkt zonder vertraging mee met het gebied dat je op de kaart bekijkt. Verschuif of zoom je de kaart, dan toont <strong className="text-slate-200">Actueel in beeld</strong> direct de nieuwste berichten binnen dat kaartvenster (of de dichtstbijzijnde meldingen met afstand). Klik op een bericht of kaartpin om direct de volledige details en OSINT-verificatie te openen.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="font-semibold text-slate-100 flex items-center gap-2">
                  <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Kaartlagen incl. Live Space Weather (NOAA SWPC)</span>
                </div>
                <p className="text-slate-400">
                  Klik rechtsboven op de kaart op <strong className="text-slate-200">Kaartlagen</strong> (volledig API-sleutelvrij):
                </p>
                <ul className="list-disc pl-4 space-y-1 text-slate-400">
                  <li><strong className="text-slate-200">Space Weather (NOAA live)</strong> — toont actuele zonnestorm- en ruimteweerdata (<span className="font-mono">Kp</span>-index, <span className="font-mono">G / R / S</span>-schalen), het risico voor <strong className="text-slate-200">GPS/GNSS, HF-radio &amp; satellieten</strong>, plus de noordelijke scintillatieband en daglichtzone voor radiostoringen op de kaart.</li>
                  <li><strong className="text-slate-200">Satelliet &amp; Terrein</strong> — Esri World Imagery satellietbeeld en OpenTopoMap hoogtelijnen.</li>
                  <li><strong className="text-slate-200">Weer / Radar</strong> — live neerslagradar (RainViewer) en actueel weer + 7-daagse verwachting (Open-Meteo).</li>
                  <li><strong className="text-slate-200">GPS / EW &amp; Nederlandse plaatsnamen</strong> — bekende elektronische oorlogsvoeringszones en Nederlandse labels over Arabisch of Cyrillisch schrift.</li>
                </ul>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Target className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  <span>Mijn Objecten &amp; Geofencing</span>
                </div>
                <p className="text-slate-400">
                  Open links <strong className="text-slate-200">Mijn Objecten</strong> (of klik direct op een object of rode cirkel op de kaart) om eigen belangen met een straal van <strong className="text-slate-200">2 tot 50 km</strong> te bewaken. Bij meldingen binnen de straal (24u) zie je direct de <strong className="text-slate-200">volledige inhoud</strong>, afstand in km, bronnen en 1-klik knoppen voor <strong className="text-slate-200">Lees volledig</strong>, <strong className="text-slate-200">Op kaart</strong>, <strong className="text-slate-200">Onderzoek</strong> en <strong className="text-slate-200">Bron</strong>.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <ScanSearch className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>1-Klik OSINT Verificatie, Google Lens &amp; Route-check</span>
                </div>
                <p className="text-slate-400">
                  Onder elke geselecteerde melding (op de kaart, in het leesvenster en in de Incident Onderzoeker) staat de <strong className="text-slate-200">OSINT Verificatie-strook</strong> met directe links op exacte coördinaten naar <strong className="text-slate-200">NASA FIRMS</strong> (brand/inslag), <strong className="text-slate-200">Flightradar24</strong>, <strong className="text-slate-200">ADS-B Exchange</strong>, <strong className="text-slate-200">MarineTraffic (AIS)</strong> en <strong className="text-slate-200">X Live</strong>.
                </p>
                <p className="text-slate-400">
                  Met <strong className="text-slate-200">Lens</strong> verifieer je foto’s of prik je handmatig de exacte locatie op de kaart. Met <strong className="text-slate-200">Route-check</strong> controleer je vaste corridors of een eigen punt binnen 2 tot 25 km.
                </p>
              </div>
            </div>
          )}

          {tab === 'team' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <ClipboardList className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Dienstlogboek (Ploegoverdracht)</span>
                </div>
                <p className="text-slate-400">
                  Klik bij elke relevante melding op <strong className="text-slate-200">Logboek</strong> (of open <strong className="text-slate-200">Dienstlogboek</strong> in de linker balk) om gebeurtenissen, eigen observaties en actiepunten met prioriteit vast te leggen. Aan het einde van je dienst kopieer je de volledige overdracht of druk je deze direct af als <strong className="text-slate-200">PDF</strong>.
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Printer className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>SITREP, Print / PDF Briefings, Excel &amp; Backup</span>
                </div>
                <p className="text-slate-400">
                  Vanuit <strong className="text-slate-200">1-Klik SITREP</strong>, <strong className="text-slate-200">CI-briefing</strong>, <strong className="text-slate-200">Dienstlogboek</strong> en <strong className="text-slate-200">Incident Onderzoeker</strong> druk je direct een overzichtelijk A4-rapport af of sla je het op als <strong className="text-slate-200">PDF</strong>. Exporteer ook naar Excel (<span className="font-mono">.xlsx</span>) of maak een complete <strong className="text-slate-200">JSON-backup</strong> (inclusief objecten, vastgepinde dossiers en logboek).
                </p>
              </div>

              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-slate-100">
                  <Flag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Team Sync &amp; Zelfstandige HTML voor GitHub Pages</span>
                </div>
                <p className="text-slate-400">
                  Koppel in <strong className="text-slate-200">Team Sync</strong> dezelfde teamcode als collega’s om aangewezen meldingen (vlaggetje), extra bronnen en eigen berichten live te delen.
                </p>
                <p className="text-slate-400">
                  Via <strong className="text-slate-200">Download HTML</strong> haal je één zelfstandig <span className="font-mono text-sky-300">index.html</span>-bestand op voor GitHub Pages — inclusief live feeds, NOAA Space Weather, automatische vertaling, eigen objecten en browser-bundeling in de Incident Onderzoeker.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3 border-t border-slate-800 bg-[#0B1120] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-400">
            Tip: druk op <span className="font-mono text-slate-200">Esc</span> om dit venster te sluiten.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onCopy(MANUAL_PLAIN_TEXT, 'Volledige handleiding gekopieerd naar klembord.')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Kopieer handleiding</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer transition-colors"
            >
              Sluiten
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
