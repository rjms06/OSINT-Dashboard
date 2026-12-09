import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  CloudRain,
  Compass,
  Crosshair,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  GripHorizontal,
  Languages,
  Layers,
  MapPin,
  Minus,
  Mountain,
  Navigation,
  Plus,
  Radio,
  Satellite,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Target,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  DUTCH_MAP_LABELS,
  MONITORED_ROUTES,
  NETWORK_ZONES,
  PMESII_META,
  REGION_CONFIG,
  RELIABILITY_META,
  distPointToSegmentKm,
  formatRelativeAge,
  getItemPmesii,
  getItemReliability,
  getLanguageMeta,
  haversineKm,
  sanitizeExternalUrl,
} from '../data/osintConfig';
import type {
  CategoryId,
  DossierMapPoint,
  MonitoredAsset,
  OsintItem,
  PmesiiDomain,
  RegionId,
  SpaceWeatherPayload,
  TeamHighlight,
  ThemeMode,
  WeatherPayload,
} from '../types/osint';
import { fetchSpaceWeatherWithFallback, fetchWeatherWithFallback } from '../utils/clientFallback';
import { OsintVerifyBar } from './OsintWidgets';

interface OsintMapProps {
  theme: ThemeMode;
  activeRegion: RegionId;
  visibleItems: OsintItem[];
  allItems: OsintItem[];
  selectedItem: OsintItem | null;
  categoryCounts: Record<'all' | CategoryId, number>;
  activeCategoryFilter: 'all' | CategoryId;
  onSelectCategoryFilter: (cat: 'all' | CategoryId) => void;
  activePmesiiFilter: 'all' | PmesiiDomain;
  onClearPmesiiFilter: () => void;
  onSelectItem: (id: string, panMap?: boolean) => void;
  onOpenDetail: (id: string) => void;
  onToggleHideItem: (id: string) => void;
  isSelectedHidden?: boolean;
  selectedTeamHighlight?: TeamHighlight;
  onFlagForTeam: (item: OsintItem) => void;
  onUpdateItemLocation: (id: string, lat: number, lng: number, label?: string) => void;
  lensOpenTrigger: number;
  panTrigger: number;
  onCenterToRegion: () => void;
  monitoredAssets?: MonitoredAsset[];
  onOpenAssetsModal?: () => void;
  focusCoordsTrigger?: { lat: number; lng: number; zoom?: number; seq: number } | null;
  dossierOverlay?: { query: string; points: DossierMapPoint[] } | null;
  onClearDossierOverlay?: () => void;
  mobileView?: 'overview' | 'map' | 'feed';
  mobileMapHeightPx?: number;
  onChangeMobileMapHeightPx?: (px: number) => void;
}

const CATEGORY_PRIORITY: Record<CategoryId, number> = {
  incident: 6,
  threat: 5,
  ci: 4,
  protest: 3,
  security: 2,
  news: 1,
};

function weatherCodeLabel(code?: number): string {
  if (code === undefined) return 'Weer';
  if (code === 0) return 'Helder';
  if (code === 1 || code === 2) return 'Licht bewolkt';
  if (code === 3) return 'Bewolkt';
  if (code === 45 || code === 48) return 'Mist';
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return 'Neerslag';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Sneeuw';
  if ([95, 96, 99].includes(code)) return 'Onweer';
  return 'Wisselend';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function OsintMap({
  theme,
  activeRegion,
  visibleItems,
  allItems,
  selectedItem,
  categoryCounts,
  activeCategoryFilter,
  onSelectCategoryFilter,
  activePmesiiFilter,
  onClearPmesiiFilter,
  onSelectItem,
  onOpenDetail,
  onToggleHideItem,
  isSelectedHidden = false,
  selectedTeamHighlight,
  onFlagForTeam,
  onUpdateItemLocation,
  lensOpenTrigger,
  panTrigger,
  onCenterToRegion,
  monitoredAssets = [],
  onOpenAssetsModal,
  focusCoordsTrigger,
  dossierOverlay,
  onClearDossierOverlay,
  mobileView = 'overview',
  mobileMapHeightPx = 260,
  onChangeMobileMapHeightPx,
}: OsintMapProps) {
  const mapViewportRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const baseTileRef = useRef<L.TileLayer | null>(null);
  const terrainTileRef = useRef<L.TileLayer | null>(null);
  const satelliteTileRef = useRef<L.TileLayer | null>(null);
  const radarTileRef = useRef<L.TileLayer | null>(null);
  const labelsLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const networkLayerRef = useRef<L.LayerGroup | null>(null);
  const spaceWeatherLayerRef = useRef<L.LayerGroup | null>(null);
  const assetsLayerRef = useRef<L.LayerGroup | null>(null);
  const dossierLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);

  const [layersPanelOpen, setLayersPanelOpen] = useState(false);
  const [routePanelOpen, setRoutePanelOpen] = useState(false);
  const [clusterListOpen, setClusterListOpen] = useState(false);
  const [lensPanelOpen, setLensPanelOpen] = useState(false);
  const [relocateArmed, setRelocateArmed] = useState(false);
  const [relocateLabel, setRelocateLabel] = useState('');
  const [mapZoom, setMapZoom] = useState<number>(REGION_CONFIG[activeRegion]?.zoom || 3);

  const [weatherEnabled, setWeatherEnabled] = useState(false);
  const [spaceWeatherEnabled, setSpaceWeatherEnabled] = useState(false);
  const [spaceWeatherData, setSpaceWeatherData] = useState<SpaceWeatherPayload | null>(null);
  const [spaceWeatherLoading, setSpaceWeatherLoading] = useState(false);
  const [assetsVisible, setAssetsVisible] = useState(true);
  const [terrainEnabled, setTerrainEnabled] = useState(false);
  const [satelliteEnabled, setSatelliteEnabled] = useState(false);
  const [networkEnabled, setNetworkEnabled] = useState(false);
  const [dutchLabelsEnabled, setDutchLabelsEnabled] = useState(true);
  const [mapReady, setMapReady] = useState(false);
  const [forecastExpanded, setForecastExpanded] = useState(false);
  const [weatherData, setWeatherData] = useState<WeatherPayload | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [routeKey, setRouteKey] = useState<string>('none');
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [pickPinArmed, setPickPinArmed] = useState(false);
  const [customPin, setCustomPin] = useState<[number, number] | null>(null);
  const [mapViewport, setMapViewport] = useState<{
    north: number;
    south: number;
    east: number;
    west: number;
    centerLat: number;
    centerLng: number;
  } | null>(null);
  const [bottomMode, setBottomMode] = useState<'viewport' | 'selected'>('viewport');

  const pickArmedRef = useRef(false);
  pickArmedRef.current = pickPinArmed;
  const relocateArmedRef = useRef(false);
  relocateArmedRef.current = relocateArmed;
  const relocateTargetRef = useRef<{ id: string; label: string } | null>(null);
  relocateTargetRef.current = selectedItem ? { id: selectedItem.id, label: relocateLabel } : null;
  const onUpdateItemLocRef = useRef(onUpdateItemLocation);
  onUpdateItemLocRef.current = onUpdateItemLocation;
  const onSelectItemRef = useRef(onSelectItem);
  onSelectItemRef.current = onSelectItem;
  const onOpenAssetsModalRef = useRef(onOpenAssetsModal);
  onOpenAssetsModalRef.current = onOpenAssetsModal;
  const selectedItemRef = useRef(selectedItem);
  selectedItemRef.current = selectedItem;
  const suppressAutoViewportRef = useRef(false);
  const forceViewportOnMoveRef = useRef(false);
  const mobileDragStartRef = useRef<{ y: number; height: number } | null>(null);

  useEffect(() => {
    const el = mapViewportRef.current;
    if (!el) return;
    el.style.setProperty('--mobile-map-h', `${mobileMapHeightPx}px`);
  }, [mobileMapHeightPx]);

  // Initialiseer Leaflet kaart eenmalig
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const cfg = REGION_CONFIG[activeRegion] || REGION_CONFIG.all;
    const map = L.map(container, {
      zoomControl: true,
      scrollWheelZoom: true,
      doubleClickZoom: true,
      touchZoom: true,
      boxZoom: true,
      dragging: true,
    }).setView(cfg.center, cfg.zoom);

    setMapZoom(cfg.zoom);

    labelsLayerRef.current = L.layerGroup().addTo(map);
    spaceWeatherLayerRef.current = L.layerGroup().addTo(map);
    networkLayerRef.current = L.layerGroup().addTo(map);
    assetsLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    dossierLayerRef.current = L.layerGroup().addTo(map);

    const syncViewportFromMap = (isUserMove: boolean) => {
      const b = map.getBounds();
      const c = map.getCenter();
      const vp = {
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
        centerLat: c.lat,
        centerLng: c.lng,
      };
      setMapViewport(vp);

      if (!isUserMove) return;

      if (suppressAutoViewportRef.current) {
        suppressAutoViewportRef.current = false;
        return;
      }

      if (forceViewportOnMoveRef.current) {
        forceViewportOnMoveRef.current = false;
        setBottomMode('viewport');
        return;
      }

      const sel = selectedItemRef.current;
      if (!sel) {
        setBottomMode('viewport');
        return;
      }

      const spanLng = vp.east - vp.west;
      const inLat = sel.lat >= vp.south && sel.lat <= vp.north;
      const inLng =
        spanLng >= 360 || (vp.west <= vp.east ? sel.lng >= vp.west && sel.lng <= vp.east : sel.lng >= vp.west || sel.lng <= vp.east);
      if (!inLat || !inLng) {
        setBottomMode('viewport');
      }
    };

    map.on('zoomend', () => {
      setMapZoom(map.getZoom());
    });

    map.on('moveend', () => {
      syncViewportFromMap(true);
    });

    syncViewportFromMap(false);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (relocateArmedRef.current && relocateTargetRef.current) {
        relocateArmedRef.current = false;
        setRelocateArmed(false);
        map.getContainer().style.cursor = '';
        onUpdateItemLocRef.current(
          relocateTargetRef.current.id,
          e.latlng.lat,
          e.latlng.lng,
          relocateTargetRef.current.label
        );
        return;
      }
      if (!pickArmedRef.current) return;
      pickArmedRef.current = false;
      setPickPinArmed(false);
      map.getContainer().style.cursor = '';
      const coords: [number, number] = [Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5))];
      setCustomPin(coords);
      setRouteKey('custom_pin');
    });

    mapInstanceRef.current = map;
    setMapReady(true);

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
    });
    ro.observe(container);

    map.whenReady(() => {
      map.invalidateSize({ pan: false });
    });
    const t1 = setTimeout(() => map.invalidateSize({ pan: false }), 150);
    const t2 = setTimeout(() => map.invalidateSize({ pan: false }), 450);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      ro.disconnect();
      setMapReady(false);
      map.remove();
      mapInstanceRef.current = null;
      baseTileRef.current = null;
      terrainTileRef.current = null;
      satelliteTileRef.current = null;
      radarTileRef.current = null;
      labelsLayerRef.current = null;
      spaceWeatherLayerRef.current = null;
      markersLayerRef.current = null;
      networkLayerRef.current = null;
      assetsLayerRef.current = null;
      dossierLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Regio-wijziging verplaatst kaart en schakelt paneel direct op actueel in beeld
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    const cfg = REGION_CONFIG[activeRegion] || REGION_CONFIG.all;
    forceViewportOnMoveRef.current = true;
    setBottomMode('viewport');
    map.setView(cfg.center, cfg.zoom, { animate: true, duration: 0.35 });
  }, [activeRegion, mapReady]);

  // Centreer naar geselecteerd item wanneer expliciet aangeklikt in de tijdlijn
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedItem || panTrigger === 0) return;
    suppressAutoViewportRef.current = true;
    setBottomMode('selected');
    map.setView([selectedItem.lat, selectedItem.lng], Math.max(map.getZoom(), 9), { animate: true, duration: 0.35 });
  }, [panTrigger, selectedItem]);

  // Focus naar specifieke coördinaten (bijv. vanuit Mijn Objecten / Geofence modal)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady || !focusCoordsTrigger) return;
    forceViewportOnMoveRef.current = true;
    setBottomMode('viewport');
    map.setView([focusCoordsTrigger.lat, focusCoordsTrigger.lng], focusCoordsTrigger.zoom ?? 12, {
      animate: true,
      duration: 0.35,
    });
  }, [focusCoordsTrigger, mapReady]);

  // Open Google Lens paneel wanneer vanuit tijdlijn of CI gevraagd
  useEffect(() => {
    if (lensOpenTrigger > 0) {
      setBottomMode('selected');
      setLensPanelOpen(true);
    }
  }, [lensOpenTrigger]);

  // Reset relocate label wanneer een ander item geselecteerd wordt
  useEffect(() => {
    setRelocateArmed(false);
    setRelocateLabel('');
  }, [selectedItem?.id]);

  // Cursor tijdens Prik Punt- of Herlocatie-modus
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.getContainer().style.cursor = pickPinArmed || relocateArmed ? 'crosshair' : '';
  }, [pickPinArmed, relocateArmed]);

  // Sluit zwevende kaartpopovers met Escape
  useEffect(() => {
    if (!layersPanelOpen && !routePanelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLayersPanelOpen(false);
        setRoutePanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [layersPanelOpen, routePanelOpen]);

  // Groepeer meldingen per locatie-coördinaat
  const locationGroups = useMemo(() => {
    const groups = new Map<string, OsintItem[]>();
    const sorted = [...visibleItems].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    for (const item of sorted) {
      const key = `${Number(item.lat).toFixed(3)},${Number(item.lng).toFixed(3)}`;
      const arr = groups.get(key);
      if (arr) {
        arr.push(item);
      } else {
        groups.set(key, [item]);
      }
    }
    return groups;
  }, [visibleItems]);

  // Alle meldingen op de exacte locatie van het geselecteerde item
  const selectedLocationItems = useMemo(() => {
    if (!selectedItem) return [];
    const key = `${Number(selectedItem.lat).toFixed(3)},${Number(selectedItem.lng).toFixed(3)}`;
    return locationGroups.get(key) || [selectedItem];
  }, [locationGroups, selectedItem]);

  // Render markers: geclusterd op overzichtsniveau, maar netjes uitgespreid per melding bij inzoomen
  useEffect(() => {
    const map = mapInstanceRef.current;
    const groupLayer = markersLayerRef.current;
    if (!map || !groupLayer || !mapReady) return;

    groupLayer.clearLayers();
    const shouldSpread = mapZoom >= 8;

    locationGroups.forEach((groupItems) => {
      const lead = groupItems[0];
      if (!lead) return;

      const count = groupItems.length;
      const baseLat = Number(lead.lat);
      const baseLng = Number(lead.lng);

      // Bij ingezoomde kaart (zoom >= 8) splitsen we tot 12 meldingen netjes uit in een raster rondom het ankerpunt
      if (count > 1 && shouldSpread && count <= 12) {
        const cols = Math.ceil(Math.sqrt(count));
        const rows = Math.ceil(count / cols);
        const stepDeg = 0.0055 * Math.pow(2, Math.max(0, 11 - mapZoom));

        groupItems.forEach((it, idx) => {
          const r = Math.floor(idx / cols);
          const c = idx % cols;
          const dLat = (r - (rows - 1) / 2) * stepDeg;
          const dLng = (c - (cols - 1) / 2) * stepDeg * 1.25;
          const pinLat = baseLat + dLat;
          const pinLng = baseLng + dLng;
          const isSel = it.id === selectedItem?.id;
          const meta = CATEGORY_META[it.category] || CATEGORY_META.news;
          const isRegional = it.locationPrecision === 'regional';

          L.polyline(
            [
              [baseLat, baseLng],
              [pinLat, pinLng],
            ],
            {
              color: '#475569',
              weight: 1,
              opacity: 0.55,
              dashArray: '2, 3',
            }
          ).addTo(groupLayer);

          const icon = L.divIcon({
            className: 'osint-pin-wrapper',
            html: `<div class="osint-pin-single ${isSel ? 'is-selected' : ''} ${isRegional ? 'is-regional' : ''}" style="background:${meta.color}"></div>`,
            iconSize: [14, 14],
            iconAnchor: [7, 7],
          });

          const m = L.marker([pinLat, pinLng], {
            icon,
            zIndexOffset: isSel ? 900 : (CATEGORY_PRIORITY[it.category] || 1) * 50,
          });
          const precTag = isRegional ? ' (~regio)' : '';
          m.bindTooltip(
            `<strong>${escapeHtml(it.location)}${precTag}</strong><br/><span class="osint-tooltip-sub">${escapeHtml(it.title)}</span>`,
            { direction: 'top', offset: [0, -8] }
          );
          m.on('click', () => {
            suppressAutoViewportRef.current = true;
            setBottomMode('selected');
            onSelectItemRef.current(it.id, false);
            setClusterListOpen(false);
          });
          m.addTo(groupLayer);
        });
        return;
      }

      const isSel = groupItems.some((it) => it.id === selectedItem?.id);

      let dominantCat: CategoryId = lead.category;
      let bestPrio = CATEGORY_PRIORITY[lead.category] || 1;
      for (const it of groupItems) {
        const p = CATEGORY_PRIORITY[it.category] || 1;
        if (p > bestPrio) {
          bestPrio = p;
          dominantCat = it.category;
        }
      }
      const meta = CATEGORY_META[dominantCat] || CATEGORY_META.news;
      const isRegionalLead = groupItems.every((it) => it.locationPrecision === 'regional');

      const iconHtml =
        count > 1
          ? `<div class="osint-pin-cluster ${isSel ? 'is-selected' : ''}" style="background:${meta.color}">${count}</div>`
          : `<div class="osint-pin-single ${isSel ? 'is-selected' : ''} ${isRegionalLead ? 'is-regional' : ''}" style="background:${meta.color}"></div>`;

      const icon = L.divIcon({
        className: 'osint-pin-wrapper',
        html: iconHtml,
        iconSize: count > 1 ? [28, 28] : [14, 14],
        iconAnchor: count > 1 ? [14, 14] : [7, 7],
      });

      const marker = L.marker([baseLat, baseLng], {
        icon,
        zIndexOffset: isSel ? 800 : bestPrio * 50,
      });

      const precTag = isRegionalLead ? ' (~regio)' : '';
      const tooltipHtml =
        count > 1
          ? `<strong>${escapeHtml(lead.location)}${precTag}</strong> (${count} meldingen · klik of zoom in)<br/><span class="osint-tooltip-sub">${escapeHtml(lead.title)}</span>`
          : `<strong>${escapeHtml(lead.location)}${precTag}</strong><br/><span class="osint-tooltip-sub">${escapeHtml(lead.title)}</span>`;

      marker.bindTooltip(tooltipHtml, { direction: 'top', offset: [0, -8] });
      marker.on('click', () => {
        suppressAutoViewportRef.current = true;
        setBottomMode('selected');
        onSelectItemRef.current(lead.id, false);
        if (count > 1 && map.getZoom() < 8 && count <= 12) {
          map.setView([baseLat, baseLng], 9, { animate: true, duration: 0.35 });
        } else {
          setClusterListOpen(count > 1);
        }
      });
      marker.addTo(groupLayer);
    });
  }, [locationGroups, selectedItem?.id, mapZoom, mapReady]);

  // Basiskaart zonder API-sleutel: Esri Donker/Licht -> OSM fallback, plus Satelliet & Terreinlaag
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    const tilePane = map.getPane('tilePane');

    const removeBase = () => {
      if (baseTileRef.current && map.hasLayer(baseTileRef.current)) {
        try {
          map.removeLayer(baseTileRef.current);
        } catch {
          // negeer
        }
      }
      baseTileRef.current = null;
    };

    const removeTerrain = () => {
      if (terrainTileRef.current && map.hasLayer(terrainTileRef.current)) {
        try {
          map.removeLayer(terrainTileRef.current);
        } catch {
          // negeer
        }
      }
    };

    const removeSatellite = () => {
      if (satelliteTileRef.current && map.hasLayer(satelliteTileRef.current)) {
        try {
          map.removeLayer(satelliteTileRef.current);
        } catch {
          // negeer
        }
      }
    };

    if (satelliteEnabled) {
      if (map.getZoom() > 17) map.setZoom(17);
      removeBase();
      removeTerrain();
      if (!satelliteTileRef.current) {
        satelliteTileRef.current = L.tileLayer(
          'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
          {
            minNativeZoom: 0,
            maxNativeZoom: 17,
            maxZoom: 19,
            attribution: '&copy; Esri World Imagery',
          }
        );
      }
      if (!map.hasLayer(satelliteTileRef.current)) {
        satelliteTileRef.current.addTo(map);
      }
      if (tilePane) {
        tilePane.classList.remove('base-dark-tiles', 'base-light-tiles', 'osm-fallback-tiles', 'terrain-tiles');
        tilePane.classList.add('satellite-tiles');
      }
      return;
    }
    removeSatellite();

    if (terrainEnabled) {
      if (map.getZoom() > 15) map.setZoom(15);
      removeBase();
      if (!terrainTileRef.current) {
        terrainTileRef.current = L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
          minNativeZoom: 0,
          maxNativeZoom: 15,
          maxZoom: 19,
          attribution: '&copy; OpenTopoMap (SRTM)',
        });
      }
      if (!map.hasLayer(terrainTileRef.current)) {
        terrainTileRef.current.addTo(map);
      }
      if (tilePane) {
        tilePane.classList.remove('base-dark-tiles', 'base-light-tiles', 'osm-fallback-tiles', 'satellite-tiles');
        tilePane.classList.add('terrain-tiles');
      }
      return;
    }
    removeTerrain();
    removeBase();

    const esriUrl =
      theme === 'light'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'
        : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}';

    let switchedToOsm = false;
    let errorHits = 0;

    const esriLayer = L.tileLayer(esriUrl, {
      attribution: '&copy; Esri',
      minNativeZoom: 0,
      maxNativeZoom: 16,
      maxZoom: 19,
    });

    const switchToOsmFallback = () => {
      if (switchedToOsm || !mapInstanceRef.current) return;
      switchedToOsm = true;
      removeBase();
      const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        minNativeZoom: 0,
        maxNativeZoom: 19,
        maxZoom: 19,
      });
      baseTileRef.current = osmLayer;
      osmLayer.addTo(map);
      if (tilePane) {
        tilePane.classList.remove('base-dark-tiles', 'base-light-tiles', 'terrain-tiles', 'satellite-tiles');
        if (theme === 'dark') tilePane.classList.add('osm-fallback-tiles');
        else tilePane.classList.add('base-light-tiles');
      }
    };

    esriLayer.on('tileerror', () => {
      errorHits++;
      if (errorHits >= 2) {
        switchToOsmFallback();
      }
    });

    esriLayer.once('load', () => {
      map.invalidateSize({ pan: false });
    });

    esriLayer.addTo(map);
    baseTileRef.current = esriLayer;

    if (tilePane) {
      tilePane.classList.remove('terrain-tiles', 'satellite-tiles', 'base-dark-tiles', 'base-light-tiles', 'osm-fallback-tiles');
      tilePane.classList.add(theme === 'light' ? 'base-light-tiles' : 'base-dark-tiles');
    }
  }, [mapReady, terrainEnabled, satelliteEnabled, theme]);

  // Nederlandse cartografische plaatsnamen-overlay (vervangt onleesbaar lokaal schrift)
  useEffect(() => {
    const group = labelsLayerRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!dutchLabelsEnabled) return;

    for (const lbl of DUTCH_MAP_LABELS) {
      if (mapZoom < lbl.minZoom) continue;
      if (lbl.maxZoom !== undefined && mapZoom > lbl.maxZoom) continue;
      const icon = L.divIcon({
        className: 'osint-map-label-wrapper',
        html: `<div class="osint-map-label osint-map-label--${lbl.kind}">${escapeHtml(lbl.name)}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });
      L.marker([lbl.lat, lbl.lng], {
        icon,
        interactive: false,
        keyboard: false,
        zIndexOffset: lbl.kind === 'country' ? -200 : -100,
      }).addTo(group);
    }
  }, [mapReady, dutchLabelsEnabled, mapZoom, theme]);

  // Netwerkdekking & EW-jamming zones aan/uit
  useEffect(() => {
    const group = networkLayerRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!networkEnabled) return;

    NETWORK_ZONES.forEach((z) => {
      const circle = L.circle([z.lat, z.lng], {
        radius: z.radiusMeters,
        color: z.color,
        fillColor: z.color,
        fillOpacity: 0.14,
        weight: 1.5,
        dashArray: '5, 5',
      });
      circle.bindTooltip(z.label, { sticky: true });
      circle.addTo(group);
    });
  }, [networkEnabled, mapReady]);

  // Live Space Weather (NOAA SWPC) ophalen wanneer kaartlaag actief is
  useEffect(() => {
    if (!spaceWeatherEnabled) return;
    let cancelled = false;

    const loadSpaceWeather = async () => {
      setSpaceWeatherLoading(true);
      try {
        const data = await fetchSpaceWeatherWithFallback();
        if (!cancelled && data) setSpaceWeatherData(data);
      } finally {
        if (!cancelled) setSpaceWeatherLoading(false);
      }
    };

    void loadSpaceWeather();
    const timer = window.setInterval(() => void loadSpaceWeather(), 10 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [spaceWeatherEnabled]);

  // Space Weather kaartlaag tekenen (Geomagnetische GNSS-scintillatieband + Dagzijde HF Radio Blackout)
  useEffect(() => {
    const group = spaceWeatherLayerRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!spaceWeatherEnabled || !spaceWeatherData) return;

    const sw = spaceWeatherData;
    const bandColor =
      sw.gScale >= 3 || sw.kpIndex >= 7
        ? '#ef4444'
        : sw.gScale >= 1 || sw.kpIndex >= 5
        ? '#f97316'
        : sw.kpIndex >= 4
        ? '#f59e0b'
        : '#10b981';

    const bandFillOpacity = sw.gScale >= 2 || sw.kpIndex >= 6 ? 0.2 : sw.kpIndex >= 4 ? 0.14 : 0.08;
    const northBand = L.rectangle(
      [
        [sw.auroraMinLat, -180],
        [85, 180],
      ],
      {
        color: bandColor,
        fillColor: bandColor,
        fillOpacity: bandFillOpacity,
        weight: 1.5,
        dashArray: '6, 4',
      }
    );
    northBand.bindTooltip(
      `<strong>Space Weather · Geomagnetische GNSS-zone (≥ ${sw.auroraMinLat}°N)</strong><br/>Kp ${sw.kpIndex.toFixed(1)} · G${sw.gScale} (${escapeHtml(sw.gText)})<br/>${escapeHtml(sw.impactSummary)}`,
      { sticky: true }
    );
    northBand.addTo(group);

    // Subsolaire dagzijde HF Radio (D-RAP) indicator & Radio Blackout footprint bij R >= 1
    const hfColor = sw.rScale >= 3 ? '#ef4444' : sw.rScale >= 1 ? '#f97316' : '#eab308';
    const hfRadiusMeters = sw.rScale >= 3 ? 4_500_000 : sw.rScale >= 2 ? 3_500_000 : sw.rScale >= 1 ? 2_500_000 : 1_200_000;
    const subsolarCircle = L.circle([sw.subsolarLat, sw.subsolarLng], {
      radius: hfRadiusMeters,
      color: hfColor,
      fillColor: hfColor,
      fillOpacity: sw.rScale >= 1 ? 0.18 : 0.06,
      weight: sw.rScale >= 1 ? 2 : 1,
      dashArray: sw.rScale >= 1 ? undefined : '4, 6',
    });
    subsolarCircle.bindTooltip(
      `<strong>Dagzijde HF-radiozone (R${sw.rScale} · ${escapeHtml(sw.rText)})</strong><br/>Zonnestand: ${sw.subsolarLat.toFixed(1)}°, ${sw.subsolarLng.toFixed(1)}°<br/>${
        sw.rScale >= 1
          ? 'Actieve zonnevlam-absorptie: kans op HF-radioverstoring aan de dagzijde.'
          : 'Geen actieve HF-radioblackout (R0). Dit markeert het centrum van de verlichte dagzijde.'
      }`,
      { sticky: true }
    );
    subsolarCircle.addTo(group);

    const sunIcon = L.divIcon({
      className: 'osint-pin-wrapper',
      html: `<div style="width:14px;height:14px;border-radius:9999px;background:${hfColor};border:2px solid #fff;box-shadow:0 0 10px ${hfColor};"></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    L.marker([sw.subsolarLat, sw.subsolarLng], { icon: sunIcon, interactive: false, zIndexOffset: 200 }).addTo(group);
  }, [spaceWeatherEnabled, spaceWeatherData, mapReady]);

  // Mijn Objecten & Geofences laag
  useEffect(() => {
    const group = assetsLayerRef.current;
    if (!group || !mapReady) return;
    group.clearLayers();
    if (!assetsVisible || monitoredAssets.length === 0) return;

    const cutoff24h = Date.now() - 24 * 3_600_000;
    for (const asset of monitoredAssets) {
      const hits = allItems
        .filter(
          (it) =>
            it.category !== 'news' &&
            (it.timestamp || 0) >= cutoff24h &&
            haversineKm(asset.lat, asset.lng, it.lat, it.lng) <= asset.radiusKm
        )
        .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      const isAlert = hits.length > 0;
      const ringColor = isAlert ? '#ef4444' : '#38bdf8';
      const latestTitle = hits[0]?.title ? `<br/><span class="osint-tooltip-sub">${escapeHtml(hits[0].title)}</span>` : '';

      const circle = L.circle([asset.lat, asset.lng], {
        radius: asset.radiusKm * 1000,
        color: ringColor,
        fillColor: ringColor,
        fillOpacity: isAlert ? 0.16 : 0.08,
        weight: isAlert ? 2 : 1.5,
        dashArray: isAlert ? '4, 4' : '6, 5',
      });
      circle.bindTooltip(
        `<strong>${escapeHtml(asset.name)}</strong> (Geofence ${asset.radiusKm} km)<br/>${
          isAlert
            ? `<span style="color:#fca5a5">${hits.length} actieve melding(en) binnen straal (24u) · klik voor inhoud</span>${latestTitle}`
            : 'Geen incidenten binnen geofence (24u) · klik om te beheren'
        }`,
        { sticky: true }
      );
      circle.on('click', () => {
        onOpenAssetsModalRef.current?.();
      });
      circle.addTo(group);

      const icon = L.divIcon({
        className: 'osint-pin-wrapper',
        html: `<div style="width:16px;height:16px;transform:rotate(45deg);background:${ringColor};border:2px solid #ffffff;box-shadow:0 0 8px ${ringColor};border-radius:3px;"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      const marker = L.marker([asset.lat, asset.lng], { icon, zIndexOffset: 700 });
      marker.bindTooltip(
        `<strong>${escapeHtml(asset.name)}</strong> · ${asset.radiusKm} km${
          isAlert ? `<br/><span style="color:#fca5a5">${hits.length} actieve melding(en) · klik voor details</span>` : ''
        }${asset.note ? `<br/><span class="osint-tooltip-sub">${escapeHtml(asset.note)}</span>` : ''}`,
        { direction: 'top', offset: [0, -10] }
      );
      marker.on('click', () => {
        onOpenAssetsModalRef.current?.();
      });
      marker.addTo(group);
    }
  }, [monitoredAssets, assetsVisible, allItems, mapReady]);

  // Dossier-overlay punten vanuit Incident Onderzoeker ("Toon op hoofdkaart")
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = dossierLayerRef.current;
    if (!map || !group || !mapReady) return;
    group.clearLayers();
    if (!dossierOverlay || dossierOverlay.points.length === 0) return;

    const bounds: [number, number][] = [];
    for (const pt of dossierOverlay.points) {
      bounds.push([pt.lat, pt.lng]);
      const icon = L.divIcon({
        className: 'osint-pin-wrapper',
        html: `<div style="width:16px;height:16px;border-radius:9999px;background:#a855f7;border:2.5px solid #ffffff;box-shadow:0 0 10px #a855f7;"></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      const m = L.marker([pt.lat, pt.lng], { icon, zIndexOffset: 880 });
      m.bindTooltip(
        `<strong>Dossier · ${escapeHtml(pt.location)}</strong> (${escapeHtml(pt.date)} ${escapeHtml(pt.time)})<br/><span class="osint-tooltip-sub">${escapeHtml(pt.title)}</span>`,
        { direction: 'top', offset: [0, -8] }
      );
      m.addTo(group);
    }

    if (bounds.length === 1) {
      map.setView(bounds[0], 11, { animate: true });
    } else if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [55, 55], maxZoom: 11 });
    }
  }, [dossierOverlay, mapReady]);

  // Actueel Weer & Buienradar via backend
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!weatherEnabled) {
      if (radarTileRef.current && map && map.hasLayer(radarTileRef.current)) {
        map.removeLayer(radarTileRef.current);
      }
      radarTileRef.current = null;
      setForecastExpanded(false);
      return;
    }

    let cancelled = false;
    const loadWeather = async () => {
      setWeatherLoading(true);
      const c = map ? map.getCenter() : { lat: 33.88, lng: 35.51 };
      try {
        const payload = await fetchWeatherWithFallback(c.lat, c.lng);
        if (cancelled) return;
        setWeatherData(payload);

        if (payload.radarPath && map) {
          if (radarTileRef.current && map.hasLayer(radarTileRef.current)) {
            map.removeLayer(radarTileRef.current);
          }
          radarTileRef.current = L.tileLayer(
            `https://tilecache.rainviewer.com${payload.radarPath}/256/{z}/{x}/{y}/2/1_1.png`,
            {
              opacity: 0.6,
              minNativeZoom: 0,
              maxNativeZoom: 7,
              maxZoom: 19,
              zIndex: 400,
            }
          ).addTo(map);
        }
      } catch {
        if (!cancelled) setWeatherData(null);
      } finally {
        if (!cancelled) setWeatherLoading(false);
      }
    };

    loadWeather();
    return () => {
      cancelled = true;
    };
  }, [weatherEnabled, activeRegion, panTrigger]);

  // Route- en straalcheck berekenen & tekenen
  const routeAnalysis = useMemo(() => {
    if (routeKey === 'custom_pin') {
      if (!customPin) {
        return {
          targetLabel: '',
          hits: [] as OsintItem[],
          mode: 'prompt-pin' as const,
        };
      }
      const hits = allItems.filter(
        (it) => it.category !== 'news' && haversineKm(customPin[0], customPin[1], it.lat, it.lng) <= radiusKm
      );
      return {
        targetLabel: 'gekozen kaartpunt',
        hits,
        mode: 'active' as const,
      };
    }

    const route = MONITORED_ROUTES.find((r) => r.id === routeKey);
    if (!route) {
      return {
        targetLabel: '',
        hits: [] as OsintItem[],
        mode: 'idle' as const,
      };
    }

    const hits = allItems.filter((it) => {
      if (it.category === 'news') return false;
      for (let i = 0; i < route.points.length - 1; i++) {
        const [a1, a2] = route.points[i];
        const [b1, b2] = route.points[i + 1];
        if (distPointToSegmentKm(it.lat, it.lng, a1, a2, b1, b2) <= radiusKm) return true;
      }
      return false;
    });

    return {
      targetLabel: route.name,
      hits,
      mode: 'active' as const,
      route,
    };
  }, [routeKey, customPin, radiusKm, allItems]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = routeLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (routeKey === 'custom_pin' && customPin) {
      L.circle(customPin, {
        radius: radiusKm * 1000,
        color: '#38bdf8',
        fillColor: '#38bdf8',
        fillOpacity: 0.14,
        weight: 2,
      }).addTo(group);
      L.circleMarker(customPin, {
        radius: 5,
        color: '#ffffff',
        fillColor: '#38bdf8',
        fillOpacity: 1,
        weight: 2,
      }).addTo(group);
      map.setView(customPin, Math.max(map.getZoom(), 11), { animate: true });
      return;
    }

    const route = MONITORED_ROUTES.find((r) => r.id === routeKey);
    if (route) {
      const polyline = L.polyline(route.points, {
        color: '#38bdf8',
        weight: 4,
        opacity: 0.85,
        dashArray: '6, 6',
      }).addTo(group);
      map.fitBounds(polyline.getBounds(), { padding: [45, 45] });
    }
  }, [routeKey, customPin, radiusKm, mapReady]);

  const regionLabel = (REGION_CONFIG[activeRegion] || REGION_CONFIG.all).shortLabel;
  const selMeta = selectedItem ? CATEGORY_META[selectedItem.category] || CATEGORY_META.news : null;
  const selPmesii = selectedItem ? getItemPmesii(selectedItem) : null;
  const selPmesiiMeta = selPmesii ? PMESII_META[selPmesii.primary] : null;
  const selSafeUrl = selectedItem ? sanitizeExternalUrl(selectedItem.url) : '';
  const selRel = selectedItem ? RELIABILITY_META[getItemReliability(selectedItem)] : null;
  const selLang = selectedItem ? getLanguageMeta(selectedItem.origLang || 'nl') : null;
  const activeLayerCount =
    (weatherEnabled ? 1 : 0) +
    (spaceWeatherEnabled ? 1 : 0) +
    (terrainEnabled ? 1 : 0) +
    (satelliteEnabled ? 1 : 0) +
    (networkEnabled ? 1 : 0) +
    (assetsVisible && monitoredAssets.length > 0 ? 1 : 0);

  // Razendsnelle, locatie-volgende lijst van actuele berichten voor het huidige kaartbeeld (<1ms)
  const viewportFeed = useMemo(() => {
    const pool = visibleItems.length > 0 ? visibleItems : allItems;
    if (!mapViewport) {
      const top = [...pool].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0)).slice(0, 15);
      return {
        isFallbackNearest: false,
        totalInBounds: pool.length,
        entries: top.map((item) => ({ item, distanceKm: null as number | null })),
        placeSummary: regionLabel,
      };
    }

    const { north, south, east, west, centerLat, centerLng } = mapViewport;
    const spanLng = east - west;
    const inBounds = pool
      .filter((it) => {
        if (!Number.isFinite(it.lat) || !Number.isFinite(it.lng)) return false;
        const inLat = it.lat >= south && it.lat <= north;
        const inLng =
          spanLng >= 360 ||
          (west <= east ? it.lng >= west && it.lng <= east : it.lng >= west || it.lng <= east);
        return inLat && inLng;
      })
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    if (inBounds.length > 0) {
      const topPlaces: string[] = [];
      for (const it of inBounds) {
        const loc = (it.location || '').trim();
        if (loc && !topPlaces.includes(loc)) {
          topPlaces.push(loc);
          if (topPlaces.length >= 2) break;
        }
      }
      return {
        isFallbackNearest: false,
        totalInBounds: inBounds.length,
        entries: inBounds.slice(0, 18).map((item) => ({ item, distanceKm: null as number | null })),
        placeSummary: topPlaces.length > 0 ? topPlaces.join(' · ') : regionLabel,
      };
    }

    // Geen exacte marker in dit ingezoomde kader -> toon direct de dichtstbijzijnde actuele meldingen met km-afstand
    const nearest = pool
      .filter((it) => Number.isFinite(it.lat) && Number.isFinite(it.lng))
      .map((item) => ({
        item,
        distanceKm: Math.round(haversineKm(centerLat, centerLng, item.lat, item.lng)),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm || (b.item.timestamp || 0) - (a.item.timestamp || 0))
      .slice(0, 8);

    return {
      isFallbackNearest: true,
      totalInBounds: 0,
      entries: nearest,
      placeSummary: `${centerLat.toFixed(2)}°, ${centerLng.toFixed(2)}°`,
    };
  }, [visibleItems, allItems, mapViewport, regionLabel]);

  const effectiveBottomMode: 'viewport' | 'selected' =
    bottomMode === 'selected' && selectedItem ? 'selected' : 'viewport';

  return (
    <section
      className={`${
        mobileView === 'feed' ? 'hidden lg:flex' : 'flex'
      } flex-col w-full lg:w-[var(--map-width,50%)] lg:min-w-[300px] shrink-0 lg:min-h-0 lg:h-full bg-[#070B14] border-b lg:border-b-0 border-slate-800/80 overflow-hidden`}
    >
      {/* Tactische Kaartviewport (formaat vrij instelbaar door gebruiker) */}
      <div
        ref={mapViewportRef}
        className={`relative w-full ${
          mobileView === 'map' ? 'h-[400px] sm:h-[450px]' : 'h-[var(--mobile-map-h,260px)]'
        } lg:h-auto lg:flex-1 lg:min-h-[280px] ${
          theme === 'light' ? 'osint-map-light' : 'osint-map-dark'
        }`}
      >
        <div ref={mapContainerRef} className="absolute inset-0 z-0" />

        {/* Linksboven: Strakke Regio & Cluster HUD */}
        <div className="pointer-events-none absolute top-3 left-13 z-[500] flex flex-wrap items-center gap-2">
          <div className="pointer-events-auto flex items-center gap-2 bg-[#0B1120]/90 backdrop-blur-md border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 shadow-lg">
            <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="font-semibold text-slate-100 whitespace-nowrap">{regionLabel}</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono tabular-nums text-slate-300 whitespace-nowrap">
              {locationGroups.size} locaties / {visibleItems.length} meldingen
            </span>
            <button
              type="button"
              onClick={onCenterToRegion}
              title="Kaart opnieuw centreren op actieve regio"
              className="ml-0.5 p-1 rounded hover:bg-slate-800 text-sky-400 hover:text-sky-300 cursor-pointer transition-colors"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
          </div>

          {activePmesiiFilter !== 'all' && (
            <div className="pointer-events-auto flex items-center gap-1.5 bg-[#0B1120]/95 backdrop-blur-md border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs shadow-lg">
              <span className={`w-2 h-2 rounded-full ${PMESII_META[activePmesiiFilter].dotClass}`} />
              <span className={`font-semibold ${PMESII_META[activePmesiiFilter].textClass}`}>
                {PMESII_META[activePmesiiFilter].shortLabel}
              </span>
              <button
                type="button"
                onClick={onClearPmesiiFilter}
                title="Wis PMESII-filter"
                className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {dossierOverlay && dossierOverlay.points.length > 0 && (
            <div className="pointer-events-auto flex items-center gap-1.5 bg-purple-950/95 border border-purple-500/70 text-purple-100 rounded-lg px-2.5 py-1.5 text-xs shadow-lg">
              <span className="w-2 h-2 rounded-full bg-purple-400" />
              <span className="font-semibold truncate max-w-[180px]">Dossier: {dossierOverlay.query}</span>
              <span className="font-mono tabular-nums text-[11px] text-purple-300">
                ({dossierOverlay.points.length})
              </span>
              {onClearDossierOverlay && (
                <button
                  type="button"
                  onClick={onClearDossierOverlay}
                  title="Verberg dossier-laag"
                  className="p-0.5 rounded hover:bg-purple-900 text-purple-200 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {pickPinArmed && (
            <div className="pointer-events-auto bg-sky-950/95 border border-sky-500/70 text-sky-100 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-lg">
              Klik op kaart om referentiepunt te prikken
            </div>
          )}

          {relocateArmed && selectedItem && (
            <div className="pointer-events-auto bg-amber-950/95 border border-amber-500/70 text-amber-100 rounded-lg px-2.5 py-1.5 text-xs font-medium shadow-lg">
              Klik op de exacte locatie voor &ldquo;{selectedItem.location}&rdquo;
            </div>
          )}
        </div>

        {/* Rechtsboven: Zwevende Kaartlagen & Route-analyse Knoppen */}
        <div className="absolute top-3 right-3 z-[500] flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 bg-[#0B1120]/90 backdrop-blur-md border border-slate-700/70 rounded-lg p-1 shadow-lg">
            <button
              type="button"
              onClick={() => {
                setLayersPanelOpen((v) => !v);
                setRoutePanelOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                layersPanelOpen || activeLayerCount > 0
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Kaartlagen</span>
              {activeLayerCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-sky-300">({activeLayerCount})</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setRoutePanelOpen((v) => !v);
                setLayersPanelOpen(false);
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                routePanelOpen || routeKey !== 'none'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-300 hover:bg-slate-800/80'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Route-check</span>
              {routeAnalysis.mode === 'active' && routeAnalysis.hits.length > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-red-400 font-semibold">
                  ({routeAnalysis.hits.length})
                </span>
              )}
            </button>
          </div>

          {/* Zwevend Kaartlagen Popover */}
          {layersPanelOpen && (
            <div className="w-72 sm:w-80 bg-[#0B1120]/95 backdrop-blur-md border border-slate-700/80 rounded-lg p-3 shadow-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-100">Operationele Kaartlagen</span>
                <button
                  type="button"
                  onClick={() => setLayersPanelOpen(false)}
                  aria-label="Sluit kaartlagen"
                  className="text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSatelliteEnabled((v) => {
                      const next = !v;
                      if (next) setTerrainEnabled(false);
                      return next;
                    })
                  }
                  className={`inline-flex flex-col items-center gap-1 px-2 py-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    satelliteEnabled
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-100'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Satellite className="w-3.5 h-3.5" />
                  <span>Satelliet</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setTerrainEnabled((v) => {
                      const next = !v;
                      if (next) setSatelliteEnabled(false);
                      return next;
                    })
                  }
                  className={`inline-flex flex-col items-center gap-1 px-2 py-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    terrainEnabled
                      ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-100'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Mountain className="w-3.5 h-3.5" />
                  <span>Terrein</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWeatherEnabled((v) => !v)}
                  className={`inline-flex flex-col items-center gap-1 px-2 py-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    weatherEnabled
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-100'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <CloudRain className="w-3.5 h-3.5" />
                  <span>Weer/Radar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNetworkEnabled((v) => !v)}
                  className={`inline-flex flex-col items-center gap-1 px-2 py-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    networkEnabled
                      ? 'bg-amber-500/20 border-amber-500/60 text-amber-100'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>GPS / EW</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSpaceWeatherEnabled((v) => !v)}
                  className={`inline-flex flex-col items-center gap-1 px-2 py-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    spaceWeatherEnabled
                      ? 'bg-purple-500/20 border-purple-500/60 text-purple-100'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Space Weather</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (monitoredAssets.length === 0 && onOpenAssetsModal) {
                      setLayersPanelOpen(false);
                      onOpenAssetsModal();
                    } else {
                      setAssetsVisible((v) => !v);
                    }
                  }}
                  className={`inline-flex flex-col items-center gap-1 px-2 py-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    assetsVisible && monitoredAssets.length > 0
                      ? 'bg-sky-500/20 border-sky-500/60 text-sky-100'
                      : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Target className="w-3.5 h-3.5" />
                  <span>Geofences ({monitoredAssets.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setDutchLabelsEnabled((v) => !v)}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                  dutchLabelsEnabled
                    ? 'bg-sky-500/20 border-sky-500/60 text-sky-100'
                    : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>Nederlandse plaatsnamen: {dutchLabelsEnabled ? 'AAN' : 'UIT'}</span>
              </button>

              {spaceWeatherEnabled && (
                <div className="text-[11px] text-slate-200 bg-slate-950/80 border border-purple-500/35 rounded-md p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-purple-200 inline-flex items-center gap-1.5">
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      NOAA Space Weather (live)
                    </span>
                    {spaceWeatherData && (
                      <span className="font-mono tabular-nums text-[10.5px] text-amber-300 font-semibold">
                        Kp {spaceWeatherData.kpIndex.toFixed(1)}
                      </span>
                    )}
                  </div>
                  {spaceWeatherLoading && !spaceWeatherData ? (
                    <p className="text-slate-400">NOAA SWPC ruimteweer ophalen...</p>
                  ) : spaceWeatherData ? (
                    <>
                      <div className="grid grid-cols-3 gap-1 font-mono tabular-nums text-[10px]">
                        <div className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-center">
                          <div className="text-slate-400">GPS / G</div>
                          <div className={spaceWeatherData.gScale >= 2 ? 'text-red-400 font-bold' : spaceWeatherData.gScale >= 1 ? 'text-amber-300 font-bold' : 'text-emerald-400 font-semibold'}>
                            G{spaceWeatherData.gScale}
                          </div>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-center">
                          <div className="text-slate-400">HF / R</div>
                          <div className={spaceWeatherData.rScale >= 2 ? 'text-red-400 font-bold' : spaceWeatherData.rScale >= 1 ? 'text-amber-300 font-bold' : 'text-emerald-400 font-semibold'}>
                            R{spaceWeatherData.rScale}
                          </div>
                        </div>
                        <div className="bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-center">
                          <div className="text-slate-400">Sat / S</div>
                          <div className={spaceWeatherData.sScale >= 2 ? 'text-red-400 font-bold' : spaceWeatherData.sScale >= 1 ? 'text-amber-300 font-bold' : 'text-emerald-400 font-semibold'}>
                            S{spaceWeatherData.sScale}
                          </div>
                        </div>
                      </div>
                      <p className="text-[10.5px] text-slate-300 leading-snug">{spaceWeatherData.impactSummary}</p>
                      {spaceWeatherData.recentAlerts[0] && (
                        <div className="text-[10px] text-amber-200/90 bg-amber-950/30 border border-amber-500/30 rounded px-2 py-1 leading-snug">
                          <strong>Laatste NOAA melding:</strong> {spaceWeatherData.recentAlerts[0].summary}
                        </div>
                      )}
                      <a
                        href="https://www.swpc.noaa.gov/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[10.5px] text-sky-400 hover:text-sky-300 font-medium"
                      >
                        <span>NOAA SWPC live dashboard</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </>
                  ) : (
                    <p className="text-slate-400">Space Weather gegevens tijdelijk niet beschikbaar.</p>
                  )}
                </div>
              )}

              {weatherEnabled && (
                <div className="text-[11px] text-slate-300 bg-slate-950/70 border border-slate-800 rounded-md p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    {weatherLoading ? (
                      <span className="text-slate-400">Buienradar en meteo laden...</span>
                    ) : weatherData?.current ? (
                      <span className="font-mono tabular-nums leading-snug">
                        {weatherCodeLabel(weatherData.current.weather_code)} ·{' '}
                        <strong className="text-slate-100">{weatherData.current.temperature_2m ?? '-'}°C</strong> ·{' '}
                        {weatherData.current.wind_speed_10m ?? '-'} km/u · Zicht{' '}
                        {weatherData.current.visibility
                          ? `${(weatherData.current.visibility / 1000).toFixed(1)} km`
                          : 'n.b.'}
                      </span>
                    ) : (
                      <span className="text-slate-400">Buienradar actief op kaart.</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setForecastExpanded((v) => !v)}
                    className="text-sky-400 hover:text-sky-300 font-medium cursor-pointer"
                  >
                    {forecastExpanded ? 'Verberg 7-daagse' : 'Bekijk 7-daagse verwachting'}
                  </button>

                  {forecastExpanded && weatherData?.daily && (
                    <div className="grid grid-cols-2 gap-1.5 pt-1.5 border-t border-slate-800 max-h-32 overflow-y-auto">
                      {weatherData.daily.time.slice(0, 7).map((dateStr, idx) => {
                        const dt = new Date(`${dateStr}T12:00:00`);
                        const dag = dt.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric' });
                        return (
                          <div key={dateStr} className="bg-slate-900/70 border border-slate-800 rounded px-2 py-1 text-[10.5px]">
                            <div className="font-medium text-slate-200">{dag}</div>
                            <div className="font-mono tabular-nums text-slate-400">
                              {Math.round(weatherData.daily!.temperature_2m_min[idx])}° /{' '}
                              <span className="text-slate-100">{Math.round(weatherData.daily!.temperature_2m_max[idx])}°C</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {networkEnabled && (
                <p className="text-[11px] text-amber-200/90 bg-amber-950/30 border border-amber-500/30 rounded-md px-2.5 py-1.5">
                  Beweeg over gekleurde zones voor actuele GPS-jamming, GSM/4G- en satellietdekking.
                </p>
              )}
            </div>
          )}

          {/* Zwevend Route- & Straalcheck Popover */}
          {routePanelOpen && (
            <div className="w-76 sm:w-84 bg-[#0B1120]/95 backdrop-blur-md border border-slate-700/80 rounded-lg p-3 shadow-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-100">Route- &amp; Straalanalyse</span>
                <button
                  type="button"
                  onClick={() => setRoutePanelOpen(false)}
                  aria-label="Sluit route-check"
                  className="text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Straal in kilometers"
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-200 font-mono tabular-nums"
                >
                  <option value={2}>2 km</option>
                  <option value={5}>5 km</option>
                  <option value={10}>10 km</option>
                  <option value={25}>25 km</option>
                </select>
                <button
                  type="button"
                  onClick={() => setPickPinArmed((v) => !v)}
                  className={`flex-1 px-2.5 py-1.5 rounded text-xs font-medium border cursor-pointer transition-colors whitespace-nowrap ${
                    pickPinArmed
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                      : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  {pickPinArmed ? 'Klik punt op kaart...' : 'Prik eigen punt'}
                </button>
              </div>

              <select
                aria-label="Kies gemonitorde route"
                value={routeKey}
                onChange={(e) => setRouteKey(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-200"
              >
                <option value="none">Kies een gemonitorde route...</option>
                <option value="custom_pin">
                  {customPin ? `Geprikt punt (${customPin[0]}, ${customPin[1]})` : 'Eigen referentiepunt'}
                </option>
                {MONITORED_ROUTES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              {routeAnalysis.mode === 'active' ? (
                routeAnalysis.hits.length > 0 ? (
                  <div className="text-[11px] text-red-200 bg-red-950/40 border border-red-500/40 rounded-md p-2 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
                      <span>
                        {routeAnalysis.hits.length} melding(en) binnen {radiusKm} km
                      </span>
                    </div>
                    <div className="space-y-0.5 max-h-24 overflow-y-auto text-slate-300">
                      {routeAnalysis.hits.slice(0, 5).map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => onSelectItem(h.id, true)}
                          className="block w-full text-left hover:text-white truncate cursor-pointer"
                        >
                          · {h.location}: {h.title}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 rounded-md px-2.5 py-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Geen actieve incidenten binnen {radiusKm} km.</span>
                  </div>
                )
              ) : (
                <p className="text-[11px] text-slate-400">
                  Selecteer een corridor of prik een punt voor directe nabijheidsanalyse.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Rechtsonder op kaart: Compact Space Weather Live HUD wanneer laag actief is */}
        {spaceWeatherEnabled && spaceWeatherData && (
          <div className="absolute bottom-3 right-3 z-[500] max-w-[270px] bg-[#0B1120]/92 backdrop-blur-md border border-purple-500/50 rounded-lg px-2.5 py-2 text-[11px] shadow-xl space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-purple-200">
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                Space Weather
              </span>
              <div className="flex items-center gap-1.5 font-mono tabular-nums text-[10px]">
                <span className="text-amber-300 font-semibold">Kp {spaceWeatherData.kpIndex.toFixed(1)}</span>
                <span className="text-slate-500">|</span>
                <span className={spaceWeatherData.gScale >= 1 ? 'text-amber-300 font-bold' : 'text-emerald-400'}>
                  G{spaceWeatherData.gScale}
                </span>
                <span className={spaceWeatherData.rScale >= 1 ? 'text-amber-300 font-bold' : 'text-emerald-400'}>
                  R{spaceWeatherData.rScale}
                </span>
                <span className={spaceWeatherData.sScale >= 1 ? 'text-amber-300 font-bold' : 'text-emerald-400'}>
                  S{spaceWeatherData.sScale}
                </span>
                <button
                  type="button"
                  onClick={() => setSpaceWeatherEnabled(false)}
                  title="Zet Space Weather laag uit"
                  className="text-slate-400 hover:text-white cursor-pointer ml-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            <p className="text-[10px] text-slate-300 leading-snug line-clamp-2">
              {spaceWeatherData.impactSummary}
            </p>
          </div>
        )}

        {/* Linksonder op kaart: Compacte interactieve categorie-legenda */}
        <div className="hidden sm:flex absolute bottom-3 left-3 z-[500] items-center gap-3 bg-[#0B1120]/90 backdrop-blur-md border border-slate-700/70 rounded-lg px-3 py-1.5 text-[11px] shadow-lg">
          {(Object.keys(CATEGORY_META) as CategoryId[]).map((catKey) => {
            const meta = CATEGORY_META[catKey];
            const isActive = activeCategoryFilter === catKey;
            return (
              <button
                key={catKey}
                type="button"
                onClick={() => onSelectCategoryFilter(isActive ? 'all' : catKey)}
                className={`inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  isActive ? 'text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                <span>{meta.shortLabel}</span>
                <span className="font-mono tabular-nums text-slate-500">{categoryCounts[catKey] ?? 0}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobiele hoogte-schuifbalk (om kaart vs. tekstvak naar wens aan te passen) */}
      {mobileView === 'overview' && onChangeMobileMapHeightPx && (
        <div className="lg:hidden flex items-center justify-between gap-2 px-3 py-1 bg-[#0B1120] border-t border-slate-800/90 shrink-0 select-none">
          <button
            type="button"
            onClick={() => onChangeMobileMapHeightPx(Math.max(150, mobileMapHeightPx - 50))}
            title="Kaart kleiner, meer tekstvak"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10.5px] font-medium text-slate-300 cursor-pointer"
          >
            <Minus className="w-3 h-3 text-slate-400" />
            <span>Meer tekst</span>
          </button>

          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Sleep om kaarthoogte aan te passen"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              mobileDragStartRef.current = { y: e.clientY, height: mobileMapHeightPx };
            }}
            onPointerMove={(e) => {
              if (!mobileDragStartRef.current) return;
              const delta = e.clientY - mobileDragStartRef.current.y;
              const next = Math.min(520, Math.max(150, Math.round(mobileDragStartRef.current.height + delta)));
              onChangeMobileMapHeightPx(next);
            }}
            onPointerUp={() => {
              mobileDragStartRef.current = null;
            }}
            onPointerCancel={() => {
              mobileDragStartRef.current = null;
            }}
            onDoubleClick={() => onChangeMobileMapHeightPx(260)}
            className="flex-1 flex items-center justify-center gap-1.5 py-0.5 text-[10.5px] font-mono text-slate-400 cursor-row-resize touch-none"
          >
            <GripHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span>Kaart {mobileMapHeightPx}px</span>
          </div>

          <button
            type="button"
            onClick={() => onChangeMobileMapHeightPx(Math.min(520, mobileMapHeightPx + 50))}
            title="Kaart groter maken"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10.5px] font-medium text-slate-300 cursor-pointer"
          >
            <Plus className="w-3 h-3 text-sky-400" />
            <span>Grotere kaart</span>
          </button>
        </div>
      )}

      {/* Onder de kaart: Razendsnel Locatie-volgend Actueel Paneel + Geselecteerde Melding Inspector */}
      {(viewportFeed.entries.length > 0 || selectedItem) && (
        <div className="bg-[#0D1322] border-t border-slate-800/90 shrink-0 flex flex-col">
          {/* Compacte wisselbalk: Actueel in kaartbeeld <-> Geselecteerd bericht */}
          <div className="px-3.5 py-1.5 bg-[#090E1B] border-b border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setBottomMode('viewport')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                  effectiveBottomMode === 'viewport'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/45'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 border border-transparent'
                }`}
              >
                <Compass className="w-3 h-3 text-sky-400 shrink-0" />
                <span>
                  {viewportFeed.isFallbackNearest ? 'Dichtstbijzijnd' : 'Actueel in beeld'}
                </span>
                <span className="font-mono tabular-nums text-[10.5px] opacity-85">
                  ({viewportFeed.isFallbackNearest ? viewportFeed.entries.length : viewportFeed.totalInBounds})
                </span>
              </button>

              {selectedItem && (
                <button
                  type="button"
                  onClick={() => setBottomMode('selected')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    effectiveBottomMode === 'selected'
                      ? 'bg-sky-500/20 text-sky-200 border border-sky-500/45'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 border border-transparent'
                  }`}
                >
                  <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                  <span>Geselecteerd bericht</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-[10.5px] text-slate-400 min-w-0">
              {effectiveBottomMode === 'viewport' ? (
                <>
                  <span className="truncate max-w-[240px]" title="Volgt direct het zichtbare kaartgebied">
                    {viewportFeed.isFallbackNearest
                      ? `Geen marker exact in dit zoomkader · dichtstbijzijnd vanaf ${viewportFeed.placeSummary}`
                      : `Volgt kaartbeeld · ${viewportFeed.placeSummary}`}
                  </span>
                  {viewportFeed.isFallbackNearest && (
                    <button
                      type="button"
                      onClick={() => {
                        const map = mapInstanceRef.current;
                        if (map) map.zoomOut(2);
                      }}
                      className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-sky-300 font-medium whitespace-nowrap cursor-pointer"
                    >
                      Zoom uit
                    </button>
                  )}
                </>
              ) : (
                selectedItem && (
                  <span className="font-mono tabular-nums text-slate-400 truncate max-w-[200px]">
                    {selectedItem.location}
                  </span>
                )
              )}
            </div>
          </div>

          {/* Modus 1: Actueel in beeld (volgt direct elke kaartbeweging) */}
          {effectiveBottomMode === 'viewport' && (
            <div className="max-h-[172px] overflow-y-auto divide-y divide-slate-800/70">
              {viewportFeed.entries.length === 0 ? (
                <div className="px-4 py-4 text-xs text-slate-400">
                  Nog geen berichten geladen voor deze selectie. Zoom uit of reset filters om meldingen in beeld te zien.
                </div>
              ) : (
                viewportFeed.entries.map(({ item, distanceKm }) => {
                  const meta = CATEGORY_META[item.category] || CATEGORY_META.news;
                  const isSel = selectedItem?.id === item.id;
                  const cleanTitle = (item.title || '').trim();
                  const cleanDesc = (item.desc || '').trim();
                  const hasDistinctDesc =
                    cleanDesc.length > 0 &&
                    cleanDesc.toLowerCase() !== cleanTitle.toLowerCase() &&
                    !cleanTitle.toLowerCase().includes(cleanDesc.toLowerCase());

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        suppressAutoViewportRef.current = true;
                        onSelectItem(item.id, false);
                        setBottomMode('selected');
                      }}
                      className={`px-3.5 py-2 flex items-start justify-between gap-2.5 cursor-pointer transition-colors ${
                        isSel ? 'bg-sky-500/12' : 'hover:bg-slate-900/75'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-slate-400 mb-0.5">
                          <span className={`inline-flex items-center gap-1 font-semibold ${meta.textClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                          <span>·</span>
                          <span className="text-slate-200 font-medium">{item.location}</span>
                          {distanceKm !== null && (
                            <>
                              <span>·</span>
                              <span className="font-mono text-amber-300">~{distanceKm} km</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {item.time} ({formatRelativeAge(item.timestamp)})
                          </span>
                          {item.sources && item.sources.length > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-slate-500 truncate max-w-[140px]">
                                {item.sources.slice(0, 2).join(', ')}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-100 leading-snug line-clamp-1">
                          {cleanTitle}
                        </div>
                        {hasDistinctDesc && (
                          <div className="text-[11px] text-slate-400 leading-snug line-clamp-1 mt-0.5">
                            {cleanDesc}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectItem(item.id, false);
                            onOpenDetail(item.id);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-[11px] font-semibold text-sky-100 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <BookOpen className="w-3 h-3" />
                          <span>Lees</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Modus 2: Geselecteerde Melding Inspector + Google Lens Geolocatie */}
          {effectiveBottomMode === 'selected' &&
            selectedItem &&
            selMeta &&
            selRel &&
            selLang &&
            selPmesii &&
            selPmesiiMeta && (
              <div className="px-4 py-3 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div
                    onClick={() => onOpenDetail(selectedItem.id)}
                    title="Klik om het volledige bericht en PMESII-duiding te openen"
                    className="min-w-0 flex-1 cursor-pointer group"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 mb-1">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${selMeta.textClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${selMeta.dotClass}`} />
                        {selMeta.label}
                      </span>
                      <span>·</span>
                      <span className={`font-semibold ${selPmesiiMeta.textClass}`} title={selPmesii.reason}>
                        {selPmesiiMeta.shortLabel}
                      </span>
                      <span>·</span>
                      <span className="text-slate-200">{selectedItem.location}</span>
                      {selectedItem.locationPrecision === 'regional' ? (
                        <span
                          title="Coördinaat is een algemene regio-indicatie; verifieer met Google Lens of prik exact punt"
                          className="text-[10.5px] font-mono text-amber-300"
                        >
                          (~regio)
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-mono text-emerald-400/90">(exact)</span>
                      )}
                      <span>·</span>
                      <span className={selRel.textClass}>{selRel.short}</span>
                      <span>·</span>
                      <span className="font-mono tabular-nums text-slate-400">
                        {selectedItem.date} {selectedItem.time} ({formatRelativeAge(selectedItem.timestamp)})
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-100 group-hover:text-sky-200 leading-snug line-clamp-1 transition-colors">
                      {selectedItem.title}
                    </h3>
                    <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">{selectedItem.desc}</p>
                  </div>

                  {/* Hoekje rechtsboven: taalcode + directe acties */}
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onFlagForTeam(selectedItem)}
                        title={
                          selectedTeamHighlight
                            ? `Gemarkeerd voor team door ${selectedTeamHighlight.author}`
                            : 'Wijs collega’s via Team Sync op dit bericht'
                        }
                        className={`p-1 rounded border cursor-pointer transition-colors ${
                          selectedTeamHighlight
                            ? 'border-amber-500/60 bg-amber-500/20 text-amber-300'
                            : 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-amber-300'
                        }`}
                      >
                        <Flag className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleHideItem(selectedItem.id)}
                        title={
                          isSelectedHidden
                            ? 'Zet bericht weer aan in feed & kaart'
                            : 'Oogje uit: verberg irrelevant bericht'
                        }
                        className={`p-1 rounded border cursor-pointer transition-colors ${
                          isSelectedHidden
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-800 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {isSelectedHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      <span
                        title={`Originele taal: ${selLang.name}`}
                        className="text-[10.5px] font-mono tabular-nums text-slate-400 tracking-tight"
                      >
                        {(selectedItem.origLang || 'nl') !== 'nl' ? `${selLang.code} → NL` : selLang.code}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <button
                        type="button"
                        onClick={() => onOpenDetail(selectedItem.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-semibold text-sky-100 whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Lees volledig</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLensPanelOpen((v) => !v)}
                        title="Verifieer of herleid locatie met Google Lens & Satelliet"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                          lensPanelOpen || selectedItem.locationPrecision === 'regional'
                            ? 'border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200'
                            : 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                        }`}
                      >
                        <ScanSearch className="w-3 h-3" />
                        <span>Lens</span>
                      </button>
                      {selSafeUrl && (
                        <a
                          href={selSafeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors"
                        >
                          <span>Bron</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <a
                        href={`https://www.google.com/maps/@${selectedItem.lat},${selectedItem.lng},15z/data=!5m1!1e1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-700 bg-slate-900 hover:bg-slate-800 text-xs font-medium text-slate-200 whitespace-nowrap transition-colors"
                      >
                        <Navigation className="w-3 h-3 text-sky-400" />
                        <span>Verkeer</span>
                      </a>
                    </div>
                  </div>
                </div>

                {/* 1-Klik OSINT Verificatie-strook (NASA FIRMS, FR24, ADS-B, AIS, X Live) */}
                <OsintVerifyBar
                  lat={selectedItem.lat}
                  lng={selectedItem.lng}
                  title={selectedItem.origTitle || selectedItem.title}
                  location={selectedItem.location}
                />

                {/* Google Lens & Geolocatie-verificatie paneel */}
                {lensPanelOpen && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-200">
                        <ScanSearch className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>Google Lens Geolocatie-check</span>
                        <span className="font-mono text-[10.5px] font-normal text-slate-400">
                          ({selectedItem.lat.toFixed(4)}, {selectedItem.lng.toFixed(4)})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLensPanelOpen(false)}
                        className="text-slate-400 hover:text-slate-200 cursor-pointer"
                        aria-label="Sluit Google Lens paneel"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {selectedItem.imageUrl && sanitizeExternalUrl(selectedItem.imageUrl) && (
                        <a
                          href={`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(selectedItem.imageUrl)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-amber-500/50 bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold text-amber-100 transition-colors"
                        >
                          <ScanSearch className="w-3.5 h-3.5" />
                          <span>Analyseer foto in Google Lens</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                      <a
                        href="https://lens.google.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 transition-colors"
                      >
                        <ScanSearch className="w-3.5 h-3.5 text-sky-400" />
                        <span>Open Google Lens (plak/upload beeld)</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(`${selectedItem.location} ${selectedItem.origTitle || selectedItem.title}`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 transition-colors"
                      >
                        <span>Zoek beelden voor verificatie</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                      <a
                        href={`https://www.google.com/maps/@${selectedItem.lat},${selectedItem.lng},17z/data=!3m1!1e3`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-slate-700 bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 transition-colors"
                      >
                        <span>Satellietbeeld</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        value={relocateLabel}
                        onChange={(e) => setRelocateLabel(e.target.value)}
                        placeholder={`Optioneel: exacte plaatsnaam (nu: ${selectedItem.location})`}
                        className="flex-1 min-w-[200px] bg-slate-950 border border-slate-800 focus:border-sky-500/60 focus:outline-none rounded px-2.5 py-1 text-[11px] text-slate-100 placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => setRelocateArmed((v) => !v)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-medium cursor-pointer transition-colors ${
                          relocateArmed
                            ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                            : 'border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200'
                        }`}
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        <span>{relocateArmed ? 'Klik nu exact op de kaart...' : 'Prik exacte locatie op kaart'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Indien meerdere meldingen op exact deze locatie: nette directe wisselaar */}
                {selectedLocationItems.length > 1 && (
                  <div className="pt-1.5 border-t border-slate-800/80">
                    <button
                      type="button"
                      onClick={() => setClusterListOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      <span>{selectedLocationItems.length} chronologische meldingen op deze locatie</span>
                      {clusterListOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {clusterListOpen && (
                      <div className="mt-1.5 max-h-28 overflow-y-auto divide-y divide-slate-800/60 border border-slate-800/80 rounded-md bg-slate-950/60">
                        {selectedLocationItems.map((locIt) => {
                          const isActive = locIt.id === selectedItem.id;
                          const lm = CATEGORY_META[locIt.category] || CATEGORY_META.news;
                          return (
                            <button
                              key={locIt.id}
                              type="button"
                              onClick={() => onSelectItem(locIt.id, false)}
                              className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left text-[11px] cursor-pointer transition-colors ${
                                isActive ? 'bg-sky-500/15 text-white' : 'text-slate-300 hover:bg-slate-900'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${lm.dotClass}`} />
                                <span className="truncate">{locIt.title}</span>
                              </span>
                              <span className="font-mono tabular-nums text-[10.5px] text-slate-400 shrink-0">
                                {locIt.time}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
        </div>
      )}
    </section>
  );
}
