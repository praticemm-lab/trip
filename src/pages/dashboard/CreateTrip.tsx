import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { AppNavbar } from '@/components/navigation/AppNavbar';
import { StatusBanner } from '@/components/common/StatusBanner';
import { tripService } from '@/services/tripService';
import { LocationSearchItem } from '@/types';
import { INDIA_DESTINATIONS } from '@/utils/destinations';

function computeDaysInclusive(startStr: string, endStr: string): number | null {
  if (!startStr || !endStr) return null;
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const sUtc = Date.UTC(sy, sm - 1, sd);
  const eUtc = Date.UTC(ey, em - 1, ed);
  return Math.round((eUtc - sUtc) / 86400000) + 1;
}

export const CreateTrip: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialDest = searchParams.get('destination') || '';
  const initialDays = Number(searchParams.get('days')) || 3;

  const [title, setTitle] = useState(initialDest ? `${initialDest} Circuit` : '');
  const [destination, setDestination] = useState(initialDest);
  const [days, setDays] = useState(Math.max(1, Math.min(21, initialDays)));
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [budgetInr, setBudgetInr] = useState('18000');
  const [preferences, setPreferences] = useState('Heritage landmarks, local food, relaxed mornings');
  const [suggestions, setSuggestions] = useState<LocationSearchItem[]>([]);
  const [searchingLoc, setSearchingLoc] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDateChange = (nextStart: string, nextEnd: string) => {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setError(null);
    const diff = computeDaysInclusive(nextStart, nextEnd);
    if (diff !== null) {
      if (diff < 1) {
        setError('End date cannot be earlier than start date.');
      } else if (diff > 21) {
        setError('Trip duration cannot exceed 21 days.');
      } else {
        setDays(diff);
      }
    }
  };

  const handleLookupDestination = async () => {
    if (destination.trim().length < 2) return;
    setSearchingLoc(true);
    try {
      const results = await tripService.searchLocations(destination.trim());
      setSuggestions(results);
    } catch {
      setSuggestions([]);
    } finally {
      setSearchingLoc(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (destination.trim().length < 2) {
      setError('Enter a valid destination in India.');
      return;
    }

    const diff = computeDaysInclusive(startDate, endDate);
    if (diff !== null && (diff < 1 || diff > 21)) {
      setError(diff < 1 ? 'End date cannot be earlier than start date.' : 'Trip duration cannot exceed 21 days.');
      return;
    }

    const tripTitle = title.trim() || `${destination.trim()} Trip`;
    setLoading(true);
    try {
      const created = await tripService.createTrip({
        title: tripTitle,
        destination: destination.trim(),
        days: diff ?? days,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        budget_inr: budgetInr ? Number(budgetInr) : undefined,
        preferences: preferences.trim() || undefined,
      });
      navigate(`/trips/${created.id}/planner`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create trip.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppNavbar />

      <main className="container" style={{ flex: 1, paddingTop: '2.5rem', paddingBottom: '4rem', maxWidth: '760px' }}>
        <div style={{ marginBottom: '1.75rem' }}>
          <span className="eyebrow">New Journey</span>
          <h1 className="h-1" style={{ margin: '0.35rem 0 0.5rem' }}>Create a trip</h1>
          <p className="text-muted" style={{ margin: 0 }}>
            Specify your Indian destination and travel dates. Selecting start and end dates
            automatically calculates the trip duration.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="card" style={{ padding: '2rem', display: 'grid', gap: '1.25rem' }}>
          {error && <StatusBanner variant="error">{error}</StatusBanner>}

          <div className="field-group">
            <label className="field-label" htmlFor="trip-destination">Destination (India)</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                id="trip-destination"
                list="india-destinations"
                className="input"
                placeholder="e.g. Jaipur, Kochi, Varanasi, Mysuru"
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  if (!title) setTitle(`${e.target.value} Trip`);
                }}
                required
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleLookupDestination}
                disabled={searchingLoc}
                style={{ flexShrink: 0 }}
              >
                <Search size={15} /> {searchingLoc ? 'Searching...' : 'Verify place'}
              </button>
            </div>
            <datalist id="india-destinations">
              {INDIA_DESTINATIONS.map((d) => (
                <option key={d.id} value={d.name}>{`${d.name}, ${d.state}`}</option>
              ))}
            </datalist>

            {suggestions.length > 0 && (
              <div style={{ display: 'grid', gap: '0.35rem', marginTop: '0.4rem' }}>
                {suggestions.slice(0, 4).map((s) => (
                  <button
                    key={`${s.name}-${s.latitude}`}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ justifyContent: 'flex-start', textAlign: 'left', border: '1px solid var(--color-border)' }}
                    onClick={() => {
                      setDestination(s.name);
                      setTitle(`${s.name} Trip`);
                      setSuggestions([]);
                    }}
                  >
                    <span style={{ fontWeight: 500 }}>{s.name}</span>
                    <span className="text-muted" style={{ fontSize: '0.75rem', marginLeft: '0.5rem' }}>
                      {s.display_name}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="trip-title">Trip title</label>
            <input
              id="trip-title"
              className="input"
              placeholder="e.g. Jaipur Winter Heritage"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="trip-start-date">Start date (IST)</label>
              <input
                id="trip-start-date"
                type="date"
                className="input"
                value={startDate}
                onChange={(e) => handleDateChange(e.target.value, endDate)}
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="trip-end-date">End date (IST)</label>
              <input
                id="trip-end-date"
                type="date"
                className="input"
                min={startDate || undefined}
                value={endDate}
                onChange={(e) => handleDateChange(startDate, e.target.value)}
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="field-group">
              <label className="field-label">Duration (days)</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={Boolean(startDate && endDate)}
                  onClick={() => setDays((d) => Math.max(1, d - 1))}
                  aria-label="Decrease days"
                >
                  −
                </button>
                <span className="text-mono" style={{ flex: 1, textAlign: 'center', fontWeight: 600 }}>
                  {days} {days === 1 ? 'day' : 'days'}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={Boolean(startDate && endDate)}
                  onClick={() => setDays((d) => Math.min(21, d + 1))}
                  aria-label="Increase days"
                >
                  +
                </button>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="trip-budget">Estimated budget (INR ₹)</label>
              <input
                id="trip-budget"
                type="number"
                min={0}
                className="input text-mono"
                value={budgetInr}
                onChange={(e) => setBudgetInr(e.target.value)}
              />
            </div>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="trip-prefs">Travel preferences</label>
            <textarea
              id="trip-prefs"
              className="textarea"
              rows={3}
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="e.g. Morning heritage forts, local vegetarian food, evening markets"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <Link to="/trips" className="btn btn-secondary">Cancel</Link>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? 'Creating trip...' : 'Create trip'}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
