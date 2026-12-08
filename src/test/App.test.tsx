import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/features/auth/AuthContext';
import { Explore } from '@/pages/public/Explore';
import { Login } from '@/pages/auth/Login';
import { Register } from '@/pages/auth/Register';
import { CreateTrip } from '@/pages/dashboard/CreateTrip';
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

    fireEvent.change(startInput, { target: { value: '2026-12-10' } });
    fireEvent.change(endInput, { target: { value: '2026-12-13' } });
    expect(screen.getByText('4 days')).toBeInTheDocument();

    fireEvent.change(endInput, { target: { value: '2026-12-08' } });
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
});
