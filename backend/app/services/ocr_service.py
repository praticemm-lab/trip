import io
import json
import logging
import re
from typing import List

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = 40_000_000

from app.config.settings import get_settings
from app.services.location_service import geocode_place_accurate

logger = logging.getLogger(__name__)
settings = get_settings()

FOOD_KEYWORDS = ("cafe", "coffee", "restaurant", "dhaba", "bistro", "bakery", "tiffin", "mishthan", "chai", "kitchen", "hotel", "dosa", "biryani")
MUSEUM_KEYWORDS = ("museum", "gallery", "palace", "planetarium", "observatory", "memorial", "heritage", "haveli", "mahal")
NATURE_KEYWORDS = ("garden", "park", "lake", "hill", "beach", "falls", "valley", "ghat", "tea estate", "island", "river")
MARKET_KEYWORDS = ("bazaar", "market", "chowk", "street", "haat", "emporium", "mall")

NOISE_PATTERNS = re.compile(
    r"^(http|www\.|\d{1,2}:\d{2}|am$|pm$|wifi|lte|4g|5g|battery|\d+%|\d+\s*(km|m|min|hr|rs|inr)$)",
    re.IGNORECASE,
)

_rapid_ocr_instance = None


def _get_rapid_ocr():
    global _rapid_ocr_instance
    if _rapid_ocr_instance is None:
        from rapidocr_onnxruntime import RapidOCR  # type: ignore

        _rapid_ocr_instance = RapidOCR()
    return _rapid_ocr_instance


def _classify_category(name: str) -> str:
    lower = name.lower()
    if any(k in lower for k in FOOD_KEYWORDS):
        return "Food"
    if any(k in lower for k in MUSEUM_KEYWORDS):
        return "Museum"
    if any(k in lower for k in NATURE_KEYWORDS):
        return "Nature"
    if any(k in lower for k in MARKET_KEYWORDS):
        return "Market"
    return "Landmark"


def _filter_candidate_lines(lines: List[tuple[str, float]], destination: str) -> List[dict]:
    seen = set()
    candidates = []
    for raw, score in lines:
        cleaned = re.sub(r"[^A-Za-z0-9\s,'&.-]", " ", raw).strip()
        cleaned = re.sub(r"\s{2,}", " ", cleaned)
        if len(cleaned) < 4 or len(cleaned) > 70:
            continue
        if cleaned.isdigit() or NOISE_PATTERNS.match(cleaned):
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)

        verified = geocode_place_accurate(cleaned, destination)
        candidates.append(
            {
                "name": cleaned,
                "category": _classify_category(cleaned),
                "confidence": round(float(score), 2),
                "raw_line": raw,
                "verified_address": verified[2] if verified else None,
                "latitude": verified[0] if verified else None,
                "longitude": verified[1] if verified else None,
            }
        )
        if len(candidates) >= 10:
            break
    candidates.sort(
        key=lambda c: (1 if c.get("verified_address") else 0, float(c.get("confidence") or 0)),
        reverse=True,
    )
    return candidates


def _extract_with_gemini_vision(img: Image.Image, destination: str) -> tuple[list[dict], str | None]:
    """Identify tourist landmarks or text-based places in a photo/screenshot using Gemini Vision."""
    if not settings.GEMINI_API_KEY:
        return [], "No text found in image, and GEMINI_API_KEY is not configured for photo landmark recognition."
    try:
        import google.generativeai as genai

        genai.configure(api_key=settings.GEMINI_API_KEY)
        model = genai.GenerativeModel("gemini-flash-latest")
        prompt = (
            f"You are a travel assistant for India (trip destination: {destination}).\n"
            "Inspect this image. If it contains text listing places, extract the place names. "
            "If it is a photograph of a famous landmark, monument, building, park, temple, or tourist spot "
            "(with or without text), identify the exact real place name.\n"
            "Return ONLY a JSON array of up to 5 objects with keys: "
            "name (string, exact place name), category (Landmark|Food|Museum|Nature|Market), confidence (float 0..1)."
        )
        response = model.generate_content([prompt, img])
        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:].strip()
        parsed = json.loads(raw)
        if not isinstance(parsed, list):
            return [], None

        candidates: list[dict] = []
        seen: set[str] = set()
        for entry in parsed[:5]:
            name = str(entry.get("name") or "").strip()
            if len(name) < 3 or name.lower() in seen:
                continue
            seen.add(name.lower())
            cat = str(entry.get("category") or _classify_category(name))
            if cat not in ("Landmark", "Food", "Museum", "Nature", "Market"):
                cat = _classify_category(name)
            conf = float(entry.get("confidence") or 0.85)
            verified = geocode_place_accurate(name, destination)
            candidates.append(
                {
                    "name": name,
                    "category": cat,
                    "confidence": round(max(0.1, min(1.0, conf)), 2),
                    "raw_line": name,
                    "verified_address": verified[2] if verified else None,
                    "latitude": verified[0] if verified else None,
                    "longitude": verified[1] if verified else None,
                }
            )
        return candidates, None
    except Exception as exc:
        err_str = str(exc)
        logger.warning("Gemini Vision fallback failed: %s", exc)
        if "429" in err_str or "quota" in err_str.lower():
            return [], (
                "No readable text was found in this photo (OCR extracts text from screenshots). "
                "AI photo landmark recognition is temporarily unavailable because the Gemini API free-tier daily quota (20 req/day) is exhausted."
            )
        return [], "No readable text was found in this image, and AI landmark recognition is temporarily unavailable."


def extract_places_from_image(image_bytes: bytes, filename: str, destination: str) -> dict:
    """Extract places from a travel screenshot (RapidOCR) or identify landmarks in photos (Gemini Vision fallback)."""
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_np = np.array(img)

    raw_lines: list[tuple[str, float]] = []
    engine_name = "RapidOCR (PaddleOCR ONNX)"
    note: str | None = None

    if getattr(settings, "ENABLE_PADDLEOCR", True):
        try:
            ocr = _get_rapid_ocr()
            result, _elapse = ocr(img_np)
            for item in result or []:
                if len(item) >= 3:
                    text_val = str(item[1]).strip()
                    conf = float(item[2]) if item[2] is not None else 0.8
                    if text_val:
                        raw_lines.append((text_val, conf))
        except Exception as exc:
            logger.warning("RapidOCR failed on %s: %s", filename, exc)
            engine_name = "OCR unavailable"

    candidates = _filter_candidate_lines(raw_lines, destination)
    if not candidates:
        vision_candidates, vision_note = _extract_with_gemini_vision(img, destination)
        if vision_candidates:
            candidates = vision_candidates
            engine_name = "Gemini Vision (Landmark & Text Recognition)"
        elif vision_note:
            note = vision_note

    return {
        "engine": engine_name,
        "candidates": candidates,
        "raw_text_lines": [line for line, _ in raw_lines],
        "note": note,
    }
