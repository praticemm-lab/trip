import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';

export interface MapMarkerPoint {
  id: string | number;
  label: string;
  sublabel?: string;
  latitude: number;
  longitude: number;
  orderNumber?: number | string;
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
const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

export function getDayColor(dayNumber: number): string {
  return DAY_COLORS[(Math.max(1, dayNumber) - 1) % DAY_COLORS.length];
}

function useAdvancedMarkerRef() {
  const [marker, setMarker] = useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const refCallback = useCallback((m: google.maps.marker.AdvancedMarkerElement | null) => {
    setMarker(m);
  }, []);
  return [refCallback, marker] as const;
}

interface StopMarkerProps {
  markerData: MapMarkerPoint;
  index: number;
  isSelected: boolean;
  onSelect?: (id: string | number) => void;
}

const StopAdvancedMarker: React.FC<StopMarkerProps> = ({ markerData, index, isSelected, onSelect }) => {
  const [markerRef, markerInstance] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (isSelected) {
      setInfoOpen(true);
    }
  }, [isSelected]);

  const color = markerData.color || (markerData.dayNumber ? getDayColor(markerData.dayNumber) : '#1F5C5B');
  const badgeText = markerData.orderNumber ?? index + 1;
  const size = isSelected ? 32 : 26;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: markerData.latitude, lng: markerData.longitude }}
        zIndex={isSelected ? 1000 : index + 1}
        title={markerData.label}
        onClick={() => {
          setInfoOpen(true);
          onSelect?.(markerData.id);
        }}
      >
        <div
          style={{
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: '9999px',
            background: color,
            color: '#FFFFFF',
            border: isSelected ? '3px solid #FAF9F6' : '2px solid #FFFFFF',
            boxShadow: '0 2px 8px rgba(0,0,0,0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: 'JetBrains Mono, monospace',
            fontSize: '11px',
            fontWeight: 600,
            cursor: 'pointer',
            transform: 'translateY(50%)',
          }}
        >
          {badgeText}
        </div>
      </AdvancedMarker>
      {infoOpen && markerInstance && (
        <InfoWindow anchor={markerInstance} onCloseClick={() => setInfoOpen(false)}>
          <div style={{ fontFamily: 'Inter, sans-serif', minWidth: '150px', padding: '2px 0' }}>
            <strong style={{ color: '#1C1C1E', display: 'block' }}>{markerData.label}</strong>
            {markerData.sublabel && (
              <div style={{ color: '#6B6B70', fontSize: '12px', marginTop: '3px' }}>{markerData.sublabel}</div>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface GoogleMapOverlaysProps {
  centerLat: number;
  centerLng: number;
  zoom: number;
  markers: MapMarkerPoint[];
  originPoint: MapOriginPoint | null;
  drawRoutesByDay: boolean;
  routeGeometry: Array<[number, number]>;
  onFallback: () => void;
}

const GoogleMapOverlays: React.FC<GoogleMapOverlaysProps> = ({
  centerLat,
  centerLng,
  zoom,
  markers,
  originPoint,
  drawRoutesByDay,
  routeGeometry,
  onFallback,
}) => {
  const map = useMap();
  const status = useApiLoadingStatus();
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const lastViewportKeyRef = useRef<string>('');

  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      onFallback();
    } else if (status === APILoadingStatus.FAILED) {
      onFallback();
    }
  }, [status, onFallback]);

  const routeKey = useMemo(
    () =>
      JSON.stringify({
        pts: markers.map((m) => [m.latitude, m.longitude, m.dayNumber || 1]),
        origin: originPoint ? [originPoint.latitude, originPoint.longitude, originPoint.radiusKm || 0] : null,
        geom: routeGeometry,
        byDay: drawRoutesByDay,
      }),
    [markers, originPoint, routeGeometry, drawRoutesByDay]
  );

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    if (circleRef.current) {
      circleRef.current.setMap(null);
      circleRef.current = null;
    }

    if (
      originPoint &&
      Number.isFinite(originPoint.latitude) &&
      Number.isFinite(originPoint.longitude) &&
      originPoint.radiusKm
    ) {
      circleRef.current = new google.maps.Circle({
        map,
        center: { lat: originPoint.latitude, lng: originPoint.longitude },
        radius: originPoint.radiusKm * 1000,
        strokeColor: '#1F5C5B',
        strokeWeight: 1.5,
        strokeOpacity: 0.75,
        fillColor: '#1F5C5B',
        fillOpacity: 0.06,
      });
    }

    if (routeGeometry.length > 1) {
      polylinesRef.current.push(
        new google.maps.Polyline({
          map,
          path: routeGeometry.map(([lat, lng]) => ({ lat, lng })),
          strokeColor: '#1F5C5B',
          strokeWeight: 4,
          strokeOpacity: 0.9,
        })
      );
    }

    if (drawRoutesByDay && markers.length > 1) {
      const byDay: Record<number, MapMarkerPoint[]> = {};
      markers.forEach((m) => {
        const d = m.dayNumber || 1;
        if (!byDay[d]) byDay[d] = [];
        byDay[d].push(m);
      });

      Object.entries(byDay).forEach(([dayStr, pts]) => {
        if (pts.length > 1) {
          const dayNum = Number(dayStr);
          const color = getDayColor(dayNum);
          polylinesRef.current.push(
            new google.maps.Polyline({
              map,
              path: pts.map((p) => ({ lat: p.latitude, lng: p.longitude })),
              strokeColor: color,
              strokeOpacity: 0,
              icons: [
                {
                  icon: {
                    path: 'M 0,-1 0,1',
                    strokeOpacity: 0.85,
                    strokeColor: color,
                    scale: 3,
                  },
                  offset: '0',
                  repeat: '12px',
                },
              ],
            })
          );
        }
      });
    }

    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, [map, routeKey, markers, originPoint, routeGeometry, drawRoutesByDay]);

  const viewportKey = useMemo(
    () =>
      JSON.stringify({
        pts: markers.map((m) => [m.latitude, m.longitude]),
        origin: originPoint ? [originPoint.latitude, originPoint.longitude, originPoint.radiusKm] : null,
        c: [centerLat, centerLng, zoom],
      }),
    [markers, originPoint, centerLat, centerLng, zoom]
  );

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    if (viewportKey === lastViewportKeyRef.current) return;
    lastViewportKeyRef.current = viewportKey;

    const boundPoints = markers.map((m) => ({ lat: m.latitude, lng: m.longitude }));
    if (originPoint && Number.isFinite(originPoint.latitude) && Number.isFinite(originPoint.longitude)) {
      boundPoints.push({ lat: originPoint.latitude, lng: originPoint.longitude });
    }

    if (boundPoints.length > 1) {
      const bounds = new google.maps.LatLngBounds();
      boundPoints.forEach((pt) => bounds.extend(pt));
      map.fitBounds(bounds, 45);
    } else if (boundPoints.length === 1) {
      map.setCenter(boundPoints[0]);
      map.setZoom(Math.min(14, Math.max(zoom, 12)));
    } else {
      map.setCenter({ lat: centerLat, lng: centerLng });
      map.setZoom(zoom);
    }
  }, [map, viewportKey, markers, originPoint, centerLat, centerLng, zoom]);

  return null;
};

const GoogleInteractiveMap: React.FC<LeafletMapProps & { onFallback: () => void }> = ({
  center,
  zoom = 12,
  markers,
  originPoint = null,
  drawRoutesByDay = false,
  routeGeometry = [],
  selectedMarkerId = null,
  onSelectMarker,
  height = '540px',
  onFallback,
}) => {
  const validMarkers = useMemo(
    () => markers.filter((m) => Number.isFinite(m.latitude) && Number.isFinite(m.longitude)),
    [markers]
  );
  const [originMarkerRef, originMarkerInstance] = useAdvancedMarkerRef();
  const [originInfoOpen, setOriginInfoOpen] = useState(false);

  return (
    <div
      style={{
        width: '100%',
        height,
        minHeight: height,
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
      }}
    >
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN" libraries={['marker']}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: center[0], lng: center[1] }}
          defaultZoom={zoom}
          gestureHandling="greedy"
          style={{ width: '100%', height: '100%' }}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          <GoogleMapOverlays
            centerLat={center[0]}
            centerLng={center[1]}
            zoom={zoom}
            markers={validMarkers}
            originPoint={originPoint}
            drawRoutesByDay={drawRoutesByDay}
            routeGeometry={routeGeometry}
            onFallback={onFallback}
          />

          {originPoint && Number.isFinite(originPoint.latitude) && Number.isFinite(originPoint.longitude) && (
            <>
              <AdvancedMarker
                ref={originMarkerRef}
                position={{ lat: originPoint.latitude, lng: originPoint.longitude }}
                zIndex={900}
                title={originPoint.label || 'Selected Location'}
                onClick={() => setOriginInfoOpen(true)}
              >
                <div
                  style={{
                    width: '16px',
                    height: '16px',
                    borderRadius: '9999px',
                    background: '#1C1C1E',
                    border: '3px solid #FAF9F6',
                    boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
                    transform: 'translateY(50%)',
                  }}
                />
              </AdvancedMarker>
              {originInfoOpen && originMarkerInstance && (
                <InfoWindow anchor={originMarkerInstance} onCloseClick={() => setOriginInfoOpen(false)}>
                  <strong style={{ fontFamily: 'Inter, sans-serif', color: '#1C1C1E' }}>
                    {originPoint.label || 'Selected Location'}
                  </strong>
                </InfoWindow>
              )}
            </>
          )}

          {validMarkers.map((m, idx) => (
            <StopAdvancedMarker
              key={m.id}
              markerData={m}
              index={idx}
              isSelected={selectedMarkerId !== null && String(selectedMarkerId) === String(m.id)}
              onSelect={onSelectMarker}
            />
          ))}
        </GoogleMap>
      </APIProvider>
    </div>
  );
};

const LeafletFallbackMap: React.FC<LeafletMapProps> = ({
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
      const byDay: Record<number, MapMarkerPoint[]> = {};
      validMarkers.forEach((m) => {
        const d = m.dayNumber || 1;
        if (!byDay[d]) byDay[d] = [];
        byDay[d].push(m);
      });

      Object.entries(byDay).forEach(([dayStr, pts]) => {
        if (pts.length > 1) {
          const day = Number(dayStr);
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

export const LeafletMap: React.FC<LeafletMapProps> = (props) => {
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setUseFallback(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const handleFallback = useCallback(() => {
    setUseFallback(true);
  }, []);

  if (GOOGLE_MAPS_API_KEY && !useFallback) {
    return <GoogleInteractiveMap {...props} onFallback={handleFallback} />;
  }

  return <LeafletFallbackMap {...props} />;
};
