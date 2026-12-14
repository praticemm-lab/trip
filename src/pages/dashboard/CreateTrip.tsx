import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { LocateFixed, MapPin, Navigation, Search } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { LocationSearchItem, PricingBreakdown, RouteResponse } from '@/types';
import { INDIA_DESTINATIONS } from '@/utils/destinations';
import { formatInr } from '@/utils/format';
import {
  KARNATAKA_FARES,
  estimateMetroFarePerPerson,
  estimatePublicTransportFarePerPerson,
  isPointInBengaluru,
} from '@/config/karnatakaFares';

type CreateTravelMode = 'car' | 'bike' | 'public_transport' | 'metro' | 'walking';

const STEPS = [
  '1. Starting Location',
  '2. Destination',
  '3. Route & Mode Comparison',
  '4. Travel Dates',
  '5. Duration & Travellers',
  '6. Review & Create',
];

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(startStr: string, offsetDays: number): string {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const dt = new Date(Date.UTC(sy, sm - 1, sd + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function computeDaysInclusive(startStr: string, endStr: string): number | null {
  if (!startStr || !endStr) return null;
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const sUtc = Date.UTC(sy, sm - 1, sd);
  const eUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eUtc - sUtc) / 86400000) + 1;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export function formatWalkingEstimate(distanceKm: number | undefined | null): { dist: string; dur: string } {
  if (!distanceKm || distanceKm <= 0) return { dist: '—', dur: '—' };
  const dist = `${distanceKm} km`;
  if (distanceKm > 25) return { dist, dur: 'Not practical on foot' };
  const minutes = Math.round((distanceKm / 4.8) * 60);
  return { dist, dur: formatDuration(minutes) };
}

export function getStepBadgeStates(params: {
  originCity: string;
  destination: string;
  hasRoute: boolean;
  title: string;
}): boolean[] {
  const completed = [
    Boolean(params.originCity.trim()),
    Boolean(params.destination.trim()),
    params.hasRoute,
    params.hasRoute,
    params.hasRoute,
    Boolean(params.title.trim()),
  ];
  const firstIncomplete = completed.indexOf(false);
  return completed.map((done, idx) => done || idx === firstIncomplete);
}

export const CreateTrip: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const todayStr = useMemo(() => getTodayIsoLocal(), []);
  const initialDest = searchParams.get('destination') || '';
  const initialDestMatch = useMemo(() => {
    const q = initialDest.trim().toLowerCase();
    if (!q) return null;
    return INDIA_DESTINATIONS.find((d) => d.name.toLowerCase() === q) || null;
  }, [initialDest]);
  const initialDays = Number(searchParams.get('days')) || initialDestMatch?.suggestedDays || 3;

  // Step 1: Starting location
  const [originCity, setOriginCity] = useState('');
  const [originCoords, setOriginCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [originSuggestions, setOriginSuggestions] = useState<LocationSearchItem[]>([]);
  const [searchingOrigin, setSearchingOrigin] = useState(false);
  const [locatingOrigin, setLocatingOrigin] = useState(false);
  const [originStatus, setOriginStatus] = useState<string | null>(null);

  // Step 2: Destination
  const [destinationState, setDestinationState] = useState(initialDestMatch?.state || '');
  const [destination, setDestination] = useState(initialDest);
  const [destinationCoords, setDestinationCoords] = useState<{ lat: number; lon: number } | null>(
    initialDestMatch ? { lat: initialDestMatch.latitude, lon: initialDestMatch.longitude } : null
  );
  const [suggestions, setSuggestions] = useState<LocationSearchItem[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  // Step 3: Route & multi-mode transport
  const [travelMode, setTravelMode] = useState<CreateTravelMode>('car');
  const [carMileageKmpl, setCarMileageKmpl] = useState('15');
  const [bikeMileageKmpl, setBikeMileageKmpl] = useState('45');
  const mileageKmpl = travelMode === 'bike' ? bikeMileageKmpl : carMileageKmpl;
  const [fuelPriceInr, setFuelPriceInr] = useState('102');
  const [routeInfo, setRouteInfo] = useState<RouteResponse | null>(null);
  const [walkingRouteInfo, setWalkingRouteInfo] = useState<RouteResponse | null>(null);
  const [calculatingRoute, setCalculatingRoute] = useState(false);

  // Step 4 & 5: Dates, duration, travellers & preferences
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [days, setDays] = useState(Math.max(1, Math.min(21, initialDays)));
  const [travellersCount, setTravellersCount] = useState(2);
  const [preferences, setPreferences] = useState('Heritage landmarks, local food, relaxed mornings');

  // Step 6: Review & create
  const [title, setTitle] = useState(initialDest ? `${initialDest} Circuit` : '');
  const [titleManuallyEdited, setTitleManuallyEdited] = useState(Boolean(initialDest));
  const [budgetInr, setBudgetInr] = useState('');
  const [budgetManuallyEdited, setBudgetManuallyEdited] = useState(false);
  const [includeStayOverride, setIncludeStayOverride] = useState<boolean | null>(null);
  const [includeParking, setIncludeParking] = useState(false);
  const [estimate, setEstimate] = useState<PricingBreakdown | null>(null);
  const [estimatingBudget, setEstimatingBudget] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimateSeqRef = useRef(0);
  const searchSeqRef = useRef(0);
  const comboboxRef = useRef<HTMLDivElement | null>(null);

  const stepHighlighted = useMemo(
    () =>
      getStepBadgeStates({
        originCity,
        destination,
        hasRoute: Boolean(routeInfo),
        title,
      }),
    [originCity, destination, routeInfo, title]
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
        setHighlightedIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Calculate road + walking routes whenever originCoords and destinationCoords change
  useEffect(() => {
    if (!originCoords || !destinationCoords) {
      setRouteInfo(null);
      setWalkingRouteInfo(null);
      return;
    }
    let cancelled = false;
    setCalculatingRoute(true);
    const waypoints = [
      { latitude: originCoords.lat, longitude: originCoords.lon, name: originCity || 'Start' },
      { latitude: destinationCoords.lat, longitude: destinationCoords.lon, name: destination || 'Destination' },
    ];
    Promise.allSettled([
      tripService.calculateRoute(waypoints, 'driving'),
      tripService.calculateRoute(waypoints, 'walking'),
    ])
      .then(([driveRes, walkRes]) => {
        if (cancelled) return;
        setRouteInfo(driveRes.status === 'fulfilled' ? driveRes.value : null);
        setWalkingRouteInfo(walkRes.status === 'fulfilled' ? walkRes.value : null);
      })
      .finally(() => {
        if (!cancelled) setCalculatingRoute(false);
      });
    return () => {
      cancelled = true;
    };
  }, [originCoords, destinationCoords, originCity, destination]);

  const isLocalRoute = Boolean(routeInfo?.total_distance_km != null && routeInfo.total_distance_km <= 50);
  const includeStay = includeStayOverride ?? !isLocalRoute;
  const isMetroAvailable = useMemo(
    () =>
      Boolean(originCoords && destinationCoords) &&
      isPointInBengaluru(originCity, originCoords) &&
      isPointInBengaluru(destination, destinationCoords),
    [originCity, originCoords, destination, destinationCoords]
  );

  useEffect(() => {
    if (!isMetroAvailable && travelMode === 'metro') {
      setTravelMode('car');
    }
  }, [isMetroAvailable, travelMode]);

  useEffect(() => {
    setIncludeStayOverride(null);
  }, [isLocalRoute]);

  // Dynamic backend budget estimation (only when verified origin, destination & route exist)
  useEffect(() => {
    if (!originCoords || !destinationCoords || !routeInfo?.total_distance_km) {
      setEstimate(null);
      if (!budgetManuallyEdited) {
        setBudgetInr('');
      }
      setEstimatingBudget(false);
      return;
    }
    const diff = computeDaysInclusive(startDate, endDate);
    if (diff !== null && (diff < 1 || diff > 21)) return;
    if (startDate && startDate < todayStr) return;
    const effectiveDays = diff ?? days;
    const seq = ++estimateSeqRef.current;
    const timer = window.setTimeout(async () => {
      setEstimatingBudget(true);
      try {
        const res = await tripService.estimateBudget({
          destination: destination.trim(),
          destination_state: destinationState || undefined,
          days: effectiveDays,
          travellers_count: travellersCount,
          origin_city: originCity.trim(),
          travel_mode: travelMode,
          route_distance_km: routeInfo.total_distance_km,
          vehicle_mileage_kmpl: Number(mileageKmpl) > 0 ? Number(mileageKmpl) : undefined,
          fuel_price_inr: Number(fuelPriceInr) > 0 ? Number(fuelPriceInr) : undefined,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          preferences: preferences.trim() || undefined,
          include_stay: includeStay,
          include_parking: includeParking,
        });
        if (estimateSeqRef.current === seq) {
          setEstimate(res);
          if (!budgetManuallyEdited) {
            setBudgetInr(String(res.total_estimated_inr));
          }
        }
      } catch {
        // Preserve existing estimate on transient error
      } finally {
        if (estimateSeqRef.current === seq) setEstimatingBudget(false);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [
    days, startDate, endDate, todayStr, travellersCount, destination, destinationState,
    originCity, originCoords, destinationCoords, travelMode, routeInfo, mileageKmpl, fuelPriceInr, preferences, budgetManuallyEdited, includeStay, includeParking,
  ]);

  const handleLookupOrigin = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? originCity).trim().replace(/\s+/g, ' ');
    if (q.length < 2) {
      setOriginSuggestions([]);
      return;
    }
    setSearchingOrigin(true);
    try {
      const res = await tripService.searchLocations(q);
      setOriginSuggestions(res);
    } catch {
      setOriginSuggestions([]);
    } finally {
      setSearchingOrigin(false);
    }
  };

  useEffect(() => {
    const cleaned = originCity.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2 || originCoords) {
      if (cleaned.length < 2) setOriginSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchingOrigin(true);
      try {
        const res = await tripService.searchLocations(cleaned);
        setOriginSuggestions(res);
      } catch {
        setOriginSuggestions([]);
      } finally {
        setSearchingOrigin(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [originCity, originCoords]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setOriginStatus('Browser geolocation is not supported on this device. Please type your starting city.');
      return;
    }
    setLocatingOrigin(true);
    setOriginStatus(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const rev = await tripService.reverseGeocode(pos.coords.latitude, pos.coords.longitude);
          if (!rev.within_india) {
            setOriginStatus('Detected location is outside India. Please enter an Indian starting city.');
          } else {
            const label = [rev.locality || rev.city, rev.state].filter(Boolean).join(', ') || rev.display_name;
            setOriginCity(label);
            setOriginCoords({ lat: rev.latitude, lon: rev.longitude });
            setOriginSuggestions([]);
            setOriginStatus(`Current location detected: ${label}`);
          }
        } catch {
          setOriginStatus('Could not resolve your current location name. Please type your starting city.');
        } finally {
          setLocatingOrigin(false);
        }
      },
      () => {
        setLocatingOrigin(false);
        setOriginStatus('Location permission was denied. You can still type any starting city or locality manually.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const runDestinationSearch = async (rawQuery: string, stateFilter: string, openOnFinish = true) => {
    const cleanedQuery = rawQuery.trim().replace(/\s+/g, ' ');
    if (cleanedQuery.length < 2 && !stateFilter) {
      setSuggestions([]);
      setHasSearched(false);
      setSearchError(null);
      return;
    }

    const seq = ++searchSeqRef.current;
    setSearchingLoc(true);
    setSearchError(null);
    if (openOnFinish) setDropdownOpen(true);

    try {
      const results = await tripService.searchLocations(cleanedQuery, stateFilter || undefined);
      if (searchSeqRef.current !== seq) return;

      const seen = new Set<string>();
      const valid: LocationSearchItem[] = [];
      for (const item of results) {
        const name = (item.name || '').trim();
        if (!name || item.latitude == null || item.longitude == null) continue;
        const st = (item.state || '').trim();
        const key = `${name.toLowerCase()}::${st.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        valid.push({ ...item, name, state: st || null });
      }
      setSuggestions(valid);
      setHasSearched(true);
      setHighlightedIndex(valid.length > 0 ? 0 : -1);
    } catch {
      if (searchSeqRef.current === seq) {
        setSuggestions([]);
        setHasSearched(true);
        setSearchError('Unable to reach destination search right now.');
      }
    } finally {
      if (searchSeqRef.current === seq) setSearchingLoc(false);
    }
  };

  useEffect(() => {
    const cleaned = destination.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2) {
      if (!destinationState) {
        setSuggestions([]);
        setHasSearched(false);
        setSearchError(null);
      }
      return;
    }
    if (!dropdownOpen) return;

    const timer = window.setTimeout(() => {
      void runDestinationSearch(cleaned, destinationState, false);
    }, 240);
    return () => window.clearTimeout(timer);
  }, [destination, destinationState, dropdownOpen]);

  const popularOptions: LocationSearchItem[] = useMemo(
    () =>
      INDIA_DESTINATIONS.map((d) => ({
        name: d.name,
        display_name: `${d.name}, ${d.state}`,
        state: d.state,
        latitude: d.latitude,
        longitude: d.longitude,
        provider: 'Curated India Destinations',
      })),
    []
  );

  const isTypingQuery = destination.trim().replace(/\s+/g, ' ').length >= 2;
  const activeOptions = isTypingQuery ? suggestions : popularOptions;
  const dropdownHeading = isTypingQuery ? 'Search Results' : 'Popular Destinations';

  const handleSelectOption = (option: LocationSearchItem) => {
    setDestination(option.name);
    setDestinationState(option.state || '');
    setDestinationCoords({ lat: option.latitude, lon: option.longitude });
    if (!titleManuallyEdited || !title.trim()) setTitle(`${option.name} Trip`);
    setDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  const handleDestinationKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen) {
      if (e.key === 'ArrowDown') {
        setDropdownOpen(true);
        if (activeOptions.length > 0) setHighlightedIndex(0);
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setDropdownOpen(false);
      setHighlightedIndex(-1);
    } else if (e.key === 'ArrowDown' && activeOptions.length > 0) {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % activeOptions.length);
    } else if (e.key === 'ArrowUp' && activeOptions.length > 0) {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev <= 0 ? activeOptions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && highlightedIndex >= 0 && highlightedIndex < activeOptions.length) {
      e.preventDefault();
      handleSelectOption(activeOptions[highlightedIndex]);
    }
  };

  const handleDateChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart);
    let syncedEnd = nextEnd;
    if (nextStart && !nextEnd && nextStart >= todayStr) {
      syncedEnd = addDaysIso(nextStart, days - 1);
    }
    setEndDate(syncedEnd);
    setError(null);

    if (nextStart && nextStart < todayStr) {
      setError('Start date cannot be earlier than today.');
      return;
    }
    if (syncedEnd && syncedEnd < todayStr) {
      setError('End date cannot be earlier than today.');
      return;
    }
    const diff = computeDaysInclusive(nextStart, syncedEnd);
    if (diff !== null) {
      if (diff < 1) {
        setError('End date cannot be earlier than start date.');
      } else if (diff > 21) {
        setError('Trip duration cannot exceed 21 days.');
      } else {
        setDays(diff);
      }
    }
  };

  const handleDurationAdjust = (nextDays: number) => {
    const clamped = Math.max(1, Math.min(21, nextDays));
    setDays(clamped);
    if (startDate && startDate >= todayStr) {
      setEndDate(addDaysIso(startDate, clamped - 1));
    }
  };

  const fieldErrors = useMemo(() => {
    const errs: {
      origin?: string;
      destination?: string;
      startDate?: string;
      endDate?: string;
      travelMode?: string;
      title?: string;
    } = {};
    if (!originCity.trim() || !originCoords) {
      errs.origin = 'Select a verified starting location.';
    }
    if (destination.trim().length < 2 || !destinationCoords) {
      errs.destination = 'Select a verified destination in India.';
    }
    if (!startDate) {
      errs.startDate = 'Start date is required.';
    } else if (startDate < todayStr) {
      errs.startDate = 'Start date cannot be earlier than today.';
    }
    if (!endDate) {
      errs.endDate = 'End date is required.';
    } else if (endDate < todayStr) {
      errs.endDate = 'End date cannot be earlier than today.';
    } else if (startDate && endDate < startDate) {
      errs.endDate = 'End date cannot be earlier than start date.';
    }
    if (!travelMode) {
      errs.travelMode = 'Select a travel mode.';
    }
    if (title.trim().length < 2) {
      errs.title = 'Trip title must be at least 2 characters.';
    }
    return errs;
  }, [originCity, originCoords, destination, destinationCoords, startDate, endDate, todayStr, travelMode, title]);

  const isFormValid = Object.keys(fieldErrors).length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isFormValid) {
      setError('Please complete all required fields before creating your trip.');
      return;
    }
    const diff = computeDaysInclusive(startDate, endDate);
    if (diff !== null && (diff < 1 || diff > 21)) {
      setError(diff < 1 ? 'End date cannot be earlier than start date.' : 'Trip duration cannot exceed 21 days.');
      return;
    }

    const tripTitle = title.trim();
    setLoading(true);
    try {
      const created = await tripService.createTrip({
        title: tripTitle,
        destination: destination.trim(),
        destination_state: destinationState || undefined,
        destination_latitude: destinationCoords?.lat,
        destination_longitude: destinationCoords?.lon,
        days: diff ?? days,
        travellers_count: travellersCount,
        origin_city: originCity.trim() || undefined,
        origin_latitude: originCoords?.lat,
        origin_longitude: originCoords?.lon,
        travel_mode: travelMode,
        route_distance_km: routeInfo?.total_distance_km,
        vehicle_mileage_kmpl: Number(mileageKmpl) > 0 ? Number(mileageKmpl) : undefined,
        fuel_price_inr: Number(fuelPriceInr) > 0 ? Number(fuelPriceInr) : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        budget_inr: budgetInr ? Number(budgetInr) : undefined,
        preferences: preferences.trim() || undefined,
        include_stay: includeStay,
        include_parking: includeParking,
      });
      navigate(`/trips/${created.id}/planner`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create trip.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2.5rem', paddingBottom: '4rem', maxWidth: '820px' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <span className="eyebrow">New Journey</span>
          <h1 className="h-1" style={{ margin: '0.35rem 0 0.5rem' }}>Create a trip</h1>
          <p className="text-muted" style={{ margin: 0 }}>
            Follow the 6-step route planner: Starting location → Destination → Route &amp; transport → Travel dates → Duration &amp; travellers → Budget review.
          </p>
        </div>

        {/* 6-Step Progress Indicator */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.25rem' }}>
          {STEPS.map((label, idx) => {
            const reached = stepHighlighted[idx];
            return (
              <span
                key={label}
                className={`badge ${reached ? 'badge-accent' : ''}`}
                style={{ fontSize: '0.72rem' }}
              >
                {label}
              </span>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="card" style={{ padding: '2rem', display: 'grid', gap: '1.35rem' }}>
          {error && <StatusBanner variant="error">{error}</StatusBanner>}

          {/* Step 1: Starting Location */}
          <div className="field-group">
            <label className="field-label" htmlFor="trip-origin-city">1. Where are you travelling from? (Starting Location)</label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <input
                id="trip-origin-city"
                className="input"
                placeholder="Search Indian city, locality, or landmark (e.g. Bengaluru, Koramangala)"
                value={originCity}
                onChange={(e) => {
                  setOriginCity(e.target.value);
                  setOriginCoords(null);
                  setOriginStatus(null);
                }}
                style={{ flex: '1 1 240px' }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleUseCurrentLocation}
                disabled={locatingOrigin}
                style={{ flexShrink: 0 }}
              >
                <LocateFixed size={15} /> {locatingOrigin ? 'Locating...' : 'Use my current location'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleLookupOrigin()}
                disabled={searchingOrigin}
                style={{ flexShrink: 0 }}
              >
                <Search size={15} /> {searchingOrigin ? 'Finding...' : 'Find origin'}
              </button>
            </div>
            {originStatus && (
              <div className="text-muted" style={{ fontSize: '0.78rem', marginTop: '0.3rem' }}>
                {originStatus}
              </div>
            )}
            {fieldErrors.origin && originCity.trim().length > 0 && (
              <div style={{ color: 'var(--color-danger, #b91c1c)', fontSize: '0.76rem', marginTop: '0.25rem' }}>
                {fieldErrors.origin}
              </div>
            )}
            {originSuggestions.length > 0 && (
              <div style={{ display: 'grid', gap: '0.3rem', marginTop: '0.35rem' }}>
                {originSuggestions.slice(0, 5).map((s) => (
                  <button
                    key={`${s.name}-${s.latitude}-${s.longitude}`}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'flex-start', textAlign: 'left', border: '1px solid var(--color-border)' }}
                    onClick={() => {
                      setOriginCity(s.state && s.state.toLowerCase() !== s.name.toLowerCase() ? `${s.name}, ${s.state}` : s.name);
                      setOriginCoords({ lat: s.latitude, lon: s.longitude });
                      setOriginSuggestions([]);
                      setOriginStatus(null);
                    }}
                  >
                    <MapPin size={14} style={{ color: 'var(--color-accent)' }} />
                    <span style={{ fontWeight: 500 }}>{s.name}</span>
                    {s.state && <span className="text-muted" style={{ fontSize: '0.75rem', marginLeft: '0.4rem' }}>{s.state}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Step 2: Destination */}
          <div className="field-group">
            <label className="field-label" htmlFor="trip-destination">2. Where are you travelling to? (Destination in India)</label>
            <div ref={comboboxRef} style={{ position: 'relative' }}>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  id="trip-destination"
                  name="raahi_destination_search"
                  type="text"
                  autoComplete="off"
                  role="combobox"
                  aria-expanded={dropdownOpen}
                  aria-autocomplete="list"
                  aria-controls="destination-listbox"
                  className="input"
                  placeholder="Search city, town, or landmark (e.g. Jaipur, Kochi, Varanasi, Goa)"
                  value={destination}
                  onFocus={() => setDropdownOpen(true)}
                  onKeyDown={handleDestinationKeyDown}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDestination(nextVal);
                    setDestinationCoords(null);
                    setDestinationState('');
                    setDropdownOpen(true);
                    if (!titleManuallyEdited) {
                      setTitle(nextVal.trim() ? `${nextVal.trim()} Trip` : '');
                    }
                  }}
                  required
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => void runDestinationSearch(destination, '', true)}
                  disabled={searchingLoc}
                  style={{ flexShrink: 0 }}
                >
                  <Search size={15} /> {searchingLoc ? 'Searching...' : 'Verify place'}
                </button>
              </div>

                {dropdownOpen && (
                  <div
                    id="destination-listbox"
                    role="listbox"
                    style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      right: 0,
                      zIndex: 40,
                      backgroundColor: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-md)',
                      boxShadow: '0 10px 25px rgba(28, 28, 30, 0.12)',
                      maxHeight: '260px',
                      overflowY: 'auto',
                    }}
                  >
                    <div
                      className="eyebrow"
                      style={{
                        padding: '0.5rem 0.75rem',
                        borderBottom: '1px solid var(--color-border)',
                        backgroundColor: 'var(--color-bg)',
                      }}
                    >
                      {dropdownHeading}
                    </div>
                    {searchingLoc ? (
                      <div className="text-muted" style={{ padding: '0.75rem', fontSize: '0.85rem' }}>
                        Searching destinations...
                      </div>
                    ) : searchError ? (
                      <div style={{ padding: '0.75rem', fontSize: '0.85rem', color: 'var(--color-error)' }}>
                        {searchError}
                      </div>
                    ) : activeOptions.length === 0 ? (
                      <div className="text-muted" style={{ padding: '0.75rem', fontSize: '0.85rem' }}>
                        {hasSearched ? 'No destinations found' : 'Type at least 2 characters to search Indian destinations.'}
                      </div>
                    ) : (
                      activeOptions.map((s, idx) => {
                        const active = idx === highlightedIndex;
                        return (
                          <button
                            key={`${s.name}-${s.state || 'IN'}-${s.latitude}-${s.longitude}`}
                            type="button"
                            role="option"
                            aria-selected={active}
                            onMouseEnter={() => setHighlightedIndex(idx)}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectOption(s);
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '0.75rem',
                              padding: '0.625rem 0.75rem',
                              textAlign: 'left',
                              border: 'none',
                              borderBottom: idx < activeOptions.length - 1 ? '1px solid var(--color-border)' : 'none',
                              backgroundColor: active ? 'var(--color-accent-soft)' : 'transparent',
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                              <MapPin size={14} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
                              <span style={{ fontWeight: 500, fontSize: '0.875rem', color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {s.name}
                              </span>
                            </span>
                            {s.state && (
                              <span className="text-muted" style={{ fontSize: '0.75rem', flexShrink: 0 }}>
                                {s.state}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            {fieldErrors.destination && destination.trim().length > 0 && (
              <div style={{ color: 'var(--color-danger, #b91c1c)', fontSize: '0.76rem', marginTop: '0.25rem' }}>
                {fieldErrors.destination}
              </div>
            )}
          </div>

          {/* Step 3: Route Distance & Multi-Mode Comparison */}
          <div style={{ padding: '1rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)', display: 'grid', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ fontWeight: 500, fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Navigation size={15} style={{ color: 'var(--color-accent)' }} />
                <span>3. Route Distance &amp; Mode Comparison</span>
              </div>
              {routeInfo && routeInfo.total_distance_km > 0 && (
                <span className="badge badge-accent text-mono">
                  {routeInfo.total_distance_km} km road · {formatDuration(routeInfo.total_duration_minutes)}
                </span>
              )}
            </div>

            {calculatingRoute ? (
              <div className="text-muted" style={{ fontSize: '0.8125rem' }}>Calculating real road &amp; walking routes...</div>
            ) : !originCoords || !destinationCoords ? (
              <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                Select both Starting Location and Destination to calculate real road distance and compare Car, Bike, Public transport, Metro, and Walking.
              </div>
            ) : null}

            {/* Travel Mode Selector */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              <span className="text-muted" style={{ fontSize: '0.78rem', marginRight: '0.25rem' }}>Travel mode:</span>
              {([
                { id: 'car', label: 'Car', disabled: false },
                { id: 'bike', label: 'Bike', disabled: false },
                { id: 'public_transport', label: 'Public transport', disabled: false },
                { id: 'metro', label: 'Metro', disabled: !isMetroAvailable },
                { id: 'walking', label: 'Walking', disabled: false },
              ] as Array<{ id: CreateTravelMode; label: string; disabled: boolean }>).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={m.disabled}
                  title={m.disabled ? 'Metro not available on this route' : undefined}
                  className={`btn btn-sm ${travelMode === m.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    if (!m.disabled) setTravelMode(m.id);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* 5-Mode Selector & Comparison Table */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--color-border)', textAlign: 'left', color: 'var(--color-text-secondary)' }}>
                    <th style={{ padding: '0.5rem 0.4rem' }}>Mode</th>
                    <th style={{ padding: '0.5rem 0.4rem' }}>Distance</th>
                    <th style={{ padding: '0.5rem 0.4rem' }}>Duration</th>
                    <th style={{ padding: '0.5rem 0.4rem' }}>Estimated Travel Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    {
                      id: 'car' as CreateTravelMode,
                      label: 'Car',
                      disabled: false,
                      dist: routeInfo?.total_distance_km ? `${routeInfo.total_distance_km} km` : '—',
                      dur: routeInfo?.total_duration_minutes ? formatDuration(routeInfo.total_duration_minutes) : '—',
                      cost:
                        routeInfo?.total_distance_km
                          ? `${formatInr(Math.round(((routeInfo.total_distance_km * 2) / Math.max(1, Number(carMileageKmpl) || 15)) * (Number(fuelPriceInr) || 102)))} fuel (round trip, tolls excluded)`
                          : 'Estimated fare',
                    },
                    {
                      id: 'bike' as CreateTravelMode,
                      label: 'Bike',
                      disabled: false,
                      dist: routeInfo?.total_distance_km ? `${routeInfo.total_distance_km} km` : '—',
                      dur: routeInfo?.total_distance_km && routeInfo?.total_duration_minutes ? formatDuration(routeInfo.total_duration_minutes) : '—',
                      cost:
                        routeInfo?.total_distance_km
                          ? `${formatInr(Math.round(((routeInfo.total_distance_km * 2) / Math.max(1, Number(bikeMileageKmpl) || 45)) * (Number(fuelPriceInr) || 102)))} fuel (round trip, tolls excluded)`
                          : 'Estimated fare',
                    },
                    {
                      id: 'public_transport' as CreateTravelMode,
                      label: 'Public transport',
                      disabled: false,
                      dist: routeInfo?.total_distance_km ? `${routeInfo.total_distance_km} km` : '—',
                      dur: routeInfo?.total_duration_minutes
                        ? `~${formatDuration(Math.round(routeInfo.total_duration_minutes * ((routeInfo.total_distance_km || 0) <= 30 ? 1.4 : 1.2)))} (estimated)`
                        : '—',
                      cost: routeInfo?.total_distance_km
                        ? `Estimated ${formatInr(estimatePublicTransportFarePerPerson(routeInfo.total_distance_km).oneWayInr)} per person (BMTC/KSRTC, rates from 4 Nov 2026)`
                        : 'Estimated fare',
                    },
                    {
                      id: 'metro' as CreateTravelMode,
                      label: 'Metro',
                      disabled: !isMetroAvailable,
                      dist: isMetroAvailable && routeInfo?.total_distance_km ? `${routeInfo.total_distance_km} km` : '—',
                      dur:
                        isMetroAvailable && routeInfo?.total_duration_minutes
                          ? `~${formatDuration(Math.max(10, Math.round(routeInfo.total_duration_minutes * 0.85)))} (estimated)`
                          : '—',
                      cost:
                        isMetroAvailable && routeInfo?.total_distance_km
                          ? `Estimated ${formatInr(estimateMetroFarePerPerson(routeInfo.total_distance_km))} per person · Estimated fare (Namma Metro)`
                          : 'Metro not available on this route',
                    },
                    {
                      id: 'walking' as CreateTravelMode,
                      label: 'Walking',
                      disabled: false,
                      ...formatWalkingEstimate(walkingRouteInfo?.total_distance_km ?? routeInfo?.total_distance_km),
                      cost: '₹0 fuel cost',
                    },
                  ].map((row) => {
                    const selected = travelMode === row.id;
                    return (
                      <tr
                        key={row.id}
                        onClick={() => {
                          if (!row.disabled) setTravelMode(row.id);
                        }}
                        style={{
                          cursor: row.disabled ? 'not-allowed' : 'pointer',
                          opacity: row.disabled ? 0.6 : 1,
                          borderBottom: '1px solid var(--color-border)',
                          backgroundColor: selected ? 'var(--color-accent-tint)' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '0.55rem 0.4rem', fontWeight: selected ? 600 : 500 }}>
                          <input
                            type="radio"
                            name="create-travel-mode"
                            checked={selected}
                            disabled={row.disabled}
                            onChange={() => {
                              if (!row.disabled) setTravelMode(row.id);
                            }}
                            style={{ marginRight: '0.45rem', accentColor: 'var(--color-accent)' }}
                            aria-label={`Select ${row.label}`}
                          />
                          {row.label}
                        </td>
                        <td className="text-mono" style={{ padding: '0.55rem 0.4rem' }}>{row.dist}</td>
                        <td style={{ padding: '0.55rem 0.4rem' }}>{row.dur}</td>
                        <td className="text-muted" style={{ padding: '0.55rem 0.4rem' }}>{row.cost}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="text-muted" style={{ fontSize: '0.73rem', display: 'grid', gap: '0.2rem' }}>
              <div>Optional: {KARNATAKA_FARES.bmtc.shaktiNote}</div>
              {isMetroAvailable && <div>Optional: {KARNATAKA_FARES.metro.smartCardNote}</div>}
              <div>Fares last updated: {KARNATAKA_FARES.lastUpdated}</div>
            </div>

            {(travelMode === 'car' || travelMode === 'bike') && (
              <div className="grid-2" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
                <div className="field-group">
                  <label className="field-label" htmlFor="create-mileage">
                    {travelMode === 'bike' ? 'Bike Mileage (km/L)' : 'Car Mileage (km/L)'}
                  </label>
                  <input
                    id="create-mileage"
                    type="number"
                    min={1}
                    step="0.5"
                    className="input text-mono"
                    value={mileageKmpl}
                    onChange={(e) =>
                      travelMode === 'bike' ? setBikeMileageKmpl(e.target.value) : setCarMileageKmpl(e.target.value)
                    }
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="create-fuel-price">Fuel Price (₹/L)</label>
                  <input
                    id="create-fuel-price"
                    type="number"
                    min={1}
                    step="0.5"
                    className="input text-mono"
                    value={fuelPriceInr}
                    onChange={(e) => setFuelPriceInr(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Step 4: Travel Dates (Never Allow Past Dates) */}
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="trip-start-date">4. Start date</label>
              <input
                id="trip-start-date"
                type="date"
                className="input"
                min={todayStr}
                value={startDate}
                onChange={(e) => handleDateChange(e.target.value, endDate)}
              />
              {fieldErrors.startDate && (
                <div style={{ color: 'var(--color-danger, #b91c1c)', fontSize: '0.76rem', marginTop: '0.25rem' }}>
                  {fieldErrors.startDate}
                </div>
              )}
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="trip-end-date">End date</label>
              <input
                id="trip-end-date"
                type="date"
                className="input"
                min={startDate && startDate >= todayStr ? startDate : todayStr}
                value={endDate}
                onChange={(e) => handleDateChange(startDate, e.target.value)}
              />
              {fieldErrors.endDate && (
                <div style={{ color: 'var(--color-danger, #b91c1c)', fontSize: '0.76rem', marginTop: '0.25rem' }}>
                  {fieldErrors.endDate}
                </div>
              )}
            </div>
          </div>

          {/* Step 5: Duration, Travellers & Preferences */}
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label">5. Duration (days)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleDurationAdjust(days - 1)}
                  aria-label="Decrease days"
                >
                  −
                </button>
                <span className="text-mono" style={{ flex: 1, textAlign: 'center', fontWeight: 600 }}>
                  {days} {days === 1 ? 'day' : 'days'}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleDurationAdjust(days + 1)}
                  aria-label="Increase days"
                >
                  +
                </button>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="trip-travellers">Travellers</label>
              <input
                id="trip-travellers"
                type="number"
                min={1}
                max={20}
                className="input text-mono"
                value={travellersCount}
                onChange={(e) => setTravellersCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="trip-prefs">Travel preferences</label>
            <textarea
              id="trip-prefs"
              className="textarea"
              rows={2}
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="e.g. Morning heritage forts, local vegetarian food, evening markets"
            />
          </div>

          {/* Step 6: Review Estimated Budget & Create */}
          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="trip-title">6. Trip title</label>
              <input
                id="trip-title"
                className="input"
                placeholder="e.g. Jaipur Winter Heritage"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setTitleManuallyEdited(true);
                }}
                required
              />
              {fieldErrors.title && title.trim().length > 0 && (
                <div style={{ color: 'var(--color-danger, #b91c1c)', fontSize: '0.76rem', marginTop: '0.25rem' }}>
                  {fieldErrors.title}
                </div>
              )}
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="trip-budget">
                Estimated budget (INR ₹){estimatingBudget ? ' · calculating...' : ''}
              </label>
              <input
                id="trip-budget"
                type="number"
                min={0}
                className="input text-mono"
                value={budgetInr}
                onChange={(e) => {
                  const val = e.target.value;
                  setBudgetInr(val);
                  setBudgetManuallyEdited(val.trim().length > 0);
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={includeStay}
                onChange={(e) => setIncludeStayOverride(e.target.checked)}
              />
              <span>Include hotel stay</span>
            </label>
            {(estimate?.is_local_day_trip || (isLocalRoute && (computeDaysInclusive(startDate, endDate) ?? days) === 1 && !includeStay)) &&
              (travelMode === 'car' || travelMode === 'bike') && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={includeParking}
                    onChange={(e) => setIncludeParking(e.target.checked)}
                  />
                  <span>Include parking ({travelMode === 'bike' ? '₹30' : '₹60'})</span>
                </label>
              )}
            {(estimate?.is_local_trip || isLocalRoute) && !includeStay && (
              <span className="text-muted" style={{ fontSize: '0.78rem' }}>
                Local trip detected - hotel stay not included.
              </span>
            )}
          </div>

          {estimate ? (
            <div style={{ padding: '0.875rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)', display: 'grid', gap: '0.35rem', fontSize: '0.825rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  Estimated Range ({estimate.days} {estimate.days === 1 ? 'day' : 'days'},{' '}
                  {estimate.travellers_count} {estimate.travellers_count === 1 ? 'traveller' : 'travellers'})
                </span>
                <span className="text-mono" style={{ fontWeight: 600 }}>
                  {formatInr(estimate.estimated_min_inr || estimate.total_estimated_inr)} – {formatInr(estimate.estimated_max_inr || estimate.total_estimated_inr)}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Stay</span>
                <span className="text-mono">{formatInr(estimate.stay_inr)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Food</span>
                <span className="text-mono">{formatInr(estimate.food_inr)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Local transit</span>
                <span className="text-mono">{formatInr(estimate.local_transport_inr)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Entry fees</span>
                <span className="text-mono">{formatInr(estimate.entry_fees_inr)}</span>
              </div>
              {Boolean(estimate.parking_inr) && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Parking</span>
                  <span className="text-mono">{formatInr(estimate.parking_inr || 0)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  {travelMode === 'metro'
                    ? 'Travel (round trip, Metro)'
                    : travelMode === 'public_transport'
                      ? 'Travel (round trip, Public transport)'
                      : travelMode === 'walking'
                        ? 'Travel (round trip, Walking)'
                        : `Travel (round trip, ${travelMode === 'bike' ? 'Bike' : 'Car'})`}
                </span>
                <span className="text-mono">{formatInr(estimate.intercity_travel_inr)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--color-border)', paddingTop: '0.35rem', marginTop: '0.15rem', fontWeight: 600 }}>
                <span>Total</span>
                <span className="text-mono">{formatInr(estimate.total_estimated_inr)}</span>
              </div>
              <div className="text-muted" style={{ fontSize: '0.74rem', marginTop: '0.15rem' }}>
                {estimate.fee_basis}
              </div>
            </div>
          ) : (
            <div style={{ padding: '0.875rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg)', display: 'grid', gap: '0.35rem', fontSize: '0.825rem' }}>
              <div className="text-muted">
                Select starting location and destination to see your estimate.
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Route fuel</span>
                <span className="text-mono">—</span>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <Link to="/trips" className="btn btn-secondary">Cancel</Link>
            <button type="submit" className="btn btn-primary" disabled={loading || !isFormValid}>
              {loading ? 'Creating trip...' : 'Create trip'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
