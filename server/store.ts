export type PlaceCategory = 'Landmark' | 'Food' | 'Museum' | 'Nature' | 'Market';
export type TripStatus = 'upcoming' | 'draft' | 'completed';
export type TravelMode = 'car' | 'bike' | 'bus' | 'public_transport' | 'metro' | 'walking' | 'driving' | 'cycling';

export class HttpError extends Error {
  status: number;
  sessionInvalid: boolean;
  constructor(status: number, message: string, sessionInvalid = false) {
    super(message);
    this.status = status;
    this.sessionInvalid = sessionInvalid;
  }
}

export interface UserRecord {
  id: number;
  full_name: string;
  email: string;
  password_hash: string;
  country_code: string;
  locale: string;
  timezone: string;
  currency: string;
  totp_enabled: boolean;
  totp_secret_encrypted: string | null;
  last_totp_timestep: number | null;
  date_of_birth: string;
  privacy_policy_version: string | null;
  privacy_policy_accepted_at: string | null;
  created_at: string;
}

export interface UserSessionRecord {
  jti: string;
  user_id: number;
  revoked: boolean;
  last_activity_at: number;
}

export interface RecoveryCodeRecord {
  id: number;
  user_id: number;
  code_hash: string;
  used: boolean;
}

export interface PlaceRecord {
  id: number;
  trip_id: number;
  name: string;
  category: PlaceCategory;
  neighborhood: string | null;
  source: 'manual' | 'ocr' | 'nearby';
  latitude: number | null;
  longitude: number | null;
  distance_from_prev_km: number | null;
  travel_time_minutes: number | null;
  route_mode: string | null;
  notes: string | null;
  created_at: string;
}

export interface ItineraryItemRecord {
  id: number;
  trip_id: number;
  place_id: number | null;
  day_number: number;
  order_index: number;
  title: string;
  category: string;
  time_slot: string;
  duration_minutes: number;
  latitude: number | null;
  longitude: number | null;
  distance_from_prev_km: number | null;
  travel_time_minutes: number | null;
  route_mode: string | null;
  notes: string | null;
}

export interface TripRecord {
  id: number;
  user_id: number;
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
  travel_mode: string | null;
  route_distance_km: number | null;
  vehicle_mileage_kmpl: number | null;
  fuel_price_inr: number | null;
  status: TripStatus;
  start_date: string | null;
  end_date: string | null;
  budget_inr: number | null;
  preferences: string | null;
  scheduling_warnings: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRecord {
  id: number;
  user_id: number;
  title: string;
  message: string;
  kind: 'info' | 'success' | 'warning';
  is_read: boolean;
  created_at: string;
}

export interface ContactMessageRecord {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  created_at: string;
}

class SlidingWindowRateLimiter {
  private maxAttempts: number;
  private windowMs: number;
  private lockoutMs: number;
  private attempts = new Map<string, number[]>();
  private lockouts = new Map<string, number>();

  constructor(maxAttempts = 5, windowSeconds = 900, lockoutSeconds = 900) {
    this.maxAttempts = maxAttempts;
    this.windowMs = windowSeconds * 1000;
    this.lockoutMs = lockoutSeconds * 1000;
  }

  checkAllowed(key: string): void {
    const now = Date.now();
    const lockedUntil = this.lockouts.get(key);
    if (lockedUntil && now < lockedUntil) {
      const remaining = Math.ceil((lockedUntil - now) / 1000);
      throw new HttpError(429, `Too many failed verification attempts. Try again in ${remaining} seconds.`);
    }
    if (lockedUntil && now >= lockedUntil) {
      this.lockouts.delete(key);
    }
    const queue = (this.attempts.get(key) || []).filter((ts) => now - ts <= this.windowMs);
    this.attempts.set(key, queue);
  }

  recordFailure(key: string): void {
    const now = Date.now();
    const queue = (this.attempts.get(key) || []).filter((ts) => now - ts <= this.windowMs);
    queue.push(now);
    if (queue.length >= this.maxAttempts) {
      this.lockouts.set(key, now + this.lockoutMs);
      this.attempts.set(key, []);
    } else {
      this.attempts.set(key, queue);
    }
  }

  reset(key: string): void {
    this.attempts.delete(key);
    this.lockouts.delete(key);
  }
}

export const otpRateLimiter = new SlidingWindowRateLimiter(5, 900, 900);
export const loginRateLimiter = new SlidingWindowRateLimiter(5, 900, 900);
export const contactRateLimiter = new SlidingWindowRateLimiter(10, 3600, 3600);

// MOCKED in-memory store (persists for the lifetime of the Node.js process)
export const store = {
  nextUserId: 1,
  nextRecoveryId: 1,
  nextTripId: 1,
  nextPlaceId: 1,
  nextItineraryId: 1,
  nextNotificationId: 1,
  nextContactId: 1,

  users: new Map<number, UserRecord>(),
  sessions: new Map<string, UserSessionRecord>(),
  recoveryCodes: new Map<number, RecoveryCodeRecord>(),
  trips: new Map<number, TripRecord>(),
  places: new Map<number, PlaceRecord>(),
  itineraryItems: new Map<number, ItineraryItemRecord>(),
  notifications: new Map<number, NotificationRecord>(),
  contactMessages: new Map<number, ContactMessageRecord>(),
};

export function findUserByEmail(email: string): UserRecord | undefined {
  const normalized = email.toLowerCase().trim();
  for (const user of store.users.values()) {
    if (user.email === normalized) return user;
  }
  return undefined;
}

export function serializeUser(user: UserRecord) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    country_code: user.country_code,
    locale: user.locale,
    timezone: user.timezone,
    currency: user.currency,
    totp_enabled: user.totp_enabled,
    privacy_policy_version: user.privacy_policy_version,
    privacy_policy_accepted_at: user.privacy_policy_accepted_at,
    created_at: user.created_at,
  };
}
