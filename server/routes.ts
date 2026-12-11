import express, { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import {
  calculateRouteOsrm,
  findNearbyPlacesAccurate,
  findServicesAlongRoute,
  INDIA_STATES_AND_UTS,
  isGmpQuotaLatched,
  reverseGeocodeIndia,
  searchLocationsIndia,
} from './locations';
import { extractPlacesFromImage } from './ocr';
import {
  config,
  createChallengeToken,
  decodeToken,
  decryptTotpSecret,
  disableTotp,
  generateTotpSetup,
  hashPassword,
  INACTIVITY_TIMEOUT_SECONDS,
  issueAccessSession,
  regenerateRecoveryCodesForUser,
  validateAndTouchSession,
  verifyAndEnableTotp,
  verifyLoginTotpOrRecovery,
  verifyPassword,
} from './security';
import {
  contactRateLimiter,
  findUserByEmail,
  HttpError,
  loginRateLimiter,
  serializeUser,
  store,
  UserRecord,
} from './store';
import {
  addNotification,
  addPlaceToTrip,
  calculatePricingEstimate,
  computeDaysFromDates,
  createTripForUser,
  deleteTripForUser,
  generateItineraryForTrip,
  getTripForUser,
  listTripsForUser,
  removePlaceFromTrip,
  saveItineraryForTrip,
  serializeTrip,
  updateTripForUser,
} from './trips';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function enforceIndiaEligibility(countryCode?: string): string {
  const normalized = (countryCode || 'IN').trim().toUpperCase();
  if (config.enforceIndiaEligibility && normalized !== config.allowedCountryCode) {
    throw new HttpError(403, 'RAAHI is currently available only for accounts registered in India (IN).');
  }
  return normalized;
}

function validateAdultDob(dobStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) {
    throw new HttpError(400, 'Please enter a valid date of birth.');
  }
  const [y, m, d] = dobStr.split('-').map(Number);
  const dob = new Date(Date.UTC(y, m - 1, d));
  const now = new Date();
  if (dob.getUTCFullYear() !== y || dob.getUTCMonth() !== m - 1 || dob.getUTCDate() !== d) {
    throw new HttpError(400, 'Please enter a valid date of birth.');
  }
  if (dob > now || y < 1900) {
    throw new HttpError(400, 'Please enter a valid date of birth.');
  }
  let age = now.getUTCFullYear() - y;
  const monthDiff = now.getUTCMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < d)) {
    age -= 1;
  }
  if (age < 18) {
    throw new HttpError(403, 'You must be at least 18 years old to create a RAAHI account.');
  }
  return dobStr;
}

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.toLowerCase().startsWith('bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function getCurrentJti(req: Request): string | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const payload = decodeToken(token, 'access');
  return payload?.jti || null;
}

function revokeOtherSessions(userId: number, keepJti: string | null): void {
  for (const sess of store.sessions.values()) {
    if (sess.user_id === userId && (!keepJti || sess.jti !== keepJti)) {
      sess.revoked = true;
    }
  }
}

function parsePositiveInt(raw: string | string[] | undefined, label: string): number {
  const num = Number(typeof raw === 'string' ? raw : '');
  if (!Number.isInteger(num) || num <= 0) {
    throw new HttpError(400, `Invalid ${label}.`);
  }
  return num;
}

function requireCurrentUser(req: Request): UserRecord {
  const token = extractBearerToken(req);
  if (!token) throw new HttpError(401, 'Authentication required.', true);

  const payload = decodeToken(token, 'access');
  if (!payload || !payload.sub) {
    throw new HttpError(401, 'Invalid or expired session token.', true);
  }

  validateAndTouchSession(payload);

  const user = store.users.get(Number(payload.sub));
  if (!user) throw new HttpError(401, 'User account not found.', true);
  return user;
}

function resolveSetupUser(setupToken: string | undefined, req: Request): { user: UserRecord; isRegistration: boolean } {
  const bearer = extractBearerToken(req);
  if (bearer) {
    const payload = decodeToken(bearer, 'access');
    if (payload && payload.sub) {
      validateAndTouchSession(payload);
      const user = store.users.get(Number(payload.sub));
      if (user) return { user, isRegistration: false };
    }
  }

  if (setupToken) {
    const payload = decodeToken(setupToken, 'challenge');
    if (payload && payload.sub && payload.purpose === 'setup_2fa') {
      const user = store.users.get(Number(payload.sub));
      if (user) return { user, isRegistration: true };
    }
  }

  throw new HttpError(401, 'Valid session or registration setup token is required.');
}

function wrapAsync(fn: (req: Request, res: Response) => Promise<void> | void) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

export function createApiRouter() {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: config.appName,
      country: config.allowedCountryCode,
      locale: config.defaultLocale,
      timezone: config.defaultTimezone,
      currency: config.defaultCurrency,
    });
  });

  // Auth
  router.post(
    '/auth/register',
    wrapAsync((req, res) => {
      const body = req.body || {};
      enforceIndiaEligibility(body.country_code);
      if (!body.accepted_privacy_policy) {
        throw new HttpError(400, 'You must accept the RAAHI Privacy Policy to create an account.');
      }
      const dob = validateAdultDob(String(body.date_of_birth || ''));
      const fullName = String(body.full_name || '').trim();
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      const confirmPassword = String(body.confirm_password || '');

      if (fullName.length < 2) throw new HttpError(400, 'Full name must be at least 2 characters.');
      if (!email.includes('@')) throw new HttpError(400, 'Please enter a valid email address.');
      if (password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters.');
      if (password !== confirmPassword) throw new HttpError(400, 'Passwords do not match.');
      if (findUserByEmail(email)) {
        throw new HttpError(409, 'An account with this email address already exists.');
      }

      const now = new Date().toISOString();
      const id = store.nextUserId++;
      const user: UserRecord = {
        id,
        full_name: fullName,
        email,
        password_hash: hashPassword(password),
        country_code: config.allowedCountryCode,
        locale: config.defaultLocale,
        timezone: config.defaultTimezone,
        currency: config.defaultCurrency,
        totp_enabled: false,
        totp_secret_encrypted: null,
        last_totp_timestep: null,
        date_of_birth: dob,
        privacy_policy_version: String(body.privacy_policy_version || '2026-12-v1').trim(),
        privacy_policy_accepted_at: now,
        created_at: now,
      };
      store.users.set(id, user);

      addNotification(
        id,
        'Welcome to RAAHI',
        'Complete Google Authenticator setup to protect your trips and itineraries.',
        'info'
      );

      const setupToken = createChallengeToken(id, user.email, 'setup_2fa');
      res.status(201).json({
        user: serializeUser(user),
        setup_token: setupToken,
        message: 'Account created. Complete Google Authenticator setup to secure your account.',
      });
    })
  );

  router.post(
    '/auth/login',
    wrapAsync((req, res) => {
      const body = req.body || {};
      enforceIndiaEligibility(body.country_code);
      const email = String(body.email || '').toLowerCase().trim();
      const password = String(body.password || '');
      const rateKey = `${email}:${getClientIp(req)}`;
      loginRateLimiter.checkAllowed(rateKey);

      const user = findUserByEmail(email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        loginRateLimiter.recordFailure(rateKey);
        throw new HttpError(401, 'Invalid email address or password.');
      }
      loginRateLimiter.reset(rateKey);
      if (config.enforceIndiaEligibility && user.country_code !== config.allowedCountryCode) {
        throw new HttpError(403, 'Account is not eligible for the India-only rollout.');
      }

      if (user.totp_enabled && user.totp_secret_encrypted) {
        try {
          decryptTotpSecret(user.totp_secret_encrypted);
          const challengeToken = createChallengeToken(user.id, user.email, 'login_2fa');
          res.json({
            requires_2fa: true,
            requires_2fa_setup: false,
            challenge_token: challengeToken,
            setup_token: null,
            access_token: null,
            token_type: 'bearer',
            user: null,
            message: 'Enter the 6-digit code from Google Authenticator to continue.',
          });
          return;
        } catch (err) {
          console.error(`Failed to decrypt TOTP secret for user_id=${user.id}:`, err);
          throw new HttpError(409, 'Two-factor key problem. Please use a recovery code or contact support.');
        }
      }

      const setupToken = createChallengeToken(user.id, user.email, 'setup_2fa');
      res.json({
        requires_2fa: true,
        requires_2fa_setup: true,
        challenge_token: null,
        setup_token: setupToken,
        access_token: null,
        token_type: 'bearer',
        user: null,
        message: 'Complete Google Authenticator 2FA setup to sign in.',
      });
    })
  );

  router.get(
    '/auth/me',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      res.json(serializeUser(user));
    })
  );

  router.post(
    '/auth/ping',
    wrapAsync((req, res) => {
      requireCurrentUser(req);
      res.json({ ok: true, inactivity_timeout_seconds: INACTIVITY_TIMEOUT_SECONDS });
    })
  );

  router.post(
    '/auth/logout',
    wrapAsync((req, res) => {
      const token = extractBearerToken(req);
      if (token) {
        const payload = decodeToken(token, 'access');
        if (payload?.jti) {
          const sess = store.sessions.get(payload.jti);
          if (sess) sess.revoked = true;
        }
      }
      res.json({ ok: true });
    })
  );

  // Two-Factor Auth
  router.get(
    '/2fa/status',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      let remaining = 0;
      for (const rec of store.recoveryCodes.values()) {
        if (rec.user_id === user.id && !rec.used) remaining += 1;
      }
      res.json({ totp_enabled: user.totp_enabled, recovery_codes_remaining: remaining });
    })
  );

  router.post(
    '/2fa/setup',
    wrapAsync(async (req, res) => {
      const setupToken = typeof req.query.setup_token === 'string' ? req.query.setup_token : undefined;
      const { user } = resolveSetupUser(setupToken, req);
      if (user.totp_enabled) {
        throw new HttpError(400, 'Two-factor authentication is already enabled. Use reset to reconfigure.');
      }
      const data = await generateTotpSetup(user);
      res.json(data);
    })
  );

  router.post(
    '/2fa/verify-setup',
    wrapAsync((req, res) => {
      const body = req.body || {};
      const { user, isRegistration } = resolveSetupUser(body.setup_token, req);
      const recoveryCodes = verifyAndEnableTotp(user, String(body.code || ''));
      const accessToken = isRegistration ? issueAccessSession(user.id, user.email) : null;
      res.json({
        totp_enabled: true,
        recovery_codes: recoveryCodes,
        access_token: accessToken,
        user: isRegistration ? serializeUser(user) : null,
        message: 'Google Authenticator 2FA is now active on your account.',
      });
    })
  );

  router.post(
    '/2fa/verify-login',
    wrapAsync((req, res) => {
      const body = req.body || {};
      const decoded = decodeToken(String(body.challenge_token || ''), 'challenge');
      if (!decoded || decoded.purpose !== 'login_2fa' || !decoded.sub) {
        throw new HttpError(401, 'Your sign-in challenge has expired. Please sign in again.');
      }
      const user = store.users.get(Number(decoded.sub));
      if (!user) throw new HttpError(404, 'Account not found.');

      verifyLoginTotpOrRecovery(user, String(body.code || ''));
      const accessToken = issueAccessSession(user.id, user.email);
      res.json({
        access_token: accessToken,
        token_type: 'bearer',
        user: serializeUser(user),
      });
    })
  );

  router.post(
    '/2fa/disable',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const body = req.body || {};
      if (!verifyPassword(String(body.password || ''), user.password_hash)) {
        throw new HttpError(401, 'Incorrect password.');
      }
      disableTotp(user, String(body.code || ''));
      revokeOtherSessions(user.id, getCurrentJti(req));
      res.json({ totp_enabled: false, message: 'Two-factor authentication has been disabled.' });
    })
  );

  router.post(
    '/2fa/reset',
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const body = req.body || {};
      if (!verifyPassword(String(body.password || ''), user.password_hash)) {
        throw new HttpError(401, 'Incorrect password.');
      }
      user.totp_enabled = false;
      user.totp_secret_encrypted = null;
      user.last_totp_timestep = null;
      revokeOtherSessions(user.id, getCurrentJti(req));
      const data = await generateTotpSetup(user);
      res.json(data);
    })
  );

  router.post(
    '/2fa/recovery-codes/regenerate',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const body = req.body || {};
      if (!verifyPassword(String(body.password || ''), user.password_hash)) {
        throw new HttpError(401, 'Incorrect password.');
      }
      const codes = regenerateRecoveryCodesForUser(user);
      res.json({ recovery_codes: codes });
    })
  );

  // Users, Notifications & Contact
  router.patch(
    '/users/profile',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const fullName = String(req.body?.full_name || '').trim();
      if (fullName.length < 2) throw new HttpError(400, 'Full name must be at least 2 characters.');
      user.full_name = fullName;
      res.json(serializeUser(user));
    })
  );

  router.post(
    '/users/change-password',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const currentPw = String(req.body?.current_password || '');
      const newPw = String(req.body?.new_password || '');
      if (!verifyPassword(currentPw, user.password_hash)) {
        throw new HttpError(401, 'Current password is incorrect.');
      }
      if (newPw.length < 8) {
        throw new HttpError(400, 'New password must be at least 8 characters.');
      }
      user.password_hash = hashPassword(newPw);
      revokeOtherSessions(user.id, getCurrentJti(req));
      res.json({ message: 'Password updated successfully.' });
    })
  );

  router.get(
    '/notifications',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const items = Array.from(store.notifications.values())
        .filter((n) => n.user_id === user.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      res.json(items);
    })
  );

  router.post(
    '/notifications/:notificationId/read',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const notificationId = parsePositiveInt(req.params.notificationId, 'notification ID');
      const notif = store.notifications.get(notificationId);
      if (notif && notif.user_id === user.id) {
        notif.is_read = true;
      }
      res.json({ ok: true });
    })
  );

  router.post(
    '/notifications/read-all',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      for (const notif of store.notifications.values()) {
        if (notif.user_id === user.id && !notif.is_read) {
          notif.is_read = true;
        }
      }
      res.json({ ok: true });
    })
  );

  router.post(
    '/contact',
    wrapAsync((req, res) => {
      const contactKey = `contact:${getClientIp(req)}`;
      contactRateLimiter.checkAllowed(contactKey);
      contactRateLimiter.recordFailure(contactKey);
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const email = String(body.email || '').toLowerCase().trim();
      const subject = String(body.subject || '').trim();
      const message = String(body.message || '').trim();
      if (name.length < 2 || !email.includes('@') || subject.length < 2 || message.length < 5) {
        throw new HttpError(400, 'Please fill in all contact form fields.');
      }
      const id = store.nextContactId++;
      store.contactMessages.set(id, {
        id,
        name,
        email,
        subject,
        message,
        created_at: new Date().toISOString(),
      });
      res.json({ message: 'Thank you for reaching out. Our Bengaluru team will respond within 1 business day.' });
    })
  );

  // Trips
  router.post(
    '/trips/estimate',
    wrapAsync((req, res) => {
      requireCurrentUser(req);
      const body = req.body || {};
      const computedDays = computeDaysFromDates(body.start_date, body.end_date);
      const finalDays = computedDays ?? Number(body.days || 3);
      res.json(
        calculatePricingEstimate({
          days: finalDays,
          travellersCount: Number(body.travellers_count || 2),
          destination: body.destination || '',
          destinationState: body.destination_state,
          originCity: body.origin_city,
          travelMode: body.travel_mode,
          routeDistanceKm: body.route_distance_km,
          vehicleMileageKmpl: body.vehicle_mileage_kmpl,
          fuelPriceInr: body.fuel_price_inr,
          preferences: body.preferences,
          includeStay: typeof body.include_stay === 'boolean' ? body.include_stay : null,
          includeParking: Boolean(body.include_parking),
          destinationPlaceType: typeof body.destination_place_type === 'string' ? body.destination_place_type : null,
        })
      );
    })
  );

  router.get(
    '/trips',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      res.json(listTripsForUser(user.id));
    })
  );

  router.post(
    '/trips',
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const body = req.body || {};
      if (!body.title || String(body.title).trim().length < 2) {
        throw new HttpError(400, 'Trip title must be at least 2 characters.');
      }
      if (!body.destination || String(body.destination).trim().length < 2) {
        throw new HttpError(400, 'Destination must be at least 2 characters.');
      }
      if (body.days !== undefined) {
        const d = Number(body.days);
        if (!Number.isInteger(d) || d < 1 || d > 21) {
          throw new HttpError(400, 'Trip duration must be between 1 and 21 days.');
        }
      }
      if (body.travellers_count !== undefined) {
        const t = Number(body.travellers_count);
        if (!Number.isInteger(t) || t < 1 || t > 20) {
          throw new HttpError(400, 'Travellers count must be between 1 and 20.');
        }
      }
      const trip = await createTripForUser(user.id, body);
      res.status(201).json(trip);
    })
  );

  router.get(
    '/trips/:tripId',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      res.json(serializeTrip(trip));
    })
  );

  router.patch(
    '/trips/:tripId',
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      const body = req.body || {};
      if (body.days !== undefined) {
        const d = Number(body.days);
        if (!Number.isInteger(d) || d < 1 || d > 21) {
          throw new HttpError(400, 'Trip duration must be between 1 and 21 days.');
        }
      }
      if (body.travellers_count !== undefined) {
        const t = Number(body.travellers_count);
        if (!Number.isInteger(t) || t < 1 || t > 20) {
          throw new HttpError(400, 'Travellers count must be between 1 and 20.');
        }
      }
      const updated = await updateTripForUser(trip, body);
      res.json(updated);
    })
  );

  router.delete(
    '/trips/:tripId',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      deleteTripForUser(trip);
      res.status(204).send();
    })
  );

  // Places & OCR
  router.post(
    '/trips/:tripId/places',
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      const body = req.body || {};
      if (!body.name || String(body.name).trim().length < 2) {
        throw new HttpError(400, 'Place name must be at least 2 characters.');
      }
      const place = await addPlaceToTrip(trip, body);
      res.status(201).json(place);
    })
  );

  router.delete(
    '/trips/:tripId/places/:placeId',
    wrapAsync((req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const placeId = parsePositiveInt(req.params.placeId, 'place ID');
      const trip = getTripForUser(tripId, user.id);
      removePlaceFromTrip(trip, placeId);
      res.status(204).send();
    })
  );

  router.post(
    '/trips/:tripId/places/ocr-extract',
    upload.single('file'),
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      const file = req.file;
      if (!file || !file.mimetype || !file.mimetype.startsWith('image/')) {
        throw new HttpError(400, 'Please upload a PNG, JPG, or WEBP travel screenshot.');
      }
      const result = await extractPlacesFromImage(file.buffer, file.mimetype, trip.destination);
      res.json(result);
    })
  );

  // Itinerary
  router.post(
    '/trips/:tripId/itinerary/generate',
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      const items = await generateItineraryForTrip(trip);
      res.json(items);
    })
  );

  router.put(
    '/trips/:tripId/itinerary/save',
    wrapAsync(async (req, res) => {
      const user = requireCurrentUser(req);
      const tripId = parsePositiveInt(req.params.tripId, 'trip ID');
      const trip = getTripForUser(tripId, user.id);
      const rawItems = req.body?.items;
      if (!Array.isArray(rawItems)) {
        throw new HttpError(400, 'Itinerary items must be an array.');
      }
      for (const item of rawItems) {
        if (!item || typeof item.title !== 'string' || item.title.trim().length === 0) {
          throw new HttpError(400, 'Each itinerary stop must have a non-empty title.');
        }
      }
      const saved = await saveItineraryForTrip(trip, rawItems);
      res.json(saved);
    })
  );

  // Locations & Maps
  router.get(
    '/locations/states',
    wrapAsync((req, res) => {
      requireCurrentUser(req);
      res.json([...INDIA_STATES_AND_UTS]);
    })
  );

  router.get(
    '/locations/search',
    wrapAsync(async (req, res) => {
      requireCurrentUser(req);
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const state = typeof req.query.state === 'string' ? req.query.state : undefined;
      const limit = Math.max(1, Math.min(12, Number(req.query.limit || 6)));
      const results = await searchLocationsIndia(q, limit, state);
      if (isGmpQuotaLatched()) res.setHeader('X-Gmp-Quota-Exceeded', '1');
      res.json(results);
    })
  );

  router.get(
    '/locations/reverse',
    wrapAsync(async (req, res) => {
      requireCurrentUser(req);
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        throw new HttpError(400, 'Valid lat and lon coordinates are required.');
      }
      const result = await reverseGeocodeIndia(lat, lon);
      if (isGmpQuotaLatched()) res.setHeader('X-Gmp-Quota-Exceeded', '1');
      res.json(result);
    })
  );

  router.get(
    '/locations/nearby',
    wrapAsync(async (req, res) => {
      requireCurrentUser(req);
      const lat = Number(req.query.lat);
      const lon = Number(req.query.lon);
      const radiusKm = Number(req.query.radius_km || 15.0);
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        throw new HttpError(400, 'Valid lat and lon coordinates are required.');
      }
      const result = await findNearbyPlacesAccurate(lat, lon, radiusKm, category);
      if (isGmpQuotaLatched()) res.setHeader('X-Gmp-Quota-Exceeded', '1');
      res.json(result);
    })
  );

  router.post(
    '/locations/route',
    wrapAsync(async (req, res) => {
      requireCurrentUser(req);
      const body = req.body || {};
      const waypoints = Array.isArray(body.waypoints) ? body.waypoints : [];
      if (waypoints.length === 0) {
        throw new HttpError(400, 'At least one waypoint is required.');
      }
      const mode = typeof body.mode === 'string' ? body.mode : 'driving';
      const result = await calculateRouteOsrm(waypoints, mode);
      if (isGmpQuotaLatched()) res.setHeader('X-Gmp-Quota-Exceeded', '1');
      res.json(result);
    })
  );

  router.post(
    '/locations/route-services',
    wrapAsync(async (req, res) => {
      requireCurrentUser(req);
      const body = req.body || {};
      const points = Array.isArray(body.points) ? body.points : [];
      const radiusKm = Number(body.radius_km || 5.0);
      const category = typeof body.category === 'string' ? body.category : undefined;
      const result = await findServicesAlongRoute(points, radiusKm, category);
      if (isGmpQuotaLatched()) res.setHeader('X-Gmp-Quota-Exceeded', '1');
      res.json(result);
    })
  );

  // Error handler
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) {
      if (err.sessionInvalid) {
        res.setHeader('X-Session-Invalid', '1');
      }
      res.status(err.status).json({ detail: err.message });
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ detail: 'Screenshot file must be smaller than 8 MB.' });
      return;
    }
    console.error('Unhandled API error:', err);
    res.status(500).json({ detail: 'Internal server error' });
  });

  return router;
}
