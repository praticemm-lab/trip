import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, ShieldAlert, KeyRound, RefreshCw, LogOut } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { useAuth } from '@/features/auth/AuthContext';
import { authService } from '@/services/authService';
import { TwoFactorSetupResponse } from '@/types';

export const Settings: React.FC = () => {
  const { refreshUser, logout } = useAuth();
  const navigate = useNavigate();

  const [totpEnabled, setTotpEnabled] = useState(false);
  const [codesRemaining, setCodesRemaining] = useState(0);
  const [loading, setLoading] = useState(true);

  const [setupData, setSetupData] = useState<TwoFactorSetupResponse | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [newRecoveryCodes, setNewRecoveryCodes] = useState<string[] | null>(null);

  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [disableOtp, setDisableOtp] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = () => {
    setLoading(true);
    authService
      .get2faStatus()
      .then((res) => {
        setTotpEnabled(res.totp_enabled);
        setCodesRemaining(res.recovery_codes_remaining);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadStatus();
  }, []);

  const handleStartSetup = async () => {
    setError(null);
    setMessage(null);
    setNewRecoveryCodes(null);
    try {
      const res = await authService.init2faSetup(null);
      setSetupData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    }
  };

  const handleConfirmSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authService.verify2faSetup(verifyCode.trim(), null);
      setNewRecoveryCodes(res.recovery_codes);
      setSetupData(null);
      setVerifyCode('');
      setMessage(res.message);
      await refreshUser();
      loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
    }
  };

  const handleResetAuthenticator = async () => {
    setError(null);
    setMessage(null);
    if (!passwordConfirm) {
      setError('Enter your current password to reset your authenticator.');
      return;
    }
    try {
      const res = await authService.reset2fa(passwordConfirm);
      setNewRecoveryCodes(null);
      setSetupData(res);
      setPasswordConfirm('');
      await refreshUser();
      loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset authenticator.');
    }
  };

  const handleRegenerateCodes = async () => {
    setError(null);
    setMessage(null);
    if (!passwordConfirm) {
      setError('Enter your current password to regenerate recovery codes.');
      return;
    }
    try {
      const res = await authService.regenerateRecoveryCodes(passwordConfirm);
      setNewRecoveryCodes(res.recovery_codes);
      setPasswordConfirm('');
      loadStatus();
      setMessage('Generated 8 new one-time recovery codes.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to regenerate codes.');
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await authService.disable2fa(passwordConfirm, disableOtp.trim());
      setNewRecoveryCodes(null);
      setMessage(res.message);
      setPasswordConfirm('');
      setDisableOtp('');
      await refreshUser();
      loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to disable 2FA.');
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2.25rem', paddingBottom: '4rem', maxWidth: '800px' }}>
        <h1 className="h-1" style={{ margin: '0 0 0.35rem' }}>Security & Account Settings</h1>
        <p className="text-muted" style={{ marginBottom: '2rem' }}>
          Manage Google Authenticator 2FA, one-time recovery codes, and your active session.
        </p>

        {error && (
          <div style={{ marginBottom: '1.25rem' }}>
            <StatusBanner variant="error">{error}</StatusBanner>
          </div>
        )}
        {message && (
          <div style={{ marginBottom: '1.25rem' }}>
            <StatusBanner variant="success">{message}</StatusBanner>
          </div>
        )}

        <div style={{ display: 'grid', gap: '1.5rem' }}>
          <section className="card" style={{ padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                {totpEnabled ? (
                  <ShieldCheck size={22} style={{ color: 'var(--color-success)' }} />
                ) : (
                  <ShieldAlert size={22} style={{ color: 'var(--color-warning)' }} />
                )}
                <h2 className="h-3" style={{ margin: 0 }}>Google Authenticator (TOTP 2FA)</h2>
              </div>
              <span className={`badge ${totpEnabled ? 'badge-success' : 'badge-warning'}`}>
                {loading ? 'Checking...' : totpEnabled ? 'Enabled' : 'Not Enabled'}
              </span>
            </div>

            {!totpEnabled && !setupData && (
              <div>
                <p className="text-muted" style={{ marginBottom: '1rem' }}>
                  Protect your account with a 6-digit verification code from Google Authenticator on every login.
                </p>
                <button type="button" className="btn btn-primary btn-sm" onClick={handleStartSetup}>
                  Set up Google Authenticator
                </button>
              </div>
            )}

            {setupData && (
              <div style={{ display: 'grid', gap: '1rem', marginTop: '1rem' }}>
                <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <img
                    src={setupData.qr_code_data_url}
                    alt="Authenticator QR Code"
                    style={{ width: '140px', height: '140px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
                  />
                  <div>
                    <div style={{ fontWeight: 500, fontSize: '0.875rem', marginBottom: '0.35rem' }}>
                      Scan QR code or enter manual key:
                    </div>
                    <code className="text-mono" style={{ padding: '0.35rem 0.6rem', backgroundColor: 'var(--color-bg-secondary)', borderRadius: 'var(--radius-sm)' }}>
                      {setupData.secret}
                    </code>
                  </div>
                </div>

                <form onSubmit={handleConfirmSetup} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end' }}>
                  <div className="field-group" style={{ flex: 1, maxWidth: '240px' }}>
                    <label className="field-label" htmlFor="settings-otp">6-digit code</label>
                    <input
                      id="settings-otp"
                      className="input text-mono"
                      maxLength={6}
                      placeholder="000000"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">Verify & Enable</button>
                </form>
              </div>
            )}

            {newRecoveryCodes && (
              <div style={{ marginTop: '1.25rem', padding: '1rem', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--color-bg-secondary)' }}>
                <div style={{ fontWeight: 500, marginBottom: '0.5rem' }}>New Recovery Codes (Save these now):</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.5rem' }}>
                  {newRecoveryCodes.map((c) => (
                    <code key={c} className="text-mono">{c}</code>
                  ))}
                </div>
              </div>
            )}

            {totpEnabled && !setupData && (
              <div style={{ display: 'grid', gap: '1.25rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem' }}>
                  <KeyRound size={16} style={{ color: 'var(--color-accent)' }} />
                  <span>Unused recovery codes remaining: <strong className="text-mono">{codesRemaining}</strong></span>
                </div>

                <div className="field-group" style={{ maxWidth: '340px' }}>
                  <label className="field-label" htmlFor="sec-password">Confirm current password for security actions</label>
                  <input
                    id="sec-password"
                    type="password"
                    className="input"
                    placeholder="Enter current password"
                    value={passwordConfirm}
                    onChange={(e) => setPasswordConfirm(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleRegenerateCodes}>
                    <RefreshCw size={14} /> Regenerate recovery codes
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetAuthenticator}>
                    Reset authenticator key
                  </button>
                </div>

                <form
                  onSubmit={handleDisable}
                  style={{
                    display: 'flex',
                    gap: '0.75rem',
                    alignItems: 'flex-end',
                    flexWrap: 'wrap',
                    paddingTop: '1rem',
                    borderTop: '1px solid var(--color-border)',
                  }}
                >
                  <div className="field-group" style={{ width: '240px' }}>
                    <label className="field-label" htmlFor="disable-otp">Authenticator or recovery code</label>
                    <input
                      id="disable-otp"
                      className="input text-mono"
                      maxLength={12}
                      placeholder="000000 or XXXX-XXXX"
                      value={disableOtp}
                      onChange={(e) => setDisableOtp(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12))}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-danger btn-sm">Disable 2FA</button>
                </form>
              </div>
            )}
          </section>

          <section className="card" style={{ padding: '1.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 className="h-3" style={{ margin: '0 0 0.25rem' }}>Sign Out</h2>
              <p className="text-muted" style={{ margin: 0 }}>End your current session on this device.</p>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                logout();
                navigate('/login');
              }}
            >
              <LogOut size={16} /> Sign out
            </button>
          </section>
        </div>
      </main>
    </div>
  );
};
