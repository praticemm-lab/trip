import { GoogleGenAI, Type } from '@google/genai';
import { geocodePlaceAccurate } from './locations';
import { config } from './security';
import { PlaceCategory } from './store';

const FOOD_KEYWORDS = [
  'cafe',
  'coffee',
  'restaurant',
  'dhaba',
  'bistro',
  'bakery',
  'tiffin',
  'mishthan',
  'chai',
  'kitchen',
  'hotel',
  'dosa',
  'biryani',
];
const MUSEUM_KEYWORDS = ['museum', 'gallery', 'palace', 'planetarium', 'observatory', 'memorial', 'heritage', 'haveli', 'mahal'];
const NATURE_KEYWORDS = ['garden', 'park', 'lake', 'hill', 'beach', 'falls', 'valley', 'ghat', 'tea estate', 'island', 'river'];
const MARKET_KEYWORDS = ['bazaar', 'market', 'chowk', 'street', 'haat', 'emporium', 'mall'];

function classifyCategory(name: string): PlaceCategory {
  const lower = name.toLowerCase();
  if (FOOD_KEYWORDS.some((k) => lower.includes(k))) return 'Food';
  if (MUSEUM_KEYWORDS.some((k) => lower.includes(k))) return 'Museum';
  if (NATURE_KEYWORDS.some((k) => lower.includes(k))) return 'Nature';
  if (MARKET_KEYWORDS.some((k) => lower.includes(k))) return 'Market';
  return 'Landmark';
}

export async function extractPlacesFromImage(
  imageBuffer: Buffer,
  mimeType: string,
  destination: string
): Promise<{
  engine: string;
  candidates: Array<{
    name: string;
    category: PlaceCategory;
    confidence: number;
    raw_line: string;
    verified_address: string | null;
    latitude: number | null;
    longitude: number | null;
  }>;
  raw_text_lines: string[];
  note: string | null;
}> {
  const apiKey = config.geminiApiKey || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      engine: 'OCR unavailable',
      candidates: [],
      raw_text_lines: [],
      note: 'GEMINI_API_KEY is not configured for screenshot text & landmark extraction.',
    };
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const prompt =
      `You are a travel assistant for India (trip destination: ${destination}).\n` +
      `Inspect this image. If it contains text listing places, extract the place names. ` +
      `If it is a photograph of a famous landmark, monument, building, park, temple, or tourist spot ` +
      `(with or without text), identify the exact real place name.\n` +
      `Return up to 6 places.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: mimeType || 'image/png',
              data: imageBuffer.toString('base64'),
            },
          },
          { text: prompt },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              category: { type: Type.STRING },
              confidence: { type: Type.NUMBER },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '[]').trim()) as Array<{
      name?: string;
      category?: string;
      confidence?: number;
    }>;
    if (!Array.isArray(parsed)) {
      return {
        engine: 'Gemini Vision (Landmark & Text Recognition)',
        candidates: [],
        raw_text_lines: [],
        note: 'No readable places were identified in this image.',
      };
    }

    const candidates: Array<{
      name: string;
      category: PlaceCategory;
      confidence: number;
      raw_line: string;
      verified_address: string | null;
      latitude: number | null;
      longitude: number | null;
    }> = [];
    const seen = new Set<string>();

    for (const entry of parsed.slice(0, 6)) {
      const name = String(entry.name || '').trim();
      if (name.length < 3 || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());

      const validCats: PlaceCategory[] = ['Landmark', 'Food', 'Museum', 'Nature', 'Market'];
      const cat: PlaceCategory = validCats.includes(entry.category as PlaceCategory)
        ? (entry.category as PlaceCategory)
        : classifyCategory(name);
      const conf = Math.max(0.1, Math.min(1.0, Number(entry.confidence || 0.85)));
      const verified = await geocodePlaceAccurate(name, destination);

      candidates.push({
        name,
        category: cat,
        confidence: Math.round(conf * 100) / 100,
        raw_line: name,
        verified_address: verified ? verified[2] : null,
        latitude: verified ? verified[0] : null,
        longitude: verified ? verified[1] : null,
      });
    }

    return {
      engine: 'Gemini Vision (Landmark & Text Recognition)',
      candidates,
      raw_text_lines: candidates.map((c) => c.name),
      note: candidates.length === 0 ? 'No readable places were found in this image.' : null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const quotaHit = message.includes('429') || message.toLowerCase().includes('quota');
    return {
      engine: 'Gemini Vision (Landmark & Text Recognition)',
      candidates: [],
      raw_text_lines: [],
      note: quotaHit
        ? 'AI screenshot place extraction is temporarily unavailable due to Gemini API quota limits.'
        : 'Could not extract places from this image right now.',
    };
  }
}
