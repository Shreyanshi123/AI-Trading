"""
Multi-tenant AI Systematic Investment Plan (SIP) Bot Manager.
Allows users to automate periodic buying of Indian shares, ETFs (Nifty/Gold/Silver BeES),
conditioned on AI Committee confidence score and holding horizon.
"""
import sqlite3
from datetime import datetime
from typing import Dict, Any, List

from app.config import settings

DB_PATH = settings.DB_PATH

class SIPBotDB:
    def __init__(self):
        self._init_db()

    def _get_conn(self):
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_conn() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS user_sip_bots (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    user_id INTEGER NOT NULL,
                    ticker TEXT NOT NULL,
                    amount_per_interval REAL NOT NULL,
                    currency TEXT NOT NULL DEFAULT 'INR',
                    frequency TEXT NOT NULL DEFAULT 'MONTHLY',
                    horizon TEXT NOT NULL DEFAULT 'long_term',
                    min_confidence INTEGER DEFAULT 75,
                    status TEXT DEFAULT 'ACTIVE',
                    created_at TEXT NOT NULL,
                    total_invested REAL DEFAULT 0.0,
                    executions_count INTEGER DEFAULT 0
                )
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_sip_user ON user_sip_bots(user_id, id)")
            conn.commit()

    def get_user_sips(self, user_id: int) -> List[Dict[str, Any]]:
        with self._get_conn() as conn:
            rows = conn.execute(
                "SELECT * FROM user_sip_bots WHERE user_id = ? ORDER BY id DESC", 
                (user_id,)
            ).fetchall()
            return [dict(r) for r in rows]

    def create_sip(
        self, 
        user_id: int, 
        ticker: str, 
        amount: float, 
        frequency: str = "MONTHLY", 
        horizon: str = "long_term",
        min_confidence: int = 75
    ) -> Dict[str, Any]:
        if amount <= 0:
            raise ValueError("SIP allocation amount must be greater than 0.")
        
        ticker = ticker.strip().upper()
        if not ("." in ticker or "-" in ticker):
            ticker = f"{ticker}.NS"

        with self._get_conn() as conn:
            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            cur = conn.execute(
                """
                INSERT INTO user_sip_bots 
                (user_id, ticker, amount_per_interval, currency, frequency, horizon, min_confidence, status, created_at)
                VALUES (?, ?, ?, 'INR', ?, ?, ?, 'ACTIVE', ?)
                """,
                (user_id, ticker, amount, frequency.upper(), horizon, min_confidence, now_str)
            )
            conn.commit()
            sip_id = cur.lastrowid
            
        return {
            "status": "success", 
            "sip_id": sip_id,
            "message": f"AI SIP Bot successfully initiated for {ticker} (₹{amount:,.0f}/{frequency.lower()})!"
        }

    def toggle_sip_status(self, user_id: int, sip_id: int) -> Dict[str, Any]:
        with self._get_conn() as conn:
            row = conn.execute(
                "SELECT status FROM user_sip_bots WHERE user_id = ? AND id = ?", 
                (user_id, sip_id)
            ).fetchone()
            if not row:
                raise ValueError("SIP Bot not found.")
            
            new_status = "PAUSED" if row["status"] == "ACTIVE" else "ACTIVE"
            conn.execute(
                "UPDATE user_sip_bots SET status = ? WHERE user_id = ? AND id = ?", 
                (new_status, user_id, sip_id)
            )
            conn.commit()
            return {"status": "success", "sip_id": sip_id, "new_status": new_status}

    def delete_sip(self, user_id: int, sip_id: int) -> Dict[str, Any]:
        with self._get_conn() as conn:
            conn.execute("DELETE FROM user_sip_bots WHERE user_id = ? AND id = ?", (user_id, sip_id))
            conn.commit()
        return {"status": "success", "message": "SIP Bot removed."}

    def get_sip(self, user_id: int, sip_id: int) -> Dict[str, Any]:
        with self._get_conn() as conn:
            row = conn.execute(
                "SELECT * FROM user_sip_bots WHERE user_id = ? AND id = ?",
                (user_id, sip_id),
            ).fetchone()
            if not row:
                raise ValueError("SIP Bot not found.")
            return dict(row)

    def record_execution(self, user_id: int, sip_id: int, invested_amount: float) -> Dict[str, Any]:
        with self._get_conn() as conn:
            conn.execute(
                "UPDATE user_sip_bots "
                "SET total_invested = COALESCE(total_invested, 0) + ?, "
                "executions_count = COALESCE(executions_count, 0) + 1 "
                "WHERE user_id = ? AND id = ?",
                (round(invested_amount, 2), user_id, sip_id),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM user_sip_bots WHERE user_id = ? AND id = ?",
                (user_id, sip_id),
            ).fetchone()
            return dict(row) if row else {}
