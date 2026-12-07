import time
from google import genai
from google.genai import types
from google.genai.errors import APIError
from app.config import settings
from app.schemas.trade import TradeDecisionOutput
from app.engine.agents.specialists import TechnicalQuantAgent, NewsSentimentAgent

class TradingFirmOrchestrator:
    """
    The Manager (Orchestrator):
    1. Dispatches the Quant Agent
    2. Dispatches the News Sentiment Agent
    3. Synthesizes both reports as the Chief Risk Officer into strict JSON
    """
    def __init__(self):
        self.client = genai.Client(api_key=settings.GEMINI_API_KEY)
        self.models_to_try = settings.FALLBACK_MODELS
        self.quant_agent = TechnicalQuantAgent()
        self.news_agent = NewsSentimentAgent()

    def run_committee_analysis(self, ticker: str) -> TradeDecisionOutput:
        # Step 1: Collect report from Specialist Agent 1 (Quant)
        quant_report = self.quant_agent.analyze(ticker)
        print("    [✓] Quant Report received.")

        # Step 2: Collect report from Specialist Agent 2 (News)
        news_report = self.news_agent.analyze(ticker)
        print("    [✓] News Sentiment Report received.")

        # Step 3: Chief Risk Officer (Orchestrator) weighs both reports and outputs JSON
        print(f"[*] [Agent 3: Chief Risk Officer] Debating Quant vs. News reports for final decision...")
        
        combined_briefing = f"""
        TICKER: {ticker}
        
        === REPORT 1: TECHNICAL QUANT AGENT ===
        {quant_report}
        
        === REPORT 2: NEWS SENTIMENT AGENT ===
        {news_report}
        """

        config = types.GenerateContentConfig(
            system_instruction=(
                "You are the Chief Risk Officer of an AI hedge fund. "
                "You receive two independent reports: one from your Technical Quant Agent "
                "and one from your News Sentiment Agent. "
                "If the two agents disagree (e.g., strong chart but terrible news), prioritize risk management. "
                "Output your final verdict in the strict JSON schema provided."
            ),
            temperature=settings.DEFAULT_TEMPERATURE,
            response_mime_type="application/json",
            response_schema=TradeDecisionOutput,
        )

        last_error = None
        for model_name in self.models_to_try:
            try:
                response = self.client.models.generate_content(
                    model=model_name,
                    contents=combined_briefing,
                    config=config,
                )
                return TradeDecisionOutput.model_validate_json(response.text)
            except APIError as e:
                print(f"    [!] Model {model_name} busy (Code {e.code}). Falling back...")
                last_error = e
                time.sleep(1)

        raise RuntimeError(f"Orchestrator failed: {last_error}")