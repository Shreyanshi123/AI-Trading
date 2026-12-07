import warnings
warnings.filterwarnings("ignore", category=DeprecationWarning)
warnings.filterwarnings("ignore", message=".*Pandas4Warning.*")

import yfinance as yf
from fastapi import APIRouter, HTTPException

router = APIRouter()


@router.get("/api/v1/price-history/{ticker}")
def get_price_history(ticker: str):
    """
    Returns the last 3 months of daily OHLCV data for a given ticker,
    formatted as a list of dicts ready for Recharts consumption.
    """
    try:
        ticker = ticker.strip().upper()
        stock = yf.Ticker(ticker)
        df = stock.history(period="3mo", interval="1d")

        if df.empty:
            raise HTTPException(
                status_code=404,
                detail=f"No price data found for ticker '{ticker}'.",
            )

        # Format each row for Recharts-compatible JSON
        records = []
        for date, row in df.iterrows():
            records.append({
                "date": date.strftime("%Y-%m-%d"),
                "open": round(float(row["Open"]), 2),
                "high": round(float(row["High"]), 2),
                "low": round(float(row["Low"]), 2),
                "close": round(float(row["Close"]), 2),
                "volume": int(row["Volume"]),
            })

        return records

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch price history: {str(e)}")
