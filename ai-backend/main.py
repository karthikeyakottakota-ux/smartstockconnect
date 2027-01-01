from datetime import datetime, timedelta, timezone
from math import radians, sin, cos, atan2, sqrt
from typing import List, Optional, Dict, Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="SmartStock Connect AI Engine", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class PredictRequest(BaseModel):
    inventory: List[Dict[str, Any]]
    sales: List[Dict[str, Any]]


class DiscountRequest(BaseModel):
    mrp: float
    daysLeft: Optional[int] = None
    excessQuantity: int = 10
    dailyVelocity: float = 1.0


class MatchRequest(BaseModel):
    offers: List[Dict[str, Any]]
    requirements: List[Dict[str, Any]] = []
    predictions: List[Dict[str, Any]] = []
    buyerShop: Dict[str, Any] = {}


def haversine_km(lat1, lng1, lat2, lng2):
    if None in (lat1, lng1, lat2, lng2):
        return None
    r = 6371.0
    d_lat = radians(lat2 - lat1)
    d_lng = radians(lng2 - lng1)
    a = sin(d_lat / 2) ** 2 + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lng / 2) ** 2
    return round(r * 2 * atan2(sqrt(a), sqrt(1 - a)), 1)


@app.get("/health")
def health():
    return {"status": "ok", "engine": "smartstock-fastapi"}


@app.post("/predict-demand")
def predict_demand(req: PredictRequest):
    cutoff = datetime.now(timezone.utc) - timedelta(days=14)
    by_item: Dict[str, Dict[str, Any]] = {}

    for sale in req.sales:
        ts_raw = sale.get("createdAt")
        if not ts_raw:
            continue
        try:
            ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
        except ValueError:
            continue
        if ts < cutoff:
            continue
        day_key = ts.date().isoformat()
        for line in sale.get("items", []):
            item_id = line.get("itemId")
            if not item_id:
                continue
            bucket = by_item.setdefault(item_id, {"units": 0, "days": set()})
            bucket["units"] += int(line.get("quantity", 0))
            bucket["days"].add(day_key)

    predictions = []
    for item in req.inventory:
        item_id = item.get("id")
        qty = int(item.get("quantity", 0))
        stats = by_item.get(item_id, {"units": 0, "days": set()})
        active_days = len(stats["days"])
        units = stats["units"]

        if active_days < 3 or units < 3:
            predictions.append(
                {
                    "itemId": item_id,
                    "name": item.get("name", ""),
                    "category": item.get("category", "General"),
                    "currentStock": qty,
                    "dailyVelocity": None,
                    "daysUntilStockout": None,
                    "recommendedRestock": 0,
                    "status": "insufficient_data",
                    "confidence": "Low (insufficient history)",
                    "explanation": (
                        f"Only {units} unit(s) sold across {active_days} day(s) in the last 14 days. "
                        "At least 3 distinct sale days are needed for an honest forecast."
                    ),
                }
            )
            continue

        velocity = round(units / 14.0, 2)
        days_left = int(qty // velocity) if velocity > 0 else 999
        target = int((velocity * 14) + 0.999)
        restock = max(0, target - qty)

        if days_left <= 4:
            status = "critical"
        elif days_left <= 10:
            status = "reorder_soon"
        elif qty > target * 1.4:
            status = "overstock"
        else:
            status = "healthy"

        predictions.append(
            {
                "itemId": item_id,
                "name": item.get("name", ""),
                "category": item.get("category", "General"),
                "currentStock": qty,
                "dailyVelocity": velocity,
                "daysUntilStockout": days_left,
                "recommendedRestock": restock,
                "status": status,
                "confidence": "High" if active_days >= 7 else "Medium",
                "explanation": f"Selling ~{velocity}/day ({units} units in 14d). Est. cover: {days_left} day(s).",
            }
        )

    return {"predictions": predictions}


@app.post("/suggest-discount")
def suggest_discount(req: DiscountRequest):
    if req.daysLeft is not None and req.daysLeft <= 0:
        return {
            "blocked": True,
            "discountPercent": 0,
            "suggestedPrice": 0,
            "reason": "Expired items are strictly blocked from the SmartStock Connect marketplace.",
        }

    discount = 10
    if req.daysLeft is not None:
        if req.daysLeft <= 3:
            discount += 30
        elif req.daysLeft <= 7:
            discount += 22
        elif req.daysLeft <= 15:
            discount += 14
        elif req.daysLeft <= 45:
            discount += 8

    if req.excessQuantity >= 40:
        discount += 6
    elif req.excessQuantity >= 20:
        discount += 3

    if req.dailyVelocity < 1:
        discount += 5

    discount = max(10, min(60, discount))
    price = max(1, round(req.mrp * (1 - discount / 100.0)))
    return {
        "blocked": False,
        "discountPercent": discount,
        "suggestedPrice": price,
        "reason": f"Shelf life: {req.daysLeft}d, excess qty: {req.excessQuantity}, velocity: {req.dailyVelocity}/day.",
    }


@app.post("/match-offers")
def match_offers(req: MatchRequest):
    needs = [
        {
            "name": r.get("productName", "").lower(),
            "maxPrice": float(r.get("maxUnitPrice") or 1e9),
            "source": "Watchlist",
        }
        for r in req.requirements
    ]
    for p in req.predictions:
        if p.get("status") in ("critical", "reorder_soon"):
            pname = p.get("name", "").lower()
            if not any(n["name"] == pname for n in needs):
                needs.append(
                    {
                        "name": pname,
                        "maxPrice": 1e9,
                        "source": f"AI Stockout ({p.get('daysUntilStockout')}d left)",
                    }
                )

    buyer_uid = req.buyerShop.get("uid")
    matches = []
    for offer in req.offers:
        if offer.get("status") != "active" or offer.get("remainingQuantity", 0) <= 0:
            continue
        if offer.get("sellerUid") == buyer_uid:
            continue
        oname = offer.get("productName", "").lower()
        hit = next((n for n in needs if n["name"] in oname or oname.split(" ")[0] in n["name"]), None)
        if not hit:
            continue

        dist = haversine_km(
            req.buyerShop.get("lat"),
            req.buyerShop.get("lng"),
            offer.get("lat"),
            offer.get("lng"),
        )
        score = min(
            99,
            round(
                52
                + min(25, float(offer.get("discountPercent", 0)) * 0.8)
                + (max(0, 15 - dist * 1.2) if dist is not None else 6)
                + (7 if float(offer.get("discountedPrice", 0)) <= hit["maxPrice"] else 0)
            ),
        )
        matches.append(
            {
                "offerId": offer.get("id"),
                "productName": offer.get("productName"),
                "sellerName": offer.get("sellerName"),
                "discountedPrice": offer.get("discountedPrice"),
                "discountPercent": offer.get("discountPercent"),
                "distanceKm": dist,
                "score": score,
                "reason": f"Matched {hit['source']} • {offer.get('discountPercent')}% off • {dist or 'local'} km away",
            }
        )

    matches.sort(key=lambda m: m["score"], reverse=True)
    return {"matches": matches}
