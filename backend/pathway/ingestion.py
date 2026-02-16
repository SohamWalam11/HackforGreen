"""
Alpaca Live Stream Ingestion Module
====================================
Production-grade websocket connector with:
- Automatic reconnection with exponential backoff
- Auth failure detection and fast-fail
- Heartbeat monitoring
- Thread-safe in-memory trade buffer (1-hour rolling window)
- Structured logging
"""

import os
import time
import logging
import threading
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Callable, Deque, Dict, List, Optional

from alpaca.data.live.stock import StockDataStream
from alpaca.data.enums import DataFeed
from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger("ingestion")


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------

@dataclass(slots=True)
class Trade:
    """Single trade tick from the Alpaca feed."""
    symbol: str
    price: float
    timestamp: datetime
    size: int = 0

    def to_dict(self) -> dict:
        return {
            "symbol": self.symbol,
            "price": self.price,
            "timestamp": self.timestamp.isoformat(),
            "size": self.size,
        }


# ---------------------------------------------------------------------------
# Thread-safe trade buffer
# ---------------------------------------------------------------------------

class TradeStore:
    """
    In-memory rolling trade buffer.

    - Stores the last ``max_age_seconds`` of trades per symbol.
    - Thread-safe: all public methods are protected by a reentrant lock.
    - Supports observer callbacks (fired synchronously on push).
    """

    def __init__(self, max_age_seconds: int = 3600):
        self._lock = threading.RLock()
        self._trades: Dict[str, Deque[Trade]] = {}
        self._max_age = max_age_seconds
        self._callbacks: List[Callable[[Trade], None]] = []

    # -- mutators -----------------------------------------------------------

    def push(self, trade: Trade) -> None:
        with self._lock:
            if trade.symbol not in self._trades:
                self._trades[trade.symbol] = deque(maxlen=200_000)
            self._trades[trade.symbol].append(trade)
            self._prune(trade.symbol)
        # Callbacks outside lock to avoid deadlocks
        for cb in self._callbacks:
            try:
                cb(trade)
            except Exception as exc:
                logger.error("Trade callback error: %s", exc)

    def on_trade(self, callback: Callable[[Trade], None]) -> None:
        self._callbacks.append(callback)

    # -- accessors ----------------------------------------------------------

    def get_prices(self, symbol: str, n: int = 500) -> List[float]:
        with self._lock:
            if symbol not in self._trades:
                return []
            return [t.price for t in list(self._trades[symbol])[-n:]]

    def get_latest(self, symbol: str) -> Optional[Trade]:
        with self._lock:
            q = self._trades.get(symbol)
            if not q:
                return None
            return q[-1]

    def get_all_latest(self) -> Dict[str, dict]:
        with self._lock:
            result: Dict[str, dict] = {}
            for sym, q in self._trades.items():
                if q:
                    result[sym] = q[-1].to_dict()
            return result

    def get_trades(self, symbol: str, n: int = 500) -> List[Trade]:
        with self._lock:
            if symbol not in self._trades:
                return []
            return list(self._trades[symbol])[-n:]

    def symbols(self) -> List[str]:
        with self._lock:
            return list(self._trades.keys())

    def count(self, symbol: str) -> int:
        with self._lock:
            return len(self._trades.get(symbol, []))

    # -- internals ----------------------------------------------------------

    def _prune(self, symbol: str) -> None:
        cutoff = datetime.now(timezone.utc).timestamp() - self._max_age
        q = self._trades[symbol]
        while q and q[0].timestamp.timestamp() < cutoff:
            q.popleft()


# ---------------------------------------------------------------------------
# Alpaca live-stream connector
# ---------------------------------------------------------------------------

class AlpacaLiveStream:
    """
    Robust Alpaca websocket connector.

    * Runs the SDK stream in a dedicated daemon thread (its own event loop).
    * Reconnects with capped exponential back-off on transient failures.
    * Fast-fails on authentication errors (no retries).
    * Exposes health / stats for the API health-check endpoint.
    """

    def __init__(
        self,
        symbols: List[str],
        store: TradeStore,
        api_key: Optional[str] = None,
        api_secret: Optional[str] = None,
        feed: DataFeed = DataFeed.IEX,
        max_retries: int = 50,
        base_delay: float = 1.0,
    ):
        self._symbols = [s.strip().upper() for s in symbols]
        self._store = store
        self._api_key = api_key or os.getenv("ALPACA_KEY", "")
        self._api_secret = api_secret or os.getenv("ALPACA_SECRET", "")
        self._feed = feed
        self._max_retries = max_retries
        self._base_delay = base_delay

        self._stream: Optional[StockDataStream] = None
        self._thread: Optional[threading.Thread] = None
        self._running = False
        self._last_heartbeat: float = 0.0
        self._trade_count: int = 0
        self._retry_count: int = 0

        if not self._api_key or not self._api_secret:
            raise ValueError(
                "Alpaca credentials missing — set ALPACA_KEY and ALPACA_SECRET"
            )

    # -- trade handler (runs inside the stream's event loop) ----------------

    async def _handle_trade(self, data) -> None:
        try:
            trade = Trade(
                symbol=data.symbol,
                price=float(data.price),
                timestamp=data.timestamp,
                size=int(getattr(data, "size", 0)),
            )
            self._store.push(trade)
            self._trade_count += 1
            self._last_heartbeat = time.time()

            if self._trade_count % 200 == 0:
                logger.info(
                    "Ingested %d trades | latest %s $%.2f",
                    self._trade_count,
                    trade.symbol,
                    trade.price,
                )
        except Exception as exc:
            logger.error("Trade handler error: %s", exc)

    # -- stream lifecycle ---------------------------------------------------

    def _create_stream(self) -> StockDataStream:
        stream = StockDataStream(
            api_key=self._api_key,
            secret_key=self._api_secret,
            feed=self._feed,
        )
        stream.subscribe_trades(self._handle_trade, *self._symbols)
        return stream

    def _run_with_reconnect(self) -> None:
        """Blocking reconnection loop — runs in a daemon thread."""
        while self._running and self._retry_count < self._max_retries:
            try:
                logger.info(
                    "Connecting to Alpaca | symbols=%s feed=%s attempt=%d",
                    self._symbols,
                    self._feed.value,
                    self._retry_count + 1,
                )
                self._stream = self._create_stream()
                self._last_heartbeat = time.time()
                self._retry_count = 0
                self._stream.run()  # blocks until disconnect
            except KeyboardInterrupt:
                logger.info("Stream interrupted by user")
                self._running = False
                return
            except Exception as exc:
                err = str(exc).lower()
                if "auth" in err or "401" in err or "403" in err:
                    logger.critical("Authentication failure — not retrying: %s", exc)
                    self._running = False
                    return

                self._retry_count += 1
                delay = min(self._base_delay * (2 ** self._retry_count), 60.0)
                logger.warning(
                    "Stream disconnected: %s — reconnecting in %.1fs (attempt %d/%d)",
                    exc,
                    delay,
                    self._retry_count,
                    self._max_retries,
                )
                time.sleep(delay)

        if self._retry_count >= self._max_retries:
            logger.critical("Max retries (%d) exhausted", self._max_retries)
        self._running = False

    def start(self) -> None:
        """Launch the stream in a background daemon thread."""
        if self._running:
            logger.warning("Stream already running")
            return
        self._running = True
        self._retry_count = 0
        self._thread = threading.Thread(
            target=self._run_with_reconnect, name="alpaca-stream", daemon=True
        )
        self._thread.start()
        logger.info("Alpaca stream thread started")

    def stop(self) -> None:
        """Gracefully stop the stream."""
        self._running = False
        if self._stream:
            try:
                self._stream.stop()
            except Exception:
                pass
        logger.info("Alpaca stream stopped")

    # -- observability ------------------------------------------------------

    @property
    def is_healthy(self) -> bool:
        if not self._running:
            return False
        # Healthy if we got data within the last 60 s (accounts for low-volume)
        return (time.time() - self._last_heartbeat) < 60.0

    @property
    def stats(self) -> dict:
        return {
            "running": self._running,
            "healthy": self.is_healthy,
            "trade_count": self._trade_count,
            "last_heartbeat": (
                datetime.fromtimestamp(self._last_heartbeat, tz=timezone.utc).isoformat()
                if self._last_heartbeat
                else None
            ),
            "retry_count": self._retry_count,
            "symbols": self._symbols,
        }
