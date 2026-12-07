from app.engine.agents.langgraph_orchestrator import LangGraphTradingFirm

def main():
    # Initialize our LangGraph StateGraph Orchestrator
    firm_graph = LangGraphTradingFirm()

    user_input = input("Enter a ticker symbol (e.g., NVDA, AAPL, TSLA, BTC-USD) [default: NVDA]: ").strip()
    ticker = user_input.upper() if user_input else "NVDA"

    print(f"\n=== Executing LangGraph Multi-Agent Workflow for {ticker} ===")
    
    # Invoke the graph! It returns the final completed Clipboard (AgentGraphState)
    final_state = firm_graph.execute(ticker)

    decision = final_state["final_decision"]

    print("\n[+] FINAL LANGGRAPH STATE DECISION (Validated JSON):")
    print(decision.model_dump_json(indent=2))

if __name__ == "__main__":
    main()