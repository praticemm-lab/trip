import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthContext';

import { Home } from '@/pages/public/Home';
import { Explore } from '@/pages/public/Explore';
import { Features } from '@/pages/public/Features';
import { About } from '@/pages/public/About';
import { Contact } from '@/pages/public/Contact';
import { PrivacyPolicy } from '@/pages/public/PrivacyPolicy';

import { Register } from '@/pages/auth/Register';
import { Login } from '@/pages/auth/Login';
import { VerifyOTP } from '@/pages/auth/VerifyOTP';

import { Dashboard } from '@/pages/dashboard/Dashboard';
import { MyTrips } from '@/pages/dashboard/MyTrips';
import { CreateTrip } from '@/pages/dashboard/CreateTrip';
import { TripPlanner } from '@/pages/dashboard/TripPlanner';
import { ItineraryView } from '@/pages/dashboard/ItineraryView';
import { TripDetails } from '@/pages/dashboard/TripDetails';
import { NearbyPlaces } from '@/pages/dashboard/NearbyPlaces';
import { Notifications } from '@/pages/dashboard/Notifications';
import { Profile } from '@/pages/dashboard/Profile';
import { Settings } from '@/pages/dashboard/Settings';

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading, networkError, refreshUser } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p className="text-muted">Verifying session...</p>
      </div>
    );
  }
  if (!user && networkError) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px' }}>
        <p className="text-muted">Can&apos;t reach server - retry</p>
        <button type="button" className="btn btn-primary" onClick={() => void refreshUser()}>
          Retry
        </button>
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
};

export const AppRouter: React.FC = () => {
  return (
    <Routes>
      {/* Public Website */}
      <Route path="/" element={<Home />} />
      <Route path="/explore" element={<Explore />} />
      <Route path="/features" element={<Features />} />
      <Route path="/about" element={<About />} />
      <Route path="/contact" element={<Contact />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />

      {/* Authentication */}
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Login />} />
      <Route path="/verify-otp" element={<VerifyOTP />} />

      {/* Authenticated Application */}
      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/trips" element={<ProtectedRoute><MyTrips /></ProtectedRoute>} />
      <Route path="/trips/new" element={<ProtectedRoute><CreateTrip /></ProtectedRoute>} />
      <Route path="/trips/:tripId" element={<ProtectedRoute><TripDetails /></ProtectedRoute>} />
      <Route path="/trips/:tripId/planner" element={<ProtectedRoute><TripPlanner /></ProtectedRoute>} />
      <Route path="/trips/:tripId/itinerary" element={<ProtectedRoute><ItineraryView /></ProtectedRoute>} />
      <Route path="/nearby" element={<ProtectedRoute><NearbyPlaces /></ProtectedRoute>} />
      <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};
