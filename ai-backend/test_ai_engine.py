from datetime import datetime, timedelta, timezone
from main import predict_demand, suggest_discount, PredictRequest, DiscountRequest


def test_predict_insufficient_data():
    req = PredictRequest(
        inventory=[{"id": "a", "name": "New Oil", "quantity": 10}],
        sales=[],
    )
    res = predict_demand(req)
    assert res["predictions"][0]["status"] == "insufficient_data"


def test_predict_sufficient_data():
    now = datetime.now(timezone.utc)
    sales = [
        {
            "createdAt": (now - timedelta(days=d)).isoformat(),
            "items": [{"itemId": "m", "quantity": 5}],
        }
        for d in range(1, 6)
    ]
    req = PredictRequest(
        inventory=[{"id": "m", "name": "Milk", "quantity": 4}],
        sales=sales,
    )
    res = predict_demand(req)
    assert res["predictions"][0]["status"] == "critical"
    assert res["predictions"][0]["recommendedRestock"] > 0


def test_discount_blocks_expired():
    res = suggest_discount(DiscountRequest(mrp=100, daysLeft=0, excessQuantity=20))
    assert res["blocked"] is True
    assert res["suggestedPrice"] == 0


def test_discount_valid_item():
    res = suggest_discount(DiscountRequest(mrp=100, daysLeft=3, excessQuantity=25, dailyVelocity=0.5))
    assert res["blocked"] is False
    assert 10 <= res["discountPercent"] <= 60
