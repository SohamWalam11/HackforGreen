"""
Alert Engine
=============
Monitors risk metrics and triggers alerts when thresholds are breached.

Alert conditions
----------------
* Volatility spike — rolling vol exceeds threshold
* High gamma exposure — gamma above configurable limit
* High delta — absolute delta near 1
* Price shock — z-score exceeds threshold

Features
--------
* Per-symbol cooldown to suppress duplicate alerts
* Severity escalation (WARNING → CRITICAL) on extreme values
* In-memory ring-buffer (capped at ``max_alerts``)
* JSON-serialisable output for dashboard consumption
"""

import logging
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Deque, Dict, List, Optional

logger = logging.getLogger("alerts")


# ---------------------------------------------------------------------------
# Enums & data model
# ---------------------------------------------------------------------------

class AlertSeverity(str, Enum):
    INFO = "INFO"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"


class AlertType(str, Enum):
    VOLATILITY_SPIKE = "VOLATILITY_SPIKE"
    HIGH_GAMMA = "HIGH_GAMMA"
    HIGH_DELTA = "HIGH_DELTA"
    PRICE_SHOCK = "PRICE_SHOCK"


@dataclass(slots=True)
class Alert:
    id: str
    symbol: str
    alert_type: AlertType
    severity: AlertSeverity
    message: str
    value: float
    threshold: float
    timestamp: datetime = field(
        default_factory=lambda: datetime.now(timezone.utc)
    )

    def to_dict(self) -> dict:
        return {
            "id": self.id,
            "symbol": self.symbol,
            "type": self.alert_type.value,
            "severity": self.severity.value,
            "message": self.message,
            "value": self.value,
            "threshold": self.threshold,
            "timestamp": self.timestamp.isoformat(),
        }


# ---------------------------------------------------------------------------
# Legacy helper (kept for backward-compat with existing stream.py)
# ---------------------------------------------------------------------------

def risk_alert(delta: float, gamma: float) -> str:
    if abs(delta) > 0.8:
        return "CRITICAL"
    elif gamma > 0.05:
        return "ELEVATED"
    return "NORMAL"


# ---------------------------------------------------------------------------
# Production alert engine
# ---------------------------------------------------------------------------

class AlertEngine:
    """
    Stateful alert engine with configurable thresholds and cooldowns.

    Parameters
    ----------
    volatility_threshold : float
        Rolling vol above this triggers **VOLATILITY_SPIKE**.
    gamma_threshold : float
        Gamma above this triggers **HIGH_GAMMA**.
    delta_threshold : float
        Absolute delta above this triggers **HIGH_DELTA**.
    shock_zscore_threshold : float
        Price-shock z-score above this triggers **PRICE_SHOCK**.
    max_alerts : int
        Ring-buffer capacity.
    cooldown_seconds : float
        Minimum seconds between same-type alerts for the same symbol.
    """

    def __init__(
        self,
        volatility_threshold: float = 0.50,
        gamma_threshold: float = 0.05,
        delta_threshold: float = 0.90,
        shock_zscore_threshold: float = 3.0,
        max_alerts: int = 10_000,
        cooldown_seconds: float = 30.0,
    ):
        self.volatility_threshold = volatility_threshold
        self.gamma_threshold = gamma_threshold
        self.delta_threshold = delta_threshold
        self.shock_zscore_threshold = shock_zscore_threshold

        self._alerts: Deque[Alert] = deque(maxlen=max_alerts)
        self._cooldowns: Dict[str, float] = {}
        self._cooldown_period = cooldown_seconds
        self._counter: int = 0

    # -- internal helpers ---------------------------------------------------

    def _cooled_down(self, key: str) -> bool:
        now = time.time()
        last = self._cooldowns.get(key, 0.0)
        if now - last < self._cooldown_period:
            return False
        self._cooldowns[key] = now
        return True

    def _emit(
        self,
        symbol: str,
        atype: AlertType,
        severity: AlertSeverity,
        message: str,
        value: float,
        threshold: float,
    ) -> Alert:
        self._counter += 1
        alert = Alert(
            id=f"ALT-{self._counter:06d}",
            symbol=symbol,
            alert_type=atype,
            severity=severity,
            message=message,
            value=round(value, 6),
            threshold=threshold,
        )
        self._alerts.append(alert)
        logger.warning("ALERT [%s] %s: %s", severity.value, symbol, message)
        return alert

    # -- evaluation ---------------------------------------------------------

    def evaluate(self, metrics: dict) -> List[Alert]:
        """
        Evaluate a risk-metrics dict (as returned by ``RiskEngine.compute_symbol``)
        and return any newly triggered alerts.
        """
        sym = metrics.get("symbol", "UNKNOWN")
        triggered: List[Alert] = []

        # 1) Volatility spike
        vol = metrics.get("rolling_volatility", 0.0)
        if vol > self.volatility_threshold and self._cooled_down(f"{sym}:VOL"):
            sev = (
                AlertSeverity.CRITICAL
                if vol > self.volatility_threshold * 2
                else AlertSeverity.WARNING
            )
            triggered.append(
                self._emit(
                    sym,
                    AlertType.VOLATILITY_SPIKE,
                    sev,
                    f"Volatility spike: {vol:.4f} (threshold {self.volatility_threshold})",
                    vol,
                    self.volatility_threshold,
                )
            )

        # 2) High gamma
        gamma = metrics.get("gamma", 0.0)
        if gamma > self.gamma_threshold and self._cooled_down(f"{sym}:GAMMA"):
            sev = (
                AlertSeverity.CRITICAL
                if gamma > self.gamma_threshold * 2
                else AlertSeverity.WARNING
            )
            triggered.append(
                self._emit(
                    sym,
                    AlertType.HIGH_GAMMA,
                    sev,
                    f"High gamma: {gamma:.6f} (threshold {self.gamma_threshold})",
                    gamma,
                    self.gamma_threshold,
                )
            )

        # 3) High delta
        delta = metrics.get("delta", 0.0)
        if abs(delta) > self.delta_threshold and self._cooled_down(f"{sym}:DELTA"):
            triggered.append(
                self._emit(
                    sym,
                    AlertType.HIGH_DELTA,
                    AlertSeverity.WARNING,
                    f"High delta: {delta:.4f} (threshold ±{self.delta_threshold})",
                    delta,
                    self.delta_threshold,
                )
            )

        # 4) Price shock
        shock = metrics.get("shock", {})
        if shock.get("detected") and self._cooled_down(f"{sym}:SHOCK"):
            z = abs(shock.get("zscore", 0.0))
            sev = AlertSeverity.CRITICAL if z > 5.0 else AlertSeverity.WARNING
            triggered.append(
                self._emit(
                    sym,
                    AlertType.PRICE_SHOCK,
                    sev,
                    (
                        f"Price shock ({shock.get('direction', '?')}): "
                        f"z={z:.2f}  magnitude={shock.get('magnitude', 0):.2f}%"
                    ),
                    z,
                    self.shock_zscore_threshold,
                )
            )

        return triggered

    # -- query --------------------------------------------------------------

    def get_alerts(
        self,
        limit: int = 100,
        symbol: Optional[str] = None,
        severity: Optional[str] = None,
    ) -> List[dict]:
        """Return recent alerts (newest first), optionally filtered."""
        out = list(self._alerts)
        out.reverse()
        if symbol:
            out = [a for a in out if a.symbol == symbol.upper()]
        if severity:
            out = [a for a in out if a.severity.value == severity.upper()]
        return [a.to_dict() for a in out[:limit]]

    @property
    def total(self) -> int:
        return len(self._alerts)

    @property
    def stats(self) -> dict:
        return {
            "total_alerts": len(self._alerts),
            "lifetime_count": self._counter,
            "thresholds": {
                "volatility": self.volatility_threshold,
                "gamma": self.gamma_threshold,
                "delta": self.delta_threshold,
                "shock_zscore": self.shock_zscore_threshold,
            },
        }

    def update_thresholds(
        self,
        volatility: Optional[float] = None,
        gamma: Optional[float] = None,
        delta: Optional[float] = None,
        shock_zscore: Optional[float] = None,
    ) -> dict:
        if volatility is not None:
            self.volatility_threshold = float(volatility)
        if gamma is not None:
            self.gamma_threshold = float(gamma)
        if delta is not None:
            self.delta_threshold = float(delta)
        if shock_zscore is not None:
            self.shock_zscore_threshold = float(shock_zscore)
        return self.stats["thresholds"]
