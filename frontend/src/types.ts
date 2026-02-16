// ---------------------------------------------------------------------------
// Shared type definitions for LiveRisk dashboard
// ---------------------------------------------------------------------------

export interface TradePrice {
  symbol: string;
  price: number;
  timestamp: string;
  size: number;
}

export interface PriceShock {
  detected: boolean;
  zscore: number;
  direction: "up" | "down" | "none";
  magnitude: number;
}

export interface RiskMetrics {
  symbol: string;
  price: number;
  rolling_volatility: number;
  delta: number;
  gamma: number;
  vega: number;
  theta: number;
  shock: PriceShock;
  data_points: number;
  timestamp: string | null;
}

export interface AlertItem {
  id: string;
  symbol: string;
  type: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  message: string;
  value: number;
  threshold: number;
  timestamp: string;
}

export interface AlertStats {
  total_alerts: number;
  lifetime_count: number;
  thresholds: {
    volatility: number;
    gamma: number;
    delta: number;
    shock_zscore: number;
  };
}

export interface GreekHistory {
  t: string;
  price: number;
  vol: number;
  delta: number;
  gamma: number;
  vega: number;
  theta: number;
}

export interface StreamHealth {
  running: boolean;
  healthy: boolean;
  trade_count: number;
  last_heartbeat: string | null;
  retry_count: number;
  symbols: string[];
}

export interface PipelineHealth {
  pipeline_running: boolean;
  stream: StreamHealth;
  alerts: AlertStats;
  symbols_configured: string[];
  symbols_active: string[];
  last_compute: string | null;
  system?: {
    last_trade_time: string | null;
    last_alert_time: string | null;
    rates: {
      trades_per_min: number;
      computes_per_min: number;
      alerts_per_min: number;
    };
  };
}

export interface SystemEvent {
  id: string;
  type: "pipeline" | "stream" | "tick" | "compute" | "alert" | string;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface SystemTelemetry {
  server_time: string;
  pipeline_running: boolean;
  stream: StreamHealth;
  symbols_configured: string[];
  symbols_active: string[];
  last_trade_time: string | null;
  last_alert_time: string | null;
  last_compute: string | null;
  stale_seconds: {
    trade: number | null;
    compute: number | null;
  };
  rates: {
    trades_per_min: number;
    computes_per_min: number;
    alerts_per_min: number;
  };
  latency_ms: {
    feature: number;
    compute: number;
  };
  preprocessing: {
    success_ratio: number;
    invalid_records: number;
    dropped_records: number;
  };
  events: SystemEvent[];
}

export interface ThresholdUpdateRequest {
  volatility?: number;
  gamma?: number;
  delta?: number;
  shock_zscore?: number;
}
