import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { Auth3DBackdrop } from '@/components/3d/Auth3DBackdrop';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { StatusBanner } from '@/components/common/StatusBanner';
import { authService } from '@/services/authService';
import { setChallengeToken, setSetupToken } from '@/api/client';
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
  const [error, setError] = useState<string | null>(null);
  const sessionExpired = searchParams.get('reason') === 'inactivity_timeout';

  useEffect(() => {
    if (sessionExpired) {
      localStorage.removeItem('raahi_logout_reason');
    }
    const dest = searchParams.get('destination');
    const days = Number(searchParams.get('days'));
    if (dest) {
      savePendingTrip({ destination: dest, days: days || undefined });
    }
  }, [searchParams, sessionExpired]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.includes('@') || !password) {
      setError('Enter your registered email address and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await authService.login(email.trim(), password);
      if (res.requires_2fa && res.requires_2fa_setup && res.setup_token) {
        setSetupToken(res.setup_token);
        navigate('/verify-otp?mode=setup');
        return;
      }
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
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Auth3DBackdrop maxWidth="420px" cardKey="login-card">
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 className="h-2" style={{ margin: '0 0 0.45rem' }}>Sign in to RAAHI</h1>
        <p className="text-muted" style={{ margin: 0 }}>
          Access your saved trips and day-wise itineraries.
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1rem' }} noValidate>
        {sessionExpired && !error && (
          <StatusBanner variant="warning">
            Your session expired after 20 minutes of inactivity. Please sign in again.
          </StatusBanner>
        )}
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
          className="btn btn-primary"
          disabled={loading}
          style={{ width: '100%', borderRadius: '9999px' }}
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
