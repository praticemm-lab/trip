import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { HelpCircle, MapPin, Send, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '@/components/navigation/PublicNavbar';
import { PublicFooter } from '@/components/navigation/PublicFooter';
import { NextPageBanner } from '@/components/navigation/NextPageBanner';
import { CartographyBackdrop } from '@/components/3d/CartographyBackdrop';
import { StatusBanner } from '@/components/common/StatusBanner';
import { MagneticButton } from '@/components/animations/MagneticButton';
import { authService } from '@/services/authService';

export const Contact: React.FC = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [planeSent, setPlaneSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setPlaneSent(false);

    const n = name.trim();
    const em = email.trim();
    const s = subject.trim();
    const m = message.trim();

    if (n.length < 2 || n.length > 50) {
      setError('Name must be between 2 and 50 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (s.length < 3 || s.length > 100) {
      setError('Subject must be between 3 and 100 characters.');
      return;
    }
    if (m.length < 10 || m.length > 1000) {
      setError('Message must be between 10 and 1000 characters.');
      return;
    }

    setLoading(true);
    try {
      await authService.submitContact({
        name: n,
        email: em,
        subject: s,
        message: m,
      });
      setPlaneSent(true);
      setSuccess('Message received.');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'relative' }}>
      <PublicNavbar />
      <CartographyBackdrop />

      <main style={{ flex: 1, paddingTop: '6.75rem', paddingBottom: '2rem', position: 'relative', zIndex: 2 }}>
        <div className="container">
          <div className="grid-2" style={{ gap: '3rem', alignItems: 'start' }}>
            <div>
              <span className="badge badge-amber text-mono" style={{ marginBottom: '0.5rem' }}>Contact</span>
              <h1 className="h-1" style={{ margin: '0.25rem 0 1rem' }}>Let's talk.</h1>
              <p className="text-lead" style={{ marginBottom: '2rem' }}>
                Send a message using the form and it will be saved directly to the database for review.
              </p>

              <div style={{ display: 'grid', gap: '1rem' }}>
                <div className="card" style={{ padding: '1.25rem', display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                  <HelpCircle size={20} style={{ color: 'var(--color-accent)', flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 500, marginBottom: '0.25rem' }}>Need help with planning or 2FA?</div>
                    <p className="text-muted" style={{ margin: '0 0 0.6rem', fontSize: '0.85rem' }}>
                      Check the FAQ for cost calculations, login, and backup codes.
                    </p>
                    <Link to="/features" style={{ color: 'var(--color-accent)', fontSize: '0.85rem', fontWeight: 500 }}>
                      View Features &amp; FAQ →
                    </Link>
                  </div>
                </div>

                <div className="card" style={{ padding: '1.25rem', display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                  <MapPin size={20} style={{ color: 'var(--color-accent)', flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 500, marginBottom: '0.25rem' }}>Browse destinations</div>
                    <p className="text-muted" style={{ margin: '0 0 0.6rem', fontSize: '0.85rem' }}>
                      Explore mountains, nature, heritage, and beach destinations.
                    </p>
                    <Link to="/explore" style={{ color: 'var(--color-accent)', fontSize: '0.85rem', fontWeight: 500 }}>
                      Go to Explore →
                    </Link>
                  </div>
                </div>

                <div className="card" style={{ padding: '1.25rem', display: 'flex', gap: '1rem', alignItems: 'flex-start' }}>
                  <ShieldCheck size={20} style={{ color: 'var(--color-amber)', flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <div style={{ fontWeight: 500, marginBottom: '0.25rem' }}>Privacy &amp; data requests</div>
                    <p className="text-muted" style={{ margin: '0 0 0.6rem', fontSize: '0.85rem' }}>
                      Use this form to request data access, corrections, or account deletion.
                    </p>
                    <Link to="/privacy" style={{ color: 'var(--color-accent)', fontSize: '0.85rem', fontWeight: 500 }}>
                      Read Privacy Policy →
                    </Link>
                  </div>
                </div>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="card"
              style={{ padding: '2rem', boxShadow: 'var(--shadow-md)' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                <h2 className="h-3" style={{ margin: 0 }}>Send a message</h2>
                <span
                  aria-hidden="true"
                  style={{
                    display: 'inline-flex',
                    color: 'var(--color-accent)',
                    transform: planeSent ? 'translate3d(0, -34px, 0) scale(1.15)' : 'translate3d(0,0,0)',
                    opacity: planeSent ? 0 : 1,
                    transition: 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 600ms ease',
                  }}
                >
                  <Send size={20} />
                </span>
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '1rem' }} noValidate>
                {error && <StatusBanner variant="error">{error}</StatusBanner>}
                {success && <StatusBanner variant="success">{success}</StatusBanner>}

                <div className="field-group">
                  <label className="field-label" htmlFor="contact-name">Name (2–50 characters)</label>
                  <input
                    id="contact-name"
                    className="input"
                    minLength={2}
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="contact-email">Email</label>
                  <input
                    id="contact-email"
                    type="email"
                    className="input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="contact-subject">Subject (3–100 characters)</label>
                  <input
                    id="contact-subject"
                    className="input"
                    minLength={3}
                    maxLength={100}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="How can we help?"
                    required
                  />
                </div>

                <div className="field-group">
                  <label className="field-label" htmlFor="contact-message">Message (10–1000 characters)</label>
                  <textarea
                    id="contact-message"
                    className="textarea"
                    rows={4}
                    minLength={10}
                    maxLength={1000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write your message..."
                    required
                  />
                </div>

                <MagneticButton
                  type="submit"
                  className="btn btn-pill-glow"
                  disabled={loading}
                  style={{ width: '100%' }}
                >
                  {loading ? 'Sending...' : 'Send message'}
                </MagneticButton>
              </form>
            </motion.div>
          </div>
        </div>

        <NextPageBanner
          eyebrow="Next Page"
          title="Ready to start your trip?"
          description="Create an account to build and save your day-wise itinerary."
          to="/register"
          ctaLabel="Sign up"
        />
      </main>

      <PublicFooter />
    </div>
  );
};
