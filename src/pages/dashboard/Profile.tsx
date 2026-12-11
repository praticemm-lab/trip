import React, { useEffect, useState } from 'react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { useAuth } from '@/features/auth/AuthContext';
import { authService } from '@/services/authService';
import { formatIndianDate } from '@/utils/format';

export const Profile: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  useEffect(() => {
    if (user?.full_name) {
      setFullName(user.full_name);
    }
  }, [user?.full_name]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    setProfileErr(null);
    const cleaned = fullName.trim();
    if (cleaned.length < 2) {
      setProfileErr('Full name must be at least 2 characters.');
      return;
    }
    try {
      await authService.updateProfile(cleaned);
      await refreshUser();
      setProfileMsg('Profile details updated.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to update profile.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwErr(null);
    if (newPassword.length < 8) {
      setPwErr('New password must be at least 8 characters.');
      return;
    }
    try {
      const res = await authService.changePassword(currentPassword, newPassword);
      setPwMsg(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Unable to change password.');
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2.25rem', paddingBottom: '4rem', maxWidth: '780px' }}>
        <h1 className="h-1" style={{ margin: '0 0 0.35rem' }}>Profile</h1>
        <p className="text-muted" style={{ marginBottom: '2rem' }}>
          Manage your personal details, India locale configuration, and account password.
        </p>

        <div style={{ display: 'grid', gap: '1.5rem' }}>
          <section className="card" style={{ padding: '1.75rem' }}>
            <h2 className="h-3" style={{ margin: '0 0 1rem' }}>Personal Information</h2>
            <form onSubmit={handleUpdateProfile} style={{ display: 'grid', gap: '1rem' }}>
              {profileMsg && <StatusBanner variant="success">{profileMsg}</StatusBanner>}
              {profileErr && <StatusBanner variant="error">{profileErr}</StatusBanner>}

              <div className="field-group">
                <label className="field-label" htmlFor="prof-name">Full name</label>
                <input
                  id="prof-name"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>

              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label">Email address</label>
                  <input className="input" value={user?.email || ''} disabled />
                </div>
                <div className="field-group">
                  <label className="field-label">Region & Currency</label>
                  <input
                    className="input text-mono"
                    value={`${user?.country_code || 'IN'} · ${user?.timezone || 'Asia/Kolkata'} · ${user?.currency || 'INR'}`}
                    disabled
                  />
                </div>
              </div>

              {user?.created_at && (
                <div className="text-muted" style={{ fontSize: '0.8125rem' }}>
                  Member since {formatIndianDate(user.created_at)}
                </div>
              )}

              <div>
                <button type="submit" className="btn btn-primary btn-sm">Save profile</button>
              </div>
            </form>
          </section>

          <section className="card" style={{ padding: '1.75rem' }}>
            <h2 className="h-3" style={{ margin: '0 0 1rem' }}>Change Password</h2>
            <form onSubmit={handleChangePassword} style={{ display: 'grid', gap: '1rem' }}>
              {pwMsg && <StatusBanner variant="success">{pwMsg}</StatusBanner>}
              {pwErr && <StatusBanner variant="error">{pwErr}</StatusBanner>}

              <div className="field-group">
                <label className="field-label" htmlFor="cur-pw">Current password</label>
                <input
                  id="cur-pw"
                  type="password"
                  className="input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="new-pw">New password (min 8 characters)</label>
                <input
                  id="new-pw"
                  type="password"
                  className="input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div>
                <button type="submit" className="btn btn-secondary btn-sm">Update password</button>
              </div>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
