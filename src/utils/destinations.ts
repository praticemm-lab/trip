import { DestinationCatalogItem, PlaceCategory } from '@/types';

export interface GlobeWaypoint {
  name: string;
  region: string;
  lat: number;
  lon: number;
}

export const INDIA_WAYPOINTS: GlobeWaypoint[] = [
  { name: 'Manali', region: 'Himachal Pradesh', lat: 32.2432, lon: 77.1892 },
  { name: 'Jaipur', region: 'Rajasthan', lat: 26.9124, lon: 75.7873 },
  { name: 'Goa', region: 'Goa', lat: 15.2993, lon: 74.124 },
  { name: 'Hampi', region: 'Karnataka', lat: 15.335, lon: 76.46 },
  { name: 'Coorg', region: 'Karnataka', lat: 12.3375, lon: 75.8069 },
  { name: 'Alleppey', region: 'Kerala', lat: 9.4981, lon: 76.3388 },
];

export interface ExplorePlaceItem {
  id: string;
  name: string;
  state: string;
  type: 'Mountains' | 'Beaches' | 'Heritage' | 'Nature';
  highlights: string[];
  goodTime: string;
  suggestedDays: number;
  estimatedBudgetInr: number;
  latitude: number;
  longitude: number;
  summary: string;
  imageUrl: string;
}

export const EXPLORE_PLACES: ExplorePlaceItem[] = [
  {
    id: 'manali',
    name: 'Manali',
    state: 'Himachal Pradesh',
    type: 'Mountains',
    highlights: ['Solang Valley', 'Hadimba Temple', 'Old Manali'],
    goodTime: 'Mar to Jun; Dec to Feb for snow',
    suggestedDays: 4,
    estimatedBudgetInr: 19500,
    latitude: 32.2432,
    longitude: 77.1892,
    summary:
      'High-altitude cedar forests, snow-dusted mountain passes, wooden temples, and quiet riverside cafes in Old Manali.',
    imageUrl:
      'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'alleppey',
    name: 'Alleppey',
    state: 'Kerala',
    type: 'Nature',
    highlights: ['Backwaters', 'Houseboats', 'Beach'],
    goodTime: 'Nov to Feb',
    suggestedDays: 2,
    estimatedBudgetInr: 14000,
    latitude: 9.4981,
    longitude: 76.3388,
    summary:
      'Palm-fringed backwater canals, traditional kettuvallam houseboats, village ferries, and quiet Arabian Sea sunsets.',
    imageUrl:
      'https://images.unsplash.com/photo-1602216056096-3b40cc0c9944?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'jaipur',
    name: 'Jaipur',
    state: 'Rajasthan',
    type: 'Heritage',
    highlights: ['Amber Fort', 'Hawa Mahal', 'City Palace'],
    goodTime: 'Oct to Mar',
    suggestedDays: 3,
    estimatedBudgetInr: 16500,
    latitude: 26.9124,
    longitude: 75.7873,
    summary:
      'Sandstone hill forts, astronomical observatories, painted courtyards, and bustling spice and textile bazaars.',
    imageUrl:
      'https://images.unsplash.com/photo-1477587458883-47145ed94245?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'goa',
    name: 'Goa',
    state: 'Goa',
    type: 'Beaches',
    highlights: ['Beaches', 'Fort Aguada', 'Old Goa churches'],
    goodTime: 'Nov to Feb',
    suggestedDays: 4,
    estimatedBudgetInr: 20000,
    latitude: 15.2993,
    longitude: 74.124,
    summary:
      'Laterite sea forts, quiet southern coves, Portuguese-era churches in Old Goa, and coastal seafood shacks.',
    imageUrl:
      'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'hampi',
    name: 'Hampi',
    state: 'Karnataka',
    type: 'Heritage',
    highlights: ['Virupaksha Temple', 'Vittala Temple', 'Boulder views'],
    goodTime: 'Oct to Feb',
    suggestedDays: 2,
    estimatedBudgetInr: 11500,
    latitude: 15.335,
    longitude: 76.46,
    summary:
      'Granite boulder ridges cradling Vijayanagara stone chariots, riverside shrines, and sunset viewpoints above the Tungabhadra.',
    imageUrl:
      'https://images.unsplash.com/photo-1600100397608-f010f423b971?auto=format&fit=crop&w=1200&q=80',
  },
  {
    id: 'coorg',
    name: 'Coorg',
    state: 'Karnataka',
    type: 'Nature',
    highlights: ['Coffee estates', 'Abbey Falls', "Raja's Seat"],
    goodTime: 'Oct to Mar',
    suggestedDays: 2,
    estimatedBudgetInr: 13000,
    latitude: 12.3375,
    longitude: 75.8069,
    summary:
      'Misty Western Ghats coffee plantations, cascading woodland waterfalls, and sweeping valley overlooks at dawn.',
    imageUrl:
      'https://images.unsplash.com/photo-1593693397690-362cb9666fc2?auto=format&fit=crop&w=1200&q=80',
  },
];

// Keep compatibility alias for Dashboard suggested circuits
export const INDIA_DESTINATIONS: DestinationCatalogItem[] = EXPLORE_PLACES.map((p) => ({
  id: p.id,
  name: p.name,
  state: p.state,
  region: 'India',
  category: p.type === 'Mountains' ? 'Hills' : p.type === 'Beaches' ? 'Coastal' : p.type === 'Heritage' ? 'Heritage' : 'Culinary',
  bestMonths: p.goodTime,
  suggestedDays: p.suggestedDays,
  estimatedBudgetInr: p.estimatedBudgetInr,
  latitude: p.latitude,
  longitude: p.longitude,
  summary: p.summary,
  highlights: p.highlights,
  imageUrl: p.imageUrl,
}));

export interface NearbyCuratedPlace {
  name: string;
  city: string;
  category: PlaceCategory;
  neighborhood: string;
  latitude: number;
  longitude: number;
  description: string;
}

export const CURATED_NEARBY_PLACES: NearbyCuratedPlace[] = [];
