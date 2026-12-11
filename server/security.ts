import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { HttpError, otpRateLimiter, store, UserRecord } from './store';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

export const INACTIVITY_TIMEOUT_SECONDS = 20 * 60;
const ISSUER_NAME = 'RAAHI Travel Planner';
export const DEFAULT_DEV_SECRET_KEY = 'raahi-dev-secret-key-change-in-production-32chars';

export const config = {
  appName: process.env.APP_NAME || 'RAAHI - Smart Travel Planner',
  secretKey: process.env.SECRET_KEY || DEFAULT_DEV_SECRET_KEY,
  totpEncryptionKey: process.env.TOTP_ENCRYPTION_KEY || '',
  accessTokenExpireMinutes: Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES || 1440),
  challengeTokenExpireMinutes: Number(process.env.CHALLENGE_TOKEN_EXPIRE_MINUTES || 5),
  allowedCountryCode: (process.env.ALLOWED_COUNTRY_CODE || 'IN').toUpperCase(),
  defaultLocale: process.env.DEFAULT_LOCALE || 'en-IN',
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  defaultCurrency: process.env.DEFAULT_CURRENCY || 'INR',
  enforceIndiaEligibility: (process.env.ENFORCE_INDIA_ELIGIBILITY || 'true').toLowerCase() !== 'false',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '',
  nominatimUserAgent: process.env.NOMINATIM_USER_AGENT || 'RAAHI-SmartTripPlanner/1.0',
};

function getEncryptionKey(): Buffer {
  const seed = config.totpEncryptionKey.trim() || config.secretKey;
  return crypto.createHash('sha256').update(seed, 'utf8').digest();
}

export function validateSecurityStartup(): void {
  const env = (process.env.ENVIRONMENT || '').trim().toLowerCase();
  if (env === 'production' && config.secretKey === DEFAULT_DEV_SECRET_KEY) {
    throw new Error('SECRET_KEY must be changed from the default development value in production.');
  }
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(plainPassword: string, hashedPassword: string): boolean {
  return bcrypt.compareSync(plainPassword, hashedPassword);
}

export function encryptTotpSecret(secret: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}.${tag.toString('hex')}.${encrypted.toString('hex')}`;
}

export function decryptTotpSecret(encryptedSecret: string): string {
  const parts = encryptedSecret.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted secret format');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
    const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

export function hashRecoveryCode(code: string): string {
  const normalized = code.trim().toUpperCase().replace(/-/g, '');
  return crypto.createHash('sha256').update(`${config.secretKey}:${normalized}`, 'utf8').digest('hex');
}

export interface TokenPayload {
  sub: string;
  email: string;
  scope: 'access' | 'challenge';
  purpose?: string;
  jti?: string;
}

export function createAccessToken(userId: number, email: string, jti?: string): string {
  const payload: TokenPayload = {
    sub: String(userId),
    email,
    scope: 'access',
    jti: jti || crypto.randomBytes(16).toString('hex'),
  };
  return jwt.sign(payload, config.secretKey, {
    algorithm: 'HS256',
    expiresIn: `${config.accessTokenExpireMinutes}m`,
  });
}

export function issueAccessSession(userId: number, email: string): string {
  const jti = crypto.randomBytes(16).toString('hex');
  store.sessions.set(jti, {
    jti,
    user_id: userId,
    revoked: false,
    last_activity_at: Date.now(),
  });
  return createAccessToken(userId, email, jti);
}

export function createChallengeToken(userId: number, email: string, purpose = 'login_2fa'): string {
  const payload: TokenPayload = {
    sub: String(userId),
    email,
    scope: 'challenge',
    purpose,
  };
  return jwt.sign(payload, config.secretKey, {
    algorithm: 'HS256',
    expiresIn: `${config.challengeTokenExpireMinutes}m`,
  });
}

export function decodeToken(token: string, expectedScope: 'access' | 'challenge'): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, config.secretKey, { algorithms: ['HS256'] }) as TokenPayload;
    if (decoded.scope !== expectedScope) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function validateAndTouchSession(payload: TokenPayload): void {
  if (!payload.jti) return;
  const sessionRow = store.sessions.get(payload.jti);
  if (!sessionRow) return;
  if (sessionRow.revoked) {
    throw new HttpError(401, 'Session has been signed out. Please sign in again.', true);
  }
  const now = Date.now();
  const elapsedSeconds = (now - sessionRow.last_activity_at) / 1000;
  if (elapsedSeconds > INACTIVITY_TIMEOUT_SECONDS) {
    sessionRow.revoked = true;
    throw new HttpError(401, 'Session expired after 20 minutes of inactivity. Please sign in again.', true);
  }
  if (elapsedSeconds >= 30) {
    sessionRow.last_activity_at = now;
  }
}

export async function generateTotpSetup(user: UserRecord) {
  let secretStr: string | null = null;
  if (!user.totp_enabled && user.totp_secret_encrypted) {
    try {
      secretStr = decryptTotpSecret(user.totp_secret_encrypted);
    } catch {
      secretStr = null;
    }
  }

  if (!secretStr) {
    const generated = new OTPAuth.Secret({ size: 20 });
    secretStr = generated.base32;
    user.totp_secret_encrypted = encryptTotpSecret(secretStr);
  }

  const totp = new OTPAuth.TOTP({
    issuer: ISSUER_NAME,
    label: user.email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretStr),
  });

  const otpauthUri = totp.toString();
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
    color: { dark: '#1C1C1E', light: '#FFFFFF' },
  });

  return {
    secret: secretStr,
    otpauth_uri: otpauthUri,
    qr_code_data_url: qrCodeDataUrl,
    issuer: ISSUER_NAME,
    account_name: user.email,
  };
}

function verifyTotpCodeWithReplayGuard(user: UserRecord, code: string): void {
  if (!user.totp_secret_encrypted) {
    throw new HttpError(400, 'Authenticator setup has not been initialized.');
  }

  const rateKey = `totp:user:${user.id}`;
  otpRateLimiter.checkAllowed(rateKey);

  const cleaned = code.trim().replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) {
    otpRateLimiter.recordFailure(rateKey);
    throw new HttpError(400, 'Enter a valid 6-digit verification code from Google Authenticator.');
  }

  let secretStr: string;
  try {
    secretStr = decryptTotpSecret(user.totp_secret_encrypted);
  } catch {
    throw new HttpError(
      400,
      'Authenticator key could not be verified. Please sign in again to re-link Google Authenticator.'
    );
  }

  const totp = new OTPAuth.TOTP({
    issuer: ISSUER_NAME,
    label: user.email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretStr),
  });

  const nowMs = Date.now();
  const currentStep = Math.floor(nowMs / 1000 / 30);
  const delta = totp.validate({ token: cleaned, window: 2, timestamp: nowMs });

  if (delta === null) {
    otpRateLimiter.recordFailure(rateKey);
    throw new HttpError(401, 'Invalid or expired Google Authenticator code.');
  }

  const matchedStep = currentStep + delta;
  if (user.last_totp_timestep !== null && matchedStep <= user.last_totp_timestep) {
    otpRateLimiter.recordFailure(rateKey);
    throw new HttpError(
      401,
      'This 6-digit code was already used. Wait for the next code in Google Authenticator.'
    );
  }

  user.last_totp_timestep = matchedStep;
  otpRateLimiter.reset(rateKey);
}

function issueNewRecoveryCodes(user: UserRecord): string[] {
  for (const [id, rec] of store.recoveryCodes.entries()) {
    if (rec.user_id === user.id) {
      store.recoveryCodes.delete(id);
    }
  }
  const rawCodes = generateRecoveryCodes(8);
  for (const raw of rawCodes) {
    const id = store.nextRecoveryId++;
    store.recoveryCodes.set(id, {
      id,
      user_id: user.id,
      code_hash: hashRecoveryCode(raw),
      used: false,
    });
  }
  return rawCodes;
}

export function verifyAndEnableTotp(user: UserRecord, code: string): string[] {
  verifyTotpCodeWithReplayGuard(user, code);
  user.totp_enabled = true;
  return issueNewRecoveryCodes(user);
}

export function verifyLoginTotpOrRecovery(user: UserRecord, code: string): { ok: true; method: 'totp' | 'recovery' } {
  const cleaned = code.trim().replace(/\s+/g, '');
  if (/^\d{6}$/.test(cleaned)) {
    verifyTotpCodeWithReplayGuard(user, cleaned);
    return { ok: true, method: 'totp' };
  }

  const rateKey = `totp:user:${user.id}`;
  otpRateLimiter.checkAllowed(rateKey);

  const candidateHash = hashRecoveryCode(cleaned);
  for (const rec of store.recoveryCodes.values()) {
    if (rec.user_id === user.id && rec.code_hash === candidateHash && !rec.used) {
      rec.used = true;
      otpRateLimiter.reset(rateKey);
      return { ok: true, method: 'recovery' };
    }
  }

  otpRateLimiter.recordFailure(rateKey);
  throw new HttpError(401, 'Invalid authenticator code or recovery code.');
}

export function disableTotp(user: UserRecord, code: string): void {
  if (!user.totp_enabled) {
    throw new HttpError(400, '2FA is not enabled.');
  }
  verifyLoginTotpOrRecovery(user, code);
  user.totp_enabled = false;
  user.totp_secret_encrypted = null;
  user.last_totp_timestep = null;
  for (const [id, rec] of store.recoveryCodes.entries()) {
    if (rec.user_id === user.id) {
      store.recoveryCodes.delete(id);
    }
  }
}

export function regenerateRecoveryCodesForUser(user: UserRecord): string[] {
  if (!user.totp_enabled) {
    throw new HttpError(400, 'Enable 2FA first.');
  }
  return issueNewRecoveryCodes(user);
}
