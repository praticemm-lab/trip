import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Auth3DBackdrop } from '@/components/3d/Auth3DBackdrop';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { StatusBanner } from '@/components/common/StatusBanner';
import { authService } from '@/services/authService';
import { setChallengeToken } from '@/api/client';
import { useAuth } from '@/features/auth/AuthContext';
import { getPostLoginDestinationPath, savePendingTrip } from '@/utils/pendingTrip';

export const Login: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    const dest = searchParams.get('destination');
    const days = Number(searchParams.get('days'));
    if (dest) {
      savePendingTrip({ destination: dest, days: days || undefined });
    }
    authService
      .getGoogleConfig()
      .then((cfg) => {
        if (cfg.enabled && cfg.client_id) setGoogleClientId(cfg.client_id);
      })
      .catch(() => {});
  }, [searchParams]);

  const triggerError = (msg: string) => {
    setError(msg);
    setShake(true);
    window.setTimeout(() => setShake(false), 400);
  };

  const handleGoogleClick = () => {
    if (!googleClientId) {
      triggerError(
        'Google login requires GOOGLE_CLIENT_ID in backend/.env (create an OAuth 2.0 Web Client ID in Google Cloud Console).'
      );
      return;
    }
    triggerError('Google Sign-In script is ready once an OAuth origin is authorized for this client ID.');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.includes('@') || !password) {
      triggerError('Enter your registered email address and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await authService.login(email.trim(), password);
      if (res.requires_2fa && res.challenge_token) {
        setChallengeToken(res.challenge_token);
        navigate('/verify-otp?mode=login');
        return;
      }
      if (res.access_token && res.user) {
        setSession(res.access_token, res.user);
        navigate(getPostLoginDestinationPath());
      }
    } catch (err) {
      triggerError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Auth3DBackdrop maxWidth="420px" cardKey="login-card">
      <div style={{ marginBottom: '1.25rem' }}>
        <h1 className="h-2" style={{ margin: '0 0 0.45rem' }}>Sign in to RAAHI</h1>
        <p className="text-muted" style={{ margin: 0 }}>
          Access your saved trips, OCR place captures, and day-wise itineraries.
        </p>
      </div>

      <button
        type="button"
        onClick={handleGoogleClick}
        className="btn btn-secondary"
        style={{
          width: '100%',
          borderRadius: '9999px',
          marginBottom: '1rem',
          justifyContent: 'center',
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
        </svg>
        <span>Continue with Google</span>
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
        <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--color-border)' }} />
        <span className="text-muted" style={{ fontSize: '0.75rem' }}>or sign in with email</span>
        <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--color-border)' }} />
      </div>

      <form
        onSubmit={handleSubmit}
        style={{
          display: 'grid',
          gap: '1rem',
          transform: shake ? 'translateX(-4px)' : 'none',
          transition: 'transform 120ms ease',
        }}
        noValidate
      >
        {error && <StatusBanner variant="error">{error}</StatusBanner>}

        <div className="field-group">
          <label className="field-label" htmlFor="login-email">Email address</label>
          <input
            id="login-email"
            type="email"
            className="input"
            placeholder="name@example.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="login-password">Password</label>
          <div style={{ position: 'relative' }}>
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              className="input"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={{ paddingRight: '2.75rem' }}
              required
            />
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((v) => !v)}
              style={{
                position: 'absolute',
                right: '0.625rem',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--color-text-secondary)',
              }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <MagneticButton
          type="submit"
          className="btn btn-pill-glow"
          disabled={loading}
          style={{ width: '100%' }}
        >
          {loading ? 'Verifying credentials...' : 'Sign in'}
        </MagneticButton>
      </form>

      <p className="text-muted" style={{ textAlign: 'center', marginTop: '1.25rem', marginBottom: 0 }}>
        New to RAAHI?{' '}
        <Link to="/register" style={{ color: 'var(--color-accent)', fontWeight: 500 }}>
          Create account
        </Link>
      </p>
    </Auth3DBackdrop>
  );
};
