import time
import warnings
from google import genai
from google.genai import types
from google.genai.errors import APIError
from app.config import settings
from app.schemas.trade import TradeDecisionOutput
from app.engine.tools.market_data import get_live_market_technicals

# Silence noisy 3rd-party pandas/yfinance warnings in terminal output
warnings.filterwarnings("ignore")

class LiveQuantAgent:
    def __init__(self):
        self.client = genai.Client(api_key=settings.GEMINI_API_KEY)
        self.models_to_try = settings.FALLBACK_MODELS

    def _call_chat_with_fallback(self, message: str, config: types.GenerateContentConfig):
        """Uses Chat session (recommended by Google GenAI SDK for Automatic Function Calling)."""
        last_error = None
        for model_name in self.models_to_try:
            try:
                chat = self.client.chats.create(model=model_name, config=config)
                return chat.send_message(message)
            except APIError as e:
                print(f"    [!] Model {model_name} busy (Code {e.code}). Falling back...")
                last_error = e
                time.sleep(1)
        raise RuntimeError(f"All models failed. Last error: {last_error}")

    def _call_structured_with_fallback(self, contents: str, config: types.GenerateContentConfig):
        """Standard single-turn call for strict JSON schema formatting."""
        last_error = None
        for model_name in self.models_to_try:
            try:
                return self.client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                )
            except APIError as e:
                print(f"    [!] Model {model_name} busy (Code {e.code}). Falling back...")
                last_error = e
                time.sleep(1)
        raise RuntimeError(f"All models failed. Last error: {last_error}")

    def analyze_ticker(self, ticker: str) -> TradeDecisionOutput:
        # PHASE 1: Agentic Tool Calling via Chat Session
        print(f"[*] Phase 1: Agent researching live market data for {ticker}...")
        research_config = types.GenerateContentConfig(
            system_instruction=(
                "You are an autonomous quantitative trading agent. "
                "You MUST use the get_live_market_technicals tool to fetch real-time data "
                "before analyzing any asset. Never guess or hallucinate prices or indicators."
            ),
            tools=[get_live_market_technicals],
            temperature=settings.DEFAULT_TEMPERATURE,
        )

        research_response = self._call_chat_with_fallback(
            message=f"Fetch live technical indicators for {ticker} and write a detailed quantitative breakdown.",
            config=research_config,
        )

        live_research_report = research_response.text
        print(f"    [✓] Live Research Gathered.")

        # PHASE 2: Convert the live research into our strict Pydantic TradeDecisionOutput schema
        print(f"[*] Phase 2: Generating structured TradeDecisionOutput...")
        structured_config = types.GenerateContentConfig(
            system_instruction=(
                "You are an institutional trading decision engine. "
                "Convert the provided live quantitative research report into a strict trade decision."
            ),
            temperature=settings.DEFAULT_TEMPERATURE,
            response_mime_type="application/json",
            response_schema=TradeDecisionOutput,
        )

        final_response = self._call_structured_with_fallback(
            contents=f"Based on this live data for {ticker}, output the final trade decision:\n\n{live_research_report}",
            config=structured_config,
        )

        return TradeDecisionOutput.model_validate_json(final_response.text)