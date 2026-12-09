import {
  Bell,
  BellOff,
  ClipboardList,
  Code2,
  Columns2,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Map as MapIcon,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Share2,
  ShieldCheck,
  Sun,
  Target,
  Users,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../types/osint';

interface LeftToolRailProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activePage: 'monitor' | 'research';
  onChangePage: (page: 'monitor' | 'research') => void;
  pinnedDossiersCount: number;
  monitoredAssetsCount: number;
  geofenceAlertCount: number;
  onOpenAssetsModal: () => void;
  shiftLogCount: number;
  onOpenShiftLog: () => void;
  autoRefreshEnabled: boolean;
  onToggleAutoRefresh: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  highRelOnly: boolean;
  onToggleHighRel: () => void;
  mapWidthPct: number;
  onChangeMapWidthPct: (pct: number) => void;
  onOpenSitrep: () => void;
  onDownloadExcel: () => void;
  onDownloadHtml: () => void;
  onOpenShare: () => void;
  teamRoom: string;
  teamHighlightsCount: number;
  onOpenTeamModal: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenManual: () => void;
}

export function LeftToolRail({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  activePage,
  onChangePage,
  pinnedDossiersCount,
  monitoredAssetsCount,
  geofenceAlertCount,
  onOpenAssetsModal,
  shiftLogCount,
  onOpenShiftLog,
  autoRefreshEnabled,
  onToggleAutoRefresh,
  soundEnabled,
  onToggleSound,
  highRelOnly,
  onToggleHighRel,
  mapWidthPct,
  onChangeMapWidthPct,
  onOpenSitrep,
  onDownloadExcel,
  onDownloadHtml,
  onOpenShare,
  teamRoom,
  teamHighlightsCount,
  onOpenTeamModal,
  theme,
  onToggleTheme,
  onOpenManual,
}: LeftToolRailProps) {
  const renderRailContent = (isCompact: boolean, closeOnAction: boolean) => {
    const run = (fn: () => void) => () => {
      fn();
      if (closeOnAction) onCloseMobile();
    };

    const itemBase = isCompact
      ? 'w-full h-9 flex items-center justify-center rounded-md transition-colors cursor-pointer relative'
      : 'w-full px-2.5 py-2 flex items-center justify-between gap-2 rounded-md text-xs font-medium transition-colors cursor-pointer text-left';

    return (
      <div className="flex flex-col h-full overflow-y-auto overflow-x-hidden py-2.5 px-2 gap-4 select-none">
        {/* Sectie 1: Werkruimte */}
        <div className="space-y-1">
          {!isCompact && (
            <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Werkruimte
            </div>
          )}

          <button
            type="button"
            title="Live Monitor (Kaart & Tijdlijn)"
            onClick={run(() => onChangePage('monitor'))}
            className={`${itemBase} ${
              activePage === 'monitor'
                ? 'bg-sky-500/18 text-sky-200 border border-sky-500/40'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <MapIcon className={`w-4 h-4 shrink-0 ${activePage === 'monitor' ? 'text-sky-400' : 'text-slate-400'}`} />
              {!isCompact && <span className="truncate">Live Monitor</span>}
            </span>
          </button>

          <button
            type="button"
            title="OSINT Incident Onderzoeker (Dossiers, AI & Social Media)"
            onClick={run(() => onChangePage('research'))}
            className={`${itemBase} ${
              activePage === 'research'
                ? 'bg-sky-600 text-white border border-sky-400/60 shadow-sm'
                : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Search className={`w-4 h-4 shrink-0 ${activePage === 'research' ? 'text-white' : 'text-sky-400'}`} />
              {!isCompact && <span className="truncate">Incident Onderzoeker</span>}
            </span>
            {!isCompact && pinnedDossiersCount > 0 && (
              <span
                className={`font-mono tabular-nums text-[10.5px] shrink-0 ${
                  activePage === 'research' ? 'text-sky-100' : 'text-sky-300'
                }`}
              >
                {pinnedDossiersCount}
              </span>
            )}
            {isCompact && pinnedDossiersCount > 0 && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-sky-400" />
            )}
          </button>

          <button
            type="button"
            title={
              geofenceAlertCount > 0
                ? `Mijn Objecten: ${geofenceAlertCount} geofence-melding(en) actief`
                : `Mijn Objecten & Geofencing (${monitoredAssetsCount} locaties)`
            }
            onClick={run(onOpenAssetsModal)}
            className={`${itemBase} ${
              geofenceAlertCount > 0
                ? 'bg-red-500/15 text-red-200 border border-red-500/40 hover:bg-red-500/22'
                : monitoredAssetsCount > 0
                  ? 'bg-sky-500/10 text-sky-200 border border-sky-500/30 hover:bg-sky-500/15'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Target
                className={`w-4 h-4 shrink-0 ${
                  geofenceAlertCount > 0
                    ? 'text-red-400'
                    : monitoredAssetsCount > 0
                      ? 'text-sky-400'
                      : 'text-slate-400'
                }`}
              />
              {!isCompact && <span className="truncate">Mijn Objecten</span>}
            </span>
            {!isCompact && (geofenceAlertCount > 0 || monitoredAssetsCount > 0) && (
              <span
                className={`font-mono tabular-nums text-[10.5px] shrink-0 ${
                  geofenceAlertCount > 0 ? 'text-red-300 font-bold' : 'text-sky-300'
                }`}
              >
                {geofenceAlertCount > 0 ? `! ${geofenceAlertCount}` : monitoredAssetsCount}
              </span>
            )}
            {isCompact && geofenceAlertCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500" />
            )}
          </button>
        </div>

        {/* Sectie 2: Monitor-opties */}
        <div className="space-y-1 pt-2 border-t border-slate-800/80">
          {!isCompact && (
            <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Monitor-opties
            </div>
          )}

          <button
            type="button"
            title={autoRefreshEnabled ? 'Auto-verversing: elke 60s (klik om uit te zetten)' : 'Auto-verversing staat UIT'}
            onClick={onToggleAutoRefresh}
            className={`${itemBase} ${
              autoRefreshEnabled
                ? 'bg-sky-500/10 text-sky-200 border border-sky-500/30 hover:bg-sky-500/15'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Radio className={`w-4 h-4 shrink-0 ${autoRefreshEnabled ? 'text-sky-400' : 'text-slate-500'}`} />
              {!isCompact && <span className="truncate">Auto-verversing</span>}
            </span>
            {!isCompact && (
              <span className="font-mono tabular-nums text-[10.5px] text-sky-300 shrink-0">
                {autoRefreshEnabled ? '60s' : 'UIT'}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Geluidssignaal bij nieuwe dreigingen of incidenten"
            onClick={onToggleSound}
            className={`${itemBase} ${
              soundEnabled
                ? 'bg-amber-500/12 text-amber-200 border border-amber-500/35 hover:bg-amber-500/18'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              {soundEnabled ? (
                <Bell className="w-4 h-4 shrink-0 text-amber-400" />
              ) : (
                <BellOff className="w-4 h-4 shrink-0 text-slate-500" />
              )}
              {!isCompact && <span className="truncate">Geluidssignaal</span>}
            </span>
            {!isCompact && (
              <span className="font-mono text-[10.5px] shrink-0">
                {soundEnabled ? 'AAN' : 'UIT'}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Toon alleen hoog betrouwbare bronnen"
            onClick={onToggleHighRel}
            className={`${itemBase} ${
              highRelOnly
                ? 'bg-emerald-500/12 text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/18'
                : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-200 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <ShieldCheck className={`w-4 h-4 shrink-0 ${highRelOnly ? 'text-emerald-400' : 'text-slate-500'}`} />
              {!isCompact && <span className="truncate">Alleen Hoog</span>}
            </span>
            {!isCompact && (
              <span className="font-mono text-[10.5px] shrink-0">
                {highRelOnly ? 'AAN' : 'UIT'}
              </span>
            )}
          </button>

          {/* Verdeling Kaart / Tekst (alleen op desktop expanded wanneer monitor open is) */}
          {!isCompact && activePage === 'monitor' && (
            <div className="px-2 pt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Columns2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Kaart / Tekst</span>
                </span>
                <span className="font-mono tabular-nums text-slate-300">
                  {mapWidthPct}/{100 - mapWidthPct}
                </span>
              </div>
              <div className="grid grid-cols-3 p-0.5 rounded-md bg-slate-950 border border-slate-800 gap-0.5">
                {(
                  [
                    [65, 'Kaart'],
                    [50, '50/50'],
                    [35, 'Tekst'],
                  ] as const
                ).map(([pct, label]) => {
                  const isAct = Math.abs(mapWidthPct - pct) <= 2;
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => onChangeMapWidthPct(pct)}
                      className={`py-1 rounded text-[10.5px] font-medium cursor-pointer transition-colors ${
                        isAct
                          ? 'bg-sky-500/20 text-sky-100'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sectie 3: Rapportage & Export */}
        <div className="space-y-1 pt-2 border-t border-slate-800/80">
          {!isCompact && (
            <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Rapportage &amp; Export
            </div>
          )}

          <button
            type="button"
            title="1-Klik SITREP genereren"
            onClick={run(onOpenSitrep)}
            className={`${itemBase} text-slate-200 hover:bg-slate-800/80 border border-transparent`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <FileText className="w-4 h-4 shrink-0 text-sky-400" />
              {!isCompact && <span className="truncate">1-Klik SITREP</span>}
            </span>
          </button>

          <button
            type="button"
            title={`Dienstlogboek & Ploegoverdracht (${shiftLogCount} items)`}
            onClick={run(onOpenShiftLog)}
            className={`${itemBase} ${
              shiftLogCount > 0
                ? 'bg-emerald-500/10 text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/16'
                : 'text-slate-200 hover:bg-slate-800/80 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <ClipboardList className="w-4 h-4 shrink-0 text-emerald-400" />
              {!isCompact && <span className="truncate">Dienstlogboek</span>}
            </span>
            {!isCompact && shiftLogCount > 0 && (
              <span className="font-mono tabular-nums text-[10.5px] text-emerald-300 shrink-0">
                {shiftLogCount}
              </span>
            )}
            {isCompact && shiftLogCount > 0 && (
              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400" />
            )}
          </button>

          <button
            type="button"
            title="Exporteer zichtbare meldingen naar Excel (.xlsx)"
            onClick={run(onDownloadExcel)}
            className={`${itemBase} text-slate-200 hover:bg-slate-800/80 border border-transparent`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <FileSpreadsheet className="w-4 h-4 shrink-0 text-emerald-400" />
              {!isCompact && <span className="truncate">Exporteer Excel</span>}
            </span>
          </button>

          <button
            type="button"
            title="Download los index.html bestand voor GitHub Pages"
            onClick={run(onDownloadHtml)}
            className={`${itemBase} text-slate-200 hover:bg-slate-800/80 border border-transparent`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Code2 className="w-4 h-4 shrink-0 text-sky-400" />
              {!isCompact && <span className="truncate">Download HTML</span>}
            </span>
          </button>

          <button
            type="button"
            title="Deel link of maak JSON-backup"
            onClick={run(onOpenShare)}
            className={`${itemBase} text-slate-200 hover:bg-slate-800/80 border border-transparent`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Share2 className="w-4 h-4 shrink-0 text-slate-400" />
              {!isCompact && <span className="truncate">Deel &amp; Backup</span>}
            </span>
          </button>
        </div>

        {/* Sectie 4: Team & Weergave (onderaan verankerd) */}
        <div className="space-y-1 pt-2 border-t border-slate-800/80 mt-auto">
          {!isCompact && (
            <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Team &amp; Weergave
            </div>
          )}

          <button
            type="button"
            title={teamRoom ? `Team Sync actief: ${teamRoom}` : 'Koppel Team Sync ruimte'}
            onClick={run(onOpenTeamModal)}
            className={`${itemBase} ${
              teamRoom
                ? 'bg-emerald-500/12 text-emerald-200 border border-emerald-500/35 hover:bg-emerald-500/18'
                : 'text-slate-300 hover:bg-slate-800/80 border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <Users className={`w-4 h-4 shrink-0 ${teamRoom ? 'text-emerald-400' : 'text-slate-400'}`} />
              {!isCompact && (
                <span className="truncate">{teamRoom ? `Team: ${teamRoom}` : 'Team Sync'}</span>
              )}
            </span>
            {!isCompact && teamHighlightsCount > 0 && (
              <span className="font-mono tabular-nums text-[10.5px] text-emerald-300 shrink-0">
                {teamHighlightsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            title={theme === 'dark' ? 'Schakel naar lichte weergave' : 'Schakel naar donkere weergave'}
            onClick={onToggleTheme}
            className={`${itemBase} text-slate-300 hover:bg-slate-800/80 border border-transparent`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 shrink-0 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 shrink-0 text-sky-400" />
              )}
              {!isCompact && <span className="truncate">Weergave</span>}
            </span>
            {!isCompact && (
              <span className="font-mono text-[10.5px] text-slate-400 shrink-0">
                {theme === 'dark' ? 'Donker' : 'Licht'}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Open handleiding & uitleg informatievoorziening"
            onClick={run(onOpenManual)}
            className={`${itemBase} text-slate-300 hover:bg-slate-800/80 border border-transparent`}
          >
            <span className="inline-flex items-center gap-2.5 min-w-0">
              <HelpCircle className="w-4 h-4 shrink-0 text-sky-400" />
              {!isCompact && <span className="truncate">Handleiding</span>}
            </span>
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop linker optie- & toolbalk */}
      <aside
        aria-label="Opties en tools"
        className={`hidden lg:flex flex-col shrink-0 bg-[#090E1B] border-r border-slate-800/90 transition-[width] duration-150 ${
          collapsed ? 'w-14' : 'w-52'
        }`}
      >
        <div
          className={`h-9 border-b border-slate-800/80 flex items-center shrink-0 px-2 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          {!collapsed && (
            <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 pl-1">
              Tools &amp; Opties
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Linker balk uitklappen' : 'Linker balk inklappen'}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 cursor-pointer transition-colors"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {renderRailContent(collapsed, false)}
      </aside>

      {/* Mobiele & tablet linker drawer (< lg) */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[1250] lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label="Opties en tools"
            className="relative z-10 w-64 max-w-[82vw] h-full bg-[#090E1B] border-r border-slate-800 shadow-2xl flex flex-col"
          >
            <div className="h-12 px-3 border-b border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Tools &amp; Opties
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Sluit menu"
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderRailContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
