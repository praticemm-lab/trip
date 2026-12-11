import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '@/api/client';
import { authService } from '@/services/authService';
import { tripService } from '@/services/tripService';
import { calculatePricingEstimate } from '../../server/trips';
import { AuthProvider } from '@/features/auth/AuthContext';
import { Explore } from '@/pages/public/Explore';
import { Login } from '@/pages/auth/Login';
import { Register } from '@/pages/auth/Register';
import { VerifyOTP } from '@/pages/auth/VerifyOTP';
import { CreateTrip, formatWalkingEstimate, getStepBadgeStates } from '@/pages/dashboard/CreateTrip';
import { NearbyPlaces } from '@/pages/dashboard/NearbyPlaces';

describe('RAAHI Public, Auth & Core Workflow Views', () => {
  it('renders Explore India page with curated destinations', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Explore />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Find your next place/i)).toBeInTheDocument();
    expect(screen.getByText('Manali')).toBeInTheDocument();
    expect(screen.getByText('Alleppey')).toBeInTheDocument();
    expect(screen.getByText('Jaipur')).toBeInTheDocument();
  });

  it('renders Register page with India-only notice and password fields', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Register />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Create your RAAHI account/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Confirm password/i)).toBeInTheDocument();
  });

  it('renders Login page with email, password and no Forgot password or Google button', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Login />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Sign in to RAAHI/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Continue with Google/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Email address/i)).toBeInTheDocument();
    expect(screen.queryByText(/Forgot password/i)).not.toBeInTheDocument();
  });

  it('calculates trip duration from start/end dates and rejects end_date < start_date', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <CreateTrip />
        </AuthProvider>
      </MemoryRouter>
    );
    const startInput = screen.getByLabelText(/Start date/i);
    const endInput = screen.getByLabelText(/End date/i);

    const base = new Date();
    const fmt = (offset: number) => {
      const d = new Date(base.getTime() + offset * 86400000);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    fireEvent.change(startInput, { target: { value: fmt(5) } });
    fireEvent.change(endInput, { target: { value: fmt(8) } });
    expect(screen.getByText('4 days')).toBeInTheDocument();

    fireEvent.change(endInput, { target: { value: fmt(3) } });
    expect(screen.getByText(/End date cannot be earlier than start date/i)).toBeInTheDocument();
  });

  it('renders NearbyPlaces with location permission prompt and manual search fallback', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <NearbyPlaces />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('button', { name: /Use my current location/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/enter a location manually/i)).toBeInTheDocument();
  });

  it('keeps token on network error (status 0) and clears token on 401 in AuthContext', async () => {
    localStorage.setItem('raahi_access_token', 'test-token-123');
    const meSpy = vi.spyOn(authService, 'me').mockRejectedValueOnce(new ApiError(0, 'Network unreachable'));

    const { unmount } = render(
      <MemoryRouter>
        <AuthProvider>
          <div>child</div>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(meSpy).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem('raahi_access_token')).toBe('test-token-123');
    unmount();

    meSpy.mockRejectedValueOnce(new ApiError(401, 'Unauthorized'));
    render(
      <MemoryRouter>
        <AuthProvider>
          <div>child</div>
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(localStorage.getItem('raahi_access_token')).toBeNull());
    meSpy.mockRestore();
  });

  it('renders non-overlapping budget breakdown rows that sum exactly to total_estimated_inr', async () => {
    const estSpy = vi.spyOn(tripService, 'estimateBudget').mockResolvedValue({
      travellers_count: 2,
      days: 3,
      stay_inr: 0,
      food_inr: 5700,
      local_transport_inr: 1350,
      intercity_travel_inr: 52,
      transportation_cost_inr: 1402,
      entry_fees_inr: 1200,
      daily_cost_inr: 2750,
      daily_expenses_total_inr: 8250,
      fixed_cost_inr: 52,
      destination_tier: 'Local trip - no hotel stay included',
      preference_tier: 'Balanced',
      total_estimated_inr: 8302,
      estimated_min_inr: 7057,
      estimated_max_inr: 9796,
      per_person_inr: 4151,
      budget_inr: null,
      budget_delta_inr: null,
      fee_basis: 'Estimated balanced rates (Local trip - no hotel stay included): daily food, local transit & entry fees, plus estimated round-trip fuel cost (tolls excluded).',
    });

    render(
      <MemoryRouter>
        <AuthProvider>
          <CreateTrip />
        </AuthProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText(/Route fuel \(round trip/i)).toBeInTheDocument());
    expect(screen.getByText('Stay')).toBeInTheDocument();
    expect(screen.getByText('Food')).toBeInTheDocument();
    expect(screen.getByText('Local transit')).toBeInTheDocument();
    expect(screen.getByText('Entry fees')).toBeInTheDocument();
    expect(screen.getByText('Total')).toBeInTheDocument();
    expect(screen.getByText('₹8,302')).toBeInTheDocument();
    expect(screen.queryByText(/Transportation Cost/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Daily Expenses/i)).not.toBeInTheDocument();

    estSpy.mockRestore();
  });

  it('calculates round-trip fuel cost in server/trips.ts (11.47 km, 45 km/L, Rs102 -> Rs52)', () => {
    const est = calculatePricingEstimate({
      days: 3,
      travellersCount: 2,
      destination: 'ACS College of Engineering',
      originCity: 'Subramanyapura',
      travelMode: 'bike',
      routeDistanceKm: 11.47,
      vehicleMileageKmpl: 45,
      fuelPriceInr: 102,
    });
    expect(est.intercity_travel_inr).toBe(52);
    expect(est.fee_basis).toMatch(/round-trip (?:car |bike |driving )?fuel/i);
  });

  it('excludes hotel stay for local trips <= 50 km unless includeStay=true', () => {
    const local = calculatePricingEstimate({
      days: 3,
      travellersCount: 2,
      destination: 'ACS College of Engineering',
      originCity: 'Subramanyapura',
      travelMode: 'bike',
      routeDistanceKm: 11.47,
      vehicleMileageKmpl: 45,
      fuelPriceInr: 102,
    });
    expect(local.is_local_trip).toBe(true);
    expect(local.stay_inr).toBe(0);

    const longTrip = calculatePricingEstimate({
      days: 3,
      travellersCount: 2,
      destination: 'Jaipur',
      originCity: 'Delhi',
      travelMode: 'car',
      routeDistanceKm: 400,
    });
    expect(longTrip.is_local_trip).toBe(false);
    expect(longTrip.stay_inr).toBeGreaterThan(0);

    const localWithStay = calculatePricingEstimate({
      days: 3,
      travellersCount: 2,
      destination: 'ACS College of Engineering',
      originCity: 'Subramanyapura',
      travelMode: 'bike',
      routeDistanceKm: 11.47,
      includeStay: true,
    });
    expect(localWithStay.stay_inr).toBeGreaterThan(0);
  });

  it('computes walking duration at 4.8 km/h and flags >25 km as not practical on foot', () => {
    const shortWalk = formatWalkingEstimate(11.47);
    expect(shortWalk.dist).toBe('11.47 km');
    expect(shortWalk.dur).toBe('2 hr 23 min');

    const longWalk = formatWalkingEstimate(30);
    expect(longWalk.dist).toBe('30 km');
    expect(longWalk.dur).toBe('Not practical on foot');
  });

  it('prices local day trip to college vs attraction accurately in server/trips.ts', () => {
    const bike = calculatePricingEstimate({
      days: 1,
      travellersCount: 2,
      destination: 'APS College Somanahalli',
      originCity: 'Subramanyapura',
      travelMode: 'bike',
      routeDistanceKm: 16.98,
      vehicleMileageKmpl: 45,
      fuelPriceInr: 102,
      preferences: 'Heritage landmarks, local food',
      includeParking: true,
    });
    expect(bike.entry_fees_inr).toBe(0);
    expect(bike.local_transport_inr).toBe(0);
    expect(bike.food_inr).toBe(300);
    expect(bike.intercity_travel_inr).toBe(77);
    expect(bike.parking_inr).toBe(30);
    expect(bike.total_estimated_inr).toBe(407);

    const car = calculatePricingEstimate({
      days: 1,
      travellersCount: 2,
      destination: 'APS College Somanahalli',
      originCity: 'Subramanyapura',
      travelMode: 'car',
      routeDistanceKm: 16.98,
      vehicleMileageKmpl: 15,
      fuelPriceInr: 102,
      preferences: '5-star luxury resort',
    });
    expect(car.intercity_travel_inr).toBe(231);
    expect(car.food_inr).toBe(300);

    const attraction = calculatePricingEstimate({
      days: 1,
      travellersCount: 2,
      destination: 'Lalbagh Botanical Garden',
      originCity: 'Subramanyapura',
      travelMode: 'car',
      routeDistanceKm: 12,
    });
    expect(attraction.entry_fees_inr).toBeGreaterThan(0);
  });

  it('lights up step 5 progress badge when route exists and highlights first incomplete step', () => {
    const states = getStepBadgeStates({
      originCity: 'Bengaluru',
      destination: 'Mysuru',
      hasRoute: true,
      title: '',
    });
    expect(states).toEqual([true, true, true, true, true, true]);

    const partial = getStepBadgeStates({
      originCity: 'Bengaluru',
      destination: '',
      hasRoute: false,
      title: 'Weekend Trip',
    });
    expect(partial).toEqual([true, true, false, false, false, true]);
  });

  it('requires saving recovery codes before continuing in VerifyOTP', async () => {
    sessionStorage.setItem('raahi_setup_token', 'setup-tok');
    const initSpy = vi.spyOn(authService, 'init2faSetup').mockResolvedValue({
      secret: 'JBSWY3DPEHPK3PXP',
      otpauth_uri: 'otpauth://totp/RAAHI:test@raahi.in?secret=JBSWY3DPEHPK3PXP',
      qr_code_data_url: 'data:image/png;base64,iVBORw0KGgo=',
      issuer: 'RAAHI',
      account_name: 'test@raahi.in',
    });
    const verifySpy = vi.spyOn(authService, 'verify2faSetup').mockResolvedValue({
      totp_enabled: true,
      recovery_codes: ['AAAA-1111', 'BBBB-2222'],
      access_token: 'acc-tok',
      user: {
        id: 1,
        full_name: 'Test User',
        email: 'test@raahi.in',
        country_code: 'IN',
        locale: 'en-IN',
        timezone: 'Asia/Kolkata',
        currency: 'INR',
        totp_enabled: true,
        created_at: new Date().toISOString(),
      },
      message: 'Enabled',
    });

    render(
      <MemoryRouter initialEntries={['/verify-otp?mode=setup']}>
        <AuthProvider>
          <VerifyOTP />
        </AuthProvider>
      </MemoryRouter>
    );

    const codeInput = await screen.findByLabelText(/6-digit verification code/i);
    fireEvent.change(codeInput, { target: { value: '123456' } });
    fireEvent.submit(codeInput.closest('form')!);

    await waitFor(() => expect(screen.getByText('AAAA-1111')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Download codes \(\.txt\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy all/i })).toBeInTheDocument();

    const continueBtn = screen.getByRole('button', { name: /Continue to Dashboard/i });
    expect(continueBtn).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/I have saved these codes/i));
    expect(continueBtn).not.toBeDisabled();

    sessionStorage.removeItem('raahi_setup_token');
    initSpy.mockRestore();
    verifySpy.mockRestore();
  });
});
