"""
Multi-tenant paper-trading ledger for Indian Equities (NSE/BSE).
Scopes all accounts, trades, and holdings by user_id.
Supports user-specified budget allocation, exact whole-share sizing,
safe holding-verified selling, and 1-click Smart Basket portfolio deployment.
"""
import math
import sqlite3
from datetime import datetime
from typing import Any, Dict, List, Optional

from app.config import settings

DB_PATH = settings.DB_PATH

MAX_RISK_PER_TRADE = 0.01      # 1% risk limit per trade
MAX_POSITION_FRACTION = 0.25   # max 25% single-stock concentration
MIN_STOP_LOSS_PCT = 1.0        # stop-loss floor


class PortfolioLedgerDB:
    def __init__(self):
        self._init_db()

    def _get_conn(self):
        conn = sqlite3.connect(DB_PATH, isolation_level=None)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        conn = self._get_conn()
        try:
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS user_accounts (
                    user_id INTEGER PRIMARY KEY,
                    cash_balance REAL NOT NULL,
                    initial_balance REAL NOT NULL,
                    currency TEXT NOT NULL DEFAULT 'INR'
                );
                CREATE TABLE IF NOT EXISTS user_trades (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    timestamp TEXT NOT NULL,
                    ticker TEXT NOT NULL,
                    action TEXT NOT NULL,
                    shares INTEGER NOT NULL,
                    entry_price REAL NOT NULL,
                    total_value REAL NOT NULL,
                    stop_loss_pct REAL,
                    stop_loss_price REAL,
                    confidence_score INTEGER,
                    rag_policy TEXT,
                    realized_pnl REAL,
                    currency TEXT NOT NULL DEFAULT 'INR'
                );
                CREATE INDEX IF NOT EXISTS idx_user_trades_user ON user_trades(user_id, id);
                CREATE TABLE IF NOT EXISTS user_holdings (
                    user_id INTEGER NOT NULL,
                    ticker TEXT NOT NULL,
                    shares INTEGER NOT NULL,
                    avg_cost REAL NOT NULL,
                    stop_loss_price REAL,
                    PRIMARY KEY (user_id, ticker)
                );
            """)
        finally:
            conn.close()

    def _ensure_account(self, conn, user_id: int, initial_capital: Optional[float] = None) -> sqlite3.Row:
        cap = float(initial_capital) if initial_capital and initial_capital > 0 else settings.STARTING_CAPITAL
        conn.execute(
            "INSERT OR IGNORE INTO user_accounts (user_id, cash_balance, initial_balance, currency) "
            "VALUES (?, ?, ?, ?)",
            (user_id, cap, cap, settings.DEFAULT_CURRENCY),
        )
        return conn.execute("SELECT * FROM user_accounts WHERE user_id = ?", (user_id,)).fetchone()

    def update_cash_balance(self, user_id: int, new_balance: float) -> float:
        if new_balance <= 0:
            raise ValueError("Cash balance must be greater than INR 0.")
        conn = self._get_conn()
        try:
            self._ensure_account(conn, user_id)
            conn.execute(
                "UPDATE user_accounts SET cash_balance = ? WHERE user_id = ?",
                (round(new_balance, 2), user_id),
            )
            conn.commit()
            return round(new_balance, 2)
        finally:
            conn.close()

    # ------------------------------------------------------------------ reads

    def get_held_tickers(self, user_id: int) -> list[str]:
        conn = self._get_conn()
        try:
            rows = conn.execute("SELECT ticker FROM user_holdings WHERE user_id = ? AND shares > 0", (user_id,)).fetchall()
            return [r["ticker"] for r in rows]
        finally:
            conn.close()

    def get_portfolio_summary(self, user_id: int, live_prices: Optional[Dict[str, float]] = None) -> Dict[str, Any]:
        live_prices = live_prices or {}
        conn = self._get_conn()
        try:
            acc = self._ensure_account(conn, user_id)
            trades = [dict(r) for r in conn.execute(
                "SELECT * FROM user_trades WHERE user_id = ? ORDER BY id DESC LIMIT 25", (user_id,)
            ).fetchall()]
            holdings_rows = conn.execute(
                "SELECT * FROM user_holdings WHERE user_id = ? AND shares > 0 ORDER BY ticker", (user_id,)
            ).fetchall()
            realized = conn.execute(
                "SELECT COALESCE(SUM(realized_pnl), 0) AS r FROM user_trades WHERE user_id = ?", (user_id,)
            ).fetchone()["r"]
        finally:
            conn.close()

        holdings = []
        invested_cost = 0.0
        market_value = 0.0
        for h in holdings_rows:
            cost = h["shares"] * h["avg_cost"]
            ltp = live_prices.get(h["ticker"])
            mv = h["shares"] * ltp if ltp is not None else cost
            invested_cost += cost
            market_value += mv
            holdings.append({
                "ticker": h["ticker"],
                "shares": h["shares"],
                "avg_cost": round(h["avg_cost"], 2),
                "stop_loss_price": h["stop_loss_price"],
                "ltp": round(ltp, 2) if ltp is not None else round(h["avg_cost"], 2),
                "market_value": round(mv, 2),
                "unrealized_pnl": round(mv - cost, 2),
            })

        cash = acc["cash_balance"]
        return {
            "currency": acc["currency"],
            "cash_balance": round(cash, 2),
            "initial_balance": round(acc["initial_balance"], 2),
            "invested_cost": round(invested_cost, 2),
            "market_value": round(market_value, 2),
            "total_equity": round(cash + market_value, 2),
            "unrealized_pnl": round(market_value - invested_cost, 2),
            "realized_pnl": round(realized, 2),
            "holdings": holdings,
            "trade_count": len(trades),
            "recent_trades": trades,
        }

    # ----------------------------------------------------------------- writes

    def reset_account(self, user_id: int, capital: float) -> None:
        if capital <= 0:
            raise ValueError("Capital must be greater than 0.")
        conn = self._get_conn()
        try:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute("DELETE FROM user_trades WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM user_holdings WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM user_accounts WHERE user_id = ?", (user_id,))
            conn.execute(
                "INSERT INTO user_accounts (user_id, cash_balance, initial_balance, currency) VALUES (?, ?, ?, ?)",
                (user_id, capital, capital, settings.DEFAULT_CURRENCY),
            )
            conn.execute("COMMIT")
        except Exception:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def execute_paper_trade(
        self,
        user_id: int,
        ticker: str,
        action: str,
        current_price: float,
        stop_loss_pct: float,
        confidence_score: int,
        rag_policy: str,
        sell_shares: Optional[int] = None,
        budget_inr: Optional[float] = None,
        exact_shares: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Executes trade sized dynamically to user's specified budget in INR or exact share quantity.
        Enforces whole shares (NSE Cash segment) and verifies held inventory on SELL.
        """
        ticker = ticker.upper()
        action = action.upper()
        if current_price <= 0:
            raise ValueError("Invalid market price.")
        if action not in ("BUY", "SELL"):
            raise ValueError("Only BUY or SELL can be executed. HOLD means no trade.")

        conn = self._get_conn()
        try:
            conn.execute("BEGIN IMMEDIATE")
            acc = self._ensure_account(conn, user_id)
            cash = float(acc["cash_balance"])
            currency = acc["currency"]
            holding = conn.execute(
                "SELECT * FROM user_holdings WHERE user_id = ? AND ticker = ?", (user_id, ticker)
            ).fetchone()

            sl_pct = max(float(stop_loss_pct or 0), MIN_STOP_LOSS_PCT)
            realized_pnl = None

            if action == "BUY":
                if exact_shares and exact_shares > 0:
                    shares = int(exact_shares)
                elif budget_inr and budget_inr > 0:
                    # Size whole shares directly to user's specified trade budget
                    alloc_budget = min(budget_inr, cash)
                    shares = math.floor(alloc_budget / current_price)
                else:
                    # 1% risk position sizing
                    risk_budget = cash * MAX_RISK_PER_TRADE
                    position_value = min(risk_budget / (sl_pct / 100.0), cash * MAX_POSITION_FRACTION)
                    shares = math.floor(position_value / current_price)

                if shares < 1:
                    raise ValueError(
                        f"Position too small: Allocated capital allows 0 shares of {ticker} "
                        f"at ₹{current_price:,.2f}. Increase trade budget."
                    )
                
                total_value = round(shares * current_price, 2)
                if total_value > cash:
                    raise ValueError(f"Insufficient cash balance (₹{cash:,.2f}) for trade value (₹{total_value:,.2f}).")
                
                stop_loss_price = round(current_price * (1 - sl_pct / 100.0), 2)

                if holding and holding["shares"] > 0:
                    new_shares = holding["shares"] + shares
                    new_avg = (holding["shares"] * holding["avg_cost"] + total_value) / new_shares
                    conn.execute(
                        "UPDATE user_holdings SET shares = ?, avg_cost = ?, stop_loss_price = ? "
                        "WHERE user_id = ? AND ticker = ?",
                        (new_shares, new_avg, stop_loss_price, user_id, ticker),
                    )
                else:
                    conn.execute(
                        "INSERT OR REPLACE INTO user_holdings (user_id, ticker, shares, avg_cost, stop_loss_price) "
                        "VALUES (?, ?, ?, ?, ?)",
                        (user_id, ticker, shares, current_price, stop_loss_price),
                    )
                new_cash = cash - total_value

            else:  # SELL
                if not holding or holding["shares"] <= 0:
                    raise ValueError(f"You don't hold any {ticker}. Short selling is not permitted on Cash desk.")
                held = holding["shares"]
                shares = held if sell_shares is None else int(sell_shares)
                if shares < 1 or shares > held:
                    raise ValueError(f"You can sell between 1 and {held} shares of {ticker}.")
                total_value = round(shares * current_price, 2)
                realized_pnl = round((current_price - holding["avg_cost"]) * shares, 2)
                stop_loss_price = None

                if shares == held:
                    conn.execute("DELETE FROM user_holdings WHERE user_id = ? AND ticker = ?", (user_id, ticker))
                else:
                    conn.execute(
                        "UPDATE user_holdings SET shares = ? WHERE user_id = ? AND ticker = ?",
                        (held - shares, user_id, ticker),
                    )
                new_cash = cash + total_value

            conn.execute("UPDATE user_accounts SET cash_balance = ? WHERE user_id = ?", (new_cash, user_id))
            
            trade = {
                "user_id": user_id,
                "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "ticker": ticker,
                "action": action,
                "shares": shares,
                "entry_price": round(current_price, 2),
                "total_value": total_value,
                "stop_loss_pct": sl_pct if action == "BUY" else None,
                "stop_loss_price": stop_loss_price,
                "confidence_score": confidence_score,
                "rag_policy": rag_policy,
                "realized_pnl": realized_pnl,
                "currency": currency,
            }
            conn.execute(
                f"INSERT INTO user_trades ({', '.join(trade)}) VALUES ({', '.join('?' * len(trade))})",
                tuple(trade.values()),
            )
            conn.execute("COMMIT")
            return trade
        except Exception:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

    def deploy_basket_allocations(
        self,
        user_id: int,
        allocations: List[Dict[str, Any]],
        basket_title: str = "Smart Basket"
    ) -> Dict[str, Any]:
        """
        1-Click deployment: Buys all whole-unit allocations of a dynamically generated Smart Basket
        in a single atomic transaction.
        """
        conn = self._get_conn()
        try:
            conn.execute("BEGIN IMMEDIATE")
            acc = self._ensure_account(conn, user_id)
            cash = float(acc["cash_balance"])

            required_cash = sum(
                float(item.get("invested_amount", 0) or (item.get("est_units", 0) * item.get("est_price", 0)))
                for item in allocations if item.get("est_units", 0) > 0
            )

            if required_cash > cash:
                raise ValueError(f"Insufficient cash balance (₹{cash:,.2f}) to deploy basket (Requires ₹{required_cash:,.2f}).")

            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            deployed_count = 0

            for item in allocations:
                units = int(item.get("est_units", 0))
                price = float(item.get("est_price", 0))
                ticker = item["ticker"].upper()
                if units <= 0 or price <= 0:
                    continue

                item_cost = round(units * price, 2)
                holding = conn.execute(
                    "SELECT * FROM user_holdings WHERE user_id = ? AND ticker = ?", (user_id, ticker)
                ).fetchone()

                sl_price = round(price * 0.95, 2)
                if holding and holding["shares"] > 0:
                    new_shares = holding["shares"] + units
                    new_avg = (holding["shares"] * holding["avg_cost"] + item_cost) / new_shares
                    conn.execute(
                        "UPDATE user_holdings SET shares = ?, avg_cost = ?, stop_loss_price = ? "
                        "WHERE user_id = ? AND ticker = ?",
                        (new_shares, new_avg, sl_price, user_id, ticker),
                    )
                else:
                    conn.execute(
                        "INSERT OR REPLACE INTO user_holdings (user_id, ticker, shares, avg_cost, stop_loss_price) "
                        "VALUES (?, ?, ?, ?, ?)",
                        (user_id, ticker, units, price, sl_price),
                    )

                conn.execute(
                    """
                    INSERT INTO user_trades 
                    (user_id, timestamp, ticker, action, shares, entry_price, total_value, stop_loss_pct, stop_loss_price, confidence_score, rag_policy, currency)
                    VALUES (?, ?, ?, 'BUY', ?, ?, ?, 5.0, ?, 85, ?, 'INR')
                    """,
                    (user_id, now_str, ticker, units, price, item_cost, sl_price, f"{basket_title} Deployment")
                )
                cash -= item_cost
                deployed_count += 1

            conn.execute("UPDATE user_accounts SET cash_balance = ? WHERE user_id = ?", (round(cash, 2), user_id))
            conn.execute("COMMIT")

            return {
                "status": "success",
                "deployed_assets_count": deployed_count,
                "total_invested": round(required_cash, 2),
                "remaining_cash": round(cash, 2)
            }
        except Exception:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise
        finally:
            conn.close()

