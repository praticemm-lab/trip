import { GoogleGenAI, Type } from '@google/genai';
import {
  estimateMetroFarePerPerson,
  estimatePublicTransportFarePerPerson,
} from '../src/config/karnatakaFares';
import { calculateRouteOsrm, geocodePlaceAccurate, haversineKm, searchLocationsIndia } from './locations';
import { config } from './security';
import { HttpError, ItineraryItemRecord, PlaceCategory, PlaceRecord, store, TripRecord, TripStatus } from './store';

const TIME_SLOTS = ['09:00 AM', '11:15 AM', '01:30 PM', '03:45 PM', '06:00 PM', '08:00 PM'];
const MAX_COMFORTABLE_DAY_MINUTES = 570;
const MAX_COMFORTABLE_DAY_STOPS = 5;
export const LOCAL_TRIP_MAX_KM = 50;

const ERRAND_INSTITUTION_KEYWORDS = [
  'college', 'university', 'school', 'institute', 'office',
  'hospital', 'bank', 'campus', 'tech park', 'railway station', 'airport',
];
const ATTRACTION_KEYWORDS = [
  'temple', 'fort', 'palace', 'museum', 'park', 'falls', 'zoo', 'beach', 'garden',
];

export function classifyDestinationCategory(destination: string, placeType?: string | null): 'errand/institution' | 'attraction' | 'default' {
  const haystack = `${destination || ''} ${placeType || ''}`.toLowerCase();
  if (ERRAND_INSTITUTION_KEYWORDS.some((k) => haystack.includes(k))) return 'errand/institution';
  if (ATTRACTION_KEYWORDS.some((k) => haystack.includes(k))) return 'attraction';
  return 'default';
}

function roundToNearest10(value: number): number {
  return Math.round(value / 10) * 10;
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = config.geminiApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function defaultDurationForCategory(category: string): number {
  return (
    {
      Food: 60,
      Market: 90,
      Landmark: 105,
      Museum: 120,
      Nature: 120,
    }[category] || 90
  );
}

function destinationCostFactor(destination: string, state?: string | null): [number, string] {
  const haystack = `${destination} ${state || ''}`.toLowerCase();
  const premiumKeywords = [
    'ladakh',
    'leh',
    'andaman',
    'nicobar',
    'lakshadweep',
    'goa',
    'mumbai',
    'delhi',
    'new delhi',
    'bengaluru',
    'bangalore',
    'sikkim',
    'gangtok',
  ];
  const valueKeywords = [
    'varanasi',
    'hampi',
    'puri',
    'odisha',
    'bihar',
    'jharkhand',
    'chhattisgarh',
    'tripura',
    'madhya pradesh',
    'uttar pradesh',
  ];
  if (premiumKeywords.some((k) => haystack.includes(k))) return [1.25, 'Metro / Island / High-Altitude'];
  if (valueKeywords.some((k) => haystack.includes(k))) return [0.9, 'Value Heritage / Regional'];
  return [1.0, 'Standard'];
}

function preferenceCostFactor(preferences?: string | null): [number, string] {
  const text = (preferences || '').toLowerCase();
  if (['luxury', 'boutique', 'resort', '5-star', 'premium', 'private cab'].some((k) => text.includes(k))) {
    return [1.4, 'Premium / Resort'];
  }
  if (['budget', 'backpack', 'hostel', 'econom', 'low cost'].some((k) => text.includes(k))) {
    return [0.75, 'Budget / Hostel'];
  }
  return [1.0, 'Balanced'];
}

export function calculatePricingEstimate(opts: {
  days: number;
  travellersCount?: number;
  destination?: string;
  destinationState?: string | null;
  originCity?: string | null;
  travelMode?: string | null;
  routeDistanceKm?: number | null;
  vehicleMileageKmpl?: number | null;
  fuelPriceInr?: number | null;
  preferences?: string | null;
  budgetInr?: number | null;
  routeKm?: number;
  entrySource?: Array<{ category: string }>;
  includeStay?: boolean | null;
  includeParking?: boolean;
  destinationPlaceType?: string | null;
}) {
  const days = Math.max(1, Math.floor(opts.days || 1));
  const travellers = Math.max(1, Math.floor(opts.travellersCount || 2));
  const nights = Math.max(0, days - 1);
  const rooms = Math.ceil(travellers / 2);

  const destCategory = classifyDestinationCategory(opts.destination || '', opts.destinationPlaceType);
  const isLocalTrip =
    opts.routeDistanceKm !== null && opts.routeDistanceKm !== undefined && opts.routeDistanceKm <= LOCAL_TRIP_MAX_KM;
  const shouldIncludeStay =
    opts.includeStay !== null && opts.includeStay !== undefined ? opts.includeStay : !isLocalTrip;
  const isLocalDayTrip =
    days === 1 &&
    opts.routeDistanceKm !== null &&
    opts.routeDistanceKm !== undefined &&
    opts.routeDistanceKm < LOCAL_TRIP_MAX_KM &&
    !shouldIncludeStay;

  const [destFactor, rawDestTier] = destinationCostFactor(opts.destination || '', opts.destinationState);
  const [prefFactor, prefTier] = preferenceCostFactor(opts.preferences);
  const combinedFactor = destFactor * prefFactor;

  let stayInr = 0;
  let foodInr = 0;
  let localTransportInr = 0;
  let destTier = rawDestTier;

  if (isLocalDayTrip) {
    stayInr = 0;
    const foodPerPerson = destCategory === 'errand/institution' ? 150 : 300;
    foodInr = foodPerPerson * travellers;
    localTransportInr = 0;
    destTier = 'Local day trip';
  } else {
    stayInr = shouldIncludeStay ? Math.round(nights * rooms * 2800 * combinedFactor) : 0;
    foodInr = Math.round(days * travellers * 950 * combinedFactor);
    localTransportInr = Math.max(Math.round(days * 450 * destFactor), Math.round((opts.routeKm || 0) * 18));
    if (isLocalTrip && !shouldIncludeStay) {
      destTier = 'Local trip - no hotel stay included';
    }
  }

  const origin = (opts.originCity || '').trim();
  const dest = (opts.destination || '').trim();
  const mode = (opts.travelMode || 'car').toLowerCase();
  if (['bus', 'public_transport', 'metro'].includes(mode)) {
    localTransportInr = 0;
  }
  let intercityTravelInr = 0;

  if (['driving', 'car'].includes(mode) && opts.routeDistanceKm && opts.routeDistanceKm > 0) {
    const mileage = Number(opts.vehicleMileageKmpl || 15.0);
    const fuelPrice = Number(opts.fuelPriceInr || 102.0);
    intercityTravelInr = Math.round(((opts.routeDistanceKm * 2) / Math.max(1.0, mileage)) * fuelPrice);
  } else if (mode === 'bike' && opts.routeDistanceKm && opts.routeDistanceKm > 0) {
    const mileage = Number(opts.vehicleMileageKmpl || 45.0);
    const fuelPrice = Number(opts.fuelPriceInr || 102.0);
    intercityTravelInr = Math.round(((opts.routeDistanceKm * 2) / Math.max(1.0, mileage)) * fuelPrice);
  } else if (['bus', 'public_transport'].includes(mode) && opts.routeDistanceKm && opts.routeDistanceKm > 0) {
    const { oneWayInr } = estimatePublicTransportFarePerPerson(opts.routeDistanceKm);
    intercityTravelInr = oneWayInr * travellers * 2;
  } else if (mode === 'metro' && opts.routeDistanceKm && opts.routeDistanceKm > 0) {
    const oneWayInr = estimateMetroFarePerPerson(opts.routeDistanceKm);
    intercityTravelInr = oneWayInr * travellers * 2;
  } else if (['walking', 'cycling', 'bus', 'public_transport', 'metro'].includes(mode)) {
    intercityTravelInr = 0;
  } else if (origin && dest && origin.toLowerCase() !== dest.toLowerCase() && !isLocalTrip) {
    intercityTravelInr = Math.round(travellers * 2400 * (destFactor > 1.1 ? 1.2 : 1.0));
  }

  let parkingInr = 0;
  if (isLocalDayTrip && opts.includeParking) {
    if (['driving', 'car'].includes(mode)) parkingInr = 60;
    else if (mode === 'bike') parkingInr = 30;
  }

  const feeMap: Record<string, number> = {
    Landmark: 150,
    Museum: 200,
    Nature: 100,
    Food: 0,
    Market: 0,
  };

  let entryFeesInr: number;
  if (opts.entrySource && opts.entrySource.length > 0) {
    entryFeesInr = opts.entrySource.reduce((sum, item) => sum + (feeMap[item.category] ?? 100), 0) * travellers;
  } else if (destCategory === 'attraction') {
    entryFeesInr = Math.round(days * travellers * 200);
  } else {
    entryFeesInr = 0;
  }

  const dailyVariableTotal = stayInr + foodInr + localTransportInr + entryFeesInr + parkingInr;
  const fixedTotal = intercityTravelInr;
  const transportationCostInr = localTransportInr + intercityTravelInr;
  const totalEstimatedInr = dailyVariableTotal + fixedTotal;
  const estimatedMinInr = roundToNearest10(totalEstimatedInr * 0.85);
  const estimatedMaxInr = roundToNearest10(totalEstimatedInr * 1.18);
  const dailyCostInr = Math.round(dailyVariableTotal / days);
  const perPersonInr = Math.round(totalEstimatedInr / travellers);
  const budgetDeltaInr =
    opts.budgetInr !== null && opts.budgetInr !== undefined ? opts.budgetInr - totalEstimatedInr : null;

  const modeNote = ['car', 'driving', 'bike'].includes(mode)
    ? `plus estimated round-trip ${mode} fuel cost (tolls excluded).`
    : ['bus', 'public_transport'].includes(mode)
      ? 'plus estimated round-trip fare (BMTC/KSRTC, rates from 4 Nov 2026).'
      : mode === 'metro'
        ? 'plus estimated round-trip fare (Namma Metro).'
        : `travel mode: ${mode}.`;

  return {
    travellers_count: travellers,
    days,
    stay_inr: stayInr,
    food_inr: foodInr,
    local_transport_inr: localTransportInr,
    intercity_travel_inr: intercityTravelInr,
    parking_inr: parkingInr,
    transportation_cost_inr: transportationCostInr,
    entry_fees_inr: entryFeesInr,
    daily_cost_inr: dailyCostInr,
    daily_expenses_total_inr: dailyVariableTotal,
    fixed_cost_inr: fixedTotal,
    destination_tier: destTier,
    destination_category: destCategory,
    preference_tier: prefTier,
    is_local_trip: isLocalTrip,
    is_local_day_trip: isLocalDayTrip,
    total_estimated_inr: totalEstimatedInr,
    estimated_min_inr: estimatedMinInr,
    estimated_max_inr: estimatedMaxInr,
    per_person_inr: perPersonInr,
    budget_inr: opts.budgetInr ?? null,
    budget_delta_inr: budgetDeltaInr,
    fee_basis: `Estimated ${isLocalDayTrip ? 'local day trip' : prefTier.toLowerCase()} rates (${destTier}): ${
      isLocalDayTrip ? 'food & entry fees' : 'daily stay, food, local transit & entry fees'
    }, ${modeNote}`,
  };
}

export function getPlacesForTrip(tripId: number): PlaceRecord[] {
  return Array.from(store.places.values())
    .filter((p) => p.trip_id === tripId)
    .sort((a, b) => a.id - b.id);
}

export function getItineraryItemsForTrip(tripId: number): ItineraryItemRecord[] {
  return Array.from(store.itineraryItems.values())
    .filter((i) => i.trip_id === tripId)
    .sort((a, b) => a.day_number - b.day_number || a.order_index - b.order_index);
}

export function serializeTrip(trip: TripRecord) {
  const places = getPlacesForTrip(trip.id);
  const itineraryItems = getItineraryItemsForTrip(trip.id);
  const routeKm = itineraryItems.reduce((acc, it) => acc + Number(it.distance_from_prev_km || 0), 0);
  const entrySource = itineraryItems.length > 0 ? itineraryItems : places;
  const effectiveRouteDistanceKm =
    trip.route_distance_km ??
    (trip.origin_latitude != null &&
    trip.origin_longitude != null &&
    trip.destination_latitude != null &&
    trip.destination_longitude != null
      ? Math.round(
          haversineKm(
            trip.origin_latitude,
            trip.origin_longitude,
            trip.destination_latitude,
            trip.destination_longitude
          ) *
            1.25 *
            100
        ) / 100
      : null);

  const pricingBreakdown = calculatePricingEstimate({
    days: trip.days,
    travellersCount: trip.travellers_count,
    destination: trip.destination,
    destinationState: trip.destination_state,
    originCity: trip.origin_city,
    travelMode: trip.travel_mode,
    routeDistanceKm: effectiveRouteDistanceKm,
    vehicleMileageKmpl: trip.vehicle_mileage_kmpl,
    fuelPriceInr: trip.fuel_price_inr,
    preferences: trip.preferences,
    budgetInr: trip.budget_inr,
    routeKm,
    entrySource,
  });

  return {
    ...trip,
    pricing_breakdown: pricingBreakdown,
    places,
    itinerary_items: itineraryItems,
  };
}

export function computeDaysFromDates(
  startStr?: string | null,
  endStr?: string | null,
  rejectPast = true
): number | null {
  if (!startStr && !endStr) return null;
  const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (startStr && !isoRegex.test(startStr)) {
    throw new HttpError(400, 'Dates must be in YYYY-MM-DD format.');
  }
  if (endStr && !isoRegex.test(endStr)) {
    throw new HttpError(400, 'Dates must be in YYYY-MM-DD format.');
  }

  if (rejectPast && startStr && startStr < todayIst) {
    throw new HttpError(400, 'Start date cannot be earlier than today.');
  }
  if (rejectPast && endStr && endStr < todayIst) {
    throw new HttpError(400, 'End date cannot be earlier than today.');
  }
  if (!startStr || !endStr) return null;
  if (endStr < startStr) {
    throw new HttpError(400, 'End date cannot be earlier than start date.');
  }

  const startMs = Date.parse(`${startStr}T00:00:00Z`);
  const endMs = Date.parse(`${endStr}T00:00:00Z`);
  const diff = Math.round((endMs - startMs) / 86400000) + 1;
  if (diff > 21) {
    throw new HttpError(400, 'Trip duration cannot exceed 21 days.');
  }
  return diff;
}

export function listTripsForUser(userId: number) {
  return Array.from(store.trips.values())
    .filter((t) => t.user_id === userId)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map(serializeTrip);
}

export function getTripForUser(tripId: number, userId: number): TripRecord {
  const trip = store.trips.get(tripId);
  if (!trip || trip.user_id !== userId) {
    throw new HttpError(404, 'Trip not found.');
  }
  return trip;
}

async function resolveCityCoords(
  cityName?: string | null,
  state?: string | null
): Promise<[number | null, number | null]> {
  if (!cityName || cityName.trim().length < 2) return [null, null];
  const matches = await searchLocationsIndia(cityName.trim(), 1, state);
  if (matches.length > 0) {
    return [matches[0].latitude, matches[0].longitude];
  }
  return [null, null];
}

export function addNotification(userId: number, title: string, message: string, kind: 'info' | 'success' | 'warning') {
  const id = store.nextNotificationId++;
  store.notifications.set(id, {
    id,
    user_id: userId,
    title,
    message,
    kind,
    is_read: false,
    created_at: new Date().toISOString(),
  });
}

export async function createTripForUser(
  userId: number,
  payload: {
    title: string;
    destination: string;
    destination_state?: string | null;
    destination_latitude?: number | null;
    destination_longitude?: number | null;
    days: number;
    travellers_count?: number;
    origin_city?: string | null;
    origin_latitude?: number | null;
    origin_longitude?: number | null;
    travel_mode?: string | null;
    route_distance_km?: number | null;
    vehicle_mileage_kmpl?: number | null;
    fuel_price_inr?: number | null;
    start_date?: string | null;
    end_date?: string | null;
    budget_inr?: number | null;
    preferences?: string | null;
    include_stay?: boolean | null;
    include_parking?: boolean | null;
  }
) {
  const computedDays = computeDaysFromDates(payload.start_date, payload.end_date);
  const finalDays = Math.max(1, Math.min(21, Math.floor(computedDays ?? payload.days)));
  const travellersCount = Math.max(1, Math.min(20, Math.floor(payload.travellers_count ?? 2)));

  let destLat = payload.destination_latitude ?? null;
  let destLon = payload.destination_longitude ?? null;
  if (destLat === null || destLon === null) {
    [destLat, destLon] = await resolveCityCoords(payload.destination, payload.destination_state);
  }

  let origLat = payload.origin_latitude ?? null;
  let origLon = payload.origin_longitude ?? null;
  if (payload.origin_city && (origLat === null || origLon === null)) {
    [origLat, origLon] = await resolveCityCoords(payload.origin_city);
  }

  const travelMode = payload.travel_mode || 'driving';
  let routeDistanceKm =
    typeof payload.route_distance_km === 'number' && Number.isFinite(payload.route_distance_km) && payload.route_distance_km > 0
      ? payload.route_distance_km
      : null;

  if (routeDistanceKm === null && origLat !== null && origLon !== null && destLat !== null && destLon !== null) {
    try {
      const osrmMode = travelMode === 'walking' || travelMode === 'cycling' ? travelMode : 'driving';
      const route = await calculateRouteOsrm(
        [
          { latitude: origLat, longitude: origLon },
          { latitude: destLat, longitude: destLon },
        ],
        osrmMode
      );
      if (route.total_distance_km > 0) routeDistanceKm = route.total_distance_km;
    } catch {
      routeDistanceKm = Math.round(haversineKm(origLat, origLon, destLat, destLon) * 1.25 * 100) / 100;
    }
  }

  const estimated = calculatePricingEstimate({
    days: finalDays,
    travellersCount,
    destination: payload.destination.trim(),
    destinationState: payload.destination_state?.trim() || null,
    originCity: payload.origin_city?.trim() || null,
    travelMode,
    routeDistanceKm,
    vehicleMileageKmpl: payload.vehicle_mileage_kmpl ?? null,
    fuelPriceInr: payload.fuel_price_inr ?? null,
    preferences: payload.preferences || null,
    includeStay: payload.include_stay ?? null,
    includeParking: Boolean(payload.include_parking),
  });

  const now = new Date().toISOString();
  const id = store.nextTripId++;
  const trip: TripRecord = {
    id,
    user_id: userId,
    title: payload.title.trim(),
    destination: payload.destination.trim(),
    destination_state: payload.destination_state?.trim() || null,
    destination_latitude: destLat,
    destination_longitude: destLon,
    days: finalDays,
    travellers_count: travellersCount,
    origin_city: payload.origin_city?.trim() || null,
    origin_latitude: origLat,
    origin_longitude: origLon,
    travel_mode: travelMode,
    route_distance_km: routeDistanceKm,
    vehicle_mileage_kmpl: payload.vehicle_mileage_kmpl ?? null,
    fuel_price_inr: payload.fuel_price_inr ?? null,
    status: 'upcoming',
    start_date: payload.start_date || null,
    end_date: payload.end_date || null,
    budget_inr: payload.budget_inr ?? estimated.total_estimated_inr,
    preferences: payload.preferences || null,
    scheduling_warnings: null,
    created_at: now,
    updated_at: now,
  };
  store.trips.set(id, trip);

  addNotification(
    userId,
    'Trip created',
    `'${trip.title}' for ${trip.destination} (${trip.days} days) is ready for places.`,
    'success'
  );

  return serializeTrip(trip);
}

interface DraftItineraryItem {
  place_id: number | null;
  day_number: number;
  order_index: number;
  title: string;
  category: string;
  time_slot: string;
  duration_minutes: number;
  latitude: number | null;
  longitude: number | null;
  distance_from_prev_km?: number | null;
  travel_time_minutes?: number | null;
  route_mode?: string | null;
  notes: string | null;
}

function nearestNeighborOrder(items: DraftItineraryItem[]): DraftItineraryItem[] {
  if (items.length <= 2) return items;
  const geocoded = items.filter((it) => it.latitude !== null && it.longitude !== null);
  const ungeocoded = items.filter((it) => it.latitude === null || it.longitude === null);
  if (geocoded.length <= 2) return [...geocoded, ...ungeocoded];

  const remaining = [...geocoded].sort(
    (a, b) => Number(b.latitude) - Number(a.latitude) || Number(a.longitude) - Number(b.longitude)
  );
  const ordered: DraftItineraryItem[] = [remaining.shift()!];
  while (remaining.length > 0) {
    const curr = ordered[ordered.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const dist = haversineKm(
        Number(curr.latitude),
        Number(curr.longitude),
        Number(remaining[i].latitude),
        Number(remaining[i].longitude)
      );
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    ordered.push(remaining.splice(bestIdx, 1)[0]);
  }
  return [...ordered, ...ungeocoded];
}

function clusterIntoDays(
  candidates: Array<{
    place_id: number | null;
    title: string;
    category: string;
    duration_minutes?: number;
    latitude: number | null;
    longitude: number | null;
    notes: string | null;
  }>,
  days: number
): DraftItineraryItem[][] {
  const safeDays = Math.max(1, days);
  if (candidates.length === 0) return Array.from({ length: safeDays }, () => []);

  const lats = candidates.filter((c) => c.latitude !== null).map((c) => Number(c.latitude));
  const lons = candidates.filter((c) => c.longitude !== null).map((c) => Number(c.longitude));
  const latSpan = lats.length >= 2 ? Math.max(...lats) - Math.min(...lats) : 0;
  const lonSpan = lons.length >= 2 ? Math.max(...lons) - Math.min(...lons) : 0;

  const sorted = [...candidates].sort((a, b) => {
    const alat = a.latitude ?? 20.0;
    const alon = a.longitude ?? 78.0;
    const blat = b.latitude ?? 20.0;
    const blon = b.longitude ?? 78.0;
    return latSpan >= lonSpan ? alat - blat || alon - blon : alon - blon || alat - blat;
  });

  const buckets: DraftItineraryItem[][] = Array.from({ length: safeDays }, () => []);
  const toDraft = (
    c: (typeof candidates)[number],
    dayNumber: number,
    orderIndex: number
  ): DraftItineraryItem => ({
    place_id: c.place_id,
    day_number: dayNumber,
    order_index: orderIndex,
    title: c.title,
    category: c.category || 'Landmark',
    time_slot: TIME_SLOTS[Math.min(orderIndex, TIME_SLOTS.length - 1)],
    duration_minutes: c.duration_minutes || defaultDurationForCategory(c.category || 'Landmark'),
    latitude: c.latitude,
    longitude: c.longitude,
    notes: c.notes,
  });

  if (sorted.length <= safeDays) {
    sorted.forEach((cand, idx) => {
      buckets[idx].push(toDraft(cand, idx + 1, 0));
    });
    return buckets;
  }

  const baseSize = Math.floor(sorted.length / safeDays);
  const remainder = sorted.length % safeDays;
  let cursor = 0;
  for (let d = 0; d < safeDays; d++) {
    const size = baseSize + (d < remainder ? 1 : 0);
    const slice = sorted.slice(cursor, cursor + size).map((c, idx) => toDraft(c, d + 1, idx));
    buckets[d] = nearestNeighborOrder(slice);
    cursor += size;
  }
  return buckets;
}

async function enrichAndValidateSchedule(items: DraftItineraryItem[], days: number) {
  const byDay = new Map<number, DraftItineraryItem[]>();
  for (let d = 1; d <= days; d++) byDay.set(d, []);
  for (const raw of items) {
    const d = Math.max(1, Math.min(days, Number(raw.day_number || 1)));
    byDay.get(d)!.push({ ...raw });
  }

  const finalItems: DraftItineraryItem[] = [];
  const warnings: string[] = [];

  for (let dayNum = 1; dayNum <= days; dayNum++) {
    const dayList = byDay.get(dayNum) || [];
    if (dayList.length === 0) continue;
    dayList.sort((a, b) => Number(a.order_index || 0) - Number(b.order_index || 0));

    const geocodedIndices = dayList
      .map((it, idx) => (it.latitude !== null && it.longitude !== null ? idx : -1))
      .filter((idx) => idx !== -1);

    const legsByToIdx = new Map<number, { distance_km: number; duration_minutes: number; mode: string }>();
    let routeMode: string | null = null;

    if (geocodedIndices.length >= 2) {
      const waypoints = geocodedIndices.map((i) => ({
        latitude: Number(dayList[i].latitude),
        longitude: Number(dayList[i].longitude),
        name: dayList[i].title,
      }));
      const route = await calculateRouteOsrm(waypoints);
      routeMode = route.mode;
      for (const leg of route.legs) {
        if (leg.to_index < geocodedIndices.length) {
          legsByToIdx.set(geocodedIndices[leg.to_index], leg);
        }
      }
    }

    let dayVisitMins = 0;
    let dayTravelMins = 0;
    dayList.forEach((it, orderIdx) => {
      const dur = Number(it.duration_minutes || defaultDurationForCategory(it.category || 'Landmark'));
      const leg = legsByToIdx.get(orderIdx);
      const distKm = leg ? Number(leg.distance_km) : 0.0;
      const travelMins = leg ? Number(leg.duration_minutes) : 0;
      dayVisitMins += dur;
      dayTravelMins += travelMins;

      finalItems.push({
        ...it,
        day_number: dayNum,
        order_index: orderIdx,
        duration_minutes: dur,
        time_slot: it.time_slot || TIME_SLOTS[Math.min(orderIdx, TIME_SLOTS.length - 1)],
        distance_from_prev_km: distKm,
        travel_time_minutes: travelMins,
        route_mode: leg ? leg.mode : routeMode || 'none',
      });
    });

    const totalDayMins = dayVisitMins + dayTravelMins;
    if (dayList.length > MAX_COMFORTABLE_DAY_STOPS || totalDayMins > MAX_COMFORTABLE_DAY_MINUTES) {
      const hrs = (totalDayMins / 60).toFixed(1);
      warnings.push(
        `Day ${dayNum} has ${dayList.length} stops (~${hrs} hrs including travel). Consider extending trip duration or removing a stop for a relaxed pace.`
      );
    }
  }

  return { enriched: finalItems, warnings };
}

function persistItinerary(
  trip: TripRecord,
  enriched: DraftItineraryItem[],
  warnings: string[],
  notificationTitle?: string,
  notificationMessage?: string
): ItineraryItemRecord[] {
  for (const [id, item] of store.itineraryItems.entries()) {
    if (item.trip_id === trip.id) store.itineraryItems.delete(id);
  }

  for (const entry of enriched) {
    const id = store.nextItineraryId++;
    store.itineraryItems.set(id, {
      id,
      trip_id: trip.id,
      place_id: entry.place_id ?? null,
      day_number: entry.day_number,
      order_index: entry.order_index,
      title: entry.title.trim(),
      category: entry.category || 'Landmark',
      time_slot: entry.time_slot || '09:30 AM',
      duration_minutes: Number(entry.duration_minutes || 90),
      latitude: entry.latitude ?? null,
      longitude: entry.longitude ?? null,
      distance_from_prev_km: entry.distance_from_prev_km ?? null,
      travel_time_minutes: entry.travel_time_minutes ?? null,
      route_mode: entry.route_mode ?? null,
      notes: entry.notes ?? null,
    });
  }

  trip.scheduling_warnings = warnings.length > 0 ? JSON.stringify(warnings) : null;
  trip.updated_at = new Date().toISOString();

  if (notificationTitle && notificationMessage) {
    addNotification(trip.user_id, notificationTitle, notificationMessage, warnings.length > 0 ? 'warning' : 'success');
  }

  return getItineraryItemsForTrip(trip.id);
}

async function generateWithGemini(trip: TripRecord, places: PlaceRecord[]): Promise<DraftItineraryItem[] | null> {
  const ai = getAiClient();
  if (!ai) return null;

  try {
    const placeLines = places
      .map((p) => `- id=${p.id}, name=${p.name}, category=${p.category}, lat=${p.latitude}, lon=${p.longitude}`)
      .join('\n');

    const prompt =
      `Create a structured ${trip.days}-day travel itinerary for ${trip.destination}, India.\n` +
      `Preferences: ${trip.preferences || 'Balanced cultural, culinary, and scenic pacing'}.\n` +
      `Group nearby places on the same day to minimize travel backtracking.\n` +
      `Use ALL and ONLY the following confirmed places:\n${placeLines}`;

    const response = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              place_id: { type: Type.INTEGER },
              day_number: { type: Type.INTEGER },
              order_index: { type: Type.INTEGER },
              title: { type: Type.STRING },
              category: { type: Type.STRING },
              time_slot: { type: Type.STRING },
              duration_minutes: { type: Type.INTEGER },
              notes: { type: Type.STRING },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim()) as Array<Record<string, unknown>>;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;

    const placeById = new Map(places.map((p) => [p.id, p]));
    const includedIds = new Set<number>();
    const items: DraftItineraryItem[] = parsed.map((entry, idx) => {
      const pid = typeof entry.place_id === 'number' ? entry.place_id : null;
      const matched = pid !== null ? placeById.get(pid) : undefined;
      if (matched) includedIds.add(matched.id);
      return {
        place_id: matched ? matched.id : null,
        day_number: Math.max(1, Math.min(trip.days, Number(entry.day_number || 1))),
        order_index: Number(entry.order_index ?? idx),
        title: String(entry.title || matched?.name || 'Stop'),
        category: String(entry.category || matched?.category || 'Landmark'),
        time_slot: String(entry.time_slot || TIME_SLOTS[idx % TIME_SLOTS.length]),
        duration_minutes: Number(entry.duration_minutes || defaultDurationForCategory(matched?.category || 'Landmark')),
        latitude: matched ? matched.latitude : null,
        longitude: matched ? matched.longitude : null,
        notes: entry.notes ? String(entry.notes) : matched?.notes || `Scheduled in ${trip.destination}`,
      };
    });

    for (const p of places) {
      if (!includedIds.has(p.id)) {
        items.push({
          place_id: p.id,
          day_number: Math.min(trip.days, Math.max(1, (items.length % trip.days) + 1)),
          order_index: items.length,
          title: p.name,
          category: p.category,
          time_slot: '04:00 PM',
          duration_minutes: defaultDurationForCategory(p.category),
          latitude: p.latitude,
          longitude: p.longitude,
          notes: p.notes || `Scheduled in ${trip.destination}`,
        });
      }
    }
    return items;
  } catch (err) {
    console.error('Gemini itinerary generation failed:', err);
    return null;
  }
}

export async function generateItineraryForTrip(trip: TripRecord): Promise<ItineraryItemRecord[]> {
  const places = getPlacesForTrip(trip.id);
  if (places.length === 0) {
    throw new HttpError(400, 'Add at least one place before generating an itinerary.');
  }

  let rawGenerated = await generateWithGemini(trip, places);
  if (!rawGenerated) {
    const buckets = clusterIntoDays(
      places.map((p) => ({
        place_id: p.id,
        title: p.name,
        category: p.category,
        latitude: p.latitude,
        longitude: p.longitude,
        notes: p.notes || `Scheduled in ${trip.destination} (${p.category})`,
      })),
      trip.days
    );
    rawGenerated = buckets.flat();
  }

  const { enriched, warnings } = await enrichAndValidateSchedule(rawGenerated, trip.days);
  let msg = `Day-wise ${trip.days}-day itinerary for ${trip.destination} is ready to review and edit.`;
  if (warnings.length > 0) msg += ` Note: ${warnings[0]}`;

  return persistItinerary(trip, enriched, warnings, 'Itinerary generated', msg);
}

export async function reorganiseItineraryForDuration(
  trip: TripRecord,
  previousDays: number
): Promise<ItineraryItemRecord[]> {
  const existingItems = getItineraryItemsForTrip(trip.id);
  const places = getPlacesForTrip(trip.id);
  if (existingItems.length === 0 && places.length === 0) {
    trip.scheduling_warnings = null;
    return [];
  }

  const candidates: Array<{
    place_id: number | null;
    title: string;
    category: string;
    duration_minutes?: number;
    latitude: number | null;
    longitude: number | null;
    notes: string | null;
  }> = [];
  const seenPlaceIds = new Set<number>();
  const seenTitles = new Set<string>();

  for (const item of existingItems) {
    if (item.place_id) seenPlaceIds.add(item.place_id);
    seenTitles.add(item.title.trim().toLowerCase());
    candidates.push({
      place_id: item.place_id,
      title: item.title,
      category: item.category,
      duration_minutes: item.duration_minutes,
      latitude: item.latitude,
      longitude: item.longitude,
      notes: item.notes,
    });
  }

  for (const p of places) {
    if (seenPlaceIds.has(p.id) || seenTitles.has(p.name.trim().toLowerCase())) continue;
    candidates.push({
      place_id: p.id,
      title: p.name,
      category: p.category,
      duration_minutes: defaultDurationForCategory(p.category),
      latitude: p.latitude,
      longitude: p.longitude,
      notes: p.notes,
    });
  }

  const buckets = clusterIntoDays(candidates, trip.days);
  const { enriched, warnings } = await enrichAndValidateSchedule(buckets.flat(), trip.days);
  const direction = trip.days < previousDays ? 'reduced' : 'expanded';
  let msg = `Trip duration ${direction} from ${previousDays} to ${trip.days} days. All ${candidates.length} stops were reorganised across ${trip.days} days.`;
  if (warnings.length > 0) msg += ` ${warnings[0]}`;

  return persistItinerary(trip, enriched, warnings, 'Itinerary reorganised for new duration', msg);
}

export async function saveItineraryForTrip(
  trip: TripRecord,
  items: Array<{
    place_id?: number | null;
    day_number: number;
    order_index?: number;
    title: string;
    category?: string;
    time_slot?: string;
    duration_minutes?: number;
    latitude?: number | null;
    longitude?: number | null;
    notes?: string | null;
  }>
): Promise<ItineraryItemRecord[]> {
  const rawItems: DraftItineraryItem[] = items.map((entry, idx) => ({
    place_id: entry.place_id ?? null,
    day_number: Math.max(1, Math.min(trip.days, entry.day_number)),
    order_index: entry.order_index ?? idx,
    title: entry.title.trim(),
    category: entry.category || 'Landmark',
    time_slot: entry.time_slot || '09:30 AM',
    duration_minutes: entry.duration_minutes ?? 90,
    latitude: entry.latitude ?? null,
    longitude: entry.longitude ?? null,
    notes: entry.notes ?? null,
  }));

  const { enriched, warnings } = await enrichAndValidateSchedule(rawItems, trip.days);
  return persistItinerary(trip, enriched, warnings);
}

export async function updateTripForUser(
  trip: TripRecord,
  payload: Partial<{
    title: string;
    destination: string;
    destination_state: string | null;
    destination_latitude: number | null;
    destination_longitude: number | null;
    days: number;
    travellers_count: number;
    origin_city: string | null;
    origin_latitude: number | null;
    origin_longitude: number | null;
    travel_mode: string;
    route_distance_km: number | null;
    vehicle_mileage_kmpl: number | null;
    fuel_price_inr: number | null;
    status: TripStatus;
    start_date: string | null;
    end_date: string | null;
    budget_inr: number | null;
    preferences: string | null;
  }>
) {
  const previousDays = trip.days;
  const nextStatus = payload.status ?? trip.status;
  const normalizedStart =
    payload.start_date !== undefined ? (payload.start_date ? payload.start_date.trim() : null) : trip.start_date;
  const normalizedEnd =
    payload.end_date !== undefined ? (payload.end_date ? payload.end_date.trim() : null) : trip.end_date;

  const startChanged = payload.start_date !== undefined && normalizedStart !== trip.start_date;
  const endChanged = payload.end_date !== undefined && normalizedEnd !== trip.end_date;
  const shouldRejectPast = nextStatus !== 'completed' && (startChanged || endChanged);

  if (shouldRejectPast) {
    const todayIst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    if (startChanged && normalizedStart && normalizedStart < todayIst) {
      throw new HttpError(400, 'Start date cannot be earlier than today.');
    }
    if (endChanged && normalizedEnd && normalizedEnd < todayIst) {
      throw new HttpError(400, 'End date cannot be earlier than today.');
    }
  }
  const computedDays = computeDaysFromDates(normalizedStart, normalizedEnd, false);

  if (payload.title !== undefined) {
    const t = payload.title.trim();
    if (t.length < 2) throw new HttpError(400, 'Trip title must be at least 2 characters.');
    trip.title = t;
  }
  if (payload.destination !== undefined) {
    const d = payload.destination.trim();
    if (d.length < 2) throw new HttpError(400, 'Destination must be at least 2 characters.');
    trip.destination = d;
  }
  if (payload.destination_state !== undefined) {
    trip.destination_state = payload.destination_state ? payload.destination_state.trim() : null;
  }
  if (payload.destination_latitude !== undefined) trip.destination_latitude = payload.destination_latitude;
  if (payload.destination_longitude !== undefined) trip.destination_longitude = payload.destination_longitude;
  if (payload.origin_city !== undefined) {
    const cleanedOrigin = payload.origin_city ? payload.origin_city.trim() : '';
    trip.origin_city = cleanedOrigin || null;
    if (!cleanedOrigin) {
      trip.origin_latitude = null;
      trip.origin_longitude = null;
      trip.route_distance_km = null;
    }
  }
  if (payload.origin_latitude !== undefined) trip.origin_latitude = payload.origin_latitude;
  if (payload.origin_longitude !== undefined) trip.origin_longitude = payload.origin_longitude;
  if (payload.travel_mode !== undefined) trip.travel_mode = payload.travel_mode;
  if (payload.route_distance_km !== undefined) trip.route_distance_km = payload.route_distance_km;
  if (payload.vehicle_mileage_kmpl !== undefined) trip.vehicle_mileage_kmpl = payload.vehicle_mileage_kmpl;
  if (payload.fuel_price_inr !== undefined) trip.fuel_price_inr = payload.fuel_price_inr;
  if (payload.status !== undefined) trip.status = payload.status;
  if (payload.start_date !== undefined) trip.start_date = normalizedStart;
  if (payload.end_date !== undefined) trip.end_date = normalizedEnd;
  if (payload.budget_inr !== undefined) trip.budget_inr = payload.budget_inr;
  if (payload.preferences !== undefined) trip.preferences = payload.preferences ? payload.preferences.trim() : null;
  if (payload.travellers_count !== undefined) {
    trip.travellers_count = Math.max(1, Math.min(20, Math.floor(payload.travellers_count)));
  }

  if (payload.origin_city !== undefined && trip.origin_city && payload.origin_latitude === undefined) {
    const [olat, olon] = await resolveCityCoords(trip.origin_city);
    if (olat !== null && olon !== null) {
      trip.origin_latitude = olat;
      trip.origin_longitude = olon;
    }
  }

  if (payload.destination !== undefined && payload.destination_latitude === undefined) {
    const matches = await searchLocationsIndia(trip.destination.trim(), 1, payload.destination_state);
    if (matches.length > 0) {
      trip.destination_latitude = matches[0].latitude;
      trip.destination_longitude = matches[0].longitude;
      if (payload.destination_state === undefined && matches[0].state) {
        trip.destination_state = matches[0].state;
      }
    }
  }

  const routeDepsChanged =
    payload.origin_city !== undefined ||
    payload.origin_latitude !== undefined ||
    payload.origin_longitude !== undefined ||
    payload.destination !== undefined ||
    payload.destination_latitude !== undefined ||
    payload.destination_longitude !== undefined ||
    payload.travel_mode !== undefined;

  if (
    routeDepsChanged &&
    payload.route_distance_km === undefined &&
    trip.origin_latitude != null &&
    trip.origin_longitude != null &&
    trip.destination_latitude != null &&
    trip.destination_longitude != null
  ) {
    try {
      const mode = trip.travel_mode === 'walking' || trip.travel_mode === 'cycling' ? trip.travel_mode : 'driving';
      const route = await calculateRouteOsrm(
        [
          { latitude: trip.origin_latitude, longitude: trip.origin_longitude },
          { latitude: trip.destination_latitude, longitude: trip.destination_longitude },
        ],
        mode
      );
      trip.route_distance_km = route.total_distance_km > 0 ? route.total_distance_km : null;
    } catch {
      trip.route_distance_km =
        Math.round(
          haversineKm(trip.origin_latitude, trip.origin_longitude, trip.destination_latitude, trip.destination_longitude) *
            1.25 *
            100
        ) / 100;
    }
  }

  if (computedDays !== null) {
    trip.days = Math.max(1, Math.min(21, computedDays));
  } else if (payload.days !== undefined) {
    trip.days = Math.max(1, Math.min(21, Math.floor(payload.days)));
  }

  trip.updated_at = new Date().toISOString();

  if (trip.days !== previousDays) {
    await reorganiseItineraryForDuration(trip, previousDays);
  }

  if (
    payload.budget_inr === undefined &&
    (trip.days !== previousDays ||
      payload.travellers_count !== undefined ||
      payload.destination !== undefined ||
      payload.preferences !== undefined ||
      payload.origin_city !== undefined ||
      payload.travel_mode !== undefined ||
      payload.vehicle_mileage_kmpl !== undefined ||
      payload.fuel_price_inr !== undefined ||
      payload.route_distance_km !== undefined)
  ) {
    trip.budget_inr = serializeTrip(trip).pricing_breakdown.total_estimated_inr;
  }

  return serializeTrip(trip);
}

export function deleteTripForUser(trip: TripRecord): void {
  for (const [id, p] of store.places.entries()) {
    if (p.trip_id === trip.id) store.places.delete(id);
  }
  for (const [id, it] of store.itineraryItems.entries()) {
    if (it.trip_id === trip.id) store.itineraryItems.delete(id);
  }
  store.trips.delete(trip.id);
}

export async function addPlaceToTrip(
  trip: TripRecord,
  payload: {
    name: string;
    category: PlaceCategory;
    neighborhood?: string | null;
    source?: 'manual' | 'ocr' | 'nearby';
    latitude?: number | null;
    longitude?: number | null;
    notes?: string | null;
  }
): Promise<PlaceRecord> {
  const normalized = payload.name.trim().toLowerCase();
  const existing = getPlacesForTrip(trip.id);
  if (existing.some((p) => p.name.trim().toLowerCase() === normalized)) {
    throw new HttpError(409, `'${payload.name.trim()}' is already in this trip.`);
  }

  let lat = payload.latitude ?? null;
  let lon = payload.longitude ?? null;
  let neighborhood = payload.neighborhood ?? null;

  if (lat === null || lon === null) {
    const geocoded = await geocodePlaceAccurate(payload.name, trip.destination);
    if (geocoded) {
      lat = geocoded[0];
      lon = geocoded[1];
      if (!neighborhood) neighborhood = geocoded[2];
    } else {
      const destMatches = await searchLocationsIndia(`${trip.destination}, India`, 1);
      if (destMatches.length > 0) {
        lat = destMatches[0].latitude;
        lon = destMatches[0].longitude;
      }
    }
  }

  const id = store.nextPlaceId++;
  const place: PlaceRecord = {
    id,
    trip_id: trip.id,
    name: payload.name.trim(),
    category: payload.category || 'Landmark',
    neighborhood: neighborhood || trip.destination,
    source: payload.source || 'manual',
    latitude: lat,
    longitude: lon,
    distance_from_prev_km: null,
    travel_time_minutes: null,
    route_mode: null,
    notes: payload.notes || null,
    created_at: new Date().toISOString(),
  };
  store.places.set(id, place);
  trip.updated_at = new Date().toISOString();
  return place;
}

export function removePlaceFromTrip(trip: TripRecord, placeId: number): void {
  const place = store.places.get(placeId);
  if (!place || place.trip_id !== trip.id) {
    throw new HttpError(404, 'Place not found.');
  }
  store.places.delete(placeId);
  for (const [itemId, item] of store.itineraryItems.entries()) {
    if (item.trip_id === trip.id && item.place_id === placeId) {
      store.itineraryItems.delete(itemId);
    }
  }
  trip.updated_at = new Date().toISOString();
}
