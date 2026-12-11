import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, Check, Download, ShieldCheck, KeyRound } from 'lucide-react';
import { Auth3DBackdrop } from '@/components/3d/Auth3DBackdrop';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { StatusBanner } from '@/components/common/StatusBanner';
import { authService } from '@/services/authService';
import {
  getChallengeToken,
  getSetupToken,
  setChallengeToken,
  setSetupToken,
} from '@/api/client';
import { useAuth } from '@/features/auth/AuthContext';
import { TwoFactorSetupResponse, User } from '@/types';
import { getPostLoginDestinationPath } from '@/utils/pendingTrip';

export const VerifyOTP: React.FC = () => {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get('mode') === 'setup' ? 'setup' : 'login';
  const navigate = useNavigate();
  const { setSession } = useAuth();

  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [setupLoading, setSetupLoading] = useState(mode === 'setup');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [code, setCode] = useState('');
  const [useRecovery, setUseRecovery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [copiedAllCodes, setCopiedAllCodes] = useState(false);
  const [pendingSession, setPendingSession] = useState<{ token: string; user: User } | null>(null);

  useEffect(() => {
    if (!recoveryCodes || recoveryCodes.length === 0) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [recoveryCodes]);

  useEffect(() => {
    if (mode !== 'setup') return;
    const setupToken = getSetupToken();
    if (!setupToken) {
      setError('Your registration setup session expired. Please register or sign in again.');
      setSetupLoading(false);
      return;
    }

    let cancelled = false;
    authService
      .init2faSetup(setupToken)
      .then((data) => {
        if (!cancelled) setSetupData(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to initialize 2FA setup.');
      })
      .finally(() => {
        if (!cancelled) setSetupLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  const handleCopySecret = () => {
    if (!setupData?.secret) return;
    navigator.clipboard.writeText(setupData.secret);
    setCopiedSecret(true);
    setTimeout(() => setCopiedSecret(false), 2000);
  };

  const handleVerifySetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = code.trim().replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleaned)) {
      setError('Enter the 6-digit code shown in Google Authenticator.');
      return;
    }

    const setupToken = getSetupToken();
    setSubmitting(true);
    try {
      const res = await authService.verify2faSetup(cleaned, setupToken);
      setRecoveryCodes(res.recovery_codes);
      if (res.access_token && res.user) {
        setPendingSession({ token: res.access_token, user: res.user });
      }
      setSetupToken(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const challengeToken = getChallengeToken();
    if (!challengeToken) {
      setError('Your sign-in session expired. Please sign in again.');
      return;
    }

    const cleaned = code.trim().replace(/\s+/g, '');
    if (!useRecovery && !/^\d{6}$/.test(cleaned)) {
      setError('Enter a valid 6-digit code from Google Authenticator.');
      return;
    }
    if (useRecovery && cleaned.length < 6) {
      setError('Enter a valid recovery code.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await authService.verify2faLogin(challengeToken, cleaned);
      setChallengeToken(null);
      setSession(session.access_token, session.user);
      navigate(getPostLoginDestinationPath());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishSetup = () => {
    if (pendingSession) {
      setSession(pendingSession.token, pendingSession.user);
    }
    navigate(getPostLoginDestinationPath());
  };

  return (
    <Auth3DBackdrop backTo="/login" backLabel="Back to Sign In" maxWidth={mode === 'setup' ? '520px' : '420px'}>
      {mode === 'setup' ? (
        <div>
            {recoveryCodes ? (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.75rem' }}>
                  <ShieldCheck size={24} style={{ color: 'var(--color-success)' }} />
                  <h1 className="h-2" style={{ margin: 0 }}>Save your recovery codes</h1>
                </div>
                <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
                  Google Authenticator is now enabled. Store these one-time recovery codes safely—they
                  are shown only once and allow sign-in if you lose access to your phone.
                </p>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '0.625rem',
                    padding: '1rem',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--color-bg-secondary)',
                    marginBottom: '1rem',
                  }}
                >
                  {recoveryCodes.map((rc) => (
                    <code key={rc} className="text-mono" style={{ textAlign: 'center', padding: '0.25rem' }}>
                      {rc}
                    </code>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.625rem', marginBottom: '1rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      const content = `RAAHI Recovery Codes\nKeep these one-time codes in a safe place.\n\n${recoveryCodes.join('\n')}\n`;
                      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'raahi-recovery-codes.txt';
                      document.body.appendChild(a);
                      a.click();
                      document.body.removeChild(a);
                      URL.revokeObjectURL(url);
                    }}
                  >
                    <Download size={14} /> Download codes (.txt)
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => {
                      void navigator.clipboard?.writeText(recoveryCodes.join('\n'));
                      setCopiedAllCodes(true);
                      window.setTimeout(() => setCopiedAllCodes(false), 2000);
                    }}
                  >
                    {copiedAllCodes ? <Check size={14} /> : <Copy size={14} />} {copiedAllCodes ? 'Copied' : 'Copy all'}
                  </button>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.84rem', marginBottom: '1rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={savedConfirmed}
                    onChange={(e) => setSavedConfirmed(e.target.checked)}
                  />
                  <span>I have saved these codes</span>
                </label>

                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ width: '100%' }}
                  disabled={!savedConfirmed}
                  onClick={handleFinishSetup}
                >
                  Continue to Dashboard
                </button>
              </div>
            ) : (
              <div>
                <span className="eyebrow">Step 2 of 2 · Google Authenticator</span>
                <h1 className="h-2" style={{ margin: '0.375rem 0 0.5rem' }}>Secure your account</h1>
                <p className="text-muted" style={{ marginBottom: '1.25rem' }}>
                  Two-factor authentication protects your saved trips and itineraries. Scan the QR code
                  with Google Authenticator, then enter the 6-digit code to activate it.
                </p>

                {error && (
                  <div style={{ marginBottom: '1rem' }}>
                    <StatusBanner variant="error">{error}</StatusBanner>
                  </div>
                )}

                {setupLoading ? (
                  <div className="card" style={{ padding: '2.5rem', textAlign: 'center', backgroundColor: 'var(--color-bg)' }}>
                    <p className="text-muted" style={{ margin: 0 }}>Generating your unique TOTP key...</p>
                  </div>
                ) : (
                  setupData && (
                    <>
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'auto 1fr',
                          gap: '1.25rem',
                          alignItems: 'center',
                          padding: '1rem',
                          borderRadius: 'var(--radius-md)',
                          backgroundColor: 'var(--color-bg)',
                          border: '1px solid var(--color-border)',
                          marginBottom: '1.25rem',
                        }}
                      >
                        <img
                          src={setupData.qr_code_data_url}
                          alt="Google Authenticator QR Code"
                          style={{
                            width: '148px',
                            height: '148px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--color-border)',
                            backgroundColor: '#FFFFFF',
                          }}
                        />
                        <div style={{ display: 'grid', gap: '0.5rem' }}>
                          <div style={{ fontSize: '0.8125rem', fontWeight: 500 }}>1. Open Google Authenticator</div>
                          <div className="text-muted" style={{ fontSize: '0.8125rem' }}>
                            Tap <strong>+</strong> and scan this QR code, or enter the setup key manually:
                          </div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.5rem',
                              padding: '0.45rem 0.625rem',
                              backgroundColor: 'var(--color-bg-secondary)',
                              borderRadius: 'var(--radius-sm)',
                            }}
                          >
                            <code className="text-mono" style={{ fontSize: '0.75rem', wordBreak: 'break-all', flex: 1 }}>
                              {setupData.secret}
                            </code>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={handleCopySecret}
                              style={{ padding: '0.25rem' }}
                              aria-label="Copy setup key"
                            >
                              {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
                            </button>
                          </div>
                        </div>
                      </div>

                      <form onSubmit={handleVerifySetup} style={{ display: 'grid', gap: '1rem' }} noValidate>
                        <div className="field-group">
                          <label className="field-label" htmlFor="setup-otp">6-digit verification code</label>
                          <input
                            id="setup-otp"
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            className="input text-mono"
                            placeholder="000000"
                            value={code}
                            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            style={{ fontSize: '1.25rem', letterSpacing: '0.35em', textAlign: 'center' }}
                            required
                          />
                        </div>

                        <MagneticButton type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
                          {submitting ? 'Verifying code...' : 'Verify and Enable'}
                        </MagneticButton>
                      </form>
                    </>
                  )
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            <div style={{ marginBottom: '1.5rem' }}>
              <span className="eyebrow">Mandatory Verification</span>
              <h1 className="h-2" style={{ margin: '0.375rem 0 0.5rem' }}>Two-factor authentication</h1>
              <p className="text-muted" style={{ margin: 0 }}>
                {useRecovery
                  ? 'Enter one of your unused 8-character recovery codes.'
                  : 'Open Google Authenticator and enter the current 6-digit verification code.'}
              </p>
            </div>

            <form onSubmit={handleVerifyLogin} style={{ display: 'grid', gap: '1rem' }} noValidate>
              {error && <StatusBanner variant="error">{error}</StatusBanner>}

              <div className="field-group">
                <label className="field-label" htmlFor="login-otp">
                  {useRecovery ? 'Recovery code' : '6-digit Google Authenticator code'}
                </label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode={useRecovery ? 'text' : 'numeric'}
                  maxLength={useRecovery ? 12 : 6}
                  className="input text-mono"
                  placeholder={useRecovery ? 'XXXX-XXXX' : '000000'}
                  value={code}
                  onChange={(e) =>
                    setCode(
                      useRecovery
                        ? e.target.value.toUpperCase()
                        : e.target.value.replace(/\D/g, '').slice(0, 6)
                    )
                  }
                  style={{ fontSize: '1.25rem', letterSpacing: '0.28em', textAlign: 'center' }}
                  required
                />
              </div>

              <MagneticButton type="submit" className="btn btn-primary" disabled={submitting} style={{ width: '100%' }}>
                {submitting ? 'Verifying...' : 'Verify'}
              </MagneticButton>
            </form>

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginTop: '1.25rem',
                fontSize: '0.8125rem',
              }}
            >
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setUseRecovery((v) => !v);
                  setCode('');
                  setError(null);
                }}
                style={{ paddingLeft: 0 }}
              >
                <KeyRound size={14} />
                {useRecovery ? 'Use authenticator code' : 'Use a recovery code'}
              </button>

              <Link to="/login" style={{ color: 'var(--color-text-secondary)' }}>
                Back to Sign In
              </Link>
            </div>
          </div>
        )}
    </Auth3DBackdrop>
  );
};
