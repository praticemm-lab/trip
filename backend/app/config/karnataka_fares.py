import math

KARNATAKA_FARES = {
    "lastUpdated": "12 Dec 2026",
    "bmtc": {
        "effectiveDate": "2026-11-04",
        "cityMaxKm": 30,
        "ordinary": {
            "minFare": 10,
            "stageStepKm": 2,
            "stageIncrement": 8,
            "maxFare": 45,
        },
        "acVajraMaxFare": 90,
        "vayuVajraMaxFare": 425,
    },
    "ksrtc": {
        "effectiveDate": "2026-11-04",
        "minFare": 20,
        "expressPerKm": 1.4,
    },
    "metro": {
        "activeFareVersion": "feb_2025",
        "versions": {
            "feb_2025": [
                {"maxKm": 2, "fare": 10},
                {"maxKm": 4, "fare": 20},
                {"maxKm": 6, "fare": 30},
                {"maxKm": 8, "fare": 40},
                {"maxKm": 10, "fare": 50},
                {"maxKm": 15, "fare": 60},
                {"maxKm": 20, "fare": 70},
                {"maxKm": 25, "fare": 80},
                {"maxKm": float("inf"), "fare": 90},
            ],
            "feb_2026_proposed": [
                {"maxKm": 2, "fare": 11},
                {"maxKm": 4, "fare": 21},
                {"maxKm": 6, "fare": 32},
                {"maxKm": 8, "fare": 42},
                {"maxKm": 10, "fare": 53},
                {"maxKm": 15, "fare": 63},
                {"maxKm": 20, "fare": 74},
                {"maxKm": 25, "fare": 84},
                {"maxKm": float("inf"), "fare": 95},
            ],
        },
    },
}


def estimate_public_transport_fare_per_person(distance_km: float) -> tuple[int, bool]:
    dist = max(0.0, float(distance_km))
    bmtc = KARNATAKA_FARES["bmtc"]
    if dist <= bmtc["cityMaxKm"]:
        ord_cfg = bmtc["ordinary"]
        extra_stages = max(0, math.ceil((dist - ord_cfg["stageStepKm"]) / ord_cfg["stageStepKm"]))
        return min(ord_cfg["maxFare"], ord_cfg["minFare"] + extra_stages * ord_cfg["stageIncrement"]), True
    ksrtc = KARNATAKA_FARES["ksrtc"]
    return max(ksrtc["minFare"], round(dist * ksrtc["expressPerKm"])), False


def estimate_metro_fare_per_person(distance_km: float, version: str | None = None) -> int:
    active = version or KARNATAKA_FARES["metro"]["activeFareVersion"]
    slabs = KARNATAKA_FARES["metro"]["versions"][active]
    dist = max(0.0, float(distance_km))
    for slab in slabs:
        if dist <= slab["maxKm"]:
            return int(slab["fare"])
    return int(slabs[-1]["fare"])
