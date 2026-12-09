import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { CATEGORY_META } from '../data/osintConfig';
import type { DossierMapPoint, ThemeMode } from '../types/osint';

interface IncidentMiniMapProps {
  points: DossierMapPoint[];
  theme: ThemeMode;
}

function escapeMiniHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const IncidentMiniMap: React.FC<IncidentMiniMapProps> = ({ points, theme }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: false,
    }).setView([33.88, 35.51], 6);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    const t = setTimeout(() => map.invalidateSize({ pan: false }), 150);

    return () => {
      clearTimeout(t);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current && map.hasLayer(tileRef.current)) {
      map.removeLayer(tileRef.current);
    }
    const url =
      theme === 'light'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    const layer = L.tileLayer(url, { minNativeZoom: 0, maxNativeZoom: 16, maxZoom: 18 });
    let switched = false;
    layer.on('tileerror', () => {
      if (switched || !mapRef.current) return;
      switched = true;
      if (tileRef.current && map.hasLayer(tileRef.current)) map.removeLayer(tileRef.current);
      const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 });
      osm.addTo(map);
      tileRef.current = osm;
    });
    layer.addTo(map);
    tileRef.current = layer;
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (points.length === 0) return;

    const bounds: [number, number][] = [];
    for (const pt of points) {
      bounds.push([pt.lat, pt.lng]);
      const meta = CATEGORY_META[pt.category] || CATEGORY_META.incident;
      const icon = L.divIcon({
        className: 'osint-pin-wrapper',
        html: `<div style="width:13px;height:13px;border-radius:9999px;background:${meta.color};border:2px solid #ffffff;box-shadow:0 0 8px ${meta.color};"></div>`,
        iconSize: [13, 13],
        iconAnchor: [6, 6],
      });
      const marker = L.marker([pt.lat, pt.lng], { icon });
      marker.bindTooltip(
        `<strong>${escapeMiniHtml(pt.location)}</strong> (${escapeMiniHtml(pt.time)})<br/><span class="osint-tooltip-sub">${escapeMiniHtml(pt.title)}</span>`,
        { direction: 'top', offset: [0, -7] }
      );
      marker.addTo(group);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 10, { animate: false });
    } else {
      map.fitBounds(L.latLngBounds(bounds), { padding: [26, 26], maxZoom: 11 });
    }
  }, [points]);

  return (
    <div
      ref={containerRef}
      className={`w-full h-52 rounded-md overflow-hidden border border-slate-800 ${
        theme === 'light' ? 'osint-map-light' : 'osint-map-dark'
      }`}
    />
  );
};
