import { apiRequest } from '@/api/client';
import {
  ItineraryItem,
  LocationSearchItem,
  NearbySearchResponse,
  NotificationItem,
  OcrExtractedCandidate,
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
    days: number;
    start_date?: string;
    end_date?: string;
    budget_inr?: number;
    preferences?: string;
  }): Promise<Trip> {
    return apiRequest<Trip>('/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateTrip(
    tripId: number,
    payload: Partial<{
      title: string;
      destination: string;
      days: number;
      status: TripStatus;
      start_date: string;
      end_date: string;
      budget_inr: number;
      preferences: string;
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

  extractPlacesFromScreenshot(
    tripId: number,
    file: File
  ): Promise<{ engine: string; candidates: OcrExtractedCandidate[]; raw_text_lines: string[] }> {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest(`/trips/${tripId}/places/ocr-extract`, {
      method: 'POST',
      body: formData,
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

  searchLocations(q: string): Promise<LocationSearchItem[]> {
    return apiRequest<LocationSearchItem[]>(`/locations/search?q=${encodeURIComponent(q)}`);
  },

  findNearbyPlaces(
    lat: number,
    lon: number,
    radiusKm = 5,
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
