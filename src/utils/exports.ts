import * as XLSX from 'xlsx';
import {
  CATEGORY_META,
  PMESII_META,
  REGION_CONFIG,
  RELIABILITY_META,
  getItemPmesii,
  getItemReliability,
  getLanguageMeta,
  sanitizeExternalUrl,
} from '../data/osintConfig';
import type { MonitorSource, OsintItem, RegionId } from '../types/osint';

export function playAlertBeep(enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.14, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.34);
  } catch {
    // negeer als browser autoplay blokkeert
  }
}

export function buildSitrepText(
  items: OsintItem[],
  activeRegion: RegionId,
  format: 'detailed' | 'compact'
): string {
  const cfg = REGION_CONFIG[activeRegion] || REGION_CONFIG.all;
  const nowStr = new Date().toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' });

  const byCat: Record<string, OsintItem[]> = {
    ci: [],
    threat: [],
    incident: [],
    protest: [],
    security: [],
    news: [],
  };
  items.forEach((it) => {
    if (byCat[it.category]) byCat[it.category].push(it);
  });

  if (format === 'compact') {
    let out = `*SITREP — ${cfg.label.toUpperCase()}* (${nowStr})\n`;
    out += `Meldingen: ${items.length} | CI: ${byCat.ci.length} | Dreiging: ${byCat.threat.length} | Incident: ${byCat.incident.length}\n\n`;
    const priority = [...byCat.ci, ...byCat.threat, ...byCat.incident, ...byCat.protest, ...byCat.security].slice(0, 10);
    if (priority.length === 0) {
      out += '• Geen urgente meldingen in de huidige selectie.';
    } else {
      priority.forEach((it) => {
        const catLabel = CATEGORY_META[it.category]?.shortLabel || it.category;
        out += `• [${catLabel} · ${it.time}] ${it.location}: ${it.title}\n`;
      });
    }
    return out.trim();
  }

  let out = `SITUATIERAPPORT (SITREP) — ${cfg.label.toUpperCase()}\n`;
  out += `Gegenereerd op: ${nowStr} | Totaal meldingen: ${items.length}\n`;
  out += `====================================================\n\n`;

  const sections: Array<[string, string]> = [
    ['ci', '1. CONTRA-INLICHTINGEN & OPSEC (GPS / CYBER / SPIONAGE)'],
    ['threat', '2. DREIGINGEN & WAARSCHUWINGEN'],
    ['incident', '3. VEILIGHEIDSINCIDENTEN'],
    ['protest', '4. PROTESTEN & WEGBLOKKADES'],
    ['security', '5. MILITAIRE & VEILIGHEIDSONTWIKKELINGEN'],
    ['news', '6. OVERIG RELEVANT NIEUWS'],
  ];

  sections.forEach(([key, header]) => {
    const list = byCat[key] || [];
    out += `${header} (${list.length})\n`;
    if (list.length === 0) {
      out += `• Geen meldingen in deze categorie.\n\n`;
    } else {
      list.slice(0, 8).forEach((it) => {
        const srcs = (it.sources || ['Onbekend']).join(', ');
        const rel = RELIABILITY_META[getItemReliability(it)].short;
        const pmesii = getItemPmesii(it);
        const pmesiiLabel = PMESII_META[pmesii.primary].shortLabel;
        const langMeta = getLanguageMeta(it.origLang);
        const langNote = it.origLang && it.origLang !== 'nl' ? ` · Originele taal: ${langMeta.name} (${langMeta.code})` : '';
        out += `• [${it.date} ${it.time} · ${pmesiiLabel}] ${it.location}: ${it.title}\n`;
        out += `  (${rel}${langNote} — Bronnen: ${srcs})${it.url ? ` | ${it.url}` : ''}\n\n`;
      });
    }
  });

  return out.trim();
}

export function buildCiBriefingText(
  ciItems: OsintItem[],
  activeRegion: RegionId,
  format: 'detailed' | 'compact'
): string {
  const cfg = REGION_CONFIG[activeRegion] || REGION_CONFIG.all;
  const nowStr = new Date().toLocaleString('nl-NL', { dateStyle: 'short', timeStyle: 'short' });

  if (format === 'compact') {
    let out = `*CI / OPSEC BRIEFING — ${cfg.label.toUpperCase()}* (${nowStr})\n`;
    out += `Aantal CI-meldingen: ${ciItems.length}\n\n`;
    if (ciItems.length === 0) {
      out += '• Geen contra-inlichtingen meldingen in deze regio.';
    } else {
      ciItems.slice(0, 12).forEach((it, i) => {
        out += `${i + 1}. [${it.date} ${it.time}] ${it.location}: ${it.title}\n`;
      });
    }
    return out.trim();
  }

  let out = `CONTRA-INLICHTINGEN & OPSEC BRIEFING — ${cfg.label.toUpperCase()}\n`;
  out += `Gegenereerd op: ${nowStr} | Aantal CI-meldingen: ${ciItems.length}\n`;
  out += `============================================================\n\n`;

  if (ciItems.length === 0) {
    out += '• Geen contra-inlichtingen meldingen in deze regio.';
  } else {
    ciItems.forEach((it, i) => {
      const srcs = (it.sources || ['Onbekend']).join(', ');
      const rel = RELIABILITY_META[getItemReliability(it)].label;
      const langMeta = getLanguageMeta(it.origLang);
      const langNote = it.origLang && it.origLang !== 'nl' ? ` | Originele taal: ${langMeta.name} (${langMeta.code})` : '';
      out += `${i + 1}. [${it.date} ${it.time}] ${it.location} — ${it.title}\n`;
      out += `   Details: ${it.desc}\n`;
      out += `   Betrouwbaarheid: ${rel}${langNote} | Bronnen: ${srcs}${it.url ? ` | Link: ${it.url}` : ''}\n\n`;
    });
  }
  return out.trim();
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadOsintExcel(items: OsintItem[], activeRegion: RegionId): void {
  const rows = items.map((it) => {
    const langMeta = getLanguageMeta(it.origLang);
    const pmesii = getItemPmesii(it);
    return {
      'Land / Regio': (REGION_CONFIG[it.region] || REGION_CONFIG.all).label,
      Datum: it.date,
      Tijd: it.time,
      'PMESII (Primair)': PMESII_META[pmesii.primary].fullLabel,
      'PMESII-raakvlakken': pmesii.domains.map((d) => PMESII_META[d].shortLabel).join(', '),
      Locatie: it.location,
      'Incident / Melding': it.title,
      Categorie: (CATEGORY_META[it.category] || CATEGORY_META.news).label,
      Details: it.desc,
      'Originele taal': `${langMeta.name} (${langMeta.code})`,
      Betrouwbaarheid: RELIABILITY_META[getItemReliability(it)].label,
      Bronnen: (it.sources || []).join(', '),
      Bronlink: sanitizeExternalUrl(it.url),
      Breedtegraad: it.lat,
      Lengtegraad: it.lng,
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 12 },
    { wch: 10 },
    { wch: 26 },
    { wch: 24 },
    { wch: 28 },
    { wch: 48 },
    { wch: 18 },
    { wch: 52 },
    { wch: 18 },
    { wch: 24 },
    { wch: 32 },
    { wch: 36 },
    { wch: 11 },
    { wch: 11 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'OSINT Overzicht');
  XLSX.writeFile(wb, `OSINT_Dashboard_${activeRegion}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function downloadCiExcel(ciItems: OsintItem[], activeRegion: RegionId): void {
  const rows = ciItems.map((it) => {
    const langMeta = getLanguageMeta(it.origLang);
    return {
      'Land / Regio': (REGION_CONFIG[it.region] || REGION_CONFIG.all).label,
      Datum: it.date,
      Tijd: it.time,
      Locatie: it.location,
      'CI-melding': it.title,
      Details: it.desc,
      'Originele taal': `${langMeta.name} (${langMeta.code})`,
      Betrouwbaarheid: RELIABILITY_META[getItemReliability(it)].label,
      Bronnen: (it.sources || []).join(', '),
      Bronlink: sanitizeExternalUrl(it.url),
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 20 },
    { wch: 12 },
    { wch: 10 },
    { wch: 28 },
    { wch: 48 },
    { wch: 52 },
    { wch: 18 },
    { wch: 24 },
    { wch: 32 },
    { wch: 36 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Contra-Inlichtingen');
  XLSX.writeFile(wb, `OSINT_CI_${activeRegion}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function encodeCompactState(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeCompactState(str: string): unknown {
  let b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function buildShareableUrl(
  activeRegion: RegionId,
  teamRoom: string,
  sources: MonitorSource[],
  defaultSources: MonitorSource[],
  items: OsintItem[]
): string {
  const defaultUrls = new Set(defaultSources.map((x) => x.url));
  const extraSources = sources
    .filter((s) => s.active && !defaultUrls.has(s.url))
    .map((s) => [s.name, s.url, s.region, s.reliability || 'medium']);

  const customItems = items
    .filter((it) => it.isCustom)
    .slice(0, 10)
    .map((it) => [
      it.region,
      it.timestamp,
      it.date,
      it.time,
      it.category,
      it.location,
      it.lat,
      it.lng,
      it.title,
      it.desc,
      (it.sources || ['Team'])[0],
      it.url || '',
      it.reliability || 'medium',
    ]);

  const baseUrl = window.location.href.split('#')[0];
  const payload: Record<string, unknown> = {};
  if (activeRegion !== 'all') payload.r = activeRegion;
  if (teamRoom) payload.t = teamRoom;
  if (extraSources.length) payload.s = extraSources;
  if (customItems.length) payload.c = customItems;

  if (Object.keys(payload).length === 0) return baseUrl;
  return `${baseUrl}#s=${encodeCompactState(payload)}`;
}

export async function downloadStandaloneHtml(
  onNotify?: (text: string, tone?: 'info' | 'warn' | 'error') => void
): Promise<void> {
  try {
    if (typeof window !== 'undefined' && window.location.protocol !== 'file:') {
      const res = await fetch('/api/export/html');
      const ct = res.headers.get('content-type') || '';
      if (res.ok && ct.includes('text/html')) {
        const html = await res.text();
        if (html.includes('<div id="root"></div>') && html.length > 50_000) {
          downloadTextFile('index.html', html, 'text/html;charset=utf-8;');
          onNotify?.('Zelfstandig index.html gedownload — klaar om op GitHub Pages te plaatsen.');
          return;
        }
      }
    }
    onNotify?.('Je draait al vanaf de losse HTML-versie of de export is niet beschikbaar.', 'warn');
  } catch {
    onNotify?.('Downloaden van index.html is mislukt.', 'error');
  }
}

function escapePrintHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PrintableBriefingSection {
  heading: string;
  body?: string;
  bullets?: Array<{ label?: string; text: string; meta?: string }>;
}

export function printBriefingAsPdf(params: {
  title: string;
  subtitle: string;
  badge?: string;
  sections: PrintableBriefingSection[];
  footer?: string;
}): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  try {
    const nowStr = new Date().toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
    const sectionsHtml = params.sections
      .map((sec) => {
        const bodyHtml = sec.body
          ? `<p class="body-text">${escapePrintHtml(sec.body).replace(/\n/g, '<br/>')}</p>`
          : '';
        const bulletsHtml =
          sec.bullets && sec.bullets.length > 0
            ? `<ul class="bullet-list">${sec.bullets
                .map(
                  (b) =>
                    `<li>${b.label ? `<strong>${escapePrintHtml(b.label)}</strong> ` : ''}${escapePrintHtml(b.text)}${
                      b.meta ? `<div class="meta">${escapePrintHtml(b.meta)}</div>` : ''
                    }</li>`
                )
                .join('')}</ul>`
            : '';
        return `<section class="section"><h2>${escapePrintHtml(sec.heading)}</h2>${bodyHtml}${bulletsHtml}</section>`;
      })
      .join('');

    const html = `<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="utf-8" />
<title>${escapePrintHtml(params.title)}</title>
<style>
  @page { size: A4; margin: 16mm 15mm; }
  * { box-sizing: border-box; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Arial, sans-serif;
    color: #0f172a;
    background: #ffffff;
    font-size: 10.5pt;
    line-height: 1.48;
    margin: 0;
  }
  .header {
    border-bottom: 2px solid #0f172a;
    padding-bottom: 10px;
    margin-bottom: 16px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
  }
  .badge {
    display: inline-block;
    font-size: 8pt;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    padding: 2px 7px;
    border: 1px solid #0284c7;
    color: #0369a1;
    background: #f0f9ff;
    margin-bottom: 5px;
  }
  h1 {
    font-size: 16pt;
    line-height: 1.2;
    margin: 0 0 4px 0;
    color: #0f172a;
  }
  .subtitle {
    font-size: 9.2pt;
    color: #475569;
    margin: 0;
  }
  .timestamp {
    font-size: 8.5pt;
    color: #475569;
    text-align: right;
    white-space: nowrap;
  }
  .section {
    margin-bottom: 14px;
    page-break-inside: avoid;
  }
  h2 {
    font-size: 10.2pt;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #0f172a;
    border-bottom: 1px solid #cbd5e1;
    padding-bottom: 3px;
    margin: 0 0 7px 0;
  }
  .body-text {
    margin: 0 0 8px 0;
    color: #1e293b;
  }
  .bullet-list {
    margin: 0;
    padding-left: 18px;
  }
  .bullet-list li {
    margin-bottom: 6px;
    color: #0f172a;
  }
  .meta {
    font-size: 8.4pt;
    color: #475569;
    margin-top: 2px;
  }
  .footer {
    margin-top: 18px;
    padding-top: 8px;
    border-top: 1px solid #cbd5e1;
    font-size: 8pt;
    color: #64748b;
    display: flex;
    justify-content: space-between;
  }
</style>
</head>
<body>
  <header class="header">
    <div>
      ${params.badge ? `<div class="badge">${escapePrintHtml(params.badge)}</div>` : ''}
      <h1>${escapePrintHtml(params.title)}</h1>
      <p class="subtitle">${escapePrintHtml(params.subtitle)}</p>
    </div>
    <div class="timestamp">
      <strong>OSINT Briefing</strong><br/>
      ${escapePrintHtml(nowStr)}
    </div>
  </header>
  ${sectionsHtml}
  <footer class="footer">
    <span>${escapePrintHtml(params.footer || 'OSINT Veiligheidsdashboard — Open-bronnen samenvatting')}</span>
    <span>Verifieer kritieke meldingen via officiële kanalen</span>
  </footer>
</body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const cleanup = () => {
      try {
        iframe.remove();
      } catch {
        // negeer
      }
    };

    iframe.onload = () => {
      try {
        const win = iframe.contentWindow;
        if (!win) {
          cleanup();
          return;
        }
        win.focus();
        win.print();
        setTimeout(cleanup, 4000);
      } catch {
        cleanup();
      }
    };

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
    } else {
      iframe.srcdoc = html;
    }
    return true;
  } catch {
    return false;
  }
}


