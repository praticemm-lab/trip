export type PlaceCategory = 'Landmark' | 'Food' | 'Museum' | 'Nature' | 'Market';

export type TripStatus = 'upcoming' | 'draft' | 'completed';

export interface User {
  id: number;
  full_name: string;
  email: string;
  country_code: string;
  locale: string;
  timezone: string;
  currency: string;
  totp_enabled: boolean;
  created_at: string;
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  user: User;
}

export interface AuthChallenge {
  requires_2fa: boolean;
  challenge_token: string;
  message: string;
}

export interface TwoFactorSetupResponse {
  secret: string;
  otpauth_uri: string;
  qr_code_data_url: string;
  issuer: string;
  account_name: string;
}

export interface TwoFactorVerifyResponse {
  totp_enabled: boolean;
  recovery_codes: string[];
  message: string;
}

export interface Place {
  id: number;
  trip_id: number;
  name: string;
  category: PlaceCategory;
  neighborhood?: string | null;
  source: 'manual' | 'ocr' | 'nearby';
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
  created_at: string;
}

export interface ItineraryItem {
  id: number;
  trip_id: number;
  place_id?: number | null;
  day_number: number;
  order_index: number;
  title: string;
  category: PlaceCategory;
  time_slot: string;
  duration_minutes: number;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
}

export interface Trip {
  id: number;
  user_id: number;
  title: string;
  destination: string;
  days: number;
  status: TripStatus;
  start_date?: string | null;
  end_date?: string | null;
  budget_inr?: number | null;
  preferences?: string | null;
  places: Place[];
  itinerary_items: ItineraryItem[];
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  kind: 'info' | 'success' | 'warning';
  is_read: boolean;
  created_at: string;
}

export interface OcrExtractedCandidate {
  name: string;
  category: PlaceCategory;
  confidence: number;
  raw_line: string;
  verified_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface LocationSearchItem {
  name: string;
  display_name: string;
  latitude: number;
  longitude: number;
  provider: string;
}

export interface NearbyPlaceItem {
  external_id: string;
  name: string;
  category: PlaceCategory;
  address: string;
  latitude: number;
  longitude: number;
  distance_km: number;
  provider: string;
}

export interface NearbySearchResponse {
  provider: string;
  google_places_configured: boolean;
  origin_latitude: number;
  origin_longitude: number;
  radius_km: number;
  places: NearbyPlaceItem[];
}

export interface DestinationCatalogItem {
  id: string;
  name: string;
  state: string;
  region: string;
  category: 'Heritage' | 'Hills' | 'Coastal' | 'Spiritual' | 'Culinary';
  bestMonths: string;
  suggestedDays: number;
  estimatedBudgetInr: number;
  latitude: number;
  longitude: number;
  summary: string;
  highlights: string[];
  imageUrl: string;
}
