import time
import json
from typing import TypedDict, Optional, Literal
from langgraph.graph import StateGraph, START, END
from google import genai
from google.genai import types
from google.genai.errors import APIError

from app.config import settings
from app.schemas.trade import TradeDecisionOutput
from app.engine.agents.specialists import TechnicalQuantAgent, NewsSentimentAgent
from app.engine.rag.knowledge_base import TradingKnowledgeBase


# 1. INDUSTRIAL GRAPH STATE FOR INDIAN MARKET DESK
class AgentGraphState(TypedDict):
    ticker: str
    horizon: Optional[str]
    budget: Optional[float]
    quant_report: Optional[str]
    news_report: Optional[str]
    rag_context: Optional[str]
    guardrail_triggered: bool
    final_decision: Optional[TradeDecisionOutput]


class LangGraphTradingFirm:
    def __init__(self):
        self.client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(
                timeout=20000,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
        self.models_to_try = settings.FALLBACK_MODELS
        self.quant_agent = TechnicalQuantAgent()
        self.news_agent = NewsSentimentAgent()
        self.knowledge_base = TradingKnowledgeBase()
        self.graph = self._build_graph()

    # --- NODE 1: Quant Specialist ---
    def quant_node(self, state: AgentGraphState) -> dict:
        horizon = state.get("horizon") or "long_term"
        budget = float(state.get("budget") or 50000.0)
        report = self.quant_agent.analyze(state["ticker"], horizon=horizon, budget=budget)
        return {"quant_report": report}

    # --- NODE 2: Indian Media & Broadcast Sentiment Specialist ---
    def news_node(self, state: AgentGraphState) -> dict:
        horizon = state.get("horizon") or "long_term"
        budget = float(state.get("budget") or 50000.0)
        report = self.news_agent.analyze(state["ticker"], user_horizon=horizon, user_budget=budget)
        return {"news_report": report}

    # --- NODE 3: RAG Episodic Vector Memory ---
    def rag_memory_node(self, state: AgentGraphState) -> dict:
        ticker = state["ticker"]
        search_query = f"Trading rules, past trades, and risk policy for {ticker}. Quant: {state['quant_report'][:180]}"
        retrieved_rules = self.knowledge_base.retrieve_relevant_context(search_query, top_k=2)
        return {"rag_context": retrieved_rules}

    # --- NODE 4: Chief Risk Officer (The Committee Judge) ---
    def risk_officer_node(self, state: AgentGraphState) -> dict:
        horizon = state.get("horizon", "long_term")
        budget = float(state.get("budget", 50000.0))

        combined_briefing = f"""
        ASSET TICKER (NSE/BSE): {state['ticker']}
        INVESTOR HORIZON: {horizon.upper()} (e.g. short_term = swing/tactical, long_term = SIP/wealth compounding)
        INVESTOR ALLOCATED BUDGET: INR {budget:,.2f} (Calculate position sizing specifically for this budget, NOT a hardcoded figure)
        
        === REPORT 1: TECHNICAL QUANT NUMBERS ===
        {state['quant_report']}
        
        === REPORT 2: INDIAN FINANCIAL MEDIA & DAILY BROADCAST SHOWS (CNBC AWAAZ / MONEYCONTROL / ZEE BIZ) ===
        {state['news_report']}
        
        === REPORT 3: INSTITUTIONAL RAG RULES & EPISODIC PAST TRADES ===
        {state['rag_context']}
        """

        config = types.GenerateContentConfig(
            system_instruction=(
                "You are the Chief Risk Officer and Senior Judge for QuantMind Pro (Indian Equity Desk). "
                "Synthesize the Technical Quant report, the Indian Broadcast & Media Sentiment (CNBC Awaaz style daily consensus), "
                "and the Mandatory Institutional RAG Rules. "
                "The retail user does NOT want to watch hours of business TV videos themselves; you provide the definitive verdict. "
                "Adhere to the investor's exact budget (INR {budget:,.2f}) and horizon ({horizon.upper()}). "
                "Fill out the full TradeDecisionOutput schema: "
                "1. action: BUY, SELL, or HOLD. "
                "2. media_analysis: 2-3 clear sentences distilling what the Indian market channels/analysts discussed (target consensus, earnings, sector rotation). "
                "3. horizon_guidance: Specific tactical advice tailored for the user's selected horizon ('short_term' vs 'long_term'). "
                "4. target_price: Calculated upside target price in INR based on technical resistance / ATR. "
                "5. stop_loss_percentage: Recommended stop-loss (e.g. 1.5-3% for short-term, 5-8% for swing/long-term). "
                "6. suggested_shares: Exact whole share quantity to buy based on the user's budget and estimated live price. "
                "7. suggested_allocation_inr: Calculated total INR required for suggested_shares (must be <= budget)."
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
                decision = TradeDecisionOutput.model_validate_json(response.text)
                return {"final_decision": decision, "guardrail_triggered": False}
            except APIError as e:
                last_error = e
                time.sleep(0.3)
            except Exception as e:
                last_error = e
                time.sleep(0.3)

        raise RuntimeError(f"Risk Officer Node failed: {last_error}")

    # --- NODE 5: Institutional Circuit Breaker Guardrail ---
    def safety_override_node(self, state: AgentGraphState) -> dict:
        decision = state["final_decision"]
        original_action = decision.action
        
        decision.action = "HOLD"
        decision.key_factors.insert(
            0,
            f"[CIRCUIT BREAKER OVERRIDE]: Downgraded from {original_action} to HOLD because Risk is HIGH while Confidence ({decision.confidence_score}%) is below the 75% institutional threshold."
        )
        return {"final_decision": decision, "guardrail_triggered": True}

    # --- CONDITIONAL EDGE ROUTER ---
    def route_after_risk_officer(self, state: AgentGraphState) -> Literal["safety_override", "__end__"]:
        decision = state["final_decision"]
        if decision.action in ["BUY", "SELL"] and decision.risk_level == "HIGH" and decision.confidence_score < 75:
            return "safety_override"
        return "__end__"

    # --- BUILD GRAPH (Parallel Specialist Fan-out -> RAG Memory -> Chief Risk Officer) ---
    def _build_graph(self):
        workflow = StateGraph(AgentGraphState)

        workflow.add_node("quant_specialist", self.quant_node)
        workflow.add_node("news_specialist", self.news_node)
        workflow.add_node("rag_memory", self.rag_memory_node)
        workflow.add_node("chief_risk_officer", self.risk_officer_node)
        workflow.add_node("safety_override", self.safety_override_node)

        # Fan-out: Quant and Indian Media run in parallel from START
        workflow.add_edge(START, "quant_specialist")
        workflow.add_edge(START, "news_specialist")

        # Fan-in: Both specialist outputs join at RAG memory
        workflow.add_edge("quant_specialist", "rag_memory")
        workflow.add_edge("news_specialist", "rag_memory")

        workflow.add_edge("rag_memory", "chief_risk_officer")

        workflow.add_conditional_edges(
            "chief_risk_officer",
            self.route_after_risk_officer,
            {
                "safety_override": "safety_override",
                "__end__": END,
            },
        )
        workflow.add_edge("safety_override", END)

        return workflow.compile()

    def execute(self, ticker: str, horizon: str = "long_term", budget: float = 50000.0) -> AgentGraphState:
        initial_state: AgentGraphState = {
            "ticker": ticker,
            "horizon": horizon,
            "budget": budget,
            "quant_report": None,
            "news_report": None,
            "rag_context": None,
            "guardrail_triggered": False,
            "final_decision": None,
        }
        return self.graph.invoke(initial_state)

    # --- REAL-TIME SSE STREAMING GENERATOR ---
    def stream_execution(self, ticker: str, horizon: str = "long_term", budget: float = 50000.0):
        initial_state: AgentGraphState = {
            "ticker": ticker,
            "horizon": horizon,
            "budget": budget,
            "quant_report": None,
            "news_report": None,
            "rag_context": None,
            "guardrail_triggered": False,
            "final_decision": None,
        }

        for event in self.graph.stream(initial_state):
            for node_name, state_update in event.items():
                payload = {"node": node_name, "status": "completed"}

                if node_name == "quant_specialist":
                    payload["detail"] = f"Quant Agent: Computed RSI, MACD & 20/50 SMA momentum for ₹{budget:,.0f} {horizon} allocation."
                elif node_name == "news_specialist":
                    payload["detail"] = "Broadcast Agent: Extracted CNBC Awaaz, Zee Business & Dalal Street show consensus (no video watching required)."
                elif node_name == "rag_memory":
                    payload["detail"] = "RAG Memory: Retrieved institutional frameworks & past trade memory from ChromaDB."
                elif node_name == "chief_risk_officer":
                    payload["detail"] = f"Chief Risk Officer (The Judge): Synthesized multi-agent debate and sized trade for ₹{budget:,.0f} budget."
                    if state_update.get("final_decision"):
                        payload["decision"] = state_update["final_decision"].model_dump()
                elif node_name == "safety_override":
                    payload["detail"] = "Circuit Breaker Triggered! Overrode reckless high-risk signal to defensive HOLD."
                    if state_update.get("final_decision"):
                        payload["decision"] = state_update["final_decision"].model_dump()

                yield f"data: {json.dumps(payload)}\n\n"