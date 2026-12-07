"use client";
import React, { useState, useEffect, useCallback } from "react";
import {
  TrendingUp,
  ShieldAlert,
  Activity,
  AlertTriangle,
  Search,
  Loader2,
  PieChart,
  Sparkles,
  LayoutDashboard,
  LogOut,
  User,
  Wallet,
  Radio,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Bot,
  Play,
  Pause,
  Trash2,
  PlusCircle,
  Tv,
  Layers,
  Send,
  Target,
  Edit3,
  Filter,
  Zap,
  X
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "");

interface TradeDecision {
  ticker: string;
  action: "BUY" | "SELL" | "HOLD";
  confidence_score: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH";
  quant_summary: string;
  news_sentiment: "BULLISH" | "BEARISH" | "NEUTRAL";
  media_analysis?: string;
  horizon_guidance?: string;
  rag_policy_applied: string;
  key_factors?: string[];
  target_price?: number;
  stop_loss_percentage: number;
  suggested_allocation_inr?: number;
  suggested_shares?: number;
}

interface ChartPoint {
  date: string;
  price: number;
  sma20: number | null;
}

interface ExecutedTrade {
  id: number;
  timestamp: string;
  ticker: string;
  action: string;
  shares: number;
  entry_price: number;
  total_value: number;
  stop_loss_price: number | null;
  confidence_score: number;
  realized_pnl: number | null;
  currency: string;
}

interface HoldingItem {
  ticker: string;
  shares: number;
  avg_cost: number;
  stop_loss_price: number | null;
  ltp: number | null;
  market_value: number | null;
  unrealized_pnl: number | null;
}

interface PortfolioSummary {
  cash_balance: number;
  initial_balance: number;
  invested_cost: number;
  market_value: number;
  total_equity: number;
  unrealized_pnl: number;
  realized_pnl: number;
  currency: string;
  holdings: HoldingItem[];
  trade_count: number;
  recent_trades: ExecutedTrade[];
}

interface ScannerSignal {
  ticker: string;
  name: string;
  segment: string;
  setup: string;
  action: string;
  entry: number;
  target: number | null;
  stop_loss: number | null;
  score: number;
  rsi: number;
  vol_ratio: number;
  as_of: string;
}

interface BasketAllocation {
  ticker: string;
  name: string;
  market_cap: string;
  sector: string;
  target_weight: number;
  est_price: number;
  est_units: number;
  invested_amount: number;
  status: string;
}

interface BasketResponse {
  title: string;
  category: string;
  description: string;
  horizon: string;
  user_budget: number;
  total_invested: number;
  cash_reserve: number;
  deployment_efficiency_pct: number;
  ai_rationale: string;
  allocations: BasketAllocation[];
}

interface SIPBot {
  id: number;
  ticker: string;
  amount_per_interval: number;
  currency: string;
  frequency: string;
  horizon: string;
  min_confidence: number;
  status: "ACTIVE" | "PAUSED";
  created_at: string;
  total_invested: number;
  executions_count: number;
}

interface BroadcastAnchorItem {
  show: string;
  topic: string;
  summary: string;
  sentiment: string;
  key_levels: string;
}

interface BroadcastStockNews {
  ticker: string;
  name: string;
  anchor_verdict: string;
}

interface BroadcastPulseData {
  source: string;
  broadcast_date: string;
  key_shows: string[];
  headline_theme: string;
  anchor_consensus: BroadcastAnchorItem[];
  top_stocks_in_news: BroadcastStockNews[];
  recent_wire_headlines?: string[];
}

interface IntradayMorningCall {
  show: string;
  ticker: string;
  action: string;
  entry_zone: string;
  stop_loss: string;
  target: string;
  trigger: string;
}

interface IntradayScalpSetup {
  ticker: string;
  name: string;
  action: string;
  entry: number;
  stop_loss: number;
  target: number;
  risk_reward: string;
  vwap_status: string;
  rsi_15m: number;
  vol_expansion: string;
}

interface IntradayDeskData {
  status: string;
  market_session: string;
  square_off_policy: string;
  cnbc_morning_calls: IntradayMorningCall[];
  top_intraday_scalps: IntradayScalpSetup[];
}

const POPULAR_NSE_TICKERS = [
  "TCS.NS",
  "RELIANCE.NS",
  "HDFCBANK.NS",
  "TATAPOWER.NS",
  "NIFTYBEES.NS",
  "GOLDBEES.NS",
  "CDSL.NS",
  "HAL.NS"
];

export default function QuantMindProApp() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [initialCapitalInput, setInitialCapitalInput] = useState("50000");
  const [authError, setAuthError] = useState<string | null>(null);

  // Capital Adjustment Modal
  const [showCapitalModal, setShowCapitalModal] = useState(false);
  const [newCapitalValue, setNewCapitalValue] = useState("");
  const [updatingCapital, setUpdatingCapital] = useState(false);

  // Screener Filtering
  const [screenerSegmentFilter, setScreenerSegmentFilter] = useState("ALL");
  const [screenerSearch, setScreenerSearch] = useState("");

  // CNBC Awaaz Broadcast Pulse Wire
  const [broadcastPulse, setBroadcastPulse] = useState<BroadcastPulseData | null>(null);
  const [broadcastLoading, setBroadcastLoading] = useState(false);

  const [currentView, setCurrentView] = useState<"dashboard" | "intraday" | "scanner" | "baskets" | "sip" | "portfolio">("dashboard");

  // Intraday Trading Desk
  const [intradayData, setIntradayData] = useState<IntradayDeskData | null>(null);
  const [intradayLoading, setIntradayLoading] = useState(false);
  const [intradayBudget, setIntradayBudget] = useState("20000");
  const [intradayTimeWindow, setIntradayTimeWindow] = useState("morning");

  // Advisory Consultation Inputs (Ticker, Horizon, Budget) - 100% User Configured
  const [ticker, setTicker] = useState("TCS.NS");
  const [userHorizon, setUserHorizon] = useState("2_year");
  const [userBudget, setUserBudget] = useState("25000");

  const [loading, setLoading] = useState(false);
  const [streamStep, setStreamStep] = useState<string | null>(null);
  const [executingTrade, setExecutingTrade] = useState(false);
  const [decision, setDecision] = useState<TradeDecision | null>(null);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);

  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [scannerSignals, setScannerSignals] = useState<ScannerSignal[]>([]);
  const [scannerLoading, setScannerLoading] = useState(false);

  // Dynamic Smart Baskets (Portfolio Diversifier across Large, Mid, Small & Gold)
  const [basketBudget, setBasketBudget] = useState("5000");
  const [selectedStrategy, setSelectedStrategy] = useState("all_cap_diversified");
  const [customThemePrompt, setCustomThemePrompt] = useState("");
  const [basketHorizon, setBasketHorizon] = useState("2_year");
  const [basketData, setBasketData] = useState<BasketResponse | null>(null);
  const [basketLoading, setBasketLoading] = useState(false);
  const [deployingBasket, setDeployingBasket] = useState(false);

  // AI SIP Bots
  const [sipBots, setSipBots] = useState<SIPBot[]>([]);
  const [newSipTicker, setNewSipTicker] = useState("NIFTYBEES.NS");
  const [newSipAmount, setNewSipAmount] = useState("5000");
  const [newSipFreq, setNewSipFreq] = useState<"MONTHLY" | "WEEKLY">("MONTHLY");
  const [newSipConfidence, setNewSipConfidence] = useState("75");
  const [sipActionMsg, setSipActionMsg] = useState<string | null>(null);

  const authHeaders = useCallback(() => {
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  }, [token]);

  // Load Session on Mount
  useEffect(() => {
    const savedToken = localStorage.getItem("quantmind_token");
    const savedUser = localStorage.getItem("quantmind_user");
    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(savedUser);
      fetch(`${API_BASE_URL}/api/v1/auth/me`, {
        headers: { Authorization: `Bearer ${savedToken}` },
      })
        .then((res) => {
          if (!res.ok) handleLogout();
        })
        .catch(() => {});
    }
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("quantmind_token");
    localStorage.removeItem("quantmind_user");
    setToken(null);
    setUser(null);
    setPortfolio(null);
  };

  const fetchPortfolio = useCallback(() => {
    if (!token) return;
    fetch(`${API_BASE_URL}/api/v1/portfolio`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setPortfolio(data);
      })
      .catch(() => {});
  }, [token, authHeaders]);

  const fetchScanner = useCallback(() => {
    setScannerLoading(true);
    fetch(`${API_BASE_URL}/api/v1/scanner/signals`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.signals) setScannerSignals(data.signals);
      })
      .catch(() => {})
      .finally(() => setScannerLoading(false));
  }, []);

  const fetchSips = useCallback(() => {
    if (!token) return;
    fetch(`${API_BASE_URL}/api/v1/sip`, { headers: authHeaders() })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.sips) setSipBots(data.sips);
      })
      .catch(() => {});
  }, [token, authHeaders]);

  const fetchBroadcastPulse = useCallback(() => {
    setBroadcastLoading(true);
    fetch(`${API_BASE_URL}/api/v1/broadcast/daily-pulse`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setBroadcastPulse(data);
      })
      .catch(() => {})
      .finally(() => setBroadcastLoading(false));
  }, []);

  const fetchIntradayDesk = useCallback(() => {
    setIntradayLoading(true);
    fetch(`${API_BASE_URL}/api/v1/intraday/desk`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setIntradayData(data);
      })
      .catch(() => {})
      .finally(() => setIntradayLoading(false));
  }, []);

  useEffect(() => {
    fetchBroadcastPulse();
    fetchIntradayDesk();
  }, [fetchBroadcastPulse, fetchIntradayDesk]);

  useEffect(() => {
    if (token) {
      fetchPortfolio();
      fetchScanner();
      fetchSips();
    }
  }, [token, fetchPortfolio, fetchScanner, fetchSips]);

  const handleUpdateCapital = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(newCapitalValue);
    if (!val || val <= 0 || !token) return;
    setUpdatingCapital(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/portfolio/capital`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ amount: val }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.portfolio) setPortfolio(data.portfolio);
        setShowCapitalModal(false);
        setNewCapitalValue("");
      }
    } catch (err) {
      console.error(err);
    } finally {
      setUpdatingCapital(false);
    }
  };

  // Auth Handler
  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = authMode === "login" ? "/api/v1/auth/login" : "/api/v1/auth/register";
    const payload =
      authMode === "login"
        ? { username: usernameInput, password: passwordInput }
        : {
            username: usernameInput,
            password: passwordInput,
            initial_capital: parseFloat(initialCapitalInput) || 100000.0,
          };
    try {
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Authentication failed");

      setToken(data.access_token);
      setUser(data.user.username);
      localStorage.setItem("quantmind_token", data.access_token);
      localStorage.setItem("quantmind_user", data.user.username);
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  // Run Real-Time Streaming Analysis with User's Exact Budget & Horizon
  const handleAnalyze = async (overrideTicker?: string) => {
    const targetTicker = (overrideTicker || ticker).trim().toUpperCase();
    if (!targetTicker || !token) return;
    setTicker(targetTicker);
    setLoading(true);
    setStreamStep("Initializing Indian Market Committee...");
    setDecision(null);

    // Fetch Chart
    try {
      const chartRes = await fetch(`${API_BASE_URL}/api/v1/chart/${targetTicker}`);
      if (chartRes.ok) {
        const cData = await chartRes.json();
        if (cData?.history) setChartData(cData.history);
      }
    } catch {}

    // Open Real-Time SSE Stream with User's Exact Horizon & Budget
    const parsedBudget = parseFloat(userBudget) || 50000;
    const sseUrl = `${API_BASE_URL}/api/v1/analyze/stream/${encodeURIComponent(
      targetTicker
    )}?token=${encodeURIComponent(token)}&horizon=${userHorizon}&budget=${parsedBudget}`;

    const eventSource = new EventSource(sseUrl);

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.detail) setStreamStep(data.detail);
        if (data.decision) setDecision(data.decision);

        if (data.node === "chief_risk_officer" || data.node === "safety_override" || data.node === "error") {
          setTimeout(() => {
            eventSource.close();
            setLoading(false);
            setStreamStep(null);
          }, 300);
        }
      } catch (err) {
        eventSource.close();
        setLoading(false);
      }
    };

    eventSource.onerror = () => {
      eventSource.close();
      setLoading(false);
      setStreamStep(null);
    };
  };

  // Execute Order with User's Explicitly Requested Trade Budget & Whole Shares
  const handleExecuteOrder = async () => {
    if (!decision || !token) return;
    setExecutingTrade(true);
    try {
      const parsedBudget = parseFloat(userBudget) || undefined;
      const res = await fetch(`${API_BASE_URL}/api/v1/portfolio/execute`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ticker: decision.ticker,
          action: decision.action === "HOLD" ? "BUY" : decision.action,
          stop_loss_percentage: decision.stop_loss_percentage,
          confidence_score: decision.confidence_score,
          rag_policy_applied: decision.rag_policy_applied,
          budget_inr: parsedBudget,
          shares: decision.suggested_shares || undefined,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        if (updated?.portfolio) setPortfolio(updated.portfolio);
        fetchPortfolio();
      } else {
        const err = await res.json();
        alert(`Order rejected: ${err.detail}`);
      }
    } catch (e: any) {
      alert(`Trade error: ${e.message}`);
    } finally {
      setExecutingTrade(false);
    }
  };

  // Sell Holding
  const handleSellHolding = async (holdingTicker: string, sharesToSell?: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/portfolio/execute`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ticker: holdingTicker,
          action: "SELL",
          stop_loss_percentage: 0,
          confidence_score: 90,
          rag_policy_applied: "User Manual Exit",
          shares: sharesToSell || null,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        if (updated?.portfolio) setPortfolio(updated.portfolio);
        fetchPortfolio();
      } else {
        const err = await res.json();
        alert(`Sell error: ${err.detail}`);
      }
    } catch (e: any) {
      alert(`Sell error: ${e.message}`);
    }
  };

  // Generate Dynamic AI Basket
  const handleGenerateBasket = async () => {
    setBasketLoading(true);
    try {
      let targetStrat = selectedStrategy;
      let targetBudget = parseFloat(basketBudget) || 5000;

      const trimmedPrompt = customThemePrompt.trim();
      if (trimmedPrompt) {
        // If user typed a numeric budget into the prompt box (like "5000"),
        // automatically adopt it as the budget rather than a custom strategy title!
        const parsedNum = parseFloat(trimmedPrompt.replace(/,/g, ""));
        if (!isNaN(parsedNum) && parsedNum > 0) {
          targetBudget = parsedNum;
          setBasketBudget(String(parsedNum));
          setCustomThemePrompt("");
          targetStrat = selectedStrategy;
        } else {
          targetStrat = trimmedPrompt;
        }
      }

      const res = await fetch(`${API_BASE_URL}/api/v1/baskets/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          strategy: targetStrat,
          amount: targetBudget,
          horizon: basketHorizon,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setBasketData(data);
      }
    } catch {} finally {
      setBasketLoading(false);
    }
  };

  // Execute Intraday MIS Scalp Setup
  const handleExecuteIntraday = async (setup: IntradayScalpSetup) => {
    if (!token) return;
    setExecutingTrade(true);
    try {
      const budget = parseFloat(intradayBudget) || 20000;
      const shares = Math.max(1, Math.floor(budget / setup.entry));
      const stopLossPct = Number((((setup.entry - setup.stop_loss) / setup.entry) * 100).toFixed(2));
      const res = await fetch(`${API_BASE_URL}/api/v1/portfolio/execute`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ticker: setup.ticker,
          action: "BUY",
          stop_loss_percentage: stopLossPct,
          confidence_score: 88,
          rag_policy_applied: `MIS Intraday Scalp (${intradayTimeWindow.toUpperCase()} window, 3:15 PM Square-Off)`,
          budget_inr: budget,
          shares: shares,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        if (updated?.portfolio) setPortfolio(updated.portfolio);
        fetchPortfolio();
        alert(`⚡ Intraday MIS Order Executed!\n${shares} shares of ${setup.name} (${setup.ticker}) at ₹${setup.entry}.\nStop Loss: ₹${setup.stop_loss} (${stopLossPct}%).\nTarget: ₹${setup.target}.\nMandatory Square-off: 3:15 PM IST.`);
      } else {
        const err = await res.json();
        alert(`Intraday Order Rejected: ${err.detail}`);
      }
    } catch (e: any) {
      alert(`Intraday Order Error: ${e.message}`);
    } finally {
      setExecutingTrade(false);
    }
  };

  // 1-Click Deploy Basket to Paper Portfolio
  const handleDeployBasket = async () => {
    if (!basketData || !token) return;
    setDeployingBasket(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/baskets/deploy`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: basketData.title,
          allocations: basketData.allocations,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.portfolio) setPortfolio(data.portfolio);
        alert(`Smart Basket deployed into your portfolio! Total Invested: ₹${data.total_invested.toLocaleString("en-IN")}`);
        setCurrentView("portfolio");
      } else {
        const err = await res.json();
        alert(`Basket deployment failed: ${err.detail}`);
      }
    } catch (e: any) {
      alert(`Deployment error: ${e.message}`);
    } finally {
      setDeployingBasket(false);
    }
  };

  // SIP Handlers
  const handleCreateSip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/sip`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          ticker: newSipTicker,
          amount: parseFloat(newSipAmount) || 5000,
          frequency: newSipFreq,
          horizon: "long_term",
          min_confidence: parseInt(newSipConfidence) || 75,
        }),
      });
      if (res.ok) {
        setSipActionMsg(`AI SIP Bot created for ${newSipTicker.toUpperCase()} (₹${parseFloat(newSipAmount).toLocaleString("en-IN")}/${newSipFreq.toLowerCase()})!`);
        fetchSips();
        setTimeout(() => setSipActionMsg(null), 3000);
      }
    } catch {}
  };

  const handleExecuteSip = async (sipId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/sip/${sipId}/execute`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (res.ok) {
        if (data?.portfolio) setPortfolio(data.portfolio);
        setSipActionMsg(
          `Executed SIP installment: bought ${data.trade.shares} shares of ${data.trade.ticker} at ₹${data.trade.entry_price} (Total ₹${data.trade.total_value.toLocaleString("en-IN")}).`
        );
        fetchSips();
        setTimeout(() => setSipActionMsg(null), 4000);
      } else {
        alert(`SIP execution failed: ${data.detail}`);
      }
    } catch (e: any) {
      alert(`SIP execution error: ${e.message}`);
    }
  };

  const handleToggleSip = async (sipId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/sip/${sipId}/toggle`, {
        method: "PATCH",
        headers: authHeaders(),
      });
      if (res.ok) fetchSips();
    } catch {}
  };

  const handleDeleteSip = async (sipId: number) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/api/v1/sip/${sipId}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (res.ok) fetchSips();
    } catch {}
  };

  // Sign In / Register View
  if (!user || !token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-3xl w-full max-w-md space-y-6 shadow-2xl">
          <div className="text-center space-y-2">
            <div className="inline-flex bg-emerald-500/10 border border-emerald-500/30 p-3 rounded-2xl text-emerald-400 mb-2">
              <Sparkles className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-black bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
              QuantMind Pro (NSE Desk)
            </h1>
            <p className="text-slate-400 text-xs">
              Autonomous Multi-Agent Committee & CNBC Awaaz Broadcast Extraction Desk (NSE / BSE).
            </p>
          </div>

          <div className="bg-slate-950/70 border border-slate-800/80 p-3.5 rounded-2xl text-[11px] text-slate-400 space-y-1.5">
            <p className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Tv className="w-3.5 h-3.5 text-cyan-400" /> Automated Indian Market Show Extraction:
            </p>
            <p>• Agents distill daily discussions from CNBC Awaaz, Zee Business & Moneycontrol so you don&apos;t have to watch business videos.</p>
            <p>• Dynamic Smart Baskets tailored to your exact budget in INR (₹) and holding horizon.</p>
          </div>

          {authError && (
            <div className="bg-red-950/50 border border-red-800 text-red-200 p-3 rounded-xl text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            <div>
              <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1">
                Trader Username
              </label>
              <input
                type="text"
                required
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="dalal_street_pro"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1">
                Password
              </label>
              <input
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
            {authMode === "register" && (
              <div>
                <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1">
                  Starting Paper Capital (₹ INR) - Set Your Own Balance
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3 text-slate-500 font-mono text-xs">₹</span>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    required
                    value={initialCapitalInput}
                    onChange={(e) => setInitialCapitalInput(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-4 py-3 text-xs text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Choose any starting capital to test with (e.g. ₹25,000, ₹50,000, ₹2,00,000). You can also adjust it anytime.
                </span>
              </div>
            )}
            <button
              type="submit"
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-xl text-xs transition-all cursor-pointer shadow-lg shadow-emerald-500/20"
            >
              {authMode === "login" ? "Access Institutional Trading Desk" : "Register Multi-Tenant Account"}
            </button>
          </form>

          <div className="text-center">
            <button
              onClick={() => {
                setAuthError(null);
                setAuthMode(authMode === "login" ? "register" : "login");
              }}
              className="text-xs text-slate-400 hover:text-emerald-400 cursor-pointer transition-colors"
            >
              {authMode === "login"
                ? "Need a new desk account? Register here"
                : "Already registered? Login to your desk"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col md:flex-row">
      {/* Sidebar Navigation */}
      <aside className="w-full md:w-64 bg-slate-900 border-r border-slate-800 p-5 flex flex-col justify-between shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/10 border border-emerald-500/30 p-2.5 rounded-2xl text-emerald-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-base tracking-tight bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                QuantMind Pro
              </h2>
              <p className="text-[10px] text-slate-400 font-mono">NSE/BSE Indian Market Committee</p>
            </div>
          </div>

          <nav className="space-y-1.5 font-medium text-xs">
            <button
              onClick={() => setCurrentView("dashboard")}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer ${
                currentView === "dashboard"
                  ? "bg-emerald-500 text-slate-950 font-bold shadow-lg"
                  : "text-slate-400 hover:bg-slate-800/60"
              }`}
            >
              <LayoutDashboard className="w-4 h-4" /> AI Terminal & Media Desk
            </button>

            <button
              onClick={() => {
                setCurrentView("intraday");
                fetchIntradayDesk();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer ${
                currentView === "intraday"
                  ? "bg-amber-500 text-slate-950 font-bold shadow-lg shadow-amber-500/20"
                  : "text-slate-400 hover:bg-slate-800/60"
              }`}
            >
              <Zap className="w-4 h-4 text-amber-400" /> ⚡ Intraday Trading Desk
            </button>

            <button
              onClick={() => setCurrentView("scanner")}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer ${
                currentView === "scanner"
                  ? "bg-emerald-500 text-slate-950 font-bold shadow-lg"
                  : "text-slate-400 hover:bg-slate-800/60"
              }`}
            >
              <TrendingUp className="w-4 h-4" /> Radar Screener (Intraday & Swing)
            </button>

            <button
              onClick={() => setCurrentView("baskets")}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer ${
                currentView === "baskets"
                  ? "bg-emerald-500 text-slate-950 font-bold shadow-lg"
                  : "text-slate-400 hover:bg-slate-800/60"
              }`}
            >
              <PieChart className="w-4 h-4" /> Smart Baskets (Diversifier)
            </button>

            <button
              onClick={() => setCurrentView("sip")}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer ${
                currentView === "sip"
                  ? "bg-emerald-500 text-slate-950 font-bold shadow-lg"
                  : "text-slate-400 hover:bg-slate-800/60"
              }`}
            >
              <Bot className="w-4 h-4" /> AI SIP Bot Manager
            </button>

            <button
              onClick={() => setCurrentView("portfolio")}
              className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl transition-all cursor-pointer ${
                currentView === "portfolio"
                  ? "bg-emerald-500 text-slate-950 font-bold shadow-lg"
                  : "text-slate-400 hover:bg-slate-800/60"
              }`}
            >
              <Wallet className="w-4 h-4" /> Portfolio & Holdings
            </button>
          </nav>
        </div>

        {/* User Balance Footer */}
        <div className="space-y-4 pt-4 border-t border-slate-800/80">
          {portfolio && (
            <div className="bg-slate-950 border border-slate-800 p-3.5 rounded-2xl space-y-1 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-400 uppercase">Virtual Buying Power</span>
                <button
                  onClick={() => {
                    setNewCapitalValue(portfolio.cash_balance.toString());
                    setShowCapitalModal(true);
                  }}
                  className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono flex items-center gap-1 cursor-pointer hover:underline"
                >
                  <Edit3 className="w-3 h-3" /> Edit Capital
                </button>
              </div>
              <div className="text-emerald-400 font-bold text-sm">
                ₹{portfolio.cash_balance.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </div>
              <div className="flex justify-between text-[10px] text-slate-400 pt-1">
                <span>Holdings:</span>
                <span className="text-slate-200">₹{portfolio.market_value.toLocaleString("en-IN")}</span>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-slate-300 font-mono">
              <User className="w-3.5 h-3.5 text-emerald-400" />
              <span>{user}</span>
            </div>
            <button
              onClick={handleLogout}
              title="Logout"
              className="text-slate-500 hover:text-red-400 cursor-pointer p-1.5 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main View Area */}
      <main className="flex-1 p-6 md:p-10 overflow-y-auto">
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Statutory Banner */}
          <div className="bg-slate-900/80 border border-slate-800 px-4 py-2.5 rounded-2xl flex items-center justify-between text-[11px] text-slate-400">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>
                <strong>NSE / BSE Desk:</strong> Multi-Agent Committee active. Currency: <strong>INR (₹)</strong>
              </span>
            </div>
            <span className="text-[10px] text-slate-500 hidden sm:inline">
              Educational Paper Trading Simulator • Not SEBI Investment Advice
            </span>
          </div>

          {/* VIEW 1: AI TERMINAL & BROADCAST SENTIMENT DESK */}
          {currentView === "dashboard" && (
            <div className="space-y-6 animate-fade-in">
              <div>
                <h1 className="text-2xl font-black text-slate-100 flex items-center gap-2">
                  <Radio className="w-6 h-6 text-emerald-400" />
                  AI Committee & Broadcast Sentiment Desk
                </h1>
                <p className="text-slate-400 text-xs mt-1">
                  Tell the committee your budget and horizon. The agents check technicals and extract daily discussions
                  from CNBC Awaaz, Zee Business & Moneycontrol so you don&apos;t have to watch hours of business TV.
                </p>
              </div>

              {/* Live CNBC Awaaz Broadcast Wire Card */}
              {broadcastPulse && (
                <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-cyan-800/40 p-6 rounded-3xl space-y-4 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
                        <Tv className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-100 text-sm">CNBC Awaaz & Dalal Street Broadcast Pulse</h3>
                          <span className="bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                            Live Wire
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Daily channel consensus extracted from Kamai Ka Adda, Awaaz Samachar & Zee Business (no videos to watch)
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-800">
                      {broadcastPulse.broadcast_date}
                    </span>
                  </div>

                  {/* Headline Show Theme */}
                  <div className="bg-slate-950/80 border border-cyan-950/60 p-3.5 rounded-2xl flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-cyan-200 font-medium leading-relaxed">
                      <strong>Today&apos;s Broadcast Consensus:</strong> {broadcastPulse.headline_theme}
                    </p>
                  </div>

                  {/* 3 Show Consensus Columns */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {broadcastPulse.anchor_consensus.map((c, i) => (
                      <div key={i} className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-bold text-cyan-400">{c.show}</span>
                          <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
                            {c.sentiment}
                          </span>
                        </div>
                        <h4 className="text-xs font-semibold text-slate-200">{c.topic}</h4>
                        <p className="text-[11px] text-slate-400 leading-relaxed">{c.summary}</p>
                        <div className="text-[10px] font-mono text-slate-500 pt-1 border-t border-slate-900">
                          {c.key_levels}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Top Stocks in News with Direct Click-to-Analyze */}
                  <div className="pt-2 border-t border-slate-800/60">
                    <span className="text-[10px] uppercase font-mono text-slate-400 block mb-2">
                      Top Stocks Discussed On Air (Click to Analyze):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
                      {broadcastPulse.top_stocks_in_news.map((item, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            setTicker(item.ticker);
                            handleAnalyze(item.ticker);
                          }}
                          className="bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/50 p-3 rounded-2xl text-left transition-all cursor-pointer group"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-xs text-slate-100 group-hover:text-cyan-300">
                              {item.ticker}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-400" />
                          </div>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">{item.name}</p>
                          <p className="text-[10px] text-cyan-400/90 font-mono mt-1 line-clamp-2">
                            {item.anchor_verdict}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Consultation Setup: Ticker, Holding Horizon & Budget */}
              <div className="bg-slate-900 p-6 rounded-3xl border border-slate-800 space-y-4 shadow-xl">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Ticker Search */}
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5 flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-emerald-400" /> Asset Ticker (NSE / BSE)
                    </label>
                    <input
                      type="text"
                      value={ticker}
                      onChange={(e) => setTicker(e.target.value)}
                      placeholder="e.g. TCS.NS, RELIANCE.NS, NIFTYBEES.NS"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 font-mono uppercase focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {/* Holding Horizon */}
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-cyan-400" /> How Long Will You Hold?
                    </label>
                    <select
                      value={userHorizon}
                      onChange={(e) => setUserHorizon(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none"
                    >
                      <option value="intraday">Intraday (Same-Day MIS Square-off)</option>
                      <option value="short_term">Short-Term Tactical / Swing (1–3 Months)</option>
                      <option value="1_year">1 Year (Capital Growth)</option>
                      <option value="2_year">2–3 Years (Wealth Building & Compounding)</option>
                      <option value="5_year">5+ Years (Multi-Year SIP Core)</option>
                    </select>
                  </div>

                  {/* Allocated Trade Budget */}
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5 flex items-center gap-1.5">
                      <Wallet className="w-3.5 h-3.5 text-amber-400" /> What is Your Budget for this Stock? (₹)
                    </label>
                    <input
                      type="number"
                      value={userBudget}
                      onChange={(e) => setUserBudget(e.target.value)}
                      placeholder="50000"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-slate-100 font-mono focus:outline-none"
                    />
                  </div>
                </div>

                {/* Popular Quick Select Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/60">
                  <span className="text-[10px] uppercase font-mono text-slate-500">Popular Indian Assets:</span>
                  {POPULAR_NSE_TICKERS.map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        setTicker(t);
                        handleAnalyze(t);
                      }}
                      className={`text-[11px] font-mono px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                        ticker === t
                          ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                          : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800/80"
                      }`}
                    >
                      {t.replace(".NS", "")}
                    </button>
                  ))}
                  <button
                    onClick={() => handleAnalyze()}
                    disabled={loading}
                    className="ml-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer transition-all shadow-md shadow-emerald-500/10"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <TrendingUp className="w-4 h-4" />}
                    {loading ? "Committee Deliberating..." : "Convene Committee"}
                  </button>
                </div>
              </div>

              {/* Streaming Progress Toast */}
              {loading && streamStep && (
                <div className="bg-slate-900 border border-emerald-500/30 p-4 rounded-2xl flex items-center gap-3 text-xs text-slate-300 animate-pulse">
                  <Loader2 className="w-4 h-4 text-emerald-400 animate-spin shrink-0" />
                  <div>
                    <span className="text-emerald-400 font-bold">Committee Status:</span> {streamStep}
                  </div>
                </div>
              )}

              {/* 30-Day Chart with SMA20 */}
              {chartData.length > 0 && (
                <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-200 text-xs">
                        {ticker.toUpperCase()} — 30-Day Price Action vs 20 SMA
                      </h3>
                      <p className="text-[10px] text-slate-500 font-mono">Daily Candles via Yahoo Finance</p>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] font-mono">
                      <span className="flex items-center gap-1 text-emerald-400">
                        <span className="w-2.5 h-1 bg-emerald-400 rounded-full inline-block"></span> Price
                      </span>
                      <span className="flex items-center gap-1 text-cyan-400">
                        <span className="w-2.5 h-1 bg-cyan-400 rounded-full inline-block"></span> 20 SMA
                      </span>
                    </div>
                  </div>
                  <div style={{ width: "100%", height: 230 }}>
                    <ResponsiveContainer>
                      <AreaChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" stroke="#64748b" fontSize={10} />
                        <YAxis domain={["auto", "auto"]} stroke="#64748b" fontSize={10} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            borderColor: "#1e293b",
                            fontSize: "11px",
                            borderRadius: "12px",
                          }}
                        />
                        <Area type="monotone" dataKey="price" stroke="#10b981" fillOpacity={0.2} fill="#10b981" />
                        <Line type="monotone" dataKey="sma20" stroke="#06b6d4" strokeWidth={1.5} dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* COMMITTEE DECISION DASHBOARD */}
              {decision && (
                <div className="space-y-5 animate-fade-in">
                  {/* Top Metric Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between">
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Consensus Verdict</span>
                      <div className="text-3xl font-black font-mono my-1">
                        <span
                          className={
                            decision.action === "BUY"
                              ? "text-emerald-400"
                              : decision.action === "SELL"
                              ? "text-red-400"
                              : "text-amber-400"
                          }
                        >
                          {decision.action}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        Target: ₹{decision.target_price ? decision.target_price.toLocaleString("en-IN") : "N/A"}
                      </span>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between">
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Confidence Rating</span>
                      <div className="text-3xl font-bold font-mono text-slate-100 my-1">
                        {decision.confidence_score}
                        <span className="text-sm text-slate-500">/100</span>
                      </div>
                      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-emerald-400 h-full rounded-full"
                          style={{ width: `${decision.confidence_score}%` }}
                        ></div>
                      </div>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between">
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Assessed Risk Tier</span>
                      <div className="text-2xl font-bold font-mono text-amber-400 my-1 flex items-center gap-2">
                        <ShieldAlert className="w-5 h-5 text-amber-400" />
                        {decision.risk_level}
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">
                        Stop Loss: {decision.stop_loss_percentage}%
                      </span>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between">
                      <span className="text-slate-400 text-[10px] uppercase font-semibold">Broadcast Sentiment</span>
                      <div className="text-2xl font-bold font-mono text-cyan-400 my-1 flex items-center gap-2">
                        <Radio className="w-5 h-5 text-cyan-400" />
                        {decision.news_sentiment}
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono">CNBC Awaaz / TV Extract</span>
                    </div>
                  </div>

                  {/* Dynamic Sizing & 1-Click Execution */}
                  <div className="bg-gradient-to-r from-slate-900 to-slate-900/90 border border-slate-800 p-5 rounded-3xl flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                        <Target className="w-4 h-4 text-emerald-400" />
                        <span>Sized for Your Budget of ₹{parseFloat(userBudget).toLocaleString("en-IN")}:</span>
                      </div>
                      <p className="text-slate-400 text-xs">
                        Recommended allocation:{" "}
                        <strong className="text-emerald-400 font-mono">
                          ₹{(decision.suggested_allocation_inr || parseFloat(userBudget)).toLocaleString("en-IN")}
                        </strong>{" "}
                        ({decision.suggested_shares ? `${decision.suggested_shares} whole shares` : "Whole units"}) with strict 1% risk ceiling.
                      </p>
                    </div>

                    <button
                      onClick={handleExecuteOrder}
                      disabled={executingTrade}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-3 rounded-2xl text-xs cursor-pointer flex items-center gap-2 shadow-lg shadow-emerald-500/20 whitespace-nowrap"
                    >
                      {executingTrade ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      {executingTrade ? "Executing..." : `Execute ${decision.action} Order`}
                    </button>
                  </div>

                  {/* CNBC Awaaz Broadcast Insights + Horizon Perspective */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* CNBC Awaaz Show Extraction Card */}
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-3">
                      <div className="flex items-center gap-2 text-cyan-400 font-semibold text-xs uppercase font-mono">
                        <Tv className="w-4 h-4" />
                        CNBC Awaaz & Dalal Street Broadcast Pulse
                      </div>
                      <p className="text-slate-300 text-xs leading-relaxed">
                        {decision.media_analysis ||
                          "Market show panelists highlight steady volume accumulation, institutional support at the 20-day moving average, and positive earnings guidance."}
                      </p>
                      <div className="pt-2 text-[10px] text-slate-500 border-t border-slate-800/80 flex items-center gap-1.5">
                        <Radio className="w-3 h-3 text-cyan-400" />
                        <span>Automated Show Digest (No need to watch hours of business TV)</span>
                      </div>
                    </div>

                    {/* Horizon Specific Advisory */}
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-3">
                      <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs uppercase font-mono">
                        <Clock className="w-4 h-4" />
                        Advisory Verdict for Your Horizon ({userHorizon.replace("_", " ").toUpperCase()})
                      </div>
                      <p className="text-slate-300 text-xs leading-relaxed">
                        {decision.horizon_guidance ||
                          (userHorizon === "intraday" || userHorizon === "short_term"
                            ? "For short-term trades, enforce a tight stop-loss below the pivot level and book profits at target resistance."
                            : "For multi-year wealth accumulation, ignore intra-week volatility and accumulate on 50 SMA pullbacks.")}
                      </p>
                      <div className="pt-2 text-[10px] text-slate-500 border-t border-slate-800/80">
                        Evaluated against your requested budget of ₹{parseFloat(userBudget).toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  {/* Quant Breakdown & RAG Policy */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-2">
                      <div className="flex items-center gap-2 text-emerald-400 font-semibold text-xs uppercase font-mono">
                        <Activity className="w-4 h-4" />
                        Technical Quant Indicators
                      </div>
                      <p className="text-slate-300 text-xs leading-relaxed">{decision.quant_summary}</p>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-2">
                      <div className="flex items-center gap-2 text-amber-400 font-semibold text-xs uppercase font-mono">
                        <ShieldAlert className="w-4 h-4" />
                        RAG Guardrail & Risk Playbook
                      </div>
                      <p className="text-slate-300 text-xs font-mono bg-slate-950 p-3 rounded-xl border border-slate-800/80">
                        {decision.rag_policy_applied}
                      </p>
                    </div>
                  </div>

                  {/* Key Deliberation Factors */}
                  {decision.key_factors && decision.key_factors.length > 0 && (
                    <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-3">
                      <h4 className="font-semibold text-slate-200 text-xs uppercase font-mono">
                        Chief Risk Officer Deliberation Factors
                      </h4>
                      <div className="space-y-2">
                        {decision.key_factors.map((f, i) => (
                          <div
                            key={i}
                            className="bg-slate-950/60 border border-slate-800/60 p-3 rounded-xl text-xs text-slate-300 flex items-start gap-2.5"
                          >
                            <span className="w-4 h-4 rounded-full bg-emerald-500/10 text-emerald-400 font-mono text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                              {i + 1}
                            </span>
                            <span>{f}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VIEW: DEDICATED INTRADAY TRADING DESK */}
          {currentView === "intraday" && (
            <div className="space-y-6 animate-fade-in">
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="bg-amber-500/20 text-amber-400 text-[10px] font-bold font-mono px-2 py-0.5 rounded-md flex items-center gap-1 border border-amber-500/30">
                      <Zap className="w-3 h-3 text-amber-400" /> SAME-DAY MIS TRADING DESK
                    </span>
                    <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold font-mono px-2 py-0.5 rounded-md">
                      NSE / BSE LIVE
                    </span>
                  </div>
                  <h1 className="text-2xl font-black text-slate-100 mt-1 flex items-center gap-2">
                    ⚡ Intraday Momentum & Scalp Terminal
                  </h1>
                  <p className="text-slate-400 text-xs mt-0.5">
                    Live intraday setups tuned for 0.8%–1.2% stops, 1:2 risk-reward, VWAP price action, and CNBC Awaaz morning show consensus.
                  </p>
                </div>
                <button
                  onClick={fetchIntradayDesk}
                  disabled={intradayLoading}
                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer font-mono"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${intradayLoading ? "animate-spin text-amber-400" : ""}`} /> Refresh Intraday Desks
                </button>
              </div>

              {/* Mandatory Square-off & Risk Warning Banner */}
              <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-amber-950/40 border border-amber-500/30 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start sm:items-center gap-3">
                  <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0 animate-pulse" />
                  <div>
                    <span className="font-bold text-amber-300">Mandatory MIS Square-off Policy: </span>
                    <span className="text-slate-300">
                      All open intraday positions automatically square-off at <strong className="text-amber-400">3:15 PM IST</strong> before the NSE market close. QuantMind Risk Officer caps single-trade loss at 1% of allocated intraday capital.
                    </span>
                  </div>
                </div>
                <div className="bg-amber-500/10 border border-amber-500/30 px-3 py-1.5 rounded-xl text-[11px] font-mono text-amber-300 shrink-0 text-center">
                  Session: 09:15 – 15:30 IST
                </div>
              </div>

              {/* Interactive Intraday Allocation & Window Consultation */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-slate-100">Step 1: Set Your Intraday Capital & Trading Window</h3>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">Dynamic Risk-Adjusted Position Sizing</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Intraday Capital Input */}
                  <div className="space-y-2">
                    <label className="block text-[10px] uppercase font-mono text-slate-400">
                      Today's Intraday Trading Capital (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-2.5 text-xs font-mono text-slate-500">₹</span>
                      <input
                        type="number"
                        value={intradayBudget}
                        onChange={(e) => setIntradayBudget(e.target.value)}
                        placeholder="20000"
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    {/* Quick Budget Chips */}
                    <div className="flex gap-2 pt-1">
                      {["10000", "20000", "50000", "100000"].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setIntradayBudget(amt)}
                          className={`text-[10px] font-mono px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                            intradayBudget === amt
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/50"
                              : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                          }`}
                        >
                          ₹{parseInt(amt).toLocaleString("en-IN")}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Intraday Time Window */}
                  <div className="space-y-2">
                    <label className="block text-[10px] uppercase font-mono text-slate-400">
                      Target Time Window (Execution Style)
                    </label>
                    <select
                      value={intradayTimeWindow}
                      onChange={(e) => setIntradayTimeWindow(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-500"
                    >
                      <option value="morning">🌅 Morning Opening Momentum (9:15 AM - 11:30 AM IST) - ORB & VWAP Breakouts</option>
                      <option value="midday">☀️ Mid-Day Transition (11:30 AM - 1:30 PM IST) - Support Fades & Range Trades</option>
                      <option value="afternoon">🚀 Afternoon Closing Surge (1:30 PM - 3:15 PM IST) - Expiry Unwinding & Momentum</option>
                    </select>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1">
                      <span>Max 1% Risk Limit: <strong className="text-amber-400">₹{( (parseFloat(intradayBudget) || 20000) * 0.01 ).toFixed(0)}</strong></span>
                      <span>Target R:R: <strong className="text-emerald-400">1 : 2.0+</strong></span>
                    </div>
                  </div>
                </div>
              </div>

              {/* CNBC Awaaz Morning Show Calls */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Tv className="w-4 h-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-slate-100">CNBC Awaaz Morning Desk Recommendations (Extracted & Analyzed)</h3>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">Daily Shows: Khiladi No. 1, Pehla Sauda, Kamai Ka Adda</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(intradayData?.cnbc_morning_calls || [
                    {
                      show: "Khiladi No. 1 (CNBC Awaaz)",
                      ticker: "TMPV.NS",
                      action: "INTRADAY BUY",
                      entry_zone: "₹256 - ₹260",
                      stop_loss: "₹253 (1.1% risk)",
                      target: "₹265 (2.3% gain)",
                      trigger: "Opening volume breakout above 15-min VWAP"
                    },
                    {
                      show: "Pehla Sauda (CNBC Awaaz)",
                      ticker: "SBIN.NS",
                      action: "INTRADAY BUY",
                      entry_zone: "₹792 - ₹796",
                      stop_loss: "₹784 (1.1% risk)",
                      target: "₹812 (2.3% gain)",
                      trigger: "PSU Banking index momentum surge"
                    },
                    {
                      show: "Kamai Ka Adda (CNBC Awaaz)",
                      ticker: "HDFCBANK.NS",
                      action: "INTRADAY BUY",
                      entry_zone: "₹1,675 - ₹1,682",
                      stop_loss: "₹1,660 (0.9% risk)",
                      target: "₹1,710 (1.8% gain)",
                      trigger: "Bank Nifty heavy-weight support hold"
                    }
                  ]).map((call, idx) => (
                    <div key={idx} className="bg-slate-950 border border-slate-800/80 p-4 rounded-2xl flex flex-col justify-between space-y-3 hover:border-amber-500/40 transition-all">
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded">
                            {call.show}
                          </span>
                          <span className="text-[10px] font-bold font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                            {call.action}
                          </span>
                        </div>
                        <h4 className="text-base font-black text-slate-100 font-mono mt-2">{call.ticker}</h4>
                        <p className="text-xs text-slate-400 mt-1">{call.trigger}</p>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-800/60 font-mono text-xs">
                        <div className="flex justify-between text-slate-400">
                          <span>Entry Zone:</span>
                          <span className="text-slate-200 font-bold">{call.entry_zone}</span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Stop Loss:</span>
                          <span className="text-rose-400 font-bold">{call.stop_loss}</span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Target:</span>
                          <span className="text-emerald-400 font-bold">{call.target}</span>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          handleAnalyze(call.ticker);
                          setCurrentView("dashboard");
                        }}
                        className="w-full bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-amber-300 hover:text-amber-200 py-2 rounded-xl text-xs font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                      >
                        Inspect with AI Committee <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Algorithmic Scalp Candidates (With Dynamic Sizing & 1-Click MIS Execution) */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-sm font-bold text-slate-100">Step 2: Top Algorithmic Intraday Scalp Setups (Quant & VWAP Sized)</h3>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400">Dynamic Whole-Share Sizing for ₹{parseInt(intradayBudget || "20000").toLocaleString("en-IN")}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(intradayData?.top_intraday_scalps || [
                    {
                      ticker: "TATAPOWER.NS",
                      name: "Tata Power",
                      action: "INTRADAY BUY",
                      entry: 412.5,
                      stop_loss: 408.0,
                      target: 421.5,
                      risk_reward: "1:2.0",
                      vwap_status: "Trading 1.2% above VWAP (Bullish Momentum)",
                      rsi_15m: 64.2,
                      vol_expansion: "1.8x Average Volume"
                    },
                    {
                      ticker: "BEL.NS",
                      name: "Bharat Electronics",
                      action: "INTRADAY BUY",
                      entry: 285.0,
                      stop_loss: 282.0,
                      target: 291.5,
                      risk_reward: "1:2.1",
                      vwap_status: "Morning low retested; VWAP breakout confirmed",
                      rsi_15m: 61.8,
                      vol_expansion: "1.6x Average Volume"
                    },
                    {
                      ticker: "NIFTYBEES.NS",
                      name: "Nifty 50 ETF",
                      action: "INTRADAY BUY",
                      entry: 265.0,
                      stop_loss: 263.2,
                      target: 268.5,
                      risk_reward: "1:1.9",
                      vwap_status: "Nifty 50 holding key 24,350 pivot zone",
                      rsi_15m: 58.5,
                      vol_expansion: "High Institutional Block Deals"
                    }
                  ]).map((setup, idx) => {
                    const budget = parseFloat(intradayBudget) || 20000;
                    const calculatedShares = Math.max(1, Math.floor(budget / setup.entry));
                    const totalCost = calculatedShares * setup.entry;
                    const maxRiskInr = calculatedShares * (setup.entry - setup.stop_loss);
                    const targetProfitInr = calculatedShares * (setup.target - setup.entry);
                    const stopLossPct = (((setup.entry - setup.stop_loss) / setup.entry) * 100).toFixed(2);

                    return (
                      <div key={idx} className="bg-slate-950 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between space-y-4 hover:border-emerald-500/40 transition-all">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono text-emerald-400 font-bold bg-emerald-500/10 px-2 py-0.5 rounded">
                              {setup.action}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              R:R {setup.risk_reward}
                            </span>
                          </div>
                          <h4 className="text-lg font-black text-slate-100 font-mono mt-2">{setup.ticker}</h4>
                          <p className="text-xs text-slate-400">{setup.name}</p>

                          <div className="mt-3 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/60 space-y-1 text-[11px] font-mono">
                            <div className="text-slate-300">{setup.vwap_status}</div>
                            <div className="flex justify-between text-slate-400">
                              <span>15m RSI: <strong className="text-slate-200">{setup.rsi_15m}</strong></span>
                              <span>Vol: <strong className="text-cyan-400">{setup.vol_expansion}</strong></span>
                            </div>
                          </div>
                        </div>

                        {/* Trade Parameters */}
                        <div className="space-y-1.5 font-mono text-xs border-t border-slate-800/80 pt-3">
                          <div className="flex justify-between text-slate-400">
                            <span>Entry Price:</span>
                            <span className="text-slate-100 font-bold">₹{setup.entry.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between text-slate-400">
                            <span>Stop Loss:</span>
                            <span className="text-rose-400 font-bold">₹{setup.stop_loss.toFixed(2)} (-{stopLossPct}%)</span>
                          </div>
                          <div className="flex justify-between text-slate-400">
                            <span>Target Price:</span>
                            <span className="text-emerald-400 font-bold">₹{setup.target.toFixed(2)}</span>
                          </div>
                        </div>

                        {/* Dynamic Sizing Box for user's budget */}
                        <div className="bg-emerald-950/20 border border-emerald-500/30 p-3 rounded-xl space-y-1 font-mono text-[11px]">
                          <div className="flex justify-between text-slate-300">
                            <span>Allocated Units:</span>
                            <strong className="text-emerald-400">{calculatedShares} shares (₹{totalCost.toFixed(0)})</strong>
                          </div>
                          <div className="flex justify-between text-slate-400">
                            <span>Max Capital Risk:</span>
                            <strong className="text-rose-400">₹{maxRiskInr.toFixed(0)}</strong>
                          </div>
                          <div className="flex justify-between text-slate-400">
                            <span>Target Profit:</span>
                            <strong className="text-emerald-300">+₹{targetProfitInr.toFixed(0)}</strong>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              handleAnalyze(setup.ticker);
                              setCurrentView("dashboard");
                            }}
                            className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 px-3 py-2.5 rounded-xl text-xs font-mono font-bold flex items-center justify-center cursor-pointer transition-all"
                            title="Inspect in Terminal"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleExecuteIntraday(setup)}
                            disabled={executingTrade}
                            className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-amber-500/20 transition-all font-mono"
                          >
                            {executingTrade ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                            Execute MIS Intraday Order
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: REAL-TIME TECHNICAL SCREENER */}
          {currentView === "scanner" && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-black text-slate-100 flex items-center gap-2">
                    <TrendingUp className="w-6 h-6 text-emerald-400" />
                    Multi-Cap Technical Screener (NSE / BSE)
                  </h1>
                  <p className="text-slate-400 text-xs mt-1">
                    Live technical scan evaluating RSI-14, MACD, and 20/50 SMA across Large Cap, Mid Cap, Small Cap, PSU & Defence, and ETFs.
                  </p>
                </div>
                <button
                  onClick={fetchScanner}
                  disabled={scannerLoading}
                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer font-mono"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scannerLoading ? "animate-spin" : ""}`} /> Refresh Setups
                </button>
              </div>

              {/* Segment Filter Tabs & Search Bar */}
              <div className="bg-slate-900 border border-slate-800 p-4 rounded-3xl flex flex-wrap items-center justify-between gap-3 shadow-xl">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase text-slate-500 mr-1 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5 text-emerald-400" /> Segment:
                  </span>
                  {[
                    { id: "ALL", label: `All (${scannerSignals.length})` },
                    { id: "Large Cap", label: "Large Cap" },
                    { id: "Mid Cap", label: "Mid Cap" },
                    { id: "Small Cap", label: "Small Cap" },
                    { id: "PSU & Defence", label: "PSU & Defence" },
                    { id: "ETFs & Bullion", label: "ETFs & Bullion" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setScreenerSegmentFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-mono transition-all cursor-pointer ${
                        screenerSegmentFilter === tab.id
                          ? "bg-emerald-500 text-slate-950 font-bold shadow-md shadow-emerald-500/20"
                          : "bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={screenerSearch}
                    onChange={(e) => setScreenerSearch(e.target.value)}
                    placeholder="Search stock or pattern..."
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {scannerLoading ? (
                <div className="text-center py-20">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-400 mx-auto" />
                  <p className="text-slate-500 text-xs mt-3">Scanning daily candles on NSE universe...</p>
                </div>
              ) : (
                (() => {
                  const filtered = scannerSignals.filter((sig) => {
                    const matchSegment = screenerSegmentFilter === "ALL" || sig.segment === screenerSegmentFilter;
                    const matchSearch =
                      !screenerSearch ||
                      sig.ticker.toLowerCase().includes(screenerSearch.toLowerCase()) ||
                      sig.name.toLowerCase().includes(screenerSearch.toLowerCase()) ||
                      sig.setup.toLowerCase().includes(screenerSearch.toLowerCase());
                    return matchSegment && matchSearch;
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="text-center py-16 bg-slate-900 border border-slate-800 rounded-3xl p-8 space-y-3">
                        <p className="text-slate-400 text-xs">No setups match your selected filter or search keyword.</p>
                        <button
                          onClick={() => {
                            setScreenerSegmentFilter("ALL");
                            setScreenerSearch("");
                          }}
                          className="bg-slate-950 border border-slate-800 text-cyan-400 px-4 py-2 rounded-xl text-xs font-mono cursor-pointer"
                        >
                          Clear Filters
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filtered.map((sig, i) => (
                        <div
                          key={i}
                          className="bg-slate-900 border border-slate-800 hover:border-slate-700 p-5 rounded-3xl space-y-3.5 transition-all shadow-md flex flex-col justify-between"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold font-mono text-sm text-slate-100">{sig.ticker}</span>
                                  <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-slate-950 text-slate-400 border border-slate-800">
                                    {sig.segment}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-400 mt-0.5">{sig.name}</p>
                              </div>
                              <span
                                className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                                  sig.action === "BUY" || sig.action === "ACCUMULATE"
                                    ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                    : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                                }`}
                              >
                                {sig.action}
                              </span>
                            </div>

                            <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800/80 text-xs font-mono space-y-1.5">
                              <div className="flex justify-between text-slate-400">
                                <span>Setup Pattern:</span>
                                <span className="text-slate-200 font-semibold truncate ml-2 max-w-[150px]">{sig.setup}</span>
                              </div>
                              <div className="flex justify-between text-slate-400">
                                <span>Entry Reference:</span>
                                <span className="text-emerald-400 font-bold">₹{sig.entry.toLocaleString("en-IN")}</span>
                              </div>
                              {sig.target && (
                                <div className="flex justify-between text-slate-400">
                                  <span>Target (3x ATR):</span>
                                  <span className="text-cyan-400 font-bold">₹{sig.target.toLocaleString("en-IN")}</span>
                                </div>
                              )}
                              {sig.stop_loss && (
                                <div className="flex justify-between text-slate-400">
                                  <span>Stop Loss (1.5x ATR):</span>
                                  <span className="text-red-400 font-bold">₹{sig.stop_loss.toLocaleString("en-IN")}</span>
                                </div>
                              )}
                              <div className="flex justify-between text-slate-400 pt-1 border-t border-slate-800/60">
                                <span>RSI (14):</span>
                                <span className="text-slate-200 font-bold">{sig.rsi}</span>
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => {
                              setTicker(sig.ticker);
                              setCurrentView("dashboard");
                              handleAnalyze(sig.ticker);
                            }}
                            className="w-full bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800 font-semibold py-2 rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5 transition-colors mt-2"
                          >
                            Inspect with AI Committee <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })()
              )}
            </div>
          )}

          {/* VIEW 3: DYNAMIC SMART BASKETS (NO HARDCODING) */}
          {currentView === "baskets" && (
            <div className="space-y-6 animate-fade-in">
              <div>
                <h1 className="text-2xl font-black text-slate-100 flex items-center gap-2">
                  <PieChart className="w-6 h-6 text-emerald-400" />
                  Dynamic Smart Basket Allocator (Smallcase / Groww Style)
                </h1>
                <p className="text-slate-400 text-xs mt-1">
                  100% dynamic AI allocation. Input any budget in ₹ and select your horizon.
                  The engine selects constituents, prices whole units, and lets you deploy into your portfolio with 1 click.
                </p>
              </div>

              {/* Dynamic Basket Configuration */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                      Strategy Theme or Market Cap
                    </label>
                    <select
                      value={selectedStrategy}
                      onChange={(e) => {
                        setSelectedStrategy(e.target.value);
                        setCustomThemePrompt("");
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="all_cap_diversified">🌟 All-Cap Multi-Asset Diversifier (Large + Mid + Small + Gold)</option>
                      <option value="largecap_core">Large-Cap Bluechip Core (Nifty 50 Titans)</option>
                      <option value="midcap_growth">Mid-Cap Growth Alpha (Infrastructure & Fast Disruption)</option>
                      <option value="smallcap_alpha">Small-Cap Monopoly High Alpha (Niche Market Leaders)</option>
                      <option value="safe_hedge_etf">All-Weather BeES ETF Hedge (Nifty + Gold + Silver)</option>
                      <option value="thematic_defence_psu">Make In India (Defence & PSU Capex)</option>
                      <option value="thematic_ev_green">Clean Energy & EV Mobility Transition</option>
                      <option value="intraday_momentum">⚡ Intraday Momentum High-Beta Basket</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5 flex items-center justify-between">
                      <span>Your Total Investment Budget (₹)</span>
                      <span className="text-[10px] text-emerald-400 lowercase font-mono">Dynamic Whole Shares</span>
                    </label>
                    <input
                      type="number"
                      value={basketBudget}
                      onChange={(e) => setBasketBudget(e.target.value)}
                      placeholder="5000"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {["5000", "10000", "25000", "50000", "100000"].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setBasketBudget(amt)}
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                            basketBudget === amt
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/50 font-bold"
                              : "bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-700"
                          }`}
                        >
                          ₹{parseInt(amt).toLocaleString("en-IN")}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                      Investment Horizon
                    </label>
                    <select
                      value={basketHorizon}
                      onChange={(e) => setBasketHorizon(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-emerald-500"
                    >
                      <option value="2_year">2–3 Years (Recommended: Balanced Wealth Compounding)</option>
                      <option value="1_year">1 Year (Tactical Mid-Term Growth)</option>
                      <option value="5_year">5+ Years (Multi-Year SIP Core & Long-Term Wealth)</option>
                      <option value="short_term">Short-Term Swing (1–3 Months with 15% Dip Reserve)</option>
                      <option value="intraday">Intraday (Square-off Today by 3:15 PM IST)</option>
                    </select>
                  </div>
                </div>

                {/* Custom AI Theme Prompt Input */}
                <div className="pt-2">
                  <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Or Enter Any Custom AI Thematic Brief (Optional):
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">Typing an amount here auto-updates your budget</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customThemePrompt}
                      onChange={(e) => setCustomThemePrompt(e.target.value)}
                      placeholder="e.g. Monopoly PSU leaders, Clean Energy compounders, or type ₹5,000..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-500 font-mono"
                    />
                    <button
                      onClick={handleGenerateBasket}
                      disabled={basketLoading}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20 whitespace-nowrap"
                    >
                      {basketLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      Generate Dynamic Basket
                    </button>
                  </div>
                </div>
              </div>

              {/* Generated Dynamic Basket Output */}
              {basketData && (
                <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-5 animate-fade-in">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold font-mono px-2 py-0.5 rounded-md">
                          {basketData.category}
                        </span>
                        <h3 className="text-base font-bold text-slate-100">{basketData.title}</h3>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{basketData.description}</p>
                      <p className="text-xs text-emerald-300 font-mono mt-1">
                        💡 AI Rationale: {basketData.ai_rationale}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span className="bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-300">
                        Total Budget: <strong className="text-slate-100">₹{basketData.user_budget.toLocaleString("en-IN")}</strong>
                      </span>
                      <span className="bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-300">
                        Deployed: <strong className="text-emerald-400">₹{basketData.total_invested.toLocaleString("en-IN")}</strong>
                      </span>
                      <span className="bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-slate-400">
                        Cash Buffer: <strong className="text-cyan-400">₹{basketData.cash_reserve.toLocaleString("en-IN")}</strong>
                      </span>
                    </div>
                  </div>

                  {/* Allocation Constituents Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2.5 px-3">Ticker</th>
                          <th className="py-2.5 px-3">Company / Asset</th>
                          <th className="py-2.5 px-3">Segment</th>
                          <th className="py-2.5 px-3">Live LTP</th>
                          <th className="py-2.5 px-3">Allocated Units</th>
                          <th className="py-2.5 px-3">Invested (₹)</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {basketData.allocations.map((item, idx) => (
                          <tr key={idx} className="hover:bg-slate-950/50">
                            <td className="py-3 px-3 font-bold text-slate-200">{item.ticker}</td>
                            <td className="py-3 px-3 text-slate-400">{item.name}</td>
                            <td className="py-3 px-3 text-cyan-400">{item.market_cap}</td>
                            <td className="py-3 px-3 text-slate-300">₹{item.est_price.toLocaleString("en-IN")}</td>
                            <td className="py-3 px-3 font-bold text-slate-100">{item.est_units} shares</td>
                            <td className="py-3 px-3 font-bold text-emerald-400">
                              ₹{item.invested_amount.toLocaleString("en-IN")}
                            </td>
                            <td className="py-3 px-3">
                              <span className="text-[10px] bg-slate-950 text-slate-400 px-2 py-0.5 rounded">
                                {item.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* 1-Click Deploy to Paper Portfolio */}
                  <div className="flex justify-end pt-3 border-t border-slate-800/80">
                    <button
                      onClick={handleDeployBasket}
                      disabled={deployingBasket || basketData.total_invested <= 0}
                      className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20"
                    >
                      {deployingBasket ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                      Deploy Entire Basket into Paper Portfolio (₹{basketData.total_invested.toLocaleString("en-IN")})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 4: AI SIP BOT MANAGER */}
          {currentView === "sip" && (
            <div className="space-y-6 animate-fade-in">
              <div>
                <h1 className="text-2xl font-black text-slate-100 flex items-center gap-2">
                  <Bot className="w-6 h-6 text-emerald-400" />
                  AI SIP Bot Manager (Automated Systematic Investments)
                </h1>
                <p className="text-slate-400 text-xs mt-1">
                  Automate disciplined recurring investments in Indian index ETFs (Nifty BeES, Gold BeES) or stocks, conditioned on AI confidence scores.
                </p>
              </div>

              {sipActionMsg && (
                <div className="bg-emerald-950/50 border border-emerald-800 text-emerald-200 p-3 rounded-xl text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{sipActionMsg}</span>
                </div>
              )}

              {/* Create New SIP Bot */}
              <form
                onSubmit={handleCreateSip}
                className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4"
              >
                <h3 className="font-semibold text-slate-200 text-xs uppercase font-mono flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-emerald-400" /> Create Systematic AI SIP Bot
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                      Asset / ETF Ticker
                    </label>
                    <input
                      type="text"
                      value={newSipTicker}
                      onChange={(e) => setNewSipTicker(e.target.value)}
                      placeholder="NIFTYBEES.NS"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono uppercase text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                      Amount per Interval (₹)
                    </label>
                    <input
                      type="number"
                      value={newSipAmount}
                      onChange={(e) => setNewSipAmount(e.target.value)}
                      placeholder="5000"
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                      Execution Frequency
                    </label>
                    <select
                      value={newSipFreq}
                      onChange={(e) => setNewSipFreq(e.target.value as any)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none"
                    >
                      <option value="MONTHLY">Monthly SIP</option>
                      <option value="WEEKLY">Weekly SIP</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                      Min AI Committee Confidence
                    </label>
                    <select
                      value={newSipConfidence}
                      onChange={(e) => setNewSipConfidence(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs font-mono text-slate-100 focus:outline-none"
                    >
                      <option value="70">70% (Standard Filter)</option>
                      <option value="75">75% (Recommended Gate)</option>
                      <option value="80">80% (High Conviction Only)</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs flex items-center gap-2 cursor-pointer shadow-lg shadow-emerald-500/20"
                  >
                    <Bot className="w-4 h-4" /> Deploy AI SIP Bot
                  </button>
                </div>
              </form>

              {/* Active SIP Bots List */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
                <h3 className="font-semibold text-slate-200 text-xs uppercase font-mono">
                  Your Configured AI SIP Bots
                </h3>
                {sipBots.length === 0 ? (
                  <p className="text-slate-500 text-xs text-center py-8">
                    No SIP bots deployed yet. Create your first SIP bot above.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-800/60">
                    {sipBots.map((bot) => (
                      <div
                        key={bot.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold font-mono text-sm text-slate-100">{bot.ticker}</span>
                            <span
                              className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
                                bot.status === "ACTIVE"
                                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {bot.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            ₹{bot.amount_per_interval.toLocaleString("en-IN")} / {bot.frequency.toLowerCase()} • Min
                            Confidence: {bot.min_confidence}% • Executed: {bot.executions_count || 0}x (₹{(bot.total_invested || 0).toLocaleString("en-IN")})
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            onClick={() => handleExecuteSip(bot.id)}
                            disabled={bot.status !== "ACTIVE"}
                            className="bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-40 border border-emerald-500/30 text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                          >
                            <Zap className="w-3.5 h-3.5" /> Run Installment
                          </button>
                          <button
                            onClick={() => handleToggleSip(bot.id)}
                            className="text-slate-400 hover:text-slate-200 bg-slate-950 border border-slate-800 px-3 py-1.5 rounded-xl text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                          >
                            {bot.status === "ACTIVE" ? (
                              <>
                                <Pause className="w-3.5 h-3.5 text-amber-400" /> Pause
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 text-emerald-400" /> Resume
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => handleDeleteSip(bot.id)}
                            className="text-slate-500 hover:text-red-400 p-2 cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* VIEW 5: PORTFOLIO LEDGER & ACTIVE HOLDINGS */}
          {currentView === "portfolio" && portfolio && (
            <div className="space-y-6 animate-fade-in">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-black text-slate-100 flex items-center gap-2">
                    <Wallet className="w-6 h-6 text-emerald-400" />
                    Multi-Tenant Portfolio Ledger
                  </h1>
                  <p className="text-slate-400 text-xs mt-1">
                    Virtual paper-trading ledger adhering to Indian equity regulations with whole-share position sizing.
                  </p>
                </div>
                <button
                  onClick={fetchPortfolio}
                  className="bg-slate-900 border border-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs flex items-center gap-2 cursor-pointer font-mono"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh Valuation
                </button>
              </div>

              {/* Capital & P&L Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
                  <span className="text-slate-400 text-[10px] uppercase font-semibold">Total Portfolio Equity</span>
                  <div className="text-2xl font-black font-mono text-slate-100 my-1">
                    ₹{portfolio.total_equity.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">Cash + Current Holdings</span>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-[10px] uppercase font-semibold">Available Buying Power</span>
                    <button
                      onClick={() => {
                        setNewCapitalValue(portfolio.cash_balance.toString());
                        setShowCapitalModal(true);
                      }}
                      className="text-[10px] text-cyan-400 hover:text-cyan-300 font-mono flex items-center gap-1 cursor-pointer hover:underline"
                    >
                      <Edit3 className="w-3 h-3" /> Adjust Capital
                    </button>
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-400 my-1">
                    ₹{portfolio.cash_balance.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">User-Configured Paper Capital</span>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
                  <span className="text-slate-400 text-[10px] uppercase font-semibold">Unrealized P&L</span>
                  <div
                    className={`text-2xl font-bold font-mono my-1 flex items-center gap-1 ${
                      portfolio.unrealized_pnl >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {portfolio.unrealized_pnl >= 0 ? (
                      <ArrowUpRight className="w-5 h-5" />
                    ) : (
                      <ArrowDownRight className="w-5 h-5" />
                    )}
                    ₹{portfolio.unrealized_pnl.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">Current open positions</span>
                </div>

                <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl">
                  <span className="text-slate-400 text-[10px] uppercase font-semibold">Realized P&L</span>
                  <div
                    className={`text-2xl font-bold font-mono my-1 ${
                      portfolio.realized_pnl >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    ₹{portfolio.realized_pnl.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </div>
                  <span className="text-[10px] text-slate-500 font-mono">Closed trade profits</span>
                </div>
              </div>

              {/* Active Holdings Table with 1-Click Sell */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-200 text-xs uppercase font-mono">
                    Active Indian Stock Holdings
                  </h3>
                  <span className="text-[10px] text-slate-500 font-mono">
                    {portfolio.holdings.length} Positions Active
                  </span>
                </div>

                {portfolio.holdings.length === 0 ? (
                  <p className="text-slate-500 text-xs text-center py-8">
                    No active stock holdings. Execute your first order from the AI Terminal, Scanner, or Smart Baskets.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2.5 px-3">Ticker</th>
                          <th className="py-2.5 px-3">Shares</th>
                          <th className="py-2.5 px-3">Avg Cost</th>
                          <th className="py-2.5 px-3">Current LTP</th>
                          <th className="py-2.5 px-3">Market Value</th>
                          <th className="py-2.5 px-3">Unrealized P&L</th>
                          <th className="py-2.5 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {portfolio.holdings.map((h, idx) => (
                          <tr key={idx} className="hover:bg-slate-950/50">
                            <td className="py-3 px-3 font-bold text-slate-200">{h.ticker}</td>
                            <td className="py-3 px-3 text-slate-300">{h.shares}</td>
                            <td className="py-3 px-3 text-slate-400">₹{h.avg_cost.toLocaleString("en-IN")}</td>
                            <td className="py-3 px-3 text-slate-200">
                              {h.ltp ? `₹${h.ltp.toLocaleString("en-IN")}` : "₹" + h.avg_cost.toLocaleString("en-IN")}
                            </td>
                            <td className="py-3 px-3 font-bold text-slate-100">
                              ₹{(h.market_value || h.shares * h.avg_cost).toLocaleString("en-IN")}
                            </td>
                            <td className="py-3 px-3">
                              {h.unrealized_pnl !== null ? (
                                <span
                                  className={`font-bold ${
                                    h.unrealized_pnl >= 0 ? "text-emerald-400" : "text-red-400"
                                  }`}
                                >
                                  {h.unrealized_pnl >= 0 ? "+" : ""}₹{h.unrealized_pnl.toLocaleString("en-IN")}
                                </span>
                              ) : (
                                <span className="text-slate-500">₹0.00</span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <button
                                onClick={() => handleSellHolding(h.ticker, h.shares)}
                                className="bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-400 px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer transition-colors"
                              >
                                Sell / Exit
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Executed Orders History */}
              <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl space-y-4">
                <h3 className="font-semibold text-slate-200 text-xs uppercase font-mono">
                  Order Execution History & Audit Trail
                </h3>
                {portfolio.recent_trades.length === 0 ? (
                  <p className="text-slate-500 text-xs text-center py-6">No executed orders logged yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs font-mono">
                      <thead>
                        <tr className="border-b border-slate-800 text-slate-400">
                          <th className="py-2.5 px-3">Timestamp</th>
                          <th className="py-2.5 px-3">Ticker</th>
                          <th className="py-2.5 px-3">Action</th>
                          <th className="py-2.5 px-3">Shares</th>
                          <th className="py-2.5 px-3">Price</th>
                          <th className="py-2.5 px-3">Total Value</th>
                          <th className="py-2.5 px-3">Realized P&L</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {portfolio.recent_trades.map((t) => (
                          <tr key={t.id} className="hover:bg-slate-950/50">
                            <td className="py-3 px-3 text-slate-500 text-[11px]">{t.timestamp}</td>
                            <td className="py-3 px-3 font-bold text-slate-200">{t.ticker}</td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                  t.action === "BUY"
                                    ? "bg-emerald-500/20 text-emerald-400"
                                    : "bg-red-500/20 text-red-400"
                                }`}
                              >
                                {t.action}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-300">{t.shares}</td>
                            <td className="py-3 px-3 text-slate-300">₹{t.entry_price.toLocaleString("en-IN")}</td>
                            <td className="py-3 px-3 font-bold text-slate-100">
                              ₹{t.total_value.toLocaleString("en-IN")}
                            </td>
                            <td className="py-3 px-3">
                              {t.realized_pnl !== null ? (
                                <span
                                  className={`font-bold ${
                                    t.realized_pnl >= 0 ? "text-emerald-400" : "text-red-400"
                                  }`}
                                >
                                  {t.realized_pnl >= 0 ? "+" : ""}₹{t.realized_pnl.toLocaleString("en-IN")}
                                </span>
                              ) : (
                                <span className="text-slate-600">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Set / Top-up Capital Modal */}
      {showCapitalModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-slate-100 text-sm">Adjust Paper Trading Capital</h3>
              </div>
              <button
                onClick={() => setShowCapitalModal(false)}
                className="text-slate-500 hover:text-slate-300 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Set your exact desired paper trading balance. You can enter any capital to simulate small accounts (e.g. ₹15,000) or large portfolio strategies.
            </p>
            <form onSubmit={handleUpdateCapital} className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase font-mono text-slate-400 mb-1.5">
                  New Cash Balance (₹ INR)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-3 text-slate-500 font-mono text-xs">₹</span>
                  <input
                    type="number"
                    min="1000"
                    step="1000"
                    required
                    value={newCapitalValue}
                    onChange={(e) => setNewCapitalValue(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-4 py-2.5 text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <span className="text-[10px] text-slate-500 uppercase font-mono block">Quick Presets:</span>
                <div className="flex flex-wrap gap-2">
                  {[15000, 25000, 50000, 100000, 250000, 500000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setNewCapitalValue(amt.toString())}
                      className="bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 px-2.5 py-1 rounded-lg text-[10px] font-mono cursor-pointer"
                    >
                      ₹{amt.toLocaleString("en-IN")}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCapitalModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingCapital}
                  className="flex-1 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2.5 rounded-xl text-xs cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20"
                >
                  {updatingCapital ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Update Balance"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
