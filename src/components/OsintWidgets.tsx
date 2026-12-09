import React, { useMemo } from 'react';
import { Flame, Plane, Radio, Ship, Search, TrendingUp } from 'lucide-react';

interface OsintVerifyBarProps {
  lat?: number;
  lng?: number;
  title: string;
  location?: string;
  compact?: boolean;
}

export const OsintVerifyBar: React.FC<OsintVerifyBarProps> = ({
  lat,
  lng,
  title,
  location,
  compact = false,
}) => {
  const hasCoords = typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng);
  const safeLat = hasCoords ? lat : 0;
  const safeLng = hasCoords ? lng : 0;

  const xQuery = useMemo(() => {
    const cleanLoc = (location || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    const keywords = title
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4)
      .slice(0, 4)
      .join(' ');
    return `${cleanLoc && cleanLoc !== 'Locatie onbekend' ? `${cleanLoc} ` : ''}${keywords}`.trim();
  }, [location, title]);

  const links = useMemo(() => {
    const out: Array<{ label: string; title: string; href: string; icon: React.ReactNode }> = [];
    if (hasCoords) {
      out.push({
        label: 'NASA FIRMS',
        title: 'Bekijk satelliet-hittebronnen / branden / explosies (laatste 24u)',
        href: `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${safeLng.toFixed(3)},${safeLat.toFixed(3)},10.0z`,
        icon: <Flame className="w-3 h-3 text-orange-400" />,
      });
      out.push({
        label: 'FR24',
        title: 'Live civiel luchtverkeer rond deze coördinaten op Flightradar24',
        href: `https://www.flightradar24.com/${safeLat.toFixed(3)},${safeLng.toFixed(3)}/9`,
        icon: <Plane className="w-3 h-3 text-sky-400" />,
      });
      out.push({
        label: 'ADS-B',
        title: 'Ongefilterd militair en civiel vliegverkeer op ADS-B Exchange',
        href: `https://globe.adsbexchange.com/?lat=${safeLat.toFixed(4)}&lon=${safeLng.toFixed(4)}&zoom=9`,
        icon: <Radio className="w-3 h-3 text-emerald-400" />,
      });
      out.push({
        label: 'AIS / Zee',
        title: 'Live scheepvaart / AIS rond dit gebied op MarineTraffic',
        href: `https://www.marinetraffic.com/en/ais/home/centerx:${safeLng.toFixed(3)}/centery:${safeLat.toFixed(3)}/zoom:9`,
        icon: <Ship className="w-3 h-3 text-cyan-400" />,
      });
    }
    if (xQuery) {
      out.push({
        label: 'X Live',
        title: 'Zoek nieuwste ooggetuigenberichten direct op X (gesorteerd op nieuwste)',
        href: `https://x.com/search?q=${encodeURIComponent(xQuery)}&f=live`,
        icon: <Search className="w-3 h-3 text-slate-300" />,
      });
    }
    return out;
  }, [hasCoords, safeLat, safeLng, xQuery]);

  if (links.length === 0) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1 ${compact ? '' : 'pt-1.5'}`}>
      {!compact && (
        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
          Verificatie:
        </span>
      )}
      {links.map((lk) => (
        <a
          key={lk.label}
          href={lk.href}
          target="_blank"
          rel="noopener noreferrer"
          title={lk.title}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[10px] font-medium text-slate-200 transition-colors"
        >
          {lk.icon}
          <span>{lk.label}</span>
        </a>
      ))}
    </div>
  );
};

interface ActivitySparkChartProps {
  timestamps: number[];
  label?: string;
  compact?: boolean;
}

export const ActivitySparkChart: React.FC<ActivitySparkChartProps> = ({
  timestamps,
  label = 'Activiteit afgelopen 24 uur',
  compact = false,
}) => {
  const stats = useMemo(() => {
    const now = Date.now();
    const hourMs = 3_600_000;
    const bins = new Array<number>(24).fill(0);
    let total24h = 0;

    for (const ts of timestamps) {
      if (!ts || !Number.isFinite(ts)) continue;
      const diff = now - ts;
      if (diff < 0 || diff >= 24 * hourMs) continue;
      const hoursAgo = Math.floor(diff / hourMs);
      const binIdx = 23 - hoursAgo;
      if (binIdx >= 0 && binIdx < 24) {
        bins[binIdx]++;
        total24h++;
      }
    }

    const maxBin = Math.max(1, ...bins);
    const avgPerHour = total24h / 24;
    const last2h = bins[22] + bins[23];
    const isSpike = last2h >= 3 && last2h / 2 >= Math.max(1.5, avgPerHour * 2);

    const hourLabels = bins.map((_, i) => {
      const d = new Date(now - (23 - i) * hourMs);
      return `${String(d.getHours()).padStart(2, '0')}:00`;
    });

    return { bins, total24h, maxBin, last2h, isSpike, hourLabels };
  }, [timestamps]);

  return (
    <div
      className={`rounded-md border border-slate-800 bg-[#090E1B] ${
        compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <TrendingUp
            className={`w-3.5 h-3.5 shrink-0 ${stats.isSpike ? 'text-amber-400' : 'text-sky-400'}`}
          />
          <span className="text-[11px] font-semibold text-slate-300 truncate">{label}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[10px] tabular-nums">
          {stats.isSpike && (
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/40 text-amber-300 font-semibold">
              Piek ({stats.last2h} in 2u)
            </span>
          )}
          <span className="text-slate-400">
            <strong className="text-slate-200">{stats.total24h}</strong> / 24u
          </span>
        </div>
      </div>

      <div className="flex items-end gap-[2px] h-7" aria-label={label}>
        {stats.bins.map((count, idx) => {
          const pct = count === 0 ? 8 : Math.max(18, Math.round((count / stats.maxBin) * 100));
          const isRecent = idx >= 22;
          const barColor =
            count === 0
              ? 'bg-slate-800/80'
              : isRecent && stats.isSpike
              ? 'bg-amber-400'
              : isRecent
              ? 'bg-sky-400'
              : 'bg-sky-500/60';
          return (
            <div
              key={idx}
              title={`${stats.hourLabels[idx]} — ${count} melding${count === 1 ? '' : 'en'}`}
              className={`flex-1 rounded-t-[2px] transition-all ${barColor}`}
              style={{ height: `${pct}%` }}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[9px] text-slate-500 mt-1 tabular-nums">
        <span>-24u</span>
        <span>-12u</span>
        <span>Nu</span>
      </div>
    </div>
  );
};
