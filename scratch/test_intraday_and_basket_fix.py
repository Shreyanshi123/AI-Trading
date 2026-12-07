import sys
import json
import requests

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BASE_URL = "http://127.0.0.1:8000"

def test_intraday_and_basket():
    print("=== Testing Intraday Desk and Basket Fixes ===")

    # 1. Test Intraday Desk
    print("\n1. GET /api/v1/intraday/desk")
    res = requests.get(f"{BASE_URL}/api/v1/intraday/desk", timeout=5)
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
        print(f"    - {s['name']} ({s['ticker']}): Entry {s['entry']}, SL {s['stop_loss']}, TGT {s['target']}, VWAP: {s['vwap_status']}")
    assert len(morning_calls) >= 3, "Expected at least 3 CNBC morning calls"
    assert len(scalps) >= 3, "Expected at least 3 intraday scalps"

    # 2. Test Smart Basket with 5,000 budget
    print("\n2. POST /api/v1/baskets/generate with budget=5000 and strategy='all_cap_diversified'")
    payload = {
        "strategy": "all_cap_diversified",
        "amount": 5000,
        "horizon": "2_year"
    }
    res = requests.post(f"{BASE_URL}/api/v1/baskets/generate", json=payload, timeout=5)
    assert res.status_code == 200, f"Failed: {res.text}"
    basket = res.json()
    print("  Basket Title:", basket.get("title"))
    print(f"  Budget: ₹{basket.get('user_budget')}")
    print(f"  Invested: ₹{basket.get('total_invested')}")
    print(f"  Cash Reserve: ₹{basket.get('cash_reserve')}")
    print(f"  Allocations ({len(basket.get('allocations', []))} assets):")
    for a in basket.get("allocations", []):
        print(f"    - {a['name']} ({a['ticker']}): {a['est_units']} shares @ ₹{a['est_price']} = ₹{a['invested_amount']} ({a['market_cap']})")
    assert basket.get("user_budget") == 5000, f"Expected 5000, got {basket.get('user_budget')}"
    assert basket.get("total_invested") <= 5000, "Invested amount exceeded 5000!"
    assert len(basket.get("allocations", [])) >= 3, "Expected multi-asset diversification"

    # 3. Test Screenshot Bug Reproduction (passing '5000' as strategy string)
    print("\n3. Testing Screenshot Bug Fix: Passing '5000' as strategy string")
    payload_bug = {
        "strategy": "5000",
        "amount": 5000,
        "horizon": "2_year"
    }
    res = requests.post(f"{BASE_URL}/api/v1/baskets/generate", json=payload_bug, timeout=5)
    assert res.status_code == 200, f"Failed: {res.text}"
    basket_bug = res.json()
    print("  Sanitized Basket Title:", basket_bug.get("title"))
    print("  Budget:", basket_bug.get("user_budget"))
    print("  Total Invested:", basket_bug.get("total_invested"))
    assert "50000" not in str(basket_bug.get("user_budget")), "Bug not fixed: still defaulting to 50000!"
    assert basket_bug.get("user_budget") == 5000

    print("\nALL INTRADAY AND BASKET FIX VERIFICATIONS PASSED 100%!")

if __name__ == "__main__":
    test_intraday_and_basket()
