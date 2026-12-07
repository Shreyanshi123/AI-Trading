from datetime import datetime, timezone


class MemoryStore:
    """
    In-memory storage for watchlist and analysis history.
    Data is lost on server restart — suitable for development and demo purposes.
    """

    def __init__(self):
        self.watchlist: list[dict] = []
        self.analysis_history: list[dict] = []

    # ── Watchlist Methods ──────────────────────────────────────────────

    def add_to_watchlist(self, ticker: str) -> dict:
        """Add a ticker to the watchlist. Returns the new entry or existing one if duplicate."""
        ticker = ticker.strip().upper()
        # Prevent duplicates
        for item in self.watchlist:
            if item["ticker"] == ticker:
                return item

        entry = {
            "ticker": ticker,
            "added_at": datetime.now(timezone.utc).isoformat(),
            "last_price": None,
        }
        self.watchlist.append(entry)
        return entry

    def remove_from_watchlist(self, ticker: str) -> bool:
        """Remove a ticker from the watchlist. Returns True if found and removed."""
        ticker = ticker.strip().upper()
        before = len(self.watchlist)
        self.watchlist = [item for item in self.watchlist if item["ticker"] != ticker]
        return len(self.watchlist) < before

    def get_watchlist(self) -> list[dict]:
        """Return the full watchlist."""
        return self.watchlist

    # ── Analysis History Methods ───────────────────────────────────────

    def add_to_history(self, decision_dict: dict) -> None:
        """Append an analysis result (with timestamp) to history."""
        record = {
            **decision_dict,
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
        }
        self.analysis_history.append(record)

    def get_history(self, limit: int = 20) -> list[dict]:
        """Return the most recent `limit` analysis results (newest first)."""
        return list(reversed(self.analysis_history[-limit:]))
