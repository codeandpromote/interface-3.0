'use client';

import React, { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import type LType from 'leaflet';
import { Layers, LocateFixed, MapPin } from 'lucide-react';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  timestamp?: string;
  phone?: string;
  kind?: 'employee' | 'attendance' | 'visit';
  badge?: string;
}

interface GoogleMapsTrackerProps {
  markers: MapMarkerItem[];
  routePoints?: { lat: number; lng: number; label?: string }[];
  heightClass?: string;
  emptyText?: string;
  selectedMarkerId?: string | null;
  onSelectMarker?: (id: string | null) => void;
}

const DEFAULT_CENTER: [number, number] = [22.65, 88.45];

function isValidCoord(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function buildPopupElement(marker: MapMarkerItem): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'text-xs text-slate-800 space-y-1 min-w-[180px]';

  const title = document.createElement('p');
  title.className = 'font-semibold text-slate-900 m-0';
  title.textContent = marker.title;
  wrap.appendChild(title);

  if (marker.subtitle) {
    const sub = document.createElement('p');
    sub.className = 'text-slate-600 m-0';
    sub.textContent = marker.subtitle;
    wrap.appendChild(sub);
  }

  if (marker.timestamp) {
    const ts = document.createElement('p');
    ts.className = 'text-slate-500 font-mono text-[11px] m-0';
    ts.textContent = marker.timestamp;
    wrap.appendChild(ts);
  }

  const coords = document.createElement('p');
  coords.className = 'text-slate-500 font-mono text-[11px] m-0';
  coords.textContent = `${marker.lat.toFixed(5)}, ${marker.lng.toFixed(5)}`;
  wrap.appendChild(coords);

  if (marker.phone) {
    const ph = document.createElement('p');
    ph.className = 'text-slate-600 font-mono text-[11px] m-0';
    ph.textContent = marker.phone;
    wrap.appendChild(ph);
  }

  if (isValidCoord(marker.lat, marker.lng)) {
    const link = document.createElement('a');
    link.href = `https://www.google.com/maps?q=${marker.lat},${marker.lng}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'inline-block text-blue-700 font-medium underline pt-1';
    link.textContent = 'Open in Google Maps';
    wrap.appendChild(link);
  }

  return wrap;
}

export function GoogleMapsTracker({
  markers,
  routePoints = [],
  heightClass = 'h-[420px]',
  emptyText,
  selectedMarkerId,
  onSelectMarker,
}: GoogleMapsTrackerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const tileLayerRef = useRef<LType.TileLayer | null>(null);
  const overlayGroupRef = useRef<LType.LayerGroup | null>(null);
  const markerInstancesRef = useRef<Map<string, LType.Marker>>(new Map());
  const leafletRef = useRef<typeof LType | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [layerMode, setLayerMode] = useState<'street' | 'satellite'>('street');

  const validMarkers = markers.filter((m) => isValidCoord(m.lat, m.lng));
  const validRoute = routePoints.filter((p) => isValidCoord(p.lat, p.lng));

  // Initialize Leaflet map once on client
  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;

    import('leaflet').then((mod) => {
      if (cancelled || !containerRef.current || mapRef.current) return;
      const L = mod.default;
      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: DEFAULT_CENTER,
        zoom: 10,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      const tile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);

      mapRef.current = map;
      tileLayerRef.current = tile;
      overlayGroupRef.current = group;
      setMapReady(true);

      // Force tile measurement after layout settles
      window.setTimeout(() => {
        map.invalidateSize();
      }, 120);
    });

    const markersMap = markerInstancesRef.current;
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        tileLayerRef.current = null;
        overlayGroupRef.current = null;
        markersMap.clear();
        setMapReady(false);
      }
    };
  }, []);

  // Switch between Free Street (OpenStreetMap) and Free Satellite (Esri World Imagery)
  useEffect(() => {
    if (!mapReady || !mapRef.current || !leafletRef.current) return;
    const L = leafletRef.current;
    const map = mapRef.current;

    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const url =
      layerMode === 'satellite'
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const attribution =
      layerMode === 'satellite'
        ? 'Tiles &copy; Esri'
        : '&copy; OpenStreetMap contributors';

    tileLayerRef.current = L.tileLayer(url, { attribution, maxZoom: 19 }).addTo(map);
  }, [layerMode, mapReady]);

  // Draw markers and route polyline
  useEffect(() => {
    if (!mapReady || !mapRef.current || !overlayGroupRef.current || !leafletRef.current) return;
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = overlayGroupRef.current;
    group.clearLayers();
    markerInstancesRef.current.clear();

    if (validRoute.length >= 2) {
      L.polyline(
        validRoute.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#1B2464',
          weight: 4,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }
      ).addTo(group);
      L.polyline(
        validRoute.map((p) => [p.lat, p.lng] as [number, number]),
        {
          color: '#EBA321',
          weight: 1.5,
          opacity: 0.95,
          dashArray: '6 8',
        }
      ).addTo(group);
    }

    let visitSeq = 0;
    validMarkers.forEach((m) => {
      const isSelected = selectedMarkerId === m.id;
      const bg =
        m.kind === 'attendance'
          ? '#16A34A'
          : m.kind === 'visit'
            ? '#D97706'
            : '#1B2464';
      const label =
        m.badge ||
        (m.kind === 'attendance'
          ? 'S'
          : m.kind === 'visit'
            ? String(++visitSeq)
            : '•');
      const size = isSelected ? 34 : 28;
      const icon = L.divIcon({
        className: 'custom-erp-marker',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        popupAnchor: [0, -size / 2],
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};color:#fff;border:${isSelected ? '3px solid #EBA321' : '2px solid #fff'};box-shadow:0 2px 6px rgba(15,23,42,.35);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${m.kind === 'employee' ? '15px' : '12px'};font-family:ui-monospace,monospace;">${label}</div>`,
      });

      const leafletMarker = L.marker([m.lat, m.lng], { icon })
        .bindPopup(buildPopupElement(m))
        .on('click', () => {
          onSelectMarker?.(m.id);
        })
        .addTo(group);

      markerInstancesRef.current.set(m.id, leafletMarker);
    });

    const allPoints: [number, number][] = [
      ...validMarkers.map((m) => [m.lat, m.lng] as [number, number]),
      ...validRoute.map((p) => [p.lat, p.lng] as [number, number]),
    ];
    if (allPoints.length === 1) {
      map.setView(allPoints[0], 14, { animate: false });
    } else if (allPoints.length > 1) {
      const bounds = L.latLngBounds(allPoints);
      map.fitBounds(bounds, { padding: [42, 42], maxZoom: 15, animate: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapReady, JSON.stringify(validMarkers.map((m) => [m.id, m.lat, m.lng, m.title, m.kind])), JSON.stringify(validRoute.map((p) => [p.lat, p.lng])), selectedMarkerId]);

  // Focus selected marker popup cleanly when clicked from side list
  useEffect(() => {
    if (!mapReady || !mapRef.current || !selectedMarkerId) return;
    const mk = markerInstancesRef.current.get(selectedMarkerId);
    if (mk) {
      mapRef.current.panTo(mk.getLatLng(), { animate: true });
      mk.openPopup();
    }
  }, [selectedMarkerId, mapReady]);

  const handleFitAll = () => {
    if (!mapRef.current || !leafletRef.current) return;
    const pts: [number, number][] = [
      ...validMarkers.map((m) => [m.lat, m.lng] as [number, number]),
      ...validRoute.map((p) => [p.lat, p.lng] as [number, number]),
    ];
    if (pts.length === 1) {
      mapRef.current.setView(pts[0], 14);
    } else if (pts.length > 1) {
      mapRef.current.fitBounds(leafletRef.current.latLngBounds(pts), {
        padding: [42, 42],
        maxZoom: 15,
      });
    }
  };

  return (
    <div className={`relative w-full rounded-lg border border-slate-200 bg-slate-100 overflow-hidden ${heightClass}`}>
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Compact free map layer toggle + Fit button */}
      <div className="absolute top-3 right-3 z-[400] flex items-center gap-1.5">
        <div className="inline-flex rounded-md border border-slate-300 bg-white/95 shadow-sm overflow-hidden text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setLayerMode('street')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 ${
              layerMode === 'street' ? 'bg-[#1B2464] text-white' : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="h-3 w-3" />
            Street
          </button>
          <button
            type="button"
            onClick={() => setLayerMode('satellite')}
            className={`px-2.5 py-1.5 ${
              layerMode === 'satellite' ? 'bg-[#1B2464] text-white' : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            Satellite
          </button>
        </div>
        {validMarkers.length > 0 && (
          <button
            type="button"
            onClick={handleFitAll}
            title="Fit all pins"
            aria-label="Fit all pins"
            className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white/95 p-1.5 text-slate-700 hover:bg-slate-50 shadow-sm"
          >
            <LocateFixed className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Empty state overlay */}
      {validMarkers.length === 0 && (
        <div className="absolute inset-0 z-[350] flex items-center justify-center bg-white/80 backdrop-blur-[1px] p-6 text-center pointer-events-none">
          <div className="space-y-1.5 max-w-xs">
            <MapPin className="h-7 w-7 text-slate-400 mx-auto" />
            <p className="text-xs font-medium text-slate-700">
              {emptyText || 'No GPS points recorded for this selection.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
