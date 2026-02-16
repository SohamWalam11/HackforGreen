"""
FastAPI Endpoints (API Layer)
==============================
REST + Server-Sent Events streaming endpoints:

  REST:
    GET /live-prices   — latest prices + recent tick history
    GET /risk-metrics  — delta, gamma, vega, theta, vol, shock
    GET /alerts        — filtered alert feed (newest first)
    GET /health        — pipeline health & stream stats

  SSE streams:
    GET /stream/prices — continuous price ticks
    GET /stream/greeks — continuous greeks updates
    GET /stream/alerts — continuous alert feed
"""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from typing import Optional, TYPE_CHECKING

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field
from starlette.responses import StreamingResponse

if TYPE_CHECKING:
    from pathway.pipeline import StreamPipeline

logger = logging.getLogger("api")
router = APIRouter(tags=["LiveRisk"])

# Injected at startup by main.py
_pipeline: Optional["StreamPipeline"] = None


def set_pipeline(pipeline: "StreamPipeline") -> None:
    global _pipeline
    _pipeline = pipeline


def _require_pipeline():
    if _pipeline is None:
        return {"error": "Pipeline not initialised", "status": "starting"}
    return None


# ---------------------------------------------------------------------------
# REST Endpoints
# ---------------------------------------------------------------------------

@router.get("/live-prices")
async def live_prices(
    symbol: Optional[str] = Query(None, description="Filter by symbol (e.g. SPY)"),
    n: int = Query(50, ge=1, le=1000, description="Number of recent ticks"),
):
    err = _require_pipeline()
    if err:
        return err

    store = _pipeline.store  # type: ignore[union-attr]

    if symbol:
        sym = symbol.strip().upper()
        latest = store.get_latest(sym)
        history = store.get_trades(sym, n=n)
        return {
            "symbol": sym,
            "latest": latest.to_dict() if latest else None,
            "history": [t.to_dict() for t in history],
            "count": len(history),
        }

    return {
        "prices": store.get_all_latest(),
        "symbols": store.symbols(),
    }


@router.get("/risk-metrics")
async def risk_metrics(
    symbol: Optional[str] = Query(None, description="Filter by symbol"),
    history: int = Query(0, ge=0, le=300, description="Include N history points"),
):
    err = _require_pipeline()
    if err:
        return err

    engine = _pipeline.risk_engine  # type: ignore[union-attr]

    if symbol:
        sym = symbol.strip().upper()
        data = engine.compute_symbol(sym)
        if history > 0:
            data["history"] = engine.get_history(sym, n=history)
        return data

    cached = engine.get_cached()
    return {
        "metrics": cached,
        "symbols": list(cached.keys()),
        "last_compute": engine.last_compute_time,
    }


@router.get("/alerts")
async def alerts(
    limit: int = Query(100, ge=1, le=5000, description="Max alerts to return"),
    symbol: Optional[str] = Query(None, description="Filter by symbol"),
    severity: Optional[str] = Query(
        None, description="Filter by severity: INFO | WARNING | CRITICAL"
    ),
):
    err = _require_pipeline()
    if err:
        return err

    engine = _pipeline.alert_engine  # type: ignore[union-attr]
    return {
        "alerts": engine.get_alerts(
            limit=limit,
            symbol=symbol.strip().upper() if symbol else None,
            severity=severity,
        ),
        "stats": engine.stats,
    }


@router.get("/health")
async def health():
    err = _require_pipeline()
    if err:
        return err
    return _pipeline.health  # type: ignore[union-attr]


# ---------------------------------------------------------------------------
# SSE Streaming Endpoints
# ---------------------------------------------------------------------------

def _sse_event(event: str, data: dict) -> str:
    """Format a single SSE frame."""
    return f"event: {event}\ndata: {json.dumps(data)}\n\n"


class ThresholdUpdateRequest(BaseModel):
    volatility: Optional[float] = Field(default=None, gt=0)
    gamma: Optional[float] = Field(default=None, gt=0)
    delta: Optional[float] = Field(default=None, gt=0)
    shock_zscore: Optional[float] = Field(default=None, gt=0)


@router.get("/stream/prices")
async def stream_prices(
    interval: float = Query(1.0, ge=0.2, le=10.0, description="Push interval in seconds"),
):
    """SSE stream of latest prices for every active symbol."""
    err = _require_pipeline()
    if err:
        return err

    async def _generator():
        while True:
            store = _pipeline.store  # type: ignore[union-attr]
            prices = store.get_all_latest()
            now = datetime.now(timezone.utc).isoformat()
            system = _pipeline.system_snapshot  # type: ignore[union-attr]
            if prices:
                yield _sse_event("prices", {
                    "prices": prices,
                    "symbols": list(prices.keys()),
                    "server_time": now,
                    "last_trade_time": system.get("last_trade_time"),
                    "stale_seconds": system.get("stale_seconds", {}).get("trade"),
                    "latency_ms": system.get("latency_ms", {}).get("feature"),
                })
            else:
                yield _sse_event("prices", {
                    "prices": {},
                    "symbols": [],
                    "server_time": now,
                    "last_trade_time": system.get("last_trade_time"),
                    "stale_seconds": system.get("stale_seconds", {}).get("trade"),
                    "latency_ms": system.get("latency_ms", {}).get("feature"),
                })
            await asyncio.sleep(interval)

    return StreamingResponse(
        _generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/stream/greeks")
async def stream_greeks(
    interval: float = Query(2.0, ge=0.5, le=10.0, description="Push interval"),
):
    """SSE stream of greeks (delta, gamma, vega, theta, vol) per symbol."""
    err = _require_pipeline()
    if err:
        return err

    async def _generator():
        while True:
            engine = _pipeline.risk_engine  # type: ignore[union-attr]
            cached = engine.get_cached()
            system = _pipeline.system_snapshot  # type: ignore[union-attr]
            yield _sse_event("greeks", {
                "metrics": cached,
                "last_compute": engine.last_compute_time,
                "server_time": datetime.now(timezone.utc).isoformat(),
                "stale_seconds": system.get("stale_seconds", {}).get("compute"),
                "latency_ms": system.get("latency_ms", {}).get("compute"),
            })
            await asyncio.sleep(interval)

    return StreamingResponse(
        _generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/stream/alerts")
async def stream_alerts(
    interval: float = Query(2.0, ge=0.5, le=10.0),
    limit: int = Query(20, ge=1, le=200),
):
    """SSE stream of the latest alerts."""
    err = _require_pipeline()
    if err:
        return err

    last_seen_id: Optional[str] = None

    async def _generator():
        nonlocal last_seen_id
        while True:
            engine = _pipeline.alert_engine  # type: ignore[union-attr]
            all_alerts = engine.get_alerts(limit=limit)
            system = _pipeline.system_snapshot  # type: ignore[union-attr]
            # Only push if there's something new
            top_id = all_alerts[0]["id"] if all_alerts else None
            if top_id and top_id != last_seen_id:
                # Find new alerts since last push
                new = []
                for a in all_alerts:
                    if a["id"] == last_seen_id:
                        break
                    new.append(a)
                last_seen_id = top_id
                if new:
                    yield _sse_event("alerts", {
                        "alerts": new,
                        "stats": engine.stats,
                        "server_time": datetime.now(timezone.utc).isoformat(),
                        "last_alert_time": system.get("last_alert_time"),
                        "stale_seconds": system.get("stale_seconds", {}).get("compute"),
                    })
            else:
                yield _sse_event("alerts", {
                    "alerts": [],
                    "stats": engine.stats,
                    "server_time": datetime.now(timezone.utc).isoformat(),
                    "last_alert_time": system.get("last_alert_time"),
                    "stale_seconds": system.get("stale_seconds", {}).get("compute"),
                })
            await asyncio.sleep(interval)

    return StreamingResponse(
        _generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/stream/system")
async def stream_system(
    interval: float = Query(2.0, ge=0.5, le=10.0, description="Push interval"),
):
    """SSE stream for pipeline telemetry and timeline events."""
    err = _require_pipeline()
    if err:
        return err

    async def _generator():
        while True:
            system = _pipeline.system_snapshot  # type: ignore[union-attr]
            yield _sse_event("system", system)
            await asyncio.sleep(interval)

    return StreamingResponse(
        _generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/config/thresholds")
async def update_thresholds(payload: ThresholdUpdateRequest):
    """Update live alert thresholds without restarting the pipeline."""
    err = _require_pipeline()
    if err:
        return err

    engine = _pipeline.alert_engine  # type: ignore[union-attr]
    thresholds = engine.update_thresholds(
        volatility=payload.volatility,
        gamma=payload.gamma,
        delta=payload.delta,
        shock_zscore=payload.shock_zscore,
    )
    return {"ok": True, "thresholds": thresholds}
