import re
import sqlite3
from typing import Dict, Any

from app.config import settings
from app.core.security import (
    create_access_token,
    hash_password,
    is_legacy_sha256,
    verify_legacy_sha256,
    verify_password,
)

DB_PATH = settings.DB_PATH
_USERNAME_RE = re.compile(r"^[a-z0-9_]{3,32}$")


class AuthDatabase:
    def __init__(self):
        self._init_db()

    def _get_conn(self):
        conn = sqlite3.connect(DB_PATH)
        conn.row_factory = sqlite3.Row
        return conn

    def _init_db(self):
        with self._get_conn() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS users (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    username TEXT UNIQUE NOT NULL,
                    password_hash TEXT NOT NULL,
                    cash_balance REAL DEFAULT 100000.0,
                    currency TEXT DEFAULT 'INR'
                )
            """)
            conn.commit()

    def register_user(self, username: str, password: str, initial_capital: float = 100000.0) -> Dict[str, Any]:
        username = username.strip().lower()
        if not _USERNAME_RE.match(username):
            raise ValueError("Username must be 3-32 characters: letters, numbers or underscore.")
        if len(password) < 8:
            raise ValueError("Password must be at least 8 characters.")

        cap = float(initial_capital) if initial_capital and float(initial_capital) > 0 else 100000.0

        try:
            with self._get_conn() as conn:
                cur = conn.execute(
                    "INSERT INTO users (username, password_hash, cash_balance, currency) VALUES (?, ?, ?, ?)",
                    (username, hash_password(password), cap, settings.DEFAULT_CURRENCY),
                )
                user_id = cur.lastrowid
                conn.execute(
                    "INSERT OR REPLACE INTO user_accounts (user_id, cash_balance, initial_balance, currency) VALUES (?, ?, ?, ?)",
                    (user_id, cap, cap, settings.DEFAULT_CURRENCY),
                )
                conn.commit()
        except sqlite3.IntegrityError:
            raise ValueError("Username already exists.")

        return self._session(user_id, username)

    def authenticate_user(self, username: str, password: str) -> Dict[str, Any]:
        username = username.strip().lower()
        with self._get_conn() as conn:
            user = conn.execute(
                "SELECT id, username, password_hash FROM users WHERE username = ?", (username,)
            ).fetchone()

            if not user:
                raise ValueError("Invalid username or password.")

            stored = user["password_hash"]
            if is_legacy_sha256(stored):
                if not verify_legacy_sha256(password, stored):
                    raise ValueError("Invalid username or password.")
                # Transparent upgrade of old unsalted SHA-256 hash to bcrypt
                conn.execute(
                    "UPDATE users SET password_hash = ? WHERE id = ?",
                    (hash_password(password), user["id"]),
                )
                conn.commit()
            elif not verify_password(password, stored):
                raise ValueError("Invalid username or password.")

        return self._session(user["id"], user["username"])

    @staticmethod
    def _session(user_id: int, username: str) -> Dict[str, Any]:
        return {
            "access_token": create_access_token(user_id, username),
            "token_type": "bearer",
            "user": {"id": user_id, "username": username},
        }
