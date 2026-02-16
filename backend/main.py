"""
LiveRisk Backend
=================
FastAPI application with real-time streaming market risk pipeline.

    uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""

import logging
import os
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from pathway.pipeline import StreamPipeline
from api.endpoints import router as risk_router, set_pipeline

load_dotenv()

# ---------------------------------------------------------------------------
# Logging
# ---------------------------------------------------------------------------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(name)-12s] %(levelname)-7s %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("main")

# ---------------------------------------------------------------------------
# Configuration (all overridable via .env / environment variables)
# ---------------------------------------------------------------------------
SYMBOLS = [
    s.strip() for s in os.getenv("SYMBOLS", "SPY,AAPL,TSLA,NVDA,QQQ").split(",")
]
COMPUTE_INTERVAL = float(os.getenv("COMPUTE_INTERVAL", "2.0"))
VOL_THRESHOLD = float(os.getenv("VOL_THRESHOLD", "0.50"))
GAMMA_THRESHOLD = float(os.getenv("GAMMA_THRESHOLD", "0.05"))
DELTA_THRESHOLD = float(os.getenv("DELTA_THRESHOLD", "0.90"))
SHOCK_THRESHOLD = float(os.getenv("SHOCK_THRESHOLD", "3.0"))


# ---------------------------------------------------------------------------
# Lifespan — start / stop the streaming pipeline alongside the server
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initialising LiveRisk pipeline …")
    pipeline = StreamPipeline(
        symbols=SYMBOLS,
        compute_interval=COMPUTE_INTERVAL,
        volatility_threshold=VOL_THRESHOLD,
        gamma_threshold=GAMMA_THRESHOLD,
        delta_threshold=DELTA_THRESHOLD,
        shock_zscore_threshold=SHOCK_THRESHOLD,
    )
    set_pipeline(pipeline)
    await pipeline.start()
    logger.info("LiveRisk pipeline ready")

    yield  # ← server is running

    logger.info("Shutting down LiveRisk pipeline …")
    await pipeline.stop()


# ---------------------------------------------------------------------------
# Application
# ---------------------------------------------------------------------------
app = FastAPI(
    title="LiveRisk — Real-Time Market Risk Intelligence",
    description=(
        "Continuous ingestion of live Alpaca trade data, real-time "
        "risk-metric computation (delta, gamma, volatility, shocks), "
        "anomaly alerting, and dashboard-ready JSON endpoints."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(risk_router)


@app.get("/", tags=["Root"])
def root():
    return {
        "service": "LiveRisk",
        "status": "running",
        "version": "1.0.0",
        "docs": "/docs",
    }
