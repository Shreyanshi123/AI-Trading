from typing import Literal, List, Optional
from pydantic import BaseModel, Field

class MarketSnapshotInput(BaseModel):
    ticker: str = Field(description="NSE Ticker symbol, e.g., TCS.NS, RELIANCE.NS, NIFTYBEES.NS")
    current_price: float = Field(gt=0, description="Current asset price in INR")
    rsi_14: float = Field(ge=0, le=100, description="14-day Relative Strength Index")
    macd_signal: str = Field(description="MACD trend & signal line status")
    recent_news_summary: str = Field(description="Summary of recent catalysts, broadcast discussions, or earnings")

class TradeDecisionOutput(BaseModel):
    ticker: str = Field(description="The analyzed NSE/BSE ticker symbol")
    action: Literal["BUY", "SELL", "HOLD"] = Field(description="Final consensus action")
    confidence_score: int = Field(ge=0, le=100, description="Confidence percentage 0 to 100")
    risk_level: Literal["LOW", "MEDIUM", "HIGH"] = Field(description="Risk tier: LOW, MEDIUM, or HIGH")
    quant_summary: str = Field(description="Concise summary of RSI, MACD, and 20/50 SMA price action")
    news_sentiment: Literal["BULLISH", "BEARISH", "NEUTRAL"] = Field(description="Overall Indian media and market sentiment")
    media_analysis: str = Field(
        default="", 
        description="Key takeaways from Indian financial media (CNBC Awaaz / Moneycontrol style commentary, sector rotation, analyst views)"
    )
    horizon_guidance: str = Field(
        default="", 
        description="Actionable perspective for different holding periods (Intraday, Short-Term Swing, or Long-Term SIP / Wealth)"
    )
    rag_policy_applied: str = Field(description="The specific institutional rule or framework applied")
    key_factors: List[str] = Field(description="Top analytical reasons combining technicals, media sentiment, and risk rules")
    target_price: float = Field(default=0.0, description="Projected upside target price in INR")
    stop_loss_percentage: float = Field(description="Recommended stop-loss percentage below entry")
    suggested_allocation_inr: float = Field(
        default=0.0, 
        description="Calculated INR allocation sized specifically for the user's requested budget"
    )
    suggested_shares: int = Field(
        default=0, 
        description="Recommended whole share quantity tailored to user's budget and live price"
    )
