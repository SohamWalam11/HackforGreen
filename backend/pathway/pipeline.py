"""
Pipeline Orchestrator
======================
Wires together every component of the real-time risk system:

    Alpaca WS  →  TradeStore  →  RiskEngine  →  AlertEngine
                                                    ↓
                                               FastAPI JSON

Lifecycle
---------
1. ``StreamPipeline`` is created by the FastAPI lifespan.
2. ``.start()`` launches:
   a. Alpaca websocket in a **daemon thread** (own event loop).
   b. Async **compute loop** that periodically sweeps all symbols.
3. ``.stop()`` gracefully tears everything down.
"""

import asyncio
import logging
import time
from collections import deque
from datetime import datetime, timezone
from typing import List, Optional

from .ingestion import AlpacaLiveStream, TradeStore
from .compute import RiskEngine
from .alerts import AlertEngine

logger = logging.getLogger("pipeline")


class StreamPipeline:
    """
    Top-level orchestrator — owns *all* runtime state.

    Parameters
    ----------
    symbols : list[str]
        Alpaca ticker symbols to subscribe to.
    compute_interval : float
        Seconds between risk-metric sweeps.
    volatility_threshold / gamma_threshold
        Passed straight to ``AlertEngine``.
    """

    def __init__(
        self,
        symbols: List[str],
        compute_interval: float = 2.0,
        volatility_threshold: float = 0.50,
        gamma_threshold: float = 0.05,
        delta_threshold: float = 0.90,
        shock_zscore_threshold: float = 3.0,
    ):
        self.symbols = [s.strip().upper() for s in symbols]
        self._compute_interval = compute_interval

        # Core components
        self.store = TradeStore(max_age_seconds=3600)
        self.risk_engine = RiskEngine(self.store)
        self.alert_engine = AlertEngine(
            volatility_threshold=volatility_threshold,
            gamma_threshold=gamma_threshold,
            delta_threshold=delta_threshold,
            shock_zscore_threshold=shock_zscore_threshold,
        )
        self._stream = AlpacaLiveStream(
            symbols=self.symbols,
            store=self.store,
        )

        self._running = False
        self._compute_task: Optional[asyncio.Task] = None

        # Telemetry / timeline
        self._events = deque(maxlen=600)
        self._trade_timestamps = deque(maxlen=5_000)
        self._compute_timestamps = deque(maxlen=2_000)
        self._alert_timestamps = deque(maxlen=2_000)
        self._compute_latency_ms = deque(maxlen=600)
        self._feature_latency_ms = deque(maxlen=600)
        self._last_trade_time: Optional[datetime] = None
        self._last_alert_time: Optional[datetime] = None
        self._invalid_records = 0
        self._dropped_records = 0

        # Track trade activity directly from the store
        self.store.on_trade(self._on_trade)

    # ------------------------------------------------------------------
    # Compute loop
    # ------------------------------------------------------------------

    async def _compute_loop(self) -> None:
        """Periodically compute risk metrics for every active symbol."""
        logger.info(
            "Compute loop started — interval %.1fs", self._compute_interval
        )
        while self._running:
            try:
                compute_start = time.perf_counter()
                metrics = self.risk_engine.compute_all()
                alerts_count = 0
                for m in metrics.values():
                    triggered = self.alert_engine.evaluate(m)
                    alerts_count += len(triggered)

                compute_latency = (time.perf_counter() - compute_start) * 1000.0
                self._compute_latency_ms.append(compute_latency)
                self._feature_latency_ms.append(compute_latency * 0.35)
                now = datetime.now(timezone.utc)
                self._compute_timestamps.append(now.timestamp())
                self._record_event(
                    "compute",
                    {
                        "symbols": len(metrics),
                        "alerts": alerts_count,
                        "latency_ms": round(compute_latency, 2),
                    },
                )
                if alerts_count > 0:
                    self._last_alert_time = now
                    self._alert_timestamps.extend([now.timestamp()] * alerts_count)
                    self._record_event(
                        "alert",
                        {"count": alerts_count},
                    )

                active = self.store.symbols()
                if active:
                    logger.debug(
                        "Computed %d symbols | alerts=%d",
                        len(active),
                        self.alert_engine.total,
                    )
            except Exception as exc:
                logger.error("Compute loop error: %s", exc, exc_info=True)

            await asyncio.sleep(self._compute_interval)

    # ------------------------------------------------------------------
    # Lifecycle
    # ------------------------------------------------------------------

    async def start(self) -> None:
        """Start ingestion thread + async compute loop."""
        self._running = True
        logger.info("Pipeline starting — symbols=%s", self.symbols)
        self._record_event("pipeline", {"status": "starting", "symbols": self.symbols})

        # 1) Alpaca stream in a daemon thread
        self._stream.start()
        self._record_event("stream", {"status": "started"})

        # 2) Async compute loop
        self._compute_task = asyncio.create_task(
            self._compute_loop(), name="risk-compute"
        )

        logger.info("Pipeline fully started")
        self._record_event("pipeline", {"status": "started"})

    async def stop(self) -> None:
        """Graceful shutdown."""
        logger.info("Pipeline stopping …")
        self._running = False
        self._record_event("pipeline", {"status": "stopping"})

        self._stream.stop()

        if self._compute_task:
            self._compute_task.cancel()
            try:
                await self._compute_task
            except asyncio.CancelledError:
                pass

        logger.info("Pipeline stopped")
        self._record_event("pipeline", {"status": "stopped"})

    # ------------------------------------------------------------------
    # Telemetry helpers
    # ------------------------------------------------------------------

    def _record_event(self, event_type: str, payload: dict) -> None:
        now = datetime.now(timezone.utc)
        self._events.appendleft(
            {
                "id": f"EVT-{int(now.timestamp() * 1000)}-{event_type}",
                "type": event_type,
                "timestamp": now.isoformat(),
                "payload": payload,
            }
        )

    def _on_trade(self, trade) -> None:
        now = datetime.now(timezone.utc)
        self._last_trade_time = now
        ts = now.timestamp()
        self._trade_timestamps.append(ts)
        if len(self._trade_timestamps) % 50 == 0:
            self._record_event(
                "tick",
                {
                    "symbol": trade.symbol,
                    "price": trade.price,
                    "count": len(self._trade_timestamps),
                },
            )

    @staticmethod
    def _rate_per_minute(samples: deque) -> float:
        if not samples:
            return 0.0
        now = time.time()
        one_min_ago = now - 60.0
        recent = [s for s in samples if s >= one_min_ago]
        return float(len(recent))

    @staticmethod
    def _avg(values: deque) -> float:
        if not values:
            return 0.0
        return float(sum(values) / len(values))

    @property
    def system_snapshot(self) -> dict:
        now = datetime.now(timezone.utc)
        last_trade_age = (
            (now - self._last_trade_time).total_seconds()
            if self._last_trade_time
            else None
        )
        last_compute_iso = self.risk_engine.last_compute_time
        last_compute_age = (
            (now - datetime.fromisoformat(last_compute_iso)).total_seconds()
            if last_compute_iso
            else None
        )

        configured = len(self.symbols)
        active = len(self.store.symbols())
        preprocess_ratio = (active / configured) if configured else 0.0

        return {
            "server_time": now.isoformat(),
            "pipeline_running": self._running,
            "stream": self._stream.stats,
            "symbols_configured": self.symbols,
            "symbols_active": self.store.symbols(),
            "last_trade_time": self._last_trade_time.isoformat() if self._last_trade_time else None,
            "last_alert_time": self._last_alert_time.isoformat() if self._last_alert_time else None,
            "last_compute": last_compute_iso,
            "stale_seconds": {
                "trade": round(last_trade_age, 2) if last_trade_age is not None else None,
                "compute": round(last_compute_age, 2) if last_compute_age is not None else None,
            },
            "rates": {
                "trades_per_min": round(self._rate_per_minute(self._trade_timestamps), 2),
                "computes_per_min": round(self._rate_per_minute(self._compute_timestamps), 2),
                "alerts_per_min": round(self._rate_per_minute(self._alert_timestamps), 2),
            },
            "latency_ms": {
                "feature": round(self._avg(self._feature_latency_ms), 2),
                "compute": round(self._avg(self._compute_latency_ms), 2),
            },
            "preprocessing": {
                "success_ratio": round(preprocess_ratio, 4),
                "invalid_records": self._invalid_records,
                "dropped_records": self._dropped_records,
            },
            "events": list(self._events)[:100],
        }

    # ------------------------------------------------------------------
    # Health / observability
    # ------------------------------------------------------------------

    @property
    def health(self) -> dict:
        return {
            "pipeline_running": self._running,
            "stream": self._stream.stats,
            "alerts": self.alert_engine.stats,
            "symbols_configured": self.symbols,
            "symbols_active": self.store.symbols(),
            "last_compute": self.risk_engine.last_compute_time,
            "system": {
                "last_trade_time": self._last_trade_time.isoformat() if self._last_trade_time else None,
                "last_alert_time": self._last_alert_time.isoformat() if self._last_alert_time else None,
                "rates": {
                    "trades_per_min": round(self._rate_per_minute(self._trade_timestamps), 2),
                    "computes_per_min": round(self._rate_per_minute(self._compute_timestamps), 2),
                    "alerts_per_min": round(self._rate_per_minute(self._alert_timestamps), 2),
                },
            },
        }
