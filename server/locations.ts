import { config } from './security';
import { HttpError } from './store';

const CACHE_TTL_MS = 600 * 1000;
const ttlCache = new Map<string, { expiresAt: number; value: unknown }>();

export const INDIA_STATES_AND_UTS: readonly string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi (NCT)',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

function cacheGet<T>(key: string): T | null {
  const entry = ttlCache.get(key);
  if (!entry) return null;
  if (Date.now() >= entry.expiresAt) {
    ttlCache.delete(key);
    return null;
  }
  return entry.value as T;
}

function cacheSet(key: string, value: unknown, ttlMs = CACHE_TTL_MS): void {
  if (ttlCache.size > 512) {
    const oldest = Array.from(ttlCache.entries())
      .sort((a, b) => a[1].expiresAt - b[1].expiresAt)
      .slice(0, 100);
    for (const [k] of oldest) ttlCache.delete(k);
  }
  ttlCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

let nominatimQueue: Promise<void> = Promise.resolve();
let lastNominatimCallMs = 0;

async function waitForNominatimSlot(): Promise<void> {
  const prev = nominatimQueue;
  let release!: () => void;
  nominatimQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    const elapsed = Date.now() - lastNominatimCallMs;
    if (elapsed < 1000) {
      await new Promise((r) => setTimeout(r, 1000 - elapsed));
    }
    lastNominatimCallMs = Date.now();
  } finally {
    release();
  }
}

async function fetchWithRetry(
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number; retries?: number } = {}
): Promise<Response | null> {
  const { method = 'GET', headers = {}, body, timeoutMs = 8000, retries = 2 } = options;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      if (url.includes('nominatim.openstreetmap.org')) {
        await waitForNominatimSlot();
      }
      const resp = await fetch(url, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (resp.status === 200) return resp;
      if ([429, 502, 503, 504].includes(resp.status) && attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
        continue;
      }
      return resp;
    } catch {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
      }
    }
  }
  return null;
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371.0;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const p1 = toRad(lat1);
  const p2 = toRad(lat2);
  const dp = toRad(lat2 - lat1);
  const dl = toRad(lon2 - lon1);
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(r * c * 100) / 100;
}

export function isWithinIndiaBounds(latitude: number, longitude: number): boolean {
  return latitude >= 6.5 && latitude <= 37.5 && longitude >= 68.0 && longitude <= 97.5;
}

function normalizeStateForSearch(state?: string | null): string | null {
  if (!state) return null;
  const cleaned = state.trim();
  if (!cleaned) return null;
  if (cleaned.toLowerCase().startsWith('delhi')) return 'Delhi';
  return cleaned;
}

function canonicalStateLabel(rawState?: string | null): string | null {
  if (!rawState) return null;
  const cleaned = rawState.replace(/\s+/g, ' ').trim();
  const low = cleaned.toLowerCase();
  if (['delhi', 'nct of delhi', 'new delhi', 'delhi (nct)'].includes(low)) {
    return 'Delhi (NCT)';
  }
  const found = INDIA_STATES_AND_UTS.find((st) => st.toLowerCase() === low);
  return found || cleaned;
}

let gmpQuotaLatchedUntil = 0;

export function isGmpQuotaLatched(): boolean {
  return Date.now() < gmpQuotaLatchedUntil;
}

function latchGmpQuotaIfHit(status: number, body?: Record<string, unknown> | null): boolean {
  const errObj = body?.error as { status?: string } | undefined;
  const gStatus = typeof body?.status === 'string' ? body.status : '';
  if (status === 429 || errObj?.status === 'RESOURCE_EXHAUSTED' || gStatus === 'OVER_QUERY_LIMIT') {
    gmpQuotaLatchedUntil = Date.now() + 10 * 60 * 1000;
    return true;
  }
  return false;
}

function decodeEncodedPolyline(encoded: string): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dlat;

    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20 && index < encoded.length);
    const dlng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dlng;

    points.push([Math.round((lat / 1e5) * 1e6) / 1e6, Math.round((lng / 1e5) * 1e6) / 1e6]);
  }
  return points;
}

function mapGoogleTypeToCategory(types: string[], requestedCat?: string | null): string {
  const set = new Set(types);
  if (requestedCat && requestedCat !== 'All') {
    if (requestedCat === 'Fuel' && (set.has('gas_station') || set.has('electric_vehicle_charging_station'))) return 'Fuel';
    if (requestedCat === 'Hotel' && (set.has('lodging') || set.has('hotel') || set.has('resort_hotel'))) return 'Hotel';
    if (requestedCat === 'Hospital' && (set.has('hospital') || set.has('medical_clinic') || set.has('doctor'))) return 'Hospital';
    if (requestedCat === 'Pharmacy' && set.has('pharmacy')) return 'Pharmacy';
    if (requestedCat === 'ATM' && (set.has('atm') || set.has('bank'))) return 'ATM';
    if (requestedCat === 'Parking' && set.has('parking')) return 'Parking';
    if ((requestedCat === 'Restaurant' || requestedCat === 'Food') && ['restaurant', 'cafe', 'bakery', 'meal_takeaway', 'food'].some((t) => set.has(t))) {
      return requestedCat;
    }
  }
  if (set.has('gas_station')) return 'Fuel';
  if (set.has('lodging') || set.has('hotel')) return 'Hotel';
  if (set.has('hospital')) return 'Hospital';
  if (set.has('pharmacy')) return 'Pharmacy';
  if (set.has('atm')) return 'ATM';
  if (set.has('parking')) return 'Parking';
  if (['restaurant', 'cafe', 'bakery', 'meal_takeaway', 'food'].some((t) => set.has(t))) return 'Food';
  if (['museum', 'art_gallery'].some((t) => set.has(t))) return 'Museum';
  if (['park', 'natural_feature', 'campground', 'zoo'].some((t) => set.has(t))) return 'Nature';
  if (['shopping_mall', 'market', 'store'].some((t) => set.has(t))) return 'Market';
  return 'Landmark';
}

function mapOsmTagsToCategory(tags: Record<string, string>, requestedCat?: string): string {
  const amenity = tags.amenity || '';
  const tourism = tags.tourism || '';
  const leisure = tags.leisure || '';
  const shop = tags.shop || '';

  const essentialMatched: string[] = [];
  if (amenity === 'fuel') essentialMatched.push('Fuel');
  if (['hotel', 'guest_house', 'hostel', 'resort', 'motel'].includes(tourism)) essentialMatched.push('Hotel');
  if (['hospital', 'clinic'].includes(amenity)) essentialMatched.push('Hospital');
  if (amenity === 'pharmacy') essentialMatched.push('Pharmacy');
  if (amenity === 'atm' || amenity === 'bank') essentialMatched.push('ATM');
  if (amenity === 'parking') essentialMatched.push('Parking');
  if (['restaurant', 'cafe', 'fast_food', 'ice_cream', 'food_court'].includes(amenity)) {
    essentialMatched.push('Restaurant', 'Food');
  }

  if (requestedCat && requestedCat !== 'All' && essentialMatched.includes(requestedCat)) {
    return requestedCat;
  }
  if (essentialMatched.length > 0 && requestedCat === 'Restaurant') {
    return 'Restaurant';
  }
  if (essentialMatched.length > 0 && ['Fuel', 'Hotel', 'Hospital', 'Pharmacy', 'ATM', 'Parking'].includes(essentialMatched[0])) {
    return essentialMatched[0];
  }

  if (['restaurant', 'cafe', 'fast_food', 'ice_cream', 'food_court'].includes(amenity)) return 'Food';
  if (['museum', 'gallery'].includes(tourism)) return 'Museum';
  if (['park', 'garden', 'nature_reserve'].includes(leisure) || Boolean(tags.natural)) return 'Nature';
  if (amenity === 'marketplace' || ['mall', 'department_store', 'spices'].includes(shop)) return 'Market';
  return 'Landmark';
}

function buildOverpassQuery(latitude: number, longitude: number, radiusM: number, catFilter: string): string {
  const foodRadius = Math.min(radiusM, 6000);
  switch (catFilter) {
    case 'Fuel':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["amenity"="fuel"];way(around:${radiusM},${latitude},${longitude})["amenity"="fuel"];);out center 40;`;
    case 'Hotel':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["tourism"~"hotel|guest_house|hostel|resort|motel"];way(around:${radiusM},${latitude},${longitude})["tourism"~"hotel|guest_house|hostel|resort|motel"];);out center 40;`;
    case 'Restaurant':
    case 'Food':
      return `[out:json][timeout:6];(node(around:${foodRadius},${latitude},${longitude})["amenity"~"restaurant|cafe|fast_food|food_court"];);out body 50;`;
    case 'Hospital':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["amenity"~"hospital|clinic"];way(around:${radiusM},${latitude},${longitude})["amenity"~"hospital|clinic"];);out center 40;`;
    case 'Pharmacy':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["amenity"="pharmacy"];);out body 40;`;
    case 'ATM':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["amenity"~"atm|bank"];);out body 40;`;
    case 'Parking':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["amenity"="parking"];way(around:${radiusM},${latitude},${longitude})["amenity"="parking"];);out center 40;`;
    case 'Museum':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["tourism"~"museum|gallery"];way(around:${radiusM},${latitude},${longitude})["tourism"~"museum|gallery"];);out center 40;`;
    case 'Nature':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["leisure"~"park|garden|nature_reserve"];way(around:${radiusM},${latitude},${longitude})["leisure"~"park|garden|nature_reserve"];);out center 40;`;
    case 'Market':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["amenity"="marketplace"];node(around:${radiusM},${latitude},${longitude})["shop"~"mall|department_store|spices"];way(around:${radiusM},${latitude},${longitude})["shop"~"mall|department_store"];);out center 40;`;
    case 'Landmark':
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["tourism"~"attraction|viewpoint|monument"];node(around:${radiusM},${latitude},${longitude})["historic"~"monument|fort|palace|temple|memorial"];way(around:${radiusM},${latitude},${longitude})["historic"~"monument|fort|palace|temple|memorial"];);out center 50;`;
    default:
      return `[out:json][timeout:6];(node(around:${radiusM},${latitude},${longitude})["tourism"~"attraction|museum|gallery|viewpoint|monument"];node(around:${radiusM},${latitude},${longitude})["historic"~"monument|fort|palace|temple|memorial"];node(around:${foodRadius},${latitude},${longitude})["amenity"~"restaurant|cafe|marketplace"];node(around:${radiusM},${latitude},${longitude})["leisure"~"park|garden"];);out body 60;`;
  }
}

export interface LocationSearchItem {
  name: string;
  display_name: string;
  state: string | null;
  latitude: number;
  longitude: number;
  provider: string;
}

export async function searchLocationsIndia(
  query: string,
  limit = 6,
  state?: string | null
): Promise<LocationSearchItem[]> {
  const cleaned = query.replace(/\s+/g, ' ').trim();
  const stateNorm = normalizeStateForSearch(state);
  if (cleaned.length < 2 && !stateNorm) return [];

  let searchText = cleaned;
  if (stateNorm) {
    if (!cleaned) {
      searchText = `${stateNorm}, India`;
    } else if (!cleaned.toLowerCase().includes(stateNorm.toLowerCase())) {
      searchText = `${cleaned}, ${stateNorm}, India`;
    }
  }

  const cacheKey = `loc_search:${searchText.toLowerCase()}:${(stateNorm || '').toLowerCase()}:${limit}`;
  const cached = cacheGet<LocationSearchItem[]>(cacheKey);
  if (cached) return cached;

  if (config.googleMapsApiKey && !isGmpQuotaLatched()) {
    const resp = await fetchWithRetry('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': config.googleMapsApiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.addressComponents',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify({
        textQuery: searchText,
        regionCode: 'in',
        languageCode: 'en',
        pageSize: Math.min(20, Math.max(1, limit)),
      }),
      timeoutMs: 5000,
      retries: 0,
    });
    if (resp) {
      const data = (await resp.json().catch(() => ({}))) as {
        places?: Array<{
          displayName?: { text?: string };
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          addressComponents?: Array<{ types?: string[]; longText?: string }>;
        }>;
        error?: { status?: string };
      };
      if (!latchGmpQuotaIfHit(resp.status, data as Record<string, unknown>) && resp.status === 200 && Array.isArray(data.places)) {
        const results: LocationSearchItem[] = [];
        for (const item of data.places.slice(0, limit)) {
          const lat = item.location?.latitude;
          const lon = item.location?.longitude;
          if (typeof lat !== 'number' || typeof lon !== 'number') continue;
          if (!isWithinIndiaBounds(lat, lon)) continue;
          const stateComp = item.addressComponents?.find((c) => c.types?.includes('administrative_area_level_1'))?.longText;
          const resolvedState = canonicalStateLabel(stateComp || state || null);
          results.push({
            name: String(item.displayName?.text || cleaned || stateNorm || ''),
            display_name: String(item.formattedAddress || item.displayName?.text || searchText),
            state: resolvedState,
            latitude: Math.round(lat * 1e6) / 1e6,
            longitude: Math.round(lon * 1e6) / 1e6,
            provider: 'Google Places API (New)',
          });
        }
        if (results.length > 0) {
          cacheSet(cacheKey, results);
          return results;
        }
      }
    }
  }

  const nomParams = new URLSearchParams({
    q: searchText,
    format: 'jsonv2',
    limit: String(stateNorm ? Math.max(limit, 10) : limit),
    countrycodes: 'in',
    addressdetails: '1',
  });
  const nomResp = await fetchWithRetry(
    `https://nominatim.openstreetmap.org/search?${nomParams.toString()}`,
    {
      headers: { 'User-Agent': config.nominatimUserAgent },
      timeoutMs: 9000,
    }
  );

  if (nomResp && nomResp.status === 200) {
    const rows = (await nomResp.json()) as Array<Record<string, unknown>>;
    const results: LocationSearchItem[] = [];
    const seen = new Set<string>();
    for (const r of rows) {
      const disp = String(r.display_name || '');
      const short = String(r.name || disp.split(',')[0] || '').trim();
      if (!short) continue;
      const addr = (r.address || {}) as Record<string, string>;
      const rawState = addr.state || addr.state_district || (stateNorm ? state : null);
      const rowState = canonicalStateLabel(rawState);
      if (stateNorm) {
        const haystack = `${rowState || ''} ${disp}`.toLowerCase();
        if (!haystack.includes(stateNorm.toLowerCase())) continue;
      }
      const dedupeKey = `${short.toLowerCase()}:${(rowState || '').toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      results.push({
        name: short,
        display_name: disp,
        state: rowState,
        latitude: Math.round(Number(r.lat) * 1e6) / 1e6,
        longitude: Math.round(Number(r.lon) * 1e6) / 1e6,
        provider: 'OpenStreetMap Nominatim',
      });
      if (results.length >= limit) break;
    }
    if (results.length > 0) {
      cacheSet(cacheKey, results);
      return results;
    }
  }

  // Fallback to Komoot Photon geocoder filtered to India bounds
  const photonParams = new URLSearchParams({
    q: searchText,
    limit: String(Math.max(limit * 2, 10)),
    lang: 'en',
  });
  const photonResp = await fetchWithRetry(`https://photon.komoot.io/api/?${photonParams.toString()}`, {
    headers: { 'User-Agent': config.nominatimUserAgent },
    timeoutMs: 7500,
    retries: 1,
  });

  if (photonResp && photonResp.status === 200) {
    const data = (await photonResp.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: Record<string, unknown>;
      }>;
    };
    const results: LocationSearchItem[] = [];
    const seen = new Set<string>();
    for (const feat of data.features || []) {
      const coords = feat.geometry?.coordinates;
      const props = feat.properties || {};
      if (!coords || coords.length < 2) continue;
      const lon = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !isWithinIndiaBounds(lat, lon)) continue;
      const country = String(props.countrycode || props.country || '').toUpperCase();
      if (country && country !== 'IN' && country !== 'INDIA') continue;

      const name = String(props.name || props.city || props.town || props.state || '').trim();
      if (!name) continue;
      const rawState = typeof props.state === 'string' ? props.state : stateNorm ? state : null;
      const rowState = canonicalStateLabel(rawState);
      const disp = [name, props.city, rowState, 'India'].filter(Boolean).join(', ');
      if (stateNorm) {
        const haystack = `${rowState || ''} ${disp}`.toLowerCase();
        if (!haystack.includes(stateNorm.toLowerCase())) continue;
      }
      const dedupeKey = `${name.toLowerCase()}:${(rowState || '').toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      results.push({
        name,
        display_name: disp,
        state: rowState,
        latitude: Math.round(lat * 1e6) / 1e6,
        longitude: Math.round(lon * 1e6) / 1e6,
        provider: 'OpenStreetMap Photon',
      });
      if (results.length >= limit) break;
    }
    if (results.length > 0) {
      cacheSet(cacheKey, results);
    }
    return results;
  }

  return [];
}

export async function reverseGeocodeIndia(latitude: number, longitude: number) {
  const latR = Math.round(latitude * 1e5) / 1e5;
  const lonR = Math.round(longitude * 1e5) / 1e5;
  const cacheKey = `rev_geo:${latR}:${lonR}`;
  const cached = cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  if (config.googleMapsApiKey && !isGmpQuotaLatched()) {
    const params = new URLSearchParams({
      latlng: `${latR},${lonR}`,
      region: 'in',
      key: config.googleMapsApiKey,
    });
    const resp = await fetchWithRetry(
      `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`,
      { timeoutMs: 5000, retries: 0 }
    );
    if (resp) {
      const data = (await resp.json().catch(() => ({}))) as { status?: string; results?: Array<Record<string, unknown>> };
      if (!latchGmpQuotaIfHit(resp.status, data as Record<string, unknown>) && resp.status === 200 && data.status === 'OK' && data.results && data.results.length > 0) {
        const top = data.results[0];
        const comps: Record<string, string> = {};
        for (const c of (top.address_components as Array<{ types?: string[]; long_name?: string }>) || []) {
          if (c.types && c.types[0] && c.long_name) {
            comps[c.types[0]] = c.long_name;
          }
        }
        const result = {
          display_name: String(top.formatted_address || `${latR}, ${lonR}`),
          locality: comps.sublocality_level_1 || comps.locality || null,
          city: comps.locality || comps.administrative_area_level_2 || null,
          state: comps.administrative_area_level_1 || null,
          country_code: comps.country || 'IN',
          latitude: latR,
          longitude: lonR,
          within_india: isWithinIndiaBounds(latR, lonR),
          provider: 'Google Geocoding API',
        };
        cacheSet(cacheKey, result);
        return result;
      }
    }
  }

  const nomParams = new URLSearchParams({
    lat: String(latR),
    lon: String(lonR),
    format: 'jsonv2',
    addressdetails: '1',
    zoom: '14',
  });
  const nomResp = await fetchWithRetry(
    `https://nominatim.openstreetmap.org/reverse?${nomParams.toString()}`,
    { headers: { 'User-Agent': config.nominatimUserAgent }, timeoutMs: 9000 }
  );
  if (nomResp && nomResp.status === 200) {
    const data = (await nomResp.json()) as { display_name?: string; address?: Record<string, string> };
    const addr = data.address || {};
    const locality = addr.suburb || addr.neighbourhood || addr.village || addr.town || null;
    const city = addr.city || addr.town || addr.state_district || addr.county || null;
    const state = addr.state || null;
    const cc = (addr.country_code || '').toUpperCase() || (isWithinIndiaBounds(latR, lonR) ? 'IN' : 'UNKNOWN');
    const result = {
      display_name: data.display_name || `${locality || city || 'Selected Location'} (${latR}, ${lonR})`,
      locality,
      city,
      state,
      country_code: cc,
      latitude: latR,
      longitude: lonR,
      within_india: cc === 'IN' || isWithinIndiaBounds(latR, lonR),
      provider: 'OpenStreetMap Nominatim',
    };
    cacheSet(cacheKey, result);
    return result;
  }

  const photonResp = await fetchWithRetry(
    `https://photon.komoot.io/reverse?lat=${encodeURIComponent(String(latR))}&lon=${encodeURIComponent(String(lonR))}&lang=en`,
    { headers: { 'User-Agent': config.nominatimUserAgent }, timeoutMs: 5000, retries: 0 }
  );
  if (photonResp && photonResp.status === 200) {
    try {
      const pData = (await photonResp.json()) as {
        features?: Array<{ properties?: Record<string, unknown> }>;
      };
      const props = pData.features?.[0]?.properties || {};
      const locality = (props.locality || props.district || props.street || null) as string | null;
      const city = (props.city || props.county || props.name || null) as string | null;
      const state = (props.state || null) as string | null;
      const cc = String(props.countrycode || '').toUpperCase() || (isWithinIndiaBounds(latR, lonR) ? 'IN' : 'UNKNOWN');
      const dispParts = [props.name, props.street, locality, city, state].filter(Boolean);
      const result = {
        display_name: dispParts.length > 0 ? dispParts.join(', ') : `Selected Location (${latR}, ${lonR})`,
        locality,
        city,
        state,
        country_code: cc,
        latitude: latR,
        longitude: lonR,
        within_india: cc === 'IN' || isWithinIndiaBounds(latR, lonR),
        provider: 'OpenStreetMap Photon',
      };
      cacheSet(cacheKey, result);
      return result;
    } catch {
      // fall through to coordinate fallback
    }
  }

  return {
    display_name: `Coordinates (${latR}, ${lonR})`,
    locality: null,
    city: null,
    state: null,
    country_code: isWithinIndiaBounds(latR, lonR) ? 'IN' : 'UNKNOWN',
    latitude: latR,
    longitude: lonR,
    within_india: isWithinIndiaBounds(latR, lonR),
    provider: 'Coordinate Fallback',
  };
}

export async function geocodePlaceAccurate(
  placeName: string,
  destination: string
): Promise<[number, number, string] | null> {
  const queries = [`${placeName}, ${destination}, India`, `${placeName}, India`];
  for (const q of queries) {
    const matches = await searchLocationsIndia(q, 1);
    if (matches.length > 0) {
      const top = matches[0];
      return [top.latitude, top.longitude, top.display_name];
    }
  }
  return null;
}

export interface NearbyPlaceItem {
  external_id: string;
  name: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  provider: string;
  rating: number | null;
  opening_hours: string | null;
  phone: string | null;
  google_maps_url: string;
}

async function findNearbyViaNominatim(
  latitude: number,
  longitude: number,
  radiusKm: number,
  category: string | null,
  limit: number
): Promise<{ places: NearbyPlaceItem[]; anyOk: boolean }> {
  const dlat = radiusKm / 111.0;
  const cosLat = Math.max(0.2, Math.cos((latitude * Math.PI) / 180));
  const dlon = radiusKm / (111.0 * cosLat);
  const viewbox = `${longitude - dlon},${latitude + dlat},${longitude + dlon},${latitude - dlat}`;

  const catQueries: Array<[string, string]> = [
    ['Landmark', 'temple'],
    ['Landmark', 'palace'],
    ['Landmark', 'monument'],
    ['Food', 'restaurant'],
    ['Food', 'cafe'],
    ['Museum', 'museum'],
    ['Nature', 'park'],
    ['Nature', 'lake'],
    ['Market', 'mall'],
    ['Market', 'market'],
    ['Fuel', 'petrol pump'],
    ['Fuel', 'fuel station'],
    ['Hotel', 'hotel'],
    ['Restaurant', 'restaurant'],
    ['Hospital', 'hospital'],
    ['Pharmacy', 'pharmacy'],
    ['ATM', 'atm'],
    ['Parking', 'parking'],
  ];

  const selectedQueries =
    category && category !== 'All'
      ? catQueries.filter(([c]) => c === category).slice(0, 2)
      : [
          ['Landmark', 'temple'],
          ['Food', 'restaurant'],
          ['Museum', 'museum'],
        ];

  const places: NearbyPlaceItem[] = [];
  const seenNames = new Set<string>();
  let anyOk = false;

  for (const [catLabel, qTerm] of selectedQueries) {
    const params = new URLSearchParams({
      q: qTerm,
      format: 'jsonv2',
      viewbox,
      bounded: '1',
      limit: '10',
      countrycodes: 'in',
      addressdetails: '1',
      extratags: '1',
    });
    const resp = await fetchWithRetry(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {
        headers: { 'User-Agent': config.nominatimUserAgent },
        timeoutMs: 5000,
        retries: 0,
      }
    );
    if (!resp || resp.status !== 200) continue;
    let rows: Array<Record<string, unknown>> = [];
    try {
      rows = (await resp.json()) as Array<Record<string, unknown>>;
    } catch {
      continue;
    }
    anyOk = true;
    for (const r of rows) {
      const disp = String(r.display_name || '');
      const name = String(r.name || disp.split(',')[0] || '').trim();
      if (!name) continue;
      const norm = name.toLowerCase();
      if (seenNames.has(norm)) continue;
      const plat = Math.round(Number(r.lat) * 1e6) / 1e6;
      const plon = Math.round(Number(r.lon) * 1e6) / 1e6;
      if (!Number.isFinite(plat) || !Number.isFinite(plon)) continue;
      const dist = haversineKm(latitude, longitude, plat, plon);
      if (dist > radiusKm) continue;
      seenNames.add(norm);
      const addr = (r.address || {}) as Record<string, string>;
      const addrParts = [addr.road, addr.suburb || addr.neighbourhood, addr.city || addr.town || addr.state].filter(
        Boolean
      );
      const address = addrParts.join(', ') || disp || `${dist} km from selected point`;
      const extratags = (r.extratags || {}) as Record<string, string>;
      places.push({
        external_id: `nom-${String(r.place_id || `${plat}-${plon}`)}`,
        name,
        category: catLabel,
        address,
        latitude: plat,
        longitude: plon,
        distance_km: dist,
        provider: 'OpenStreetMap Nominatim',
        rating: null,
        opening_hours: extratags.opening_hours || null,
        phone: extratags.phone || extratags['contact:phone'] || null,
        google_maps_url: `https://www.google.com/maps/search/?api=1&query=${plat},${plon}`,
      });
    }
  }

  places.sort((a, b) => a.distance_km - b.distance_km);
  return { places: places.slice(0, limit), anyOk };
}

async function findNearbyViaPhoton(
  latitude: number,
  longitude: number,
  radiusKm: number,
  category: string | null,
  limit: number
): Promise<{ places: NearbyPlaceItem[]; anyOk: boolean }> {
  const dlat = radiusKm / 111.0;
  const cosLat = Math.max(0.2, Math.cos((latitude * Math.PI) / 180));
  const dlon = radiusKm / (111.0 * cosLat);
  const bbox = `${(longitude - dlon).toFixed(5)},${(latitude - dlat).toFixed(5)},${(longitude + dlon).toFixed(5)},${(latitude + dlat).toFixed(5)}`;

  const rev = await reverseGeocodeIndia(latitude, longitude);
  const areaHint = String(rev.city || rev.locality || rev.state || 'India').trim() || 'India';

  const categorySpecs: Record<string, Array<{ catLabel: string; osmTag: string; terms: string[] }>> = {
    Fuel: [{ catLabel: 'Fuel', osmTag: 'amenity:fuel', terms: ['petrol', 'fuel', 'indian oil', areaHint] }],
    Hotel: [{ catLabel: 'Hotel', osmTag: 'tourism:hotel', terms: ['hotel', 'resort', areaHint] }],
    Hospital: [{ catLabel: 'Hospital', osmTag: 'amenity:hospital', terms: ['hospital', 'clinic', areaHint] }],
    Pharmacy: [{ catLabel: 'Pharmacy', osmTag: 'amenity:pharmacy', terms: ['pharmacy', 'medical', areaHint] }],
    ATM: [{ catLabel: 'ATM', osmTag: 'amenity:atm', terms: ['atm', 'bank', areaHint] }],
    Parking: [{ catLabel: 'Parking', osmTag: 'amenity:parking', terms: ['parking', areaHint] }],
    Restaurant: [{ catLabel: 'Restaurant', osmTag: 'amenity:restaurant', terms: ['restaurant', 'cafe', areaHint] }],
    Food: [{ catLabel: 'Food', osmTag: 'amenity:restaurant', terms: ['restaurant', 'cafe', areaHint] }],
    Museum: [{ catLabel: 'Museum', osmTag: 'tourism:museum', terms: ['museum', areaHint] }],
    Nature: [{ catLabel: 'Nature', osmTag: 'leisure:park', terms: ['park', 'garden', 'lake'] }],
    Market: [{ catLabel: 'Market', osmTag: 'shop:mall', terms: ['market', 'mall', 'bazaar'] }],
    Landmark: [{ catLabel: 'Landmark', osmTag: 'tourism:attraction', terms: ['temple', 'fort', 'palace', areaHint] }],
  };

  const specs =
    category && category !== 'All' && categorySpecs[category]
      ? categorySpecs[category]
      : [
          { catLabel: 'Landmark', osmTag: 'tourism:attraction', terms: ['temple', areaHint] },
          { catLabel: 'Food', osmTag: 'amenity:restaurant', terms: ['restaurant'] },
          { catLabel: 'Hotel', osmTag: 'tourism:hotel', terms: ['hotel'] },
          { catLabel: 'Fuel', osmTag: 'amenity:fuel', terms: ['petrol'] },
        ];

  const places: NearbyPlaceItem[] = [];
  const seenNames = new Set<string>();
  let anyOk = false;

  for (const spec of specs) {
    for (const term of spec.terms) {
      if (places.length >= limit) break;
      const params = new URLSearchParams({
        q: term,
        lat: String(latitude),
        lon: String(longitude),
        bbox,
        osm_tag: spec.osmTag,
        limit: String(Math.min(20, Math.max(limit, 12))),
        lang: 'en',
      });
      const resp = await fetchWithRetry(`https://photon.komoot.io/api/?${params.toString()}`, {
        headers: { 'User-Agent': config.nominatimUserAgent },
        timeoutMs: 6000,
        retries: 0,
      });
      if (!resp || resp.status !== 200) continue;
      let features: Array<{ geometry?: { coordinates?: [number, number] }; properties?: Record<string, unknown> }> = [];
      try {
        const data = (await resp.json()) as {
          features?: Array<{ geometry?: { coordinates?: [number, number] }; properties?: Record<string, unknown> }>;
        };
        features = Array.isArray(data.features) ? data.features : [];
      } catch {
        continue;
      }
      anyOk = true;
      for (const feat of features) {
        const coords = feat.geometry?.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) continue;
        const plon = Math.round(Number(coords[0]) * 1e6) / 1e6;
        const plat = Math.round(Number(coords[1]) * 1e6) / 1e6;
        if (!Number.isFinite(plat) || !Number.isFinite(plon)) continue;
        const dist = haversineKm(latitude, longitude, plat, plon);
        if (dist > radiusKm) continue;

        const props = feat.properties || {};
        const cc = String(props.countrycode || '').toUpperCase();
        if (cc && cc !== 'IN' && !isWithinIndiaBounds(plat, plon)) continue;

        const name = String(props.name || '').trim();
        if (!name) continue;
        const norm = name.toLowerCase();
        if (seenNames.has(norm)) continue;
        seenNames.add(norm);

        const addrParts = [
          props.street,
          props.district || props.locality,
          props.city || props.county,
          props.state,
        ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
        const address = addrParts.join(', ') || `${dist} km from selected point`;

        places.push({
          external_id: `photon-${String(props.osm_type || 'N')}-${String(props.osm_id || `${plat}-${plon}`)}`,
          name,
          category: spec.catLabel,
          address,
          latitude: plat,
          longitude: plon,
          distance_km: dist,
          provider: 'OpenStreetMap Photon',
          rating: null,
          opening_hours: null,
          phone: null,
          google_maps_url: `https://www.google.com/maps/search/?api=1&query=${plat},${plon}`,
        });
      }
      if (category && category !== 'All' && places.length >= Math.min(limit, 8)) {
        break;
      }
    }
  }

  places.sort((a, b) => a.distance_km - b.distance_km);
  return { places: places.slice(0, limit), anyOk };
}

export async function findNearbyPlacesAccurate(
  latitude: number,
  longitude: number,
  radiusKm = 15.0,
  category?: string | null,
  limit = 25
) {
  const clampedRadius = Math.max(0.5, Math.min(25.0, Number(radiusKm) || 15.0));
  const radiusM = Math.floor(clampedRadius * 1000);
  const googleConfigured = Boolean(config.googleMapsApiKey);
  const catFilter = category && category !== 'All' ? category : 'All';

  const cacheKey = `nearby:${latitude.toFixed(3)}:${longitude.toFixed(3)}:${clampedRadius}:${catFilter}:${limit}`;
  const cached = cacheGet<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  if (googleConfigured && !isGmpQuotaLatched()) {
    const typeMap: Record<string, string[]> = {
      Food: ['restaurant', 'cafe'],
      Restaurant: ['restaurant', 'cafe'],
      Hotel: ['lodging'],
      Fuel: ['gas_station'],
      Hospital: ['hospital'],
      Pharmacy: ['pharmacy'],
      ATM: ['atm'],
      Parking: ['parking'],
      Museum: ['museum'],
      Nature: ['park'],
      Market: ['shopping_mall'],
      Landmark: ['tourist_attraction'],
    };
    const includedTypes =
      catFilter === 'All'
        ? ['tourist_attraction', 'restaurant', 'lodging', 'museum', 'park']
        : typeMap[catFilter] || ['tourist_attraction'];
    const resp = await fetchWithRetry('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': config.googleMapsApiKey,
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.types,places.rating,places.currentOpeningHours,places.nationalPhoneNumber,places.googleMapsUri',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify({
        includedTypes,
        maxResultCount: Math.min(20, Math.max(1, limit)),
        rankPreference: 'DISTANCE',
        languageCode: 'en',
        regionCode: 'in',
        locationRestriction: {
          circle: {
            center: { latitude, longitude },
            radius: radiusM,
          },
        },
      }),
      timeoutMs: 6000,
      retries: 0,
    });
    if (resp) {
      const data = (await resp.json().catch(() => ({}))) as {
        places?: Array<{
          id?: string;
          displayName?: { text?: string };
          shortFormattedAddress?: string;
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          types?: string[];
          rating?: number;
          currentOpeningHours?: { openNow?: boolean };
          nationalPhoneNumber?: string;
          googleMapsUri?: string;
        }>;
        error?: { status?: string };
      };
      if (!latchGmpQuotaIfHit(resp.status, data as Record<string, unknown>) && resp.status === 200 && Array.isArray(data.places) && data.places.length > 0) {
        const places: NearbyPlaceItem[] = [];
        for (const item of data.places) {
          const lat = item.location?.latitude;
          const lon = item.location?.longitude;
          if (typeof lat !== 'number' || typeof lon !== 'number') continue;
          const plat = Math.round(lat * 1e6) / 1e6;
          const plon = Math.round(lon * 1e6) / 1e6;
          const dist = haversineKm(latitude, longitude, plat, plon);
          if (dist > clampedRadius) continue;
          places.push({
            external_id: String(item.id || `g-${plat}-${plon}`),
            name: String(item.displayName?.text || 'Unnamed Place'),
            category: mapGoogleTypeToCategory(item.types || [], catFilter),
            address: String(item.shortFormattedAddress || item.formattedAddress || 'Near selected location'),
            latitude: plat,
            longitude: plon,
            distance_km: dist,
            provider: 'Google Places API (New)',
            rating: typeof item.rating === 'number' ? item.rating : null,
            opening_hours:
              item.currentOpeningHours?.openNow === true
                ? 'Open now'
                : item.currentOpeningHours?.openNow === false
                  ? 'Closed now'
                  : null,
            phone: item.nationalPhoneNumber || null,
            google_maps_url: item.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${plat},${plon}`,
          });
        }
        if (places.length > 0) {
          places.sort((a, b) => a.distance_km - b.distance_km);
          const result = {
            provider: 'Google Places API (New)',
            google_places_configured: true,
            origin_latitude: latitude,
            origin_longitude: longitude,
            radius_km: clampedRadius,
            places: places.slice(0, limit),
          };
          cacheSet(cacheKey, result);
          return result;
        }
      }
    }
  }

  let overpassOk = false;
  let places: NearbyPlaceItem[] = [];
  const seenNames = new Set<string>();

  const overpassQuery = buildOverpassQuery(latitude, longitude, radiusM, catFilter);
  const body = new URLSearchParams({ data: overpassQuery }).toString();
  const overpassEndpoints = [
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
  ];

  for (const endpoint of overpassEndpoints) {
    const resp = await fetchWithRetry(endpoint, {
      method: 'POST',
      headers: {
        'User-Agent': config.nominatimUserAgent,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      timeoutMs: 4500,
      retries: 0,
    });
    if (!resp || resp.status !== 200) continue;
    try {
      const data = (await resp.json()) as { elements?: Array<Record<string, unknown>> };
      if (!Array.isArray(data.elements)) continue;
      overpassOk = true;
      for (const el of data.elements) {
        const tags = (el.tags || {}) as Record<string, string>;
        const name = (tags['name:en'] || tags.name || '').trim();
        if (!name) continue;
        const cat = mapOsmTagsToCategory(tags, catFilter);
        if (catFilter !== 'All' && cat !== catFilter) continue;
        const norm = name.toLowerCase();
        if (seenNames.has(norm)) continue;
        seenNames.add(norm);

        const center = el.center as { lat?: number; lon?: number } | undefined;
        const rawLat = el.lat ?? center?.lat;
        const rawLon = el.lon ?? center?.lon;
        if (rawLat == null || rawLon == null) continue;
        const plat = Math.round(Number(rawLat) * 1e6) / 1e6;
        const plon = Math.round(Number(rawLon) * 1e6) / 1e6;
        if (!Number.isFinite(plat) || !Number.isFinite(plon)) continue;
        const dist = haversineKm(latitude, longitude, plat, plon);
        if (dist > clampedRadius) continue;

        const addrParts = [tags['addr:street'], tags['addr:suburb'], tags['addr:city'] || tags['addr:state']].filter(
          Boolean
        );
        places.push({
          external_id: `osm-${String(el.type || 'n')}-${String(el.id)}`,
          name,
          category: cat,
          address: addrParts.join(', ') || `${dist} km from selected point`,
          latitude: plat,
          longitude: plon,
          distance_km: dist,
          provider: 'OpenStreetMap Overpass',
          rating: null,
          opening_hours: tags.opening_hours || null,
          phone: tags.phone || tags['contact:phone'] || null,
          google_maps_url: `https://www.google.com/maps/search/?api=1&query=${plat},${plon}`,
        });
      }
      break;
    } catch {
      continue;
    }
  }

  let providerLabel = 'OpenStreetMap Overpass';
  let nominatimOk = false;
  let photonOk = false;
  if (places.length === 0) {
    const nomResult = await findNearbyViaNominatim(latitude, longitude, clampedRadius, catFilter, limit);
    places = nomResult.places;
    nominatimOk = nomResult.anyOk;
    if (nominatimOk && places.length > 0) {
      providerLabel = 'OpenStreetMap Nominatim';
    }
  }

  if (places.length === 0) {
    const photonResult = await findNearbyViaPhoton(latitude, longitude, clampedRadius, catFilter, limit);
    places = photonResult.places;
    photonOk = photonResult.anyOk;
    if (photonOk) {
      providerLabel = 'OpenStreetMap Photon';
    }
  }

  if (places.length === 0 && !overpassOk && !nominatimOk && !photonOk) {
    throw new HttpError(503, 'Nearby location services are temporarily unreachable. Please try again.');
  }

  places.sort((a, b) => a.distance_km - b.distance_km);
  const result = {
    provider: providerLabel,
    google_places_configured: googleConfigured,
    origin_latitude: latitude,
    origin_longitude: longitude,
    radius_km: clampedRadius,
    places: places.slice(0, limit),
  };
  cacheSet(cacheKey, result);
  return result;
}

export async function findServicesAlongRoute(
  rawPoints: Array<{ latitude: number; longitude: number; name?: string }>,
  radiusKm = 5.0,
  category?: string | null,
  limit = 24
) {
  const points = rawPoints.filter((p) => Number.isFinite(Number(p?.latitude)) && Number.isFinite(Number(p?.longitude))).map((p) => ({
    latitude: Number(p.latitude),
    longitude: Number(p.longitude),
    name: p.name,
  }));
  if (points.length === 0) {
    return {
      provider: 'None',
      google_places_configured: Boolean(config.googleMapsApiKey),
      origin_latitude: 0.0,
      origin_longitude: 0.0,
      radius_km: radiusKm,
      places: [],
    };
  }

  const samplePts =
    points.length <= 3
      ? points
      : Array.from(
          new Set([0, Math.floor(points.length / 3), Math.floor((2 * points.length) / 3), points.length - 1])
        )
          .sort((a, b) => a - b)
          .map((i) => points[i]);

  const merged = new Map<string, NearbyPlaceItem>();
  let providerUsed = 'OpenStreetMap Nominatim';

  for (const pt of samplePts) {
    const res = (await findNearbyPlacesAccurate(pt.latitude, pt.longitude, radiusKm, category, 10)) as {
      provider?: string;
      places?: NearbyPlaceItem[];
    };
    providerUsed = res.provider || providerUsed;
    for (const p of res.places || []) {
      const key = p.name.trim().toLowerCase();
      const minDist = Math.min(...samplePts.map((sp) => haversineKm(sp.latitude, sp.longitude, p.latitude, p.longitude)));
      const copy = { ...p, distance_km: minDist };
      const existing = merged.get(key);
      if (!existing || minDist < existing.distance_km) {
        merged.set(key, copy);
      }
    }
  }

  const places = Array.from(merged.values())
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, limit);

  return {
    provider: providerUsed,
    google_places_configured: Boolean(config.googleMapsApiKey),
    origin_latitude: points[0].latitude,
    origin_longitude: points[0].longitude,
    radius_km: radiusKm,
    places,
  };
}

export interface RouteResult {
  mode: string;
  travel_mode: string;
  provider: string;
  total_distance_km: number;
  straight_line_km: number;
  total_duration_minutes: number;
  legs: Array<{ from_index: number; to_index: number; distance_km: number; duration_minutes: number; mode: string }>;
  geometry: Array<[number, number]>;
}

export async function calculateRouteOsrm(
  rawWaypoints: Array<{ latitude: number; longitude: number; name?: string }>,
  mode = 'driving'
): Promise<RouteResult> {
  const waypoints = rawWaypoints
    .filter((w) => Number.isFinite(Number(w?.latitude)) && Number.isFinite(Number(w?.longitude)))
    .map((w) => ({
      latitude: Number(w.latitude),
      longitude: Number(w.longitude),
      name: w.name,
    }));
  const travelMode = ['driving', 'walking', 'cycling'].includes(mode) ? mode : 'driving';
  let straightTotal = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    straightTotal += haversineKm(
      waypoints[i].latitude,
      waypoints[i].longitude,
      waypoints[i + 1].latitude,
      waypoints[i + 1].longitude
    );
  }
  straightTotal = Math.round(straightTotal * 100) / 100;

  if (waypoints.length < 2) {
    return {
      mode: 'none',
      travel_mode: travelMode,
      provider: 'No route needed',
      total_distance_km: 0,
      straight_line_km: 0,
      total_duration_minutes: 0,
      legs: [],
      geometry: waypoints.map((w) => [w.latitude, w.longitude]),
    };
  }

  const coordStr = waypoints
    .map((w) => `${Math.round(w.longitude * 1e6) / 1e6},${Math.round(w.latitude * 1e6) / 1e6}`)
    .join(';');
  const cacheKey = `osrm_route:${travelMode}:${coordStr}`;
  const cached = cacheGet<RouteResult>(cacheKey);
  if (cached) return cached;

  if (config.googleMapsApiKey && !isGmpQuotaLatched() && waypoints.length <= 27) {
    const gMode = { driving: 'DRIVE', walking: 'WALK', cycling: 'BICYCLE' }[travelMode] || 'DRIVE';
    const routeBody: Record<string, unknown> = {
      origin: {
        location: { latLng: { latitude: waypoints[0].latitude, longitude: waypoints[0].longitude } },
      },
      destination: {
        location: {
          latLng: {
            latitude: waypoints[waypoints.length - 1].latitude,
            longitude: waypoints[waypoints.length - 1].longitude,
          },
        },
      },
      travelMode: gMode,
      languageCode: 'en-IN',
      units: 'METRIC',
    };
    if (gMode === 'DRIVE') {
      routeBody.routingPreference = 'TRAFFIC_AWARE';
    }
    if (waypoints.length > 2) {
      routeBody.intermediates = waypoints.slice(1, -1).map((w) => ({
        location: { latLng: { latitude: w.latitude, longitude: w.longitude } },
      }));
    }

    const gResp = await fetchWithRetry('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': config.googleMapsApiKey,
        'X-Goog-FieldMask':
          'routes.distanceMeters,routes.duration,routes.legs.distanceMeters,routes.legs.duration,routes.polyline.encodedPolyline',
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify(routeBody),
      timeoutMs: 6000,
      retries: 0,
    });
    if (gResp) {
      const gData = (await gResp.json().catch(() => ({}))) as {
        routes?: Array<{
          distanceMeters?: number;
          duration?: string;
          polyline?: { encodedPolyline?: string };
          legs?: Array<{ distanceMeters?: number; duration?: string }>;
        }>;
        error?: { status?: string };
      };
      if (!latchGmpQuotaIfHit(gResp.status, gData as Record<string, unknown>) && gResp.status === 200 && gData.routes && gData.routes.length > 0) {
        const route = gData.routes[0];
        const parseSec = (dur?: string) => {
          const val = parseFloat(String(dur || '0').replace(/s$/, ''));
          return Number.isFinite(val) ? val : 0;
        };
        const legs = (route.legs || []).map((leg, idx) => {
          const dm = leg.distanceMeters || 0;
          const ds = parseSec(leg.duration);
          return {
            from_index: idx,
            to_index: idx + 1,
            distance_km: Math.round((dm / 1000) * 100) / 100,
            duration_minutes: Math.max(1, Math.round(ds / 60)),
            mode: 'road',
          };
        });
        const totM = route.distanceMeters || legs.reduce((acc, l) => acc + l.distance_km * 1000, 0);
        const totS = parseSec(route.duration) || legs.reduce((acc, l) => acc + l.duration_minutes * 60, 0);
        const encoded = route.polyline?.encodedPolyline || '';
        const decodedGeom = encoded ? decodeEncodedPolyline(encoded) : [];
        const result: RouteResult = {
          mode: 'road',
          travel_mode: travelMode,
          provider: 'Google Maps Routes API',
          total_distance_km: Math.round((totM / 1000) * 100) / 100,
          straight_line_km: straightTotal,
          total_duration_minutes: Math.max(1, Math.round(totS / 60)),
          legs,
          geometry: decodedGeom.length > 1 ? decodedGeom : waypoints.map((w) => [w.latitude, w.longitude]),
        };
        cacheSet(cacheKey, result);
        return result;
      }
    }
  }

  const osrmProfile = { driving: 'driving', walking: 'foot', cycling: 'bike' }[travelMode] || 'driving';
  const resp = await fetchWithRetry(
    `https://router.project-osrm.org/route/v1/${osrmProfile}/${coordStr}?overview=simplified&geometries=geojson&steps=false`,
    { headers: { 'User-Agent': config.nominatimUserAgent }, timeoutMs: 7000, retries: 1 }
  );
  if (resp && resp.status === 200) {
    const data = (await resp.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        legs?: Array<{ distance?: number; duration?: number }>;
        geometry?: { coordinates?: Array<[number, number]> };
      }>;
    };
    const routes = data.routes || [];
    if (data.code === 'Ok' && routes.length > 0) {
      const route = routes[0];
      const totalKm = Math.round(((route.distance || 0) / 1000) * 100) / 100;
      const rawDurMin = Math.max(1, Math.round((route.duration || 0) / 60));
      const legs = (route.legs || []).map((leg, idx) => {
        const distKm = Math.round(((leg.distance || 0) / 1000) * 100) / 100;
        let durMin = Math.max(1, Math.round((leg.duration || 0) / 60));
        if (travelMode === 'walking') durMin = Math.max(1, Math.round((distKm / 4.8) * 60));
        else if (travelMode === 'cycling') durMin = Math.max(1, Math.round((distKm / 16.0) * 60));
        return {
          from_index: idx,
          to_index: idx + 1,
          distance_km: distKm,
          duration_minutes: durMin,
          mode: 'road',
        };
      });
      let totalDurMin = rawDurMin;
      if (travelMode === 'walking') totalDurMin = Math.max(1, Math.round((totalKm / 4.8) * 60));
      else if (travelMode === 'cycling') totalDurMin = Math.max(1, Math.round((totalKm / 16.0) * 60));

      const coords = route.geometry?.coordinates || [];
      const geometry: Array<[number, number]> = coords.map((c) => [
        Math.round(c[1] * 1e6) / 1e6,
        Math.round(c[0] * 1e6) / 1e6,
      ]);

      const result: RouteResult = {
        mode: 'road',
        travel_mode: travelMode,
        provider: `OSRM Road Routing (${travelMode})`,
        total_distance_km: totalKm,
        straight_line_km: straightTotal,
        total_duration_minutes: totalDurMin,
        legs,
        geometry,
      };
      cacheSet(cacheKey, result);
      return result;
    }
  }

  const speedKmh = { driving: 36.0, walking: 4.8, cycling: 15.0 }[travelMode] || 36.0;
  const legs: RouteResult['legs'] = [];
  let totalKm = 0;
  let totalMin = 0;
  const geometry: Array<[number, number]> = [];
  for (let i = 0; i < waypoints.length; i++) {
    const w1 = waypoints[i];
    geometry.push([Math.round(w1.latitude * 1e6) / 1e6, Math.round(w1.longitude * 1e6) / 1e6]);
    if (i === waypoints.length - 1) continue;
    const w2 = waypoints[i + 1];
    const straightKm = haversineKm(w1.latitude, w1.longitude, w2.latitude, w2.longitude);
    const estRoadKm = Math.round(straightKm * 1.3 * 100) / 100;
    const estMin = Math.max(5, Math.round((estRoadKm / speedKmh) * 60));
    totalKm += estRoadKm;
    totalMin += estMin;
    legs.push({
      from_index: i,
      to_index: i + 1,
      distance_km: estRoadKm,
      duration_minutes: estMin,
      mode: 'straight_line_estimate',
    });
  }

  return {
    mode: 'straight_line_estimate',
    travel_mode: travelMode,
    provider: 'Haversine Straight-Line Estimate (Road router unavailable)',
    total_distance_km: Math.round(totalKm * 100) / 100,
    straight_line_km: straightTotal,
    total_duration_minutes: totalMin,
    legs,
    geometry,
  };
}
