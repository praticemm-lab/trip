export interface MapsPoint {
  latitude?: number | null;
  longitude?: number | null;
  label?: string;
}

function formatPointParam(p: MapsPoint): string | null {
  if (p.latitude != null && p.longitude != null && Number.isFinite(p.latitude) && Number.isFinite(p.longitude)) {
    return `${p.latitude},${p.longitude}`;
  }
  if (p.label && p.label.trim()) {
    return p.label.trim();
  }
  return null;
}

export function buildGoogleMapsPlaceUrl(point: MapsPoint): string {
  const q = formatPointParam(point) || 'India';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function buildGoogleMapsDirectionsUrl(
  origin: MapsPoint,
  destination: MapsPoint,
  waypoints: MapsPoint[] = [],
  travelMode: 'driving' | 'walking' | 'cycling' = 'driving'
): string {
  const orig = formatPointParam(origin);
  const dest = formatPointParam(destination);
  if (!dest) return buildGoogleMapsPlaceUrl(origin);

  const gMode = travelMode === 'cycling' ? 'bicycling' : travelMode;
  const params = new URLSearchParams({
    api: '1',
    destination: dest,
    travelmode: gMode,
  });
  if (orig) params.set('origin', orig);

  const wpCoords = waypoints
    .map(formatPointParam)
    .filter((v): v is string => Boolean(v))
    .slice(0, 9);
  if (wpCoords.length > 0) {
    params.set('waypoints', wpCoords.join('|'));
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Split long multi-stop day routes into Google Maps URL segments (max 9 intermediate waypoints per URL).
 */
export function buildSegmentedGoogleMapsDayUrls(
  stops: MapsPoint[],
  travelMode: 'driving' | 'walking' | 'cycling' = 'driving'
): Array<{ label: string; url: string }> {
  const valid = stops.filter((s) => formatPointParam(s) !== null);
  if (valid.length === 0) return [];
  if (valid.length === 1) {
    return [{ label: 'Open stop in Google Maps', url: buildGoogleMapsPlaceUrl(valid[0]) }];
  }

  const MAX_CHUNK = 10; // origin + up to 8 waypoints + destination
  const segments: Array<{ label: string; url: string }> = [];
  let start = 0;
  let part = 1;
  while (start < valid.length - 1) {
    const end = Math.min(valid.length - 1, start + MAX_CHUNK - 1);
    const slice = valid.slice(start, end + 1);
    const url = buildGoogleMapsDirectionsUrl(
      slice[0],
      slice[slice.length - 1],
      slice.slice(1, -1),
      travelMode
    );
    segments.push({
      label: valid.length <= MAX_CHUNK ? 'Open Day Route in Google Maps' : `Open Route Part ${part} in Google Maps`,
      url,
    });
    start = end;
    part += 1;
  }
  return segments;
}
