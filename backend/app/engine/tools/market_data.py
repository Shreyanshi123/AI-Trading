import warnings
# Silence internal pandas deprecation warnings coming from inside the yfinance package
warnings.filterwarnings("ignore", category=DeprecationWarning)
warnings.filterwarnings("ignore", message=".*Pandas4Warning.*")
import yfinance as yf
import pandas as pd

def get_live_market_technicals(ticker: str) -> dict:
    """
    Fetches live market price, 14-day RSI, MACD signal, and 20-day/50-day SMA 
    for a given stock or crypto ticker symbol (e.g., 'NVDA', 'AAPL', 'BTC-USD').
    Call this tool whenever you need real-time technical data to evaluate a ticker.
    """
    print(f"    [Tool Executed] Fetching live Yahoo Finance data for: {ticker}...")
    
    stock = yf.Ticker(ticker)
    # Download last 3 months of daily price candles so we have enough rows for 50-day math
    df = stock.history(period="3mo", interval="1d")
    
    if df.empty or len(df) < 30:
        return {"error": f"Insufficient market data found for ticker '{ticker}'."}

    close = df["Close"]
    current_price = float(close.iloc[-1])
    prev_close = float(close.iloc[-2])
    daily_change_pct = ((current_price - prev_close) / prev_close) * 100

    # 1. Calculate 14-Day RSI (Relative Strength Index)
    delta = close.diff()
    gain = (delta.where(delta > 0, 0.0)).rolling(window=14).mean()
    loss = (-delta.where(delta < 0, 0.0)).rolling(window=14).mean()
    rs = gain / loss
    rsi_series = 100 - (100 / (1 + rs))
    rsi_14 = float(rsi_series.iloc[-1])

    # 2. Calculate MACD (12-day EMA minus 26-day EMA) & 9-day Signal Line
    ema_12 = close.ewm(span=12, adjust=False).mean()
    ema_26 = close.ewm(span=26, adjust=False).mean()
    macd_line = ema_12 - ema_26
    signal_line = macd_line.ewm(span=9, adjust=False).mean()
    
    macd_val = float(macd_line.iloc[-1])
    signal_val = float(signal_line.iloc[-1])
    macd_status = (
        "Bullish (MACD above Signal Line)"
        if macd_val > signal_val
        else "Bearish (MACD below Signal Line)"
    )

    # 3. Simple Moving Averages (20-day & 50-day trend check)
    sma_20 = float(close.rolling(window=20).mean().iloc[-1])
    sma_50 = float(close.rolling(window=50).mean().iloc[-1])
    trend_status = "Uptrend (20 SMA > 50 SMA)" if sma_20 > sma_50 else "Downtrend (20 SMA < 50 SMA)"

    return {
        "ticker": ticker.upper(),
        "current_price": round(current_price, 2),
        "daily_change_pct": round(daily_change_pct, 2),
        "rsi_14": round(rsi_14, 2),
        "macd_signal": f"{macd_status} (MACD: {macd_val:.2f}, Signal: {signal_val:.2f})",
        "sma_20": round(sma_20, 2),
        "sma_50": round(sma_50, 2),
        "trend_summary": trend_status,
    }