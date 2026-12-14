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

export interface OcrCandidate {
  name: string;
  category: PlaceCategory;
  confidence: number;
  raw_line: string;
  verified_address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface OcrExtractResponse {
  engine: string;
  candidates: OcrCandidate[];
  raw_text_lines: string[];
  note?: string | null;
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
  distance_from_prev_km?: number | null;
  travel_time_minutes?: number | null;
  route_mode?: string | null;
  notes?: string | null;
}

export interface PricingBreakdown {
  travellers_count: number;
  days: number;
  stay_inr: number;
  food_inr: number;
  local_transport_inr: number;
  intercity_travel_inr: number;
  parking_inr?: number;
  transportation_cost_inr?: number;
  entry_fees_inr: number;
  daily_cost_inr?: number;
  daily_expenses_total_inr?: number;
  fixed_cost_inr?: number;
  destination_tier?: string;
  destination_category?: string;
  preference_tier?: string;
  is_local_trip?: boolean;
  is_local_day_trip?: boolean;
  total_estimated_inr: number;
  estimated_min_inr?: number;
  estimated_max_inr?: number;
  per_person_inr: number;
  budget_inr?: number | null;
  budget_delta_inr?: number | null;
  fee_basis: string;
}

export interface Trip {
  id: number;
  user_id: number;
  title: string;
  destination: string;
  destination_state?: string | null;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  days: number;
  travellers_count: number;
  origin_city?: string | null;
  origin_latitude?: number | null;
  origin_longitude?: number | null;
  travel_mode?: 'car' | 'bike' | 'bus' | 'public_transport' | 'metro' | 'driving' | 'walking' | 'cycling' | null;
  route_distance_km?: number | null;
  vehicle_mileage_kmpl?: number | null;
  fuel_price_inr?: number | null;
  status: TripStatus;
  start_date?: string | null;
  end_date?: string | null;
  budget_inr?: number | null;
  preferences?: string | null;
  scheduling_warnings?: string | null;
  pricing_breakdown?: PricingBreakdown | null;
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

export interface LocationSearchItem {
  name: string;
  display_name: string;
  state?: string | null;
  latitude: number;
  longitude: number;
  provider: string;
}

export interface ReverseGeocodeResponse {
  display_name: string;
  locality?: string | null;
  city?: string | null;
  state?: string | null;
  country_code: string;
  latitude: number;
  longitude: number;
  within_india: boolean;
  provider: string;
}

export interface RouteLeg {
  from_index: number;
  to_index: number;
  distance_km: number;
  duration_minutes: number;
  mode: string;
}

export interface RouteResponse {
  mode: string;
  travel_mode?: string;
  provider: string;
  total_distance_km: number;
  straight_line_km?: number;
  total_duration_minutes: number;
  legs: RouteLeg[];
  geometry: Array<[number, number]>;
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
  rating?: number | null;
  opening_hours?: string | null;
  phone?: string | null;
  google_maps_url?: string | null;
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
