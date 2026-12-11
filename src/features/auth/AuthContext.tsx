import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  ApiError,
  getStoredToken,
  setChallengeToken,
  setSetupToken,
  setStoredToken,
} from '@/api/client';
import { authService } from '@/services/authService';
import { User } from '@/types';

const INACTIVITY_TIMEOUT_MS = 20 * 60 * 1000;
const LAST_ACTIVITY_KEY = 'raahi_last_activity';
const LOGOUT_REASON_KEY = 'raahi_logout_reason';
const BACKEND_PING_INTERVAL_MS = 4 * 60 * 1000;

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  networkError: boolean;
  setSession: (token: string, user: User) => void;
  refreshUser: () => Promise<void>;
  logout: (reason?: 'manual' | 'inactivity_timeout') => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readLastActivity(): number {
  const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [networkError, setNetworkError] = useState<boolean>(false);
  const lastThrottleRef = useRef<number>(0);
  const lastPingRef = useRef<number>(Date.now());

  const clearAuthAndRedirect = useCallback((reason: 'manual' | 'inactivity_timeout' = 'manual') => {
    setStoredToken(null);
    setChallengeToken(null);
    setSetupToken(null);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    setUser(null);
    if (reason === 'inactivity_timeout') {
      localStorage.setItem(LOGOUT_REASON_KEY, 'inactivity_timeout');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login?reason=inactivity_timeout');
      }
    }
  }, []);

  const logout = useCallback(
    (reason: 'manual' | 'inactivity_timeout' = 'manual') => {
      if (getStoredToken()) {
        void authService.logout().catch(() => {});
      }
      clearAuthAndRedirect(reason);
    },
    [clearAuthAndRedirect]
  );

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setNetworkError(false);
      setLoading(false);
      return;
    }
    setNetworkError(false);
    try {
      const me = await authService.me();
      setUser(me);
      setNetworkError(false);
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setStoredToken(null);
        setUser(null);
        setNetworkError(false);
      } else {
        setUser(null);
        setNetworkError(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const setSession = useCallback((token: string, nextUser: User) => {
    localStorage.removeItem(LOGOUT_REASON_KEY);
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    lastPingRef.current = Date.now();
    setStoredToken(token);
    setChallengeToken(null);
    setSetupToken(null);
    setUser(nextUser);
  }, []);

  // Track user activity across tabs and enforce 20-minute inactivity expiration
  useEffect(() => {
    if (!user) return;

    const recordActivity = () => {
      const now = Date.now();
      if (now - lastThrottleRef.current < 5000) return;
      lastThrottleRef.current = now;
      localStorage.setItem(LAST_ACTIVITY_KEY, String(now));

      if (now - lastPingRef.current >= BACKEND_PING_INTERVAL_MS && getStoredToken()) {
        lastPingRef.current = now;
        void authService.ping().catch(() => {});
      }
    };

    const events: Array<keyof WindowEventMap> = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'raahi_access_token' && !e.newValue) {
        const storedReason = localStorage.getItem(LOGOUT_REASON_KEY) === 'inactivity_timeout' ? 'inactivity_timeout' : 'manual';
        clearAuthAndRedirect(storedReason);
      }
    };
    window.addEventListener('storage', handleStorage);

    const handleUnauthorized = () => {
      clearAuthAndRedirect('inactivity_timeout');
    };
    window.addEventListener('raahi:unauthorized', handleUnauthorized);

    const interval = window.setInterval(() => {
      if (!getStoredToken()) return;
      const elapsed = Date.now() - readLastActivity();
      if (elapsed >= INACTIVITY_TIMEOUT_MS) {
        logout('inactivity_timeout');
      }
    }, 15000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('raahi:unauthorized', handleUnauthorized);
      window.clearInterval(interval);
    };
  }, [user, logout, clearAuthAndRedirect]);

  return (
    <AuthContext.Provider value={{ user, loading, networkError, setSession, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
