import { apiRequest } from '@/api/client';
import {
  ItineraryItem,
  LocationSearchItem,
  NearbySearchResponse,
  NotificationItem,
  Place,
  PlaceCategory,
  Trip,
  TripStatus,
} from '@/types';

export const tripService = {
  listTrips(): Promise<Trip[]> {
    return apiRequest<Trip[]>('/trips');
  },

  getTrip(tripId: number): Promise<Trip> {
    return apiRequest<Trip>(`/trips/${tripId}`);
  },

  createTrip(payload: {
    title: string;
    destination: string;
    destination_state?: string;
    destination_latitude?: number;
    destination_longitude?: number;
    days: number;
    travellers_count?: number;
    origin_city?: string;
    origin_latitude?: number;
    origin_longitude?: number;
    travel_mode?: 'car' | 'bike' | 'bus' | 'public_transport' | 'metro' | 'walking' | 'driving' | 'cycling';
    route_distance_km?: number;
    vehicle_mileage_kmpl?: number;
    fuel_price_inr?: number;
    start_date?: string;
    end_date?: string;
    budget_inr?: number;
    preferences?: string;
    include_stay?: boolean;
    include_parking?: boolean;
    destination_place_type?: string;
  }): Promise<Trip> {
    return apiRequest<Trip>('/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  estimateBudget(payload: {
    destination?: string;
    destination_state?: string;
    days: number;
    travellers_count: number;
    origin_city?: string;
    travel_mode?: 'car' | 'bike' | 'bus' | 'public_transport' | 'metro' | 'walking' | 'driving' | 'cycling';
    route_distance_km?: number;
    vehicle_mileage_kmpl?: number;
    fuel_price_inr?: number;
    start_date?: string;
    end_date?: string;
    preferences?: string;
    include_stay?: boolean;
    include_parking?: boolean;
    destination_place_type?: string;
  }): Promise<import('@/types').PricingBreakdown> {
    return apiRequest<import('@/types').PricingBreakdown>('/trips/estimate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTrip(
    tripId: number,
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
      travel_mode: 'car' | 'bike' | 'bus' | 'public_transport' | 'metro' | 'walking' | 'driving' | 'cycling';
      route_distance_km: number | null;
      vehicle_mileage_kmpl: number | null;
      fuel_price_inr: number | null;
      status: TripStatus;
      start_date: string | null;
      end_date: string | null;
      budget_inr: number | null;
      preferences: string | null;
    }>
  ): Promise<Trip> {
    return apiRequest<Trip>(`/trips/${tripId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteTrip(tripId: number): Promise<void> {
    return apiRequest<void>(`/trips/${tripId}`, { method: 'DELETE' });
  },

  addPlace(
    tripId: number,
    payload: {
      name: string;
      category: PlaceCategory;
      neighborhood?: string;
      source?: 'manual' | 'ocr' | 'nearby';
      latitude?: number;
      longitude?: number;
      notes?: string;
    }
  ): Promise<Place> {
    return apiRequest<Place>(`/trips/${tripId}/places`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  removePlace(tripId: number, placeId: number): Promise<void> {
    return apiRequest<void>(`/trips/${tripId}/places/${placeId}`, {
      method: 'DELETE',
    });
  },

  extractPlacesFromScreenshot(tripId: number, file: File): Promise<import('@/types').OcrExtractResponse> {
    const form = new FormData();
    form.append('file', file);
    return apiRequest<import('@/types').OcrExtractResponse>(`/trips/${tripId}/places/ocr-extract`, {
      method: 'POST',
      body: form,
    });
  },

  generateItinerary(tripId: number): Promise<ItineraryItem[]> {
    return apiRequest<ItineraryItem[]>(`/trips/${tripId}/itinerary/generate`, {
      method: 'POST',
    });
  },

  saveItinerary(
    tripId: number,
    items: Array<Omit<ItineraryItem, 'id' | 'trip_id'>>
  ): Promise<ItineraryItem[]> {
    return apiRequest<ItineraryItem[]>(`/trips/${tripId}/itinerary/save`, {
      method: 'PUT',
      body: JSON.stringify({ items }),
    });
  },

  listNotifications(): Promise<NotificationItem[]> {
    return apiRequest<NotificationItem[]>('/notifications');
  },

  markNotificationRead(notificationId: number): Promise<{ ok: boolean }> {
    return apiRequest(`/notifications/${notificationId}/read`, { method: 'POST' });
  },

  markAllNotificationsRead(): Promise<{ ok: boolean }> {
    return apiRequest('/notifications/read-all', { method: 'POST' });
  },

  listStates(): Promise<string[]> {
    return apiRequest<string[]>('/locations/states');
  },

  searchLocations(q: string, state?: string): Promise<LocationSearchItem[]> {
    const params = new URLSearchParams({ q });
    if (state && state.trim()) {
      params.set('state', state.trim());
    }
    return apiRequest<LocationSearchItem[]>(`/locations/search?${params.toString()}`);
  },

  reverseGeocode(lat: number, lon: number): Promise<import('@/types').ReverseGeocodeResponse> {
    return apiRequest<import('@/types').ReverseGeocodeResponse>(
      `/locations/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`
    );
  },

  calculateRoute(
    waypoints: Array<{ latitude: number; longitude: number; name?: string }>,
    mode: 'driving' | 'walking' | 'cycling' = 'driving'
  ): Promise<import('@/types').RouteResponse> {
    return apiRequest<import('@/types').RouteResponse>('/locations/route', {
      method: 'POST',
      body: JSON.stringify({ waypoints, mode }),
    });
  },

  findRouteServices(
    points: Array<{ latitude: number; longitude: number; name?: string }>,
    radiusKm = 5,
    category?: string
  ): Promise<NearbySearchResponse> {
    return apiRequest<NearbySearchResponse>('/locations/route-services', {
      method: 'POST',
      body: JSON.stringify({
        points,
        radius_km: radiusKm,
        category: category && category !== 'All' ? category : undefined,
      }),
    });
  },

  findNearbyPlaces(
    lat: number,
    lon: number,
    radiusKm = 15,
    category?: string
  ): Promise<NearbySearchResponse> {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      radius_km: String(radiusKm),
    });
    if (category && category !== 'All') {
      params.set('category', category);
    }
    return apiRequest<NearbySearchResponse>(`/locations/nearby?${params.toString()}`);
  },
};
