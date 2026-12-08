import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface MapMarkerPoint {
  id: string | number;
  label: string;
  sublabel?: string;
  latitude: number;
  longitude: number;
  orderNumber?: number;
  color?: string;
  dayNumber?: number;
}

export interface MapOriginPoint {
  latitude: number;
  longitude: number;
  label?: string;
  radiusKm?: number;
}

interface LeafletMapProps {
  center: [number, number];
  zoom?: number;
  markers: MapMarkerPoint[];
  originPoint?: MapOriginPoint | null;
  drawRoutesByDay?: boolean;
  routeGeometry?: Array<[number, number]>;
  selectedMarkerId?: string | number | null;
  onSelectMarker?: (id: string | number) => void;
  height?: string;
}

const DAY_COLORS = ['#1F5C5B', '#9A6B1F', '#3D7A57', '#A4483A', '#4A5568', '#7B4B3A'];

export function getDayColor(dayNumber: number): string {
  return DAY_COLORS[(Math.max(1, dayNumber) - 1) % DAY_COLORS.length];
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  center,
  zoom = 12,
  markers,
  originPoint = null,
  drawRoutesByDay = false,
  routeGeometry = [],
  selectedMarkerId = null,
  onSelectMarker,
  height = '540px',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const lastViewportKeyRef = useRef<string>('');
  const centerLat = center[0];
  const centerLng = center[1];

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [centerLat, centerLng],
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    resizeObserver?.observe(containerRef.current);

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [centerLat, centerLng, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const validMarkers = markers.filter(
      (m) => Number.isFinite(m.latitude) && Number.isFinite(m.longitude)
    );

    if (originPoint && Number.isFinite(originPoint.latitude) && Number.isFinite(originPoint.longitude)) {
      if (originPoint.radiusKm) {
        L.circle([originPoint.latitude, originPoint.longitude], {
          radius: originPoint.radiusKm * 1000,
          color: '#1F5C5B',
          weight: 1.5,
          fillColor: '#1F5C5B',
          fillOpacity: 0.06,
        }).addTo(group);
      }

      const originIcon = L.divIcon({
        className: 'raahi-origin-pin',
        html: `<div style="
          width:16px;height:16px;border-radius:9999px;
          background:#1C1C1E;border:3px solid #FAF9F6;
          box-shadow:0 2px 6px rgba(0,0,0,0.35);
        "></div>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([originPoint.latitude, originPoint.longitude], { icon: originIcon })
        .bindPopup(`<strong>${originPoint.label || 'Selected Location'}</strong>`)
        .addTo(group);
    }

    if (routeGeometry.length > 1) {
      L.polyline(routeGeometry, {
        color: '#1F5C5B',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);
    }

    if (drawRoutesByDay && validMarkers.length > 1) {
      const byDay = new Map<number, MapMarkerPoint[]>();
      validMarkers.forEach((m) => {
        const d = m.dayNumber || 1;
        const arr = byDay.get(d) || [];
        arr.push(m);
        byDay.set(d, arr);
      });

      byDay.forEach((pts, day) => {
        if (pts.length > 1) {
          const latlngs: [number, number][] = pts.map((p) => [p.latitude, p.longitude]);
          L.polyline(latlngs, {
            color: getDayColor(day),
            weight: 3.5,
            opacity: 0.85,
            dashArray: '6 6',
          }).addTo(group);
        }
      });
    }

    validMarkers.forEach((m, index) => {
      const color = m.color || (m.dayNumber ? getDayColor(m.dayNumber) : '#1F5C5B');
      const isSelected = selectedMarkerId !== null && String(selectedMarkerId) === String(m.id);
      const badgeText = m.orderNumber ?? index + 1;

      const icon = L.divIcon({
        className: 'raahi-map-pin',
        html: `<div style="
          width:${isSelected ? 32 : 26}px;
          height:${isSelected ? 32 : 26}px;
          border-radius:9999px;
          background:${color};
          color:#FFFFFF;
          border:${isSelected ? '3px solid #FAF9F6' : '2px solid #FFFFFF'};
          box-shadow:0 2px 8px rgba(0,0,0,0.25);
          display:flex;
          align-items:center;
          justify-content:center;
          font-family:JetBrains Mono, monospace;
          font-size:11px;
          font-weight:600;
        ">${badgeText}</div>`,
        iconSize: [isSelected ? 32 : 26, isSelected ? 32 : 26],
        iconAnchor: [isSelected ? 16 : 13, isSelected ? 16 : 13],
      });

      const marker = L.marker([m.latitude, m.longitude], { icon }).addTo(group);
      marker.bindPopup(
        `<div style="font-family:Inter,sans-serif;min-width:160px">
          <strong style="color:#1C1C1E">${m.label}</strong>
          ${m.sublabel ? `<div style="color:#6B6B70;font-size:12px;margin-top:2px">${m.sublabel}</div>` : ''}
        </div>`
      );
      if (isSelected) {
        marker.openPopup();
      }
      if (onSelectMarker) {
        marker.on('click', () => onSelectMarker(m.id));
      }
    });

    const viewportKey = JSON.stringify({
      pts: validMarkers.map((m) => [m.latitude, m.longitude]),
      origin: originPoint ? [originPoint.latitude, originPoint.longitude, originPoint.radiusKm] : null,
      c: [centerLat, centerLng, zoom],
    });

    if (viewportKey !== lastViewportKeyRef.current) {
      lastViewportKeyRef.current = viewportKey;
      const boundPoints: [number, number][] = validMarkers.map((m) => [m.latitude, m.longitude]);
      if (originPoint) {
        boundPoints.push([originPoint.latitude, originPoint.longitude]);
      }
      if (boundPoints.length > 0) {
        const bounds = L.latLngBounds(boundPoints);
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
      } else {
        map.setView([centerLat, centerLng], zoom);
      }
    }
  }, [markers, originPoint, drawRoutesByDay, routeGeometry, selectedMarkerId, centerLat, centerLng, zoom, onSelectMarker]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height,
        minHeight: height,
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
      }}
    />
  );
};
