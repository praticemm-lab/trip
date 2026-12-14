export type MetroFareVersion = 'feb_2025' | 'feb_2026_proposed';

export interface MetroFareSlab {
  maxKm: number;
  fare: number;
}

export const KARNATAKA_FARES = {
  lastUpdated: '12 Dec 2026',
  bmtc: {
    effectiveDate: '2026-11-04',
    cityMaxKm: 30,
    ordinary: {
      minFare: 10,
      stageStepKm: 2,
      stageIncrement: 8,
      maxFare: 45,
    },
    acVajraMaxFare: 90,
    vayuVajraMaxFare: 425,
    shaktiNote: 'Free travel (Shakti) available for eligible women on non-luxury government buses.',
  },
  ksrtc: {
    effectiveDate: '2026-11-04',
    minFare: 20,
    expressPerKm: 1.4,
  },
  metro: {
    activeFareVersion: 'feb_2025' as MetroFareVersion,
    smartCardNote: 'Smart card / NCMC users get 10% discount on weekends and national holidays (per BMRCL).',
    versions: {
      feb_2025: [
        { maxKm: 2, fare: 10 },
        { maxKm: 4, fare: 20 },
        { maxKm: 6, fare: 30 },
        { maxKm: 8, fare: 40 },
        { maxKm: 10, fare: 50 },
        { maxKm: 15, fare: 60 },
        { maxKm: 20, fare: 70 },
        { maxKm: 25, fare: 80 },
        { maxKm: Infinity, fare: 90 },
      ] as MetroFareSlab[],
      feb_2026_proposed: [
        { maxKm: 2, fare: 11 },
        { maxKm: 4, fare: 21 },
        { maxKm: 6, fare: 32 },
        { maxKm: 8, fare: 42 },
        { maxKm: 10, fare: 53 },
        { maxKm: 15, fare: 63 },
        { maxKm: 20, fare: 74 },
        { maxKm: 25, fare: 84 },
        { maxKm: Infinity, fare: 95 },
      ] as MetroFareSlab[],
    },
  },
};

export function estimatePublicTransportFarePerPerson(distanceKm: number): {
  oneWayInr: number;
  isCity: boolean;
} {
  const dist = Math.max(0, distanceKm);
  if (dist <= KARNATAKA_FARES.bmtc.cityMaxKm) {
    const { minFare, stageStepKm, stageIncrement, maxFare } = KARNATAKA_FARES.bmtc.ordinary;
    const extraStages = Math.max(0, Math.ceil((dist - stageStepKm) / stageStepKm));
    return {
      oneWayInr: Math.min(maxFare, minFare + extraStages * stageIncrement),
      isCity: true,
    };
  }
  return {
    oneWayInr: Math.max(
      KARNATAKA_FARES.ksrtc.minFare,
      Math.round(dist * KARNATAKA_FARES.ksrtc.expressPerKm)
    ),
    isCity: false,
  };
}

export function estimateMetroFarePerPerson(
  distanceKm: number,
  version: MetroFareVersion = KARNATAKA_FARES.metro.activeFareVersion
): number {
  const slabs = KARNATAKA_FARES.metro.versions[version];
  const dist = Math.max(0, distanceKm);
  for (const slab of slabs) {
    if (dist <= slab.maxKm) return slab.fare;
  }
  return slabs[slabs.length - 1].fare;
}

export function isPointInBengaluru(
  name?: string | null,
  coords?: { lat: number; lon: number } | null
): boolean {
  const text = (name || '').toLowerCase();
  if (text.includes('bengaluru') || text.includes('bangalore') || text.includes('subramanyapura') || text.includes('somanahalli')) {
    return true;
  }
  if (coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lon)) {
    return coords.lat >= 12.75 && coords.lat <= 13.2 && coords.lon >= 77.35 && coords.lon <= 77.85;
  }
  return false;
}
