import io
import logging
import re
from typing import List

import numpy as np
from PIL import Image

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
    return candidates


def extract_places_from_image(image_bytes: bytes, filename: str, destination: str) -> dict:
    """Extract readable place names from an uploaded travel screenshot using RapidOCR (ONNX PaddleOCR)."""
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    img_np = np.array(img)

    raw_lines: list[tuple[str, float]] = []
    engine_name = "RapidOCR (PaddleOCR ONNX)"

    if settings.ENABLE_PADDLEOCR:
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
    return {
        "engine": engine_name,
        "candidates": candidates,
        "raw_text_lines": [line for line, _ in raw_lines],
    }
