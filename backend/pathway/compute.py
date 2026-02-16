"""
Risk Computation Engine
========================
Real-time risk metrics computed from the live trade buffer:
- Rolling realised volatility (annualised)
- Black-Scholes delta approximation
- Black-Scholes gamma approximation
- Black-Scholes vega approximation
- Black-Scholes theta approximation
- Price shock detection (z-score based)
"""

import math
import logging
from datetime import datetime, timezone
from typing import Dict, List, Optional

import numpy as np
from scipy.stats import norm

from .ingestion import TradeStore

logger = logging.getLogger("compute")


class RiskEngine:
    """
    Stateless risk calculator that reads from a ``TradeStore``.

    Call ``compute_symbol`` for a single symbol or ``compute_all``
    to sweep every active symbol.  Results are cached internally so the
    API layer can read without triggering recomputation.
    """

    # Black-Scholes defaults (ATM proxy for demonstration)
    DEFAULT_STRIKE_RATIO = 1.0   # K = current price × ratio
    DEFAULT_EXPIRY = 0.25        # years to expiry
    DEFAULT_RATE = 0.05          # risk-free rate
    FALLBACK_SIGMA = 0.20        # if vol is too low to be meaningful

    VOLATILITY_WINDOW = 30       # number of returns for rolling vol
    SHOCK_LOOKBACK = 60          # ticks for shock z-score window
    SHOCK_ZSCORE_THRESHOLD = 3.0

    def __init__(self, store: TradeStore):
        self._store = store
        self._cache: Dict[str, dict] = {}
        self._last_compute: Optional[datetime] = None
        self._history: Dict[str, List[dict]] = {}  # per-symbol metric snapshots for charts
        self._max_history = 300  # ~10 min at 2 s intervals

    # ------------------------------------------------------------------
    # Pure calculation helpers (all static — easy to unit-test)
    # ------------------------------------------------------------------

    @staticmethod
    def _d1(S: float, K: float, T: float, r: float, sigma: float) -> float:
        """Shared d1 factor for Black-Scholes."""
        return (math.log(S / K) + (r + 0.5 * sigma ** 2) * T) / (sigma * math.sqrt(T))

    @staticmethod
    def rolling_volatility(prices: List[float], window: int = 30) -> float:
        """Annualised realised volatility from log-returns."""
        if len(prices) < max(window, 3):
            return 0.0
        arr = np.array(prices[-window:], dtype=np.float64)
        arr = arr[arr > 0]
        if len(arr) < 3:
            return 0.0
        log_ret = np.diff(np.log(arr))
        if log_ret.std() < 1e-15:
            return 0.0
        return float(log_ret.std() * math.sqrt(252))

    @classmethod
    def compute_delta(
        cls,
        S: float,
        K: float,
        T: float = 0.25,
        r: float = 0.05,
        sigma: float = 0.20,
    ) -> float:
        """Black-Scholes call delta."""
        if S <= 0 or K <= 0 or T <= 0 or sigma <= 0:
            return 0.0
        d1 = cls._d1(S, K, T, r, sigma)
        return float(norm.cdf(d1))

    @classmethod
    def compute_gamma(
        cls,
        S: float,
        K: float,
        T: float = 0.25,
        r: float = 0.05,
        sigma: float = 0.20,
    ) -> float:
        """Black-Scholes gamma."""
        if S <= 0 or K <= 0 or T <= 0 or sigma <= 0:
            return 0.0
        d1 = cls._d1(S, K, T, r, sigma)
        return float(norm.pdf(d1) / (S * sigma * math.sqrt(T)))

    @classmethod
    def compute_vega(
        cls,
        S: float,
        K: float,
        T: float = 0.25,
        r: float = 0.05,
        sigma: float = 0.20,
    ) -> float:
        """Black-Scholes vega (per 1% move in vol)."""
        if S <= 0 or K <= 0 or T <= 0 or sigma <= 0:
            return 0.0
        d1 = cls._d1(S, K, T, r, sigma)
        return float(S * norm.pdf(d1) * math.sqrt(T) * 0.01)

    @classmethod
    def compute_theta(
        cls,
        S: float,
        K: float,
        T: float = 0.25,
        r: float = 0.05,
        sigma: float = 0.20,
    ) -> float:
        """Black-Scholes call theta (daily, negative = time-decay)."""
        if S <= 0 or K <= 0 or T <= 0 or sigma <= 0:
            return 0.0
        d1 = cls._d1(S, K, T, r, sigma)
        d2 = d1 - sigma * math.sqrt(T)
        term1 = -(S * norm.pdf(d1) * sigma) / (2 * math.sqrt(T))
        term2 = -r * K * math.exp(-r * T) * norm.cdf(d2)
        return float((term1 + term2) / 365.0)  # per calendar day

    @staticmethod
    def detect_price_shock(
        prices: List[float],
        lookback: int = 60,
        threshold: float = 3.0,
    ) -> dict:
        """
        Detect abnormal price moves via z-score on simple returns.

        Returns a dict:
            detected : bool
            zscore   : float
            direction: "up" | "down" | "none"
            magnitude: float  (absolute % move of latest tick)
        """
        _empty = {"detected": False, "zscore": 0.0, "direction": "none", "magnitude": 0.0}
        if len(prices) < 10:
            return _empty

        arr = np.array(prices[-lookback:], dtype=np.float64)
        arr = arr[arr > 0]
        if len(arr) < 5:
            return _empty

        returns = np.diff(arr) / arr[:-1]
        if len(returns) < 3 or returns.std() < 1e-15:
            return _empty

        z = (returns[-1] - returns.mean()) / returns.std()
        return {
            "detected": bool(abs(z) > threshold),
            "zscore": round(float(z), 4),
            "direction": "up" if z > 0 else "down",
            "magnitude": round(abs(float(returns[-1])) * 100, 4),
        }

    # ------------------------------------------------------------------
    # High-level per-symbol computation
    # ------------------------------------------------------------------

    def compute_symbol(self, symbol: str) -> dict:
        """Compute all risk metrics for *symbol* and update cache."""
        prices = self._store.get_prices(symbol, n=500)
        latest = self._store.get_latest(symbol)

        if not prices or latest is None:
            return self._empty_metrics(symbol)

        S = latest.price
        vol = self.rolling_volatility(prices, self.VOLATILITY_WINDOW)
        sigma = vol if vol > 0.01 else self.FALLBACK_SIGMA
        K = S * self.DEFAULT_STRIKE_RATIO  # ATM strike
        T = self.DEFAULT_EXPIRY
        r = self.DEFAULT_RATE

        delta_val = self.compute_delta(S, K, T, r, sigma)
        gamma_val = self.compute_gamma(S, K, T, r, sigma)
        vega_val = self.compute_vega(S, K, T, r, sigma)
        theta_val = self.compute_theta(S, K, T, r, sigma)

        metrics = {
            "symbol": symbol,
            "price": round(S, 4),
            "rolling_volatility": round(vol, 6),
            "delta": round(delta_val, 6),
            "gamma": round(gamma_val, 6),
            "vega": round(vega_val, 6),
            "theta": round(theta_val, 6),
            "shock": self.detect_price_shock(
                prices, self.SHOCK_LOOKBACK, self.SHOCK_ZSCORE_THRESHOLD
            ),
            "data_points": len(prices),
            "timestamp": latest.timestamp.isoformat(),
        }
        self._cache[symbol] = metrics

        # Append to per-symbol history ring for chart endpoints
        if symbol not in self._history:
            self._history[symbol] = []
        self._history[symbol].append({
            "t": datetime.now(timezone.utc).isoformat(),
            "price": metrics["price"],
            "vol": metrics["rolling_volatility"],
            "delta": metrics["delta"],
            "gamma": metrics["gamma"],
            "vega": metrics["vega"],
            "theta": metrics["theta"],
        })
        if len(self._history[symbol]) > self._max_history:
            self._history[symbol] = self._history[symbol][-self._max_history:]

        return metrics

    def compute_all(self) -> Dict[str, dict]:
        """Sweep every active symbol and return fresh metrics."""
        results: Dict[str, dict] = {}
        for sym in self._store.symbols():
            results[sym] = self.compute_symbol(sym)
        self._last_compute = datetime.now(timezone.utc)
        return results

    def get_cached(self) -> Dict[str, dict]:
        return dict(self._cache)

    def get_history(self, symbol: str, n: int = 100) -> List[dict]:
        return self._history.get(symbol.upper(), [])[-n:]

    @property
    def last_compute_time(self) -> Optional[str]:
        return self._last_compute.isoformat() if self._last_compute else None

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _empty_metrics(symbol: str) -> dict:
        return {
            "symbol": symbol,
            "price": 0.0,
            "rolling_volatility": 0.0,
            "delta": 0.0,
            "gamma": 0.0,
            "vega": 0.0,
            "theta": 0.0,
            "shock": {"detected": False, "zscore": 0.0, "direction": "none", "magnitude": 0.0},
            "data_points": 0,
            "timestamp": None,
        }
