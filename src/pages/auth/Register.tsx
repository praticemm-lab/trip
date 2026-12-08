import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Shield } from 'lucide-react';
import { Auth3DBackdrop } from '@/components/3d/Auth3DBackdrop';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { StatusBanner } from '@/components/common/StatusBanner';
import { authService } from '@/services/authService';
import { setSetupToken } from '@/api/client';
import { savePendingTrip } from '@/utils/pendingTrip';
import { PRIVACY_POLICY_VERSION } from '@/pages/public/PrivacyPolicy';

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeAgeYears(dobIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) return null;
  const [y, m, d] = dobIso.split('-').map(Number);
  const now = new Date();
  const dob = new Date(y, m - 1, d);
  if (dob.getFullYear() !== y || dob.getMonth() !== m - 1 || dob.getDate() !== d) return null;
  if (dob > now || y < 1900) return -1;
  let age = now.getFullYear() - y;
  const monthDiff = now.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < d)) {
    age -= 1;
  }
  return age;
}

export const Register: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const todayIso = getTodayIsoLocal();
  const computedAge = dateOfBirth ? computeAgeYears(dateOfBirth) : null;

  useEffect(() => {
    const dest = searchParams.get('destination');
    const days = Number(searchParams.get('days'));
    if (dest) {
      savePendingTrip({ destination: dest, days: days || undefined });
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!dateOfBirth) {
      setError('Please enter your date of birth to confirm you are 18 or older.');
      return;
    }
    const age = computeAgeYears(dateOfBirth);
    if (age === null || age < 0) {
      setError('Please enter a valid date of birth (cannot be in the future).');
      return;
    }
    if (age < 18) {
      setError('You must be at least 18 years old to create a RAAHI account.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirm password must match.');
      return;
    }
    if (!acceptedPrivacy) {
      setError('Please read and accept the Privacy Policy to create your account.');
      return;
    }

    setLoading(true);
    try {
      const res = await authService.register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        confirm_password: confirmPassword,
        country_code: 'IN',
        date_of_birth: dateOfBirth,
        accepted_privacy_policy: true,
        privacy_policy_version: PRIVACY_POLICY_VERSION,
      });
      setSetupToken(res.setup_token);
      navigate('/verify-otp?mode=setup');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Auth3DBackdrop maxWidth="440px" cardKey="register-card">
      <div style={{ marginBottom: '1.25rem' }}>
        <span className="eyebrow">Step 1 of 2</span>
        <h1 className="h-2" style={{ margin: '0.35rem 0 0.45rem' }}>Create your RAAHI account</h1>
        <p className="text-muted" style={{ margin: 0 }}>
          After creating your account, you will link Google Authenticator for two-factor security.
        </p>
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '0.95rem' }} noValidate>
        {error && <StatusBanner variant="error">{error}</StatusBanner>}

        <div className="field-group">
          <label className="field-label" htmlFor="reg-name">Full name</label>
          <input
            id="reg-name"
            type="text"
            className="input"
            placeholder="Aarav Sharma"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="reg-email">Email address</label>
          <input
            id="reg-email"
            type="email"
            className="input"
            placeholder="aarav@example.in"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="reg-dob">Date of birth (18+ required)</label>
          <input
            id="reg-dob"
            type="date"
            className="input"
            max={todayIso}
            value={dateOfBirth}
            onChange={(e) => setDateOfBirth(e.target.value)}
            required
          />
          {computedAge !== null && computedAge >= 0 && computedAge < 18 && (
            <span style={{ fontSize: '0.78rem', color: 'var(--color-danger, #b42318)', marginTop: '0.25rem' }}>
              You must be at least 18 years old to register on RAAHI.
            </span>
          )}
          {computedAge === -1 && (
            <span style={{ fontSize: '0.78rem', color: 'var(--color-danger, #b42318)', marginTop: '0.25rem' }}>
              Date of birth cannot be in the future.
            </span>
          )}
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="reg-password">Password (minimum 8 characters)</label>
          <div style={{ position: 'relative' }}>
            <input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              className="input"
              placeholder="At least 8 characters"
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

        <div className="field-group">
          <label className="field-label" htmlFor="reg-confirm">Confirm password</label>
          <input
            id="reg-confirm"
            type={showPassword ? 'text' : 'password'}
            className="input"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.625rem 0.75rem',
            borderRadius: 'var(--radius-md)',
            backgroundColor: 'var(--color-bg-secondary)',
            fontSize: '0.8125rem',
            color: 'var(--color-text-secondary)',
          }}
        >
          <Shield size={15} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
          <span>Available for adults (18+) in India.</span>
        </div>

        <label
          htmlFor="reg-privacy"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            fontSize: '0.825rem',
            color: 'var(--color-text-secondary)',
            cursor: 'pointer',
            lineHeight: 1.45,
          }}
        >
          <input
            id="reg-privacy"
            type="checkbox"
            checked={acceptedPrivacy}
            onChange={(e) => setAcceptedPrivacy(e.target.checked)}
            style={{ marginTop: '0.18rem', accentColor: 'var(--color-accent)', cursor: 'pointer' }}
            required
          />
          <span>
            I confirm that I am at least 18 years old and I have read and accept the{' '}
            <Link to="/privacy" style={{ color: 'var(--color-accent)', fontWeight: 500 }}>
              RAAHI Privacy Policy
            </Link>
            .
          </span>
        </label>

        <MagneticButton
          type="submit"
          className="btn btn-pill-glow"
          disabled={loading}
          style={{ width: '100%' }}
        >
          {loading ? 'Creating account...' : 'Create account'}
        </MagneticButton>
      </form>

      <p className="text-muted" style={{ textAlign: 'center', marginTop: '1.25rem', marginBottom: 0 }}>
        Already have an account?{' '}
        <Link to="/login" style={{ color: 'var(--color-accent)', fontWeight: 500 }}>
          Sign in
        </Link>
      </p>
    </Auth3DBackdrop>
  );
};
