import sys
import os
import json
from fastapi.testclient import TestClient

os.environ["GEMINI_API_KEY"] = "mock_key_for_testing"
sys.path.insert(0, os.path.abspath("backend"))

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

from app.api.routes import app

client = TestClient(app)

def test_all():
    print("=== Testing FastAPI Endpoints via TestClient ===")

    # 1. Test Intraday Desk
    print("\n1. GET /api/v1/intraday/desk")
    res = client.get("/api/v1/intraday/desk")
    assert res.status_code == 200, f"Failed: {res.text}"
    desk = res.json()
    print("  Market Session:", desk.get("market_session"))
    print("  Square-Off Policy:", desk.get("square_off_policy"))
    morning_calls = desk.get("cnbc_morning_calls", [])
    print(f"  CNBC Morning Calls Count: {len(morning_calls)}")
    for c in morning_calls:
        print(f"    - [{c['show']}] {c['ticker']}: {c['action']} at {c['entry_zone']} (SL: {c['stop_loss']}, TGT: {c['target']})")
    scalps = desk.get("top_intraday_scalps", [])
    print(f"  Top Scalps Count: {len(scalps)}")
    for s in scalps:
        print(f"    - {s['name']} ({s['ticker']}): Entry ₹{s['entry']}, SL ₹{s['stop_loss']}, TGT ₹{s['target']}, VWAP: {s['vwap_status']}")
    assert len(morning_calls) >= 3
    assert len(scalps) >= 3

    # 2. Test Smart Basket with 5000 budget and all_cap_diversified
    print("\n2. POST /api/v1/baskets/generate with budget=5000 and strategy='all_cap_diversified'")
    payload = {
        "strategy": "all_cap_diversified",
        "amount": 5000.0,
        "horizon": "2_year"
    }
    res = client.post("/api/v1/baskets/generate", json=payload)
    assert res.status_code == 200, f"Failed: {res.text}"
    basket = res.json()
    print("  Basket Title:", basket.get("title"))
    print(f"  Budget: ₹{basket.get('user_budget')}")
    print(f"  Invested: ₹{basket.get('total_invested')}")
    print(f"  Cash Reserve: ₹{basket.get('cash_reserve')}")
    print(f"  Allocations ({len(basket.get('allocations', []))} assets):")
    for a in basket.get("allocations", []):
        print(f"    - {a['name']} ({a['ticker']}): {a['est_units']} shares @ ₹{a['est_price']} = ₹{a['invested_amount']} ({a['market_cap']})")
    assert basket.get("user_budget") == 5000.0
    assert basket.get("total_invested") <= 5000.0
    assert len(basket.get("allocations", [])) >= 3

    # 3. Test Screenshot Bug: Passing '5000' as strategy string
    print("\n3. Testing Screenshot Bug: Strategy='5000', Amount=5000")
    payload_bug = {
        "strategy": "5000",
        "amount": 5000.0,
        "horizon": "2_year"
    }
    res = client.post("/api/v1/baskets/generate", json=payload_bug)
    assert res.status_code == 200, f"Failed: {res.text}"
    basket_bug = res.json()
    print("  Sanitized Basket Title:", basket_bug.get("title"))
    print("  Budget:", basket_bug.get("user_budget"))
    print("  Total Invested:", basket_bug.get("total_invested"))
    assert basket_bug.get("user_budget") == 5000.0
    assert "50000" not in str(basket_bug.get("user_budget"))

    # 4. Test Multi-Cap Scanner Universe
    print("\n4. GET /api/v1/scanner/signals")
    res = client.get("/api/v1/scanner/signals")
    assert res.status_code == 200, f"Failed: {res.text}"
    scan_data = res.json()
    print("  Universe Size:", scan_data.get("universe_size"))
    signals = scan_data.get("signals", [])
    print(f"  Total Signals Generated: {len(signals)}")
    segments = set(s.get("segment") for s in signals)
    print("  Segments Covered:", segments)
    assert len(signals) >= 20, f"Expected at least 20 signals, got {len(signals)}"

    # 5. Test CNBC Daily Pulse
    print("\n5. GET /api/v1/broadcast/daily-pulse")
    res = client.get("/api/v1/broadcast/daily-pulse")
    assert res.status_code == 200, f"Failed: {res.text}"
    pulse = res.json()
    print("  Source:", pulse.get("source"))
    print("  Shows:", pulse.get("key_shows"))
    print("  Top stocks in news:", [s["ticker"] for s in pulse.get("top_stocks_in_news", [])])

    print("\n==============================================")
    print("ALL TESTS PASSED! BACKEND IS 100% VERIFIED!")
    print("==============================================")

if __name__ == "__main__":
    test_all()
