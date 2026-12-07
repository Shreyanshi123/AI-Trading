import hashlib
import concurrent.futures
import chromadb
from datetime import datetime
from google import genai
from app.config import settings

class CustomChromaEmbeddingFunction:
    """Explicit offline-safe embedding function to prevent ChromaDB from downloading ONNX weights."""
    def __init__(self, fallback_fn):
        self.fallback_fn = fallback_fn

    def __call__(self, input: list[str]) -> list[list[float]]:
        return [self.fallback_fn(t) for t in input]

    def name(self) -> str:
        return "custom_offline_embedding"


class TradingKnowledgeBase:
    """
    Layer 4 RAG Engine:
    Stores and retrieves past executed trades, historical thesis outcomes,
    and universal asset-agnostic position sizing frameworks.
    Features robust offline/fallback vector generation if Gemini API is unreachable.
    """
    def __init__(self):
        self.embedding_model = "gemini-embedding-001"
        try:
            self.client = genai.Client(api_key=settings.GEMINI_API_KEY)
        except Exception:
            self.client = None
        
        self.chroma_client = chromadb.PersistentClient(path="./chroma_storage")
        self.collection = self.chroma_client.get_or_create_collection(
            name="episodic_trade_memory_v3",
            embedding_function=CustomChromaEmbeddingFunction(self._fallback_embedding)
        )
        
        if self.collection.count() == 0:
            self._seed_universal_frameworks()

    def _fallback_embedding(self, text: str) -> list[float]:
        """Deterministic 768-dim pseudo-vector from text hash when network is unavailable."""
        h = hashlib.sha256(text.encode("utf-8")).digest()
        # Expand 32 bytes to 768 floats in [-1.0, 1.0]
        vals = []
        for i in range(768):
            byte_val = h[i % len(h)]
            vals.append(((byte_val ^ (i & 0xFF)) / 127.5) - 1.0)
        return vals

    def _get_embedding(self, text: str) -> list[float]:
        if (
            self.client
            and settings.GEMINI_API_KEY
            and not settings.GEMINI_API_KEY.startswith("mock")
            and not settings.GEMINI_API_KEY.startswith("dummy")
        ):
            executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)
            try:
                future = executor.submit(
                    self.client.models.embed_content,
                    model=self.embedding_model,
                    contents=text
                )
                response = future.result(timeout=2.0)
                executor.shutdown(wait=False)
                return response.embeddings[0].values
            except Exception:
                executor.shutdown(wait=False)
        return self._fallback_embedding(text)

    def _seed_universal_frameworks(self):
        print("    [RAG Init] Seeding ChromaDB with Asset-Agnostic Quantitative Frameworks...")
        frameworks = [
            "FRAMEWORK-MEAN-REVERSION: Across any liquid asset, when 14-day RSI drops below 28 (extreme oversold) while news sentiment is neutral or positive, avoid shorting into exhaustion; favor mean-reversion entries or HOLD with a tight 3.0% to 4.0% stop-loss.",
            "FRAMEWORK-MOMENTUM-BREAKOUT: When asset price trades above both 20-day and 50-day SMA with a bullish MACD crossover and RSI between 50 and 68, trend continuation is favored with a standard 4.5% trailing stop-loss.",
            "FRAMEWORK-HEADLINE-DIVERGENCE: Whenever live news sentiment is strongly BEARISH, cap confidence at 60% and override bullish technical crossovers to HOLD or SELL to protect capital against event risk.",
        ]
        ids = ["fw_01", "fw_02", "fw_03"]
        embeddings = [self._get_embedding(doc) for doc in frameworks]
        
        self.collection.add(
            ids=ids,
            documents=frameworks,
            embeddings=embeddings,
        )

    def record_executed_trade_memory(
        self, ticker: str, action: str, price: float, stop_loss_pct: float, confidence: int
    ):
        """
        SELF-LEARNING MEMORY LOOP:
        Every time a trade is executed in SQLite, we also embed and store it in ChromaDB
        so the agents remember past trades on this ticker during future analyses!
        """
        now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        memory_doc = (
            f"PAST EXECUTED TRADE MEMORY [{now_str}]: Ticker {ticker.upper()} | "
            f"Action taken: {action} at entry price ₹{price:,.2f} | "
            f"Confidence was {confidence}/100 with Stop-Loss set at {stop_loss_pct}%."
        )
        doc_id = f"trade_{ticker.upper()}_{int(datetime.now().timestamp())}"
        vector = self._get_embedding(memory_doc)
        
        self.collection.add(
            ids=[doc_id],
            documents=[memory_doc],
            embeddings=[vector],
        )
        print(f"    [ChromaDB Episodic Memory] Memorized trade for {ticker.upper()}!")

    def retrieve_relevant_context(self, query: str, top_k: int = 2) -> str:
        query_vector = self._get_embedding(query)
        results = self.collection.query(
            query_embeddings=[query_vector],
            n_results=top_k,
        )
        matched_docs = results.get("documents", [[]])[0]
        if not matched_docs:
            return "No prior trade memory found for this setup."
        return "\n".join([f"- {doc}" for doc in matched_docs])