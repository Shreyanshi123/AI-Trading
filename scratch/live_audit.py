import sys
import json
import time
import sqlite3
import requests

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BASE = "http://127.0.0.1:8000"

def check():
    print("0. Frontend HTTP check:", requests.get("http://localhost:3000", timeout=10).status_code)
    print("1. Backend health check:", requests.get(f"{BASE}/", timeout=5).status_code)

    uname = f"audit_user_{int(time.time())}"
    pw = "TestPass123!"
    reg = requests.post(f"{BASE}/api/v1/auth/register", json={"username": uname, "password": pw, "initial_capital": 25000}, timeout=5)
    assert reg.status_code == 200, reg.text
    user_id = reg.json()["user"]["id"]
    print("2a. Register:", reg.status_code, reg.json()["user"])

    login = requests.post(f"{BASE}/api/v1/auth/login", json={"username": uname, "password": pw}, timeout=5)
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print("2b. Login:", login.status_code, "JWT received")

    pf = requests.get(f"{BASE}/api/v1/portfolio", headers=headers, timeout=10)
    assert pf.status_code == 200
    print("3. Portfolio cash:", pf.status_code, pf.json()["cash_balance"])

    cap = requests.post(f"{BASE}/api/v1/portfolio/capital", headers=headers, json={"amount": 75000}, timeout=10)
    assert cap.status_code == 200
    print("4. Update capital:", cap.status_code, cap.json()["portfolio"]["cash_balance"])

    chart_tcs = requests.get(f"{BASE}/api/v1/chart/TCS.NS", timeout=10)
    assert chart_tcs.status_code == 200 and len(chart_tcs.json()["history"]) > 0
    print("5a. Chart TCS.NS:", chart_tcs.status_code, len(chart_tcs.json()["history"]), "points")

    chart_tmpv = requests.get(f"{BASE}/api/v1/chart/TMPV.NS", timeout=10)
    assert chart_tmpv.status_code == 200 and len(chart_tmpv.json()["history"]) > 0
    print("5b. Chart TMPV.NS:", chart_tmpv.status_code, len(chart_tmpv.json()["history"]), "points, latest:", chart_tmpv.json()["history"][-1])

    scan = requests.get(f"{BASE}/api/v1/scanner/signals?refresh=true", timeout=20)
    assert scan.status_code == 200
    print("6. Scanner signals:", scan.status_code, len(scan.json()["signals"]), "universe:", scan.json()["universe_size"])

    pulse = requests.get(f"{BASE}/api/v1/broadcast/daily-pulse", timeout=10)
    assert pulse.status_code == 200
    print("7. Broadcast pulse:", pulse.status_code, len(pulse.json()["anchor_consensus"]), "shows")

    desk = requests.get(f"{BASE}/api/v1/intraday/desk", timeout=5)
    assert desk.status_code == 200
    print("8. Intraday desk:", desk.status_code, len(desk.json()["top_intraday_scalps"]), "scalps, first CNBC call:", desk.json()["cnbc_morning_calls"][0]["ticker"])

    bsk = requests.post(f"{BASE}/api/v1/baskets/generate", json={"strategy": "all_cap_diversified", "amount": 5000, "horizon": "2_year"}, timeout=10)
    assert bsk.status_code == 200
    print("9a. Basket 5000:", bsk.status_code, "budget:", bsk.json()["user_budget"], "invested:", bsk.json()["total_invested"], "assets:", len(bsk.json()["allocations"]))

    dep = requests.post(f"{BASE}/api/v1/baskets/deploy", headers=headers, json={"title": bsk.json()["title"], "allocations": bsk.json()["allocations"]}, timeout=10)
    assert dep.status_code == 200
    print("9b. Basket deploy:", dep.status_code, "deployed:", dep.json()["deployed_assets_count"], "remaining cash:", dep.json()["remaining_cash"])

    sip_create = requests.post(f"{BASE}/api/v1/sip", headers=headers, json={"ticker": "NIFTYBEES.NS", "amount": 5000, "frequency": "MONTHLY", "horizon": "long_term", "min_confidence": 75}, timeout=5)
    assert sip_create.status_code == 200
    sip_id = sip_create.json()["sip_id"]
    print("10a. SIP create:", sip_create.status_code, "id:", sip_id)

    sip_exec = requests.post(f"{BASE}/api/v1/sip/{sip_id}/execute", headers=headers, timeout=10)
    assert sip_exec.status_code == 200, sip_exec.text
    print("10b. SIP execute:", sip_exec.status_code, "shares:", sip_exec.json()["trade"]["shares"], "executions_count:", sip_exec.json()["sip"]["executions_count"])

    sip_del = requests.delete(f"{BASE}/api/v1/sip/{sip_id}", headers=headers, timeout=5)
    assert sip_del.status_code == 200
    print("10c. SIP delete:", sip_del.status_code)

    print("11. Testing SSE /api/v1/analyze/stream/TCS.NS ...")
    t0 = time.time()
    r = requests.get(f"{BASE}/api/v1/analyze/stream/TCS.NS?token={token}&horizon=2_year&budget=25000", stream=True, timeout=60)
    assert r.status_code == 200
    nodes_seen = []
    decision = None
    for line in r.iter_lines(decode_unicode=True):
        if line and line.startswith("data: "):
            evt = json.loads(line[6:])
            nodes_seen.append(evt.get("node"))
            print(f"   SSE [{round(time.time()-t0, 1)}s] node={evt.get('node')}: {evt.get('detail', '')[:100]}")
            if evt.get("decision"):
                decision = evt["decision"]
    assert decision is not None, f"No decision received! Nodes: {nodes_seen}"
    print(f"   AI Verdict: {decision['action']} | Conf: {decision['confidence_score']} | Risk: {decision['risk_level']} | Shares: {decision.get('suggested_shares')} | Budget INR: {decision.get('suggested_allocation_inr')}")

    # Execute & Sell single stock trade
    buy_res = requests.post(f"{BASE}/api/v1/portfolio/execute", headers=headers, json={
        "ticker": "NIFTYBEES.NS", "action": "BUY", "stop_loss_percentage": 2.0,
        "confidence_score": 85, "rag_policy_applied": "Audit BUY", "budget_inr": 2000
    }, timeout=10)
    assert buy_res.status_code == 200, buy_res.text
    shares_bought = buy_res.json()["trade"]["shares"]
    print("12a. Single BUY NIFTYBEES.NS:", buy_res.status_code, "shares:", shares_bought)

    sell_res = requests.post(f"{BASE}/api/v1/portfolio/execute", headers=headers, json={
        "ticker": "NIFTYBEES.NS", "action": "SELL", "stop_loss_percentage": 0,
        "confidence_score": 85, "rag_policy_applied": "Audit SELL", "shares": shares_bought
    }, timeout=10)
    assert sell_res.status_code == 200, sell_res.text
    print("12b. Single SELL NIFTYBEES.NS:", sell_res.status_code, "realized_pnl:", sell_res.json()["trade"]["realized_pnl"])

    # Cleanup audit user so DB stays clean
    with sqlite3.connect("backend/quantmind_ledger.db") as conn:
        conn.execute("DELETE FROM user_trades WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM user_holdings WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM user_accounts WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM user_sip_bots WHERE user_id = ?", (user_id,))
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
        conn.commit()
    print("\nALL 12 LIVE FEATURE CHECKS PASSED 100%!")

if __name__ == "__main__":
    check()
