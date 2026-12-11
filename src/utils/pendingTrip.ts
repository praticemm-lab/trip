const PENDING_TRIP_KEY = 'raahi_pending_trip';

export interface PendingTripSelection {
  destination: string;
  days?: number;
}

export function savePendingTrip(selection: PendingTripSelection): void {
  if (!selection.destination.trim()) return;
  sessionStorage.setItem(PENDING_TRIP_KEY, JSON.stringify(selection));
}

export function getPendingTrip(): PendingTripSelection | null {
  const raw = sessionStorage.getItem(PENDING_TRIP_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as PendingTripSelection;
    return parsed.destination ? parsed : null;
  } catch {
    return null;
  }
}

export function consumePendingTrip(): PendingTripSelection | null {
  const item = getPendingTrip();
  if (item) {
    sessionStorage.removeItem(PENDING_TRIP_KEY);
  }
  return item;
}

export function getPostLoginDestinationPath(): string {
  const pending = consumePendingTrip();
  if (pending) {
    const params = new URLSearchParams({ destination: pending.destination });
    if (pending.days) params.set('days', String(pending.days));
    return `/trips/new?${params.toString()}`;
  }
  return '/dashboard';
}
