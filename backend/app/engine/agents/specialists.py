import time
import warnings
from google import genai
from google.genai import types
from google.genai.errors import APIError
from app.config import settings
from app.engine.tools.market_data import get_live_market_technicals
from app.engine.tools.news_data import get_live_company_news

warnings.filterwarnings("ignore")

class BaseSpecialistAgent:
    """Shared base class handling Gemini client and production model fallback chain."""
    def __init__(self):
        self.client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(
                timeout=20000,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
        self.models_to_try = settings.FALLBACK_MODELS

    def run_tool_chat(self, message: str, config: types.GenerateContentConfig) -> str:
        last_error = None
        for model_name in self.models_to_try:
            try:
                chat = self.client.chats.create(model=model_name, config=config)
                response = chat.send_message(message)
                if response.text:
                    return response.text
            except APIError as e:
                print(f"    [!] Model {model_name} unavailable (Code {e.code}). Falling back...")
                last_error = e
                time.sleep(0.3)
            except Exception as e:
                print(f"    [!] Model {model_name} error ({e}). Falling back...")
                last_error = e
                time.sleep(0.3)
        raise RuntimeError(f"All models failed. Last error: {last_error}")


class TechnicalQuantAgent(BaseSpecialistAgent):
    """
    Agent 1: Technical Quant Chartist on the Indian Market Desk.
    Calculates live RSI, MACD, 20/50 SMA, and pivots for Indian Equities.
    """
    def analyze(self, ticker: str, horizon: str = "long_term", budget: float = 50000.0) -> str:
        print(f"[*] [Agent 1: Quant Specialist] Calculating live indicators for {ticker} (Budget: ₹{budget:,.0f}, Horizon: {horizon})...")
        config = types.GenerateContentConfig(
            system_instruction=(
                "You are the Senior Technical Analyst on an Indian Institutional Trading Desk (NSE/BSE). "
                "Call get_live_market_technicals to retrieve real prices, RSI(14), MACD, and 20/50-day SMAs in INR (₹). "
                "Evaluate the chart specifically against the investor's horizon: "
                "- If horizon is 'short_term' / Intraday: Focus on immediate momentum, 20-day SMA support, and strict stop-loss. "
                "- If horizon is 'long_term' / SIP: Focus on 50-day SMA, 200-day trend, and accumulation on oversold dips. "
                "Output 3 concise analytical bullets stating current trend, oscillator momentum, and key support/resistance levels in ₹."
            ),
            tools=[get_live_market_technicals],
            temperature=settings.DEFAULT_TEMPERATURE,
        )
        return self.run_tool_chat(
            f"Run technical momentum analysis on {ticker} for an investor with budget ₹{budget:,.0f} and horizon '{horizon}'.", 
            config
        )


class NewsSentimentAgent(BaseSpecialistAgent):
    """
    Agent 2: Indian Media & Daily Broadcast Discussion Extraction Specialist.
    Analyzes discussions from CNBC Awaaz, Zee Business, Moneycontrol, and ET Markets.
    Extracts expert targets and show debates so the retail investor does not need to watch videos.
    """
    def analyze(self, ticker: str, user_horizon: str = "long_term", user_budget: float = 50000.0) -> str:
        print(f"[*] [Agent 2: Broadcast Extraction Agent] Extracting CNBC Awaaz & Indian market discussions for {ticker}...")
        config = types.GenerateContentConfig(
            system_instruction=(
                "You are the Indian Financial Media & Broadcast Extraction Specialist for QuantMind Pro. "
                "The retail user does NOT want to watch hours of business TV or video streams themselves. "
                "You watch and distill the daily market discussions (incorporating coverage style of CNBC Awaaz, "
                "Zee Business, Moneycontrol, and Dalal Street market shows like Kamai Ka Adda and Awaaz Samachar). "
                "Call get_live_company_news to extract the latest news and broadcast feeds. "
                "Deliver a concise broadcast briefing answering: "
                "1. SHOW CONSENSUS: What are the panelists and anchors discussing about this stock today? "
                "2. EXPERT TARGETS & STOP-LOSS: What price levels in INR (₹) are market experts and brokerages citing? "
                "3. HORIZON PERSPECTIVE: How are analysts advising short-term swing traders vs multi-year SIP investors? "
                "4. OVERALL BROADCAST SENTIMENT: State BULLISH, BEARISH, or NEUTRAL."
            ),
            tools=[get_live_company_news],
            temperature=settings.DEFAULT_TEMPERATURE,
        )
        return self.run_tool_chat(
            f"Extract today's Indian broadcast consensus and show discussions for {ticker} for an investor holding for '{user_horizon}' with budget ₹{user_budget:,.0f}.", 
            config
        )
