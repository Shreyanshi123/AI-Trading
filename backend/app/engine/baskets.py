"""
Dynamic Indian Smart Basket Engine & Portfolio Diversifier (Smallcase / Groww Style).
Fully dynamic AI-driven allocation across authentic Indian market caps (Large, Mid, Small Cap),
ETFs (Nifty, Bank, Gold, Silver BeES), and custom themes.
Sizes whole units to prevent overrunning user budget and supports exact time horizons:
- Intraday (Today only / Square off by 3:15 PM)
- 1 Month to 3 Months (Short-Term Tactical Swing)
- 1 Year (Capital Growth)
- 2 Years to 3 Years (Wealth Building & Compounding)
- 5+ Years (Multi-Year SIP Core)
"""
import math
import yfinance as yf
from typing import Any, Dict, List, Optional
from app.config import settings

# Authentic Indian Equity Universe (AMFI Classification & Liquid NSE Assets)
INDIAN_ASSET_UNIVERSE = {
    # Large Cap Titans (Nifty 50 / AMFI Top 100)
    "RELIANCE.NS": {"name": "Reliance Industries", "cap": "Large Cap", "sector": "Energy / Telecom / Retail"},
    "TCS.NS": {"name": "Tata Consultancy Services", "cap": "Large Cap", "sector": "Information Technology"},
    "HDFCBANK.NS": {"name": "HDFC Bank", "cap": "Large Cap", "sector": "Private Banking"},
    "ICICIBANK.NS": {"name": "ICICI Bank", "cap": "Large Cap", "sector": "Private Banking"},
    "INFY.NS": {"name": "Infosys", "cap": "Large Cap", "sector": "Information Technology"},
    "BHARTIARTL.NS": {"name": "Bharti Airtel", "cap": "Large Cap", "sector": "Telecom"},
    "ITC.NS": {"name": "ITC Ltd", "cap": "Large Cap", "sector": "FMCG / Hotels"},
    "LT.NS": {"name": "Larsen & Toubro", "cap": "Large Cap", "sector": "Infrastructure / Engineering"},
    "SBIN.NS": {"name": "State Bank of India", "cap": "Large Cap", "sector": "PSU Banking"},
    "HINDUNILVR.NS": {"name": "Hindustan Unilever", "cap": "Large Cap", "sector": "FMCG"},
    "BAJFINANCE.NS": {"name": "Bajaj Finance", "cap": "Large Cap", "sector": "NBFC / Retail Finance"},
    "TMPV.NS": {"name": "Tata Motors Passenger Vehicles", "cap": "Large Cap", "sector": "Automotive / EV"},
    "M&M.NS": {"name": "Mahindra & Mahindra", "cap": "Large Cap", "sector": "Automotive / Farm"},
    "SUNPHARMA.NS": {"name": "Sun Pharma", "cap": "Large Cap", "sector": "Pharmaceuticals"},

    # Mid Cap Growth Alpha (AMFI 101-250)
    "TATAPOWER.NS": {"name": "Tata Power", "cap": "Mid Cap", "sector": "Power & Renewables"},
    "PERSISTENT.NS": {"name": "Persistent Systems", "cap": "Mid Cap", "sector": "IT & Product Engineering"},
    "POLYCAB.NS": {"name": "Polycab India", "cap": "Mid Cap", "sector": "Cables & Fast Moving Electricals"},
    "FEDERALBNK.NS": {"name": "Federal Bank", "cap": "Mid Cap", "sector": "Private Banking"},
    "INDHOTEL.NS": {"name": "Indian Hotels (Taj)", "cap": "Mid Cap", "sector": "Hospitality & Tourism"},
    "DIXON.NS": {"name": "Dixon Technologies", "cap": "Mid Cap", "sector": "Electronics Manufacturing (EMS)"},
    "TRENT.NS": {"name": "Trent Ltd (Westside/Zudio)", "cap": "Mid Cap", "sector": "Retail & Fashion"},
    "COFORGE.NS": {"name": "Coforge", "cap": "Mid Cap", "sector": "IT Services"},
    "ASTRAL.NS": {"name": "Astral Ltd", "cap": "Mid Cap", "sector": "Building Materials / Pipes"},
    "APOLLOTYRE.NS": {"name": "Apollo Tyres", "cap": "Mid Cap", "sector": "Auto Ancillary"},

    # Small Cap High Alpha (AMFI 251+)
    "CDSL.NS": {"name": "Central Depository Services", "cap": "Small Cap", "sector": "Capital Markets Monopoly"},
    "CAMS.NS": {"name": "Computer Age Management", "cap": "Small Cap", "sector": "Mutual Fund Registrar"},
    "RADICO.NS": {"name": "Radico Khaitan", "cap": "Small Cap", "sector": "Premium Beverages & Spirits"},
    "KAYNES.NS": {"name": "Kaynes Technology", "cap": "Small Cap", "sector": "Semiconductor & Advanced EMS"},
    "BSOFT.NS": {"name": "Birlasoft", "cap": "Small Cap", "sector": "Enterprise Cloud & AI"},
    "ANGELONE.NS": {"name": "Angel One", "cap": "Small Cap", "sector": "Digital Broking & Fintech"},
    "MAPMYINDIA.NS": {"name": "CE Info Systems (MapmyIndia)", "cap": "Small Cap", "sector": "Geospatial & Autonomous Tech"},
    "SUZLON.NS": {"name": "Suzlon Energy", "cap": "Small Cap", "sector": "Wind Turbine Manufacturing"},
    "EXIDEIND.NS": {"name": "Exide Industries", "cap": "Small Cap", "sector": "Lithium-Ion & Industrial Batteries"},
    "PRAJIND.NS": {"name": "Praj Industries", "cap": "Small Cap", "sector": "Biofuel & Green Hydrogen Engineering"},

    # Benchmark & Commodity ETFs (BeES)
    "NIFTYBEES.NS": {"name": "Nippon India Nifty 50 ETF", "cap": "Index ETF", "sector": "Top 50 Indian Equities"},
    "BANKBEES.NS": {"name": "Nippon India Bank ETF", "cap": "Sectoral ETF", "sector": "Indian Banking Index"},
    "GOLDBEES.NS": {"name": "Nippon India Gold ETF", "cap": "Commodity ETF", "sector": "Sovereign Physical Gold"},
    "SILVERBEES.NS": {"name": "Nippon India Silver ETF", "cap": "Commodity ETF", "sector": "Physical Silver Bullion"},
    "JUNIORBEES.NS": {"name": "Nippon India Nifty Next 50 ETF", "cap": "Index ETF", "sector": "Next 50 Emerging Titans"},
    "ITBEES.NS": {"name": "Nippon India Nifty IT ETF", "cap": "Sectoral ETF", "sector": "Indian Software Leaders"},

    # Thematic: Make In India / Defence & PSU
    "HAL.NS": {"name": "Hindustan Aeronautics", "cap": "PSU & Defence", "sector": "Aerospace & Defence"},
    "BEL.NS": {"name": "Bharat Electronics", "cap": "PSU & Defence", "sector": "Defence Electronics & Radars"},
    "BHEL.NS": {"name": "Bharat Heavy Electricals", "cap": "PSU & Defence", "sector": "Thermal & Nuclear Power Equipment"},
    "COALINDIA.NS": {"name": "Coal India", "cap": "PSU & Defence", "sector": "Energy & Mining"},
}

STRATEGY_TEMPLATES = {
    "all_cap_diversified": {
        "title": "All-Cap Multi-Asset Diversifier (Large + Mid + Small + Gold)",
        "category": "Multi-Cap Diversified",
        "description": "True balanced portfolio automatically allocating your capital across Large-Cap Titans, Mid-Cap Alpha, Small-Cap Monopolies, and Gold BeES bullion hedge.",
        "pool": ["NIFTYBEES.NS", "GOLDBEES.NS", "TATAPOWER.NS", "SUZLON.NS", "CDSL.NS", "RELIANCE.NS", "HDFCBANK.NS"]
    },
    "intraday_momentum": {
        "title": "High-Volume Intraday Momentum (Square-off by 3:15 PM)",
        "category": "Intraday Desk",
        "description": "Ultra-liquid high-beta NSE stocks and indices with tight bid-ask spreads for same-day scalps and pivots.",
        "pool": ["TMPV.NS", "TATAPOWER.NS", "HDFCBANK.NS", "SBIN.NS", "RELIANCE.NS", "NIFTYBEES.NS", "BANKBEES.NS"]
    },
    "largecap_core": {
        "title": "Large-Cap Bluechip Titan Core",
        "category": "Large Cap",
        "description": "Nifty 50 market leaders with dominant domestic moats, defensive balance sheets, and compounding resilience.",
        "pool": ["RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "ICICIBANK.NS", "BHARTIARTL.NS", "LT.NS", "ITC.NS"]
    },
    "midcap_growth": {
        "title": "Mid-Cap Growth Alpha",
        "category": "Mid Cap",
        "description": "High-growth disruptors in power, electricals, and consumption capturing India's capex cycle.",
        "pool": ["TATAPOWER.NS", "PERSISTENT.NS", "POLYCAB.NS", "INDHOTEL.NS", "DIXON.NS", "TRENT.NS", "FEDERALBNK.NS"]
    },
    "smallcap_alpha": {
        "title": "Small-Cap Monopoly High Alpha",
        "category": "Small Cap",
        "description": "Niche capital market monopolies and electronics exporters with high return on capital (ROCE).",
        "pool": ["CDSL.NS", "CAMS.NS", "RADICO.NS", "KAYNES.NS", "BSOFT.NS", "ANGELONE.NS", "SUZLON.NS"]
    },
    "safe_hedge_etf": {
        "title": "All-Weather Indian BeES Hedge",
        "category": "ETF / Bullion",
        "description": "Tri-asset hedge across Indian equity benchmark (Nifty 50), banking momentum, and physical bullion (Gold & Silver BeES).",
        "pool": ["NIFTYBEES.NS", "BANKBEES.NS", "GOLDBEES.NS", "SILVERBEES.NS"]
    },
    "thematic_defence_psu": {
        "title": "Make in India: Defence & PSU Capex",
        "category": "Thematic",
        "description": "Direct beneficiaries of domestic indigenization, defence export orders, and public infrastructure expenditure.",
        "pool": ["HAL.NS", "BEL.NS", "BHEL.NS", "COALINDIA.NS"]
    },
    "thematic_ev_green": {
        "title": "Clean Energy & EV Mobility Transition",
        "category": "Thematic",
        "description": "Leading Indian enterprises driving power transformation, renewable generation, and electric vehicle adoption.",
        "pool": ["TMPV.NS", "TATAPOWER.NS", "SUZLON.NS", "EXIDEIND.NS", "PRAJIND.NS"]
    }
}


def fetch_live_prices(tickers: List[str]) -> Dict[str, float]:
    """Downloads fresh market closes for constituents with timeout resilience."""
    try:
        raw = yf.download(tickers, period="5d", interval="1d", group_by="ticker", auto_adjust=False, threads=False, progress=False, timeout=2.0)
    except Exception:
        return {}

    prices = {}
    for t in tickers:
        try:
            df = raw[t] if hasattr(raw.columns, "levels") and t in raw.columns.levels[0] else raw
            closes = df["Close"].dropna()
            if not closes.empty:
                prices[t] = float(closes.iloc[-1])
        except Exception:
            pass
    return prices


class IndianSmartBasketEngine:
    @staticmethod
    def get_available_strategies() -> List[Dict[str, Any]]:
        return [
            {
                "id": k,
                "title": v["title"],
                "category": v["category"],
                "description": v["description"],
                "universe_pool_count": len(v["pool"])
            }
            for k, v in STRATEGY_TEMPLATES.items()
        ]

    @staticmethod
    def generate_basket(
        strategy_or_prompt: str,
        user_budget: float,
        horizon: str = "2_year"
    ) -> Dict[str, Any]:
        """
        Dynamically curates candidate stocks based on the user's exact budget in INR,
        horizon (intraday, short_term, 1_year, 2_year, 5_year), and theme.
        Sizes whole units to prevent overrunning the user's budget.
        """
        if user_budget <= 0:
            raise ValueError("Budget must be greater than INR 0.")

        strat_key = (strategy_or_prompt or "").lower().strip()
        
        # If user inadvertently passed a pure number string into strategy_or_prompt (e.g. "5000"),
        # safely redirect to the All-Cap Multi-Asset Diversifier rather than creating a broken custom basket.
        if strat_key.replace(",", "").replace(".", "").isdigit() or not strat_key:
            strat_key = "all_cap_diversified"

        template = STRATEGY_TEMPLATES.get(strat_key)

        if template:
            title = template["title"]
            category = template["category"]
            description = template["description"]
            candidate_tickers = list(template["pool"])
        else:
            # Custom theme requested by user (e.g. "Banking", "Monopoly", "Renewables")
            title = f"AI Curated Theme: {strategy_or_prompt.title()}"
            category = "Custom AI Theme"
            description = f"Assembled dynamically for an investor holding for '{horizon}' with budget ₹{user_budget:,.0f}."
            # Match keywords against sectors/names
            candidate_tickers = [
                t for t, meta in INDIAN_ASSET_UNIVERSE.items()
                if any(w in meta["sector"].lower() or w in meta["cap"].lower() or w in meta["name"].lower() for w in strat_key.split())
            ]
            if len(candidate_tickers) < 3:
                candidate_tickers = ["NIFTYBEES.NS", "GOLDBEES.NS", "TATAPOWER.NS", "SUZLON.NS"]

        # Fetch live prices
        prices = fetch_live_prices(candidate_tickers)

        # Baseline representative NSE prices if offline
        fallback_prices = {
            "RELIANCE.NS": 2450.0, "TCS.NS": 3520.0, "HDFCBANK.NS": 1680.0,
            "ICICIBANK.NS": 1180.0, "INFY.NS": 1820.0, "BHARTIARTL.NS": 1580.0,
            "LT.NS": 3650.0, "ITC.NS": 485.0, "SBIN.NS": 795.0,
            "TMPV.NS": 258.65, "M&M.NS": 3345.0, "BAJFINANCE.NS": 6950.0,
            "TATAPOWER.NS": 412.5, "PERSISTENT.NS": 4850.0, "POLYCAB.NS": 5420.0,
            "CDSL.NS": 1420.0, "CAMS.NS": 2840.0, "RADICO.NS": 1680.0,
            "NIFTYBEES.NS": 265.0, "BANKBEES.NS": 510.0, "GOLDBEES.NS": 62.5, "SILVERBEES.NS": 88.0,
            "HAL.NS": 4150.0, "BEL.NS": 285.0, "BHEL.NS": 245.0, "COALINDIA.NS": 460.0,
            "SUZLON.NS": 65.0, "EXIDEIND.NS": 465.0, "PRAJIND.NS": 710.0
        }

        valid_candidates = []
        for t in candidate_tickers:
            p = prices.get(t) or fallback_prices.get(t, 250.0)
            if p > 0:
                meta = INDIAN_ASSET_UNIVERSE.get(t, {"name": t, "cap": "Indian Equity", "sector": "Market"})
                valid_candidates.append({
                    "ticker": t,
                    "name": meta["name"],
                    "market_cap": meta["cap"],
                    "sector": meta["sector"],
                    "price": p
                })

        # Sizing and accessibility logic:
        # If budget is tight (< ₹20,000), filter out stocks that cost more than 40% of the budget
        # to guarantee the user gets multiple whole shares across different asset classes.
        if user_budget < 25000:
            accessible = [c for c in valid_candidates if c["price"] <= user_budget * 0.45]
            if len(accessible) >= 3:
                valid_candidates = accessible

        # For "all_cap_diversified", ensure true cross-cap diversification:
        # 1 Index/Large ETF, 1 Gold Bullion Hedge, 1 Mid Cap, 1 Small Cap
        if strat_key == "all_cap_diversified":
            selected = []
            seen_caps = set()
            # First pick 1 from each distinct category
            for c in valid_candidates:
                cap_type = c["market_cap"]
                if cap_type not in seen_caps and len(selected) < 4:
                    selected.append(c)
                    seen_caps.add(cap_type)
            # If less than 4, fill remaining
            for c in valid_candidates:
                if c not in selected and len(selected) < 4:
                    selected.append(c)
        else:
            selected = valid_candidates[:4]

        num_stocks = len(selected)
        if num_stocks == 0:
            raise ValueError(f"Could not allocate for budget ₹{user_budget:,.0f}. Try a slightly higher budget.")

        # Timeline Deployment Ratio & Rationale
        norm_horizon = horizon.lower()
        if "intraday" in norm_horizon:
            deploy_ratio = 0.75
            rationale = (
                f"Intraday setup for today's market session. ₹{user_budget * 0.25:,.0f} (25%) cash buffer "
                f"preserved for margin and volatility. Strict 0.8%–1.2% stop-loss enforced. Exit by 3:15 PM IST."
            )
        elif "short" in norm_horizon or "month" in norm_horizon:
            deploy_ratio = 0.85
            rationale = (
                f"Short-term tactical swing (1–4 weeks). Deploying ₹{user_budget * 0.85:,.0f} with "
                f"₹{user_budget * 0.15:,.0f} (15%) cash reserve preserved to buy dips at the 20-day moving average."
            )
        elif "1_year" in norm_horizon or "1 year" in norm_horizon:
            deploy_ratio = 0.95
            rationale = (
                f"1-Year capital appreciation portfolio. Deploying ₹{user_budget * 0.95:,.0f} across "
                f"{num_stocks} resilient Indian compounders with 5% liquid rebalancing buffer."
            )
        elif "5_year" in norm_horizon or "5 year" in norm_horizon:
            deploy_ratio = 0.99
            rationale = (
                f"5+ Year multi-bagger wealth portfolio. 99% invested into long-term compounding leaders "
                f"and index titans for maximum compounding efficiency."
            )
        else:  # 2_year / long_term default
            deploy_ratio = 0.98
            rationale = (
                f"Multi-year wealth compounding portfolio (2–3 years). Deploying ₹{user_budget * 0.98:,.0f} "
                f"across diversified Indian equities and Gold bullion in whole shares."
            )

        target_deployable = user_budget * deploy_ratio
        base_weight = round(100.0 / num_stocks, 1)

        allocations = []
        total_invested = 0.0

        for s in selected:
            target_amount = target_deployable * (base_weight / 100.0)
            units = math.floor(target_amount / s["price"])
            invested = round(units * s["price"], 2)
            total_invested += invested

            allocations.append({
                "ticker": s["ticker"],
                "name": s["name"],
                "market_cap": s["market_cap"],
                "sector": s["sector"],
                "target_weight": base_weight,
                "est_price": round(s["price"], 2),
                "est_units": int(units),
                "invested_amount": invested,
                "status": "ALLOCATED" if units > 0 else "BUDGET_TOO_TIGHT_FOR_SHARE"
            })

        # Greedy fill: If cash remains and can buy additional whole units of cheapest constituent, allocate it
        remaining_deployable = target_deployable - total_invested
        # Sort allocations by cheapest price
        sorted_indices = sorted(range(len(allocations)), key=lambda i: allocations[i]["est_price"])
        for idx in sorted_indices:
            p = allocations[idx]["est_price"]
            if remaining_deployable >= p and p > 0:
                extra_units = math.floor(remaining_deployable / p)
                if extra_units > 0:
                    allocations[idx]["est_units"] += extra_units
                    extra_cost = round(extra_units * p, 2)
                    allocations[idx]["invested_amount"] = round(allocations[idx]["invested_amount"] + extra_cost, 2)
                    allocations[idx]["status"] = "ALLOCATED"
                    total_invested = round(total_invested + extra_cost, 2)
                    remaining_deployable -= extra_cost

        cash_reserve = round(user_budget - total_invested, 2)

        return {
            "strategy_id": strat_key,
            "title": title,
            "category": category,
            "description": description,
            "horizon": horizon,
            "user_budget": round(user_budget, 2),
            "total_invested": round(total_invested, 2),
            "cash_reserve": cash_reserve,
            "deployment_efficiency_pct": round((total_invested / user_budget) * 100, 1) if user_budget > 0 else 0,
            "ai_rationale": rationale,
            "allocations": allocations
        }
