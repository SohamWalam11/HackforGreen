import { useEffect, useRef, useState, useCallback } from "react";
import { subscribeSSE, api } from "@/api";
import type { RiskMetrics, AlertItem, AlertStats, TradePrice, SystemTelemetry } from "@/types";

// ---------------------------------------------------------------------------
// Hook: subscribe to SSE price stream
// ---------------------------------------------------------------------------
export function usePriceStream(interval = 1.0) {
  const [prices, setPrices] = useState<Record<string, TradePrice>>({});
  const [symbols, setSymbols] = useState<string[]>([]);

  useEffect(() => {
    const unsub = subscribeSSE("/stream/prices", "prices", (data) => {
      setPrices(data.prices ?? {});
      setSymbols(data.symbols ?? []);
    }, interval);
    return unsub;
  }, [interval]);

  return { prices, symbols };
}

// ---------------------------------------------------------------------------
// Hook: subscribe to SSE greeks stream
// ---------------------------------------------------------------------------
export function useGreeksStream(interval = 2.0) {
  const [metrics, setMetrics] = useState<Record<string, RiskMetrics>>({});
  const [lastCompute, setLastCompute] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeSSE("/stream/greeks", "greeks", (data) => {
      setMetrics(data.metrics ?? {});
      setLastCompute(data.last_compute ?? null);
    }, interval);
    return unsub;
  }, [interval]);

  return { metrics, lastCompute };
}

// ---------------------------------------------------------------------------
// Hook: subscribe to SSE alert stream
// ---------------------------------------------------------------------------
export function useAlertStream(interval = 2.0) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [stats, setStats] = useState<AlertStats | null>(null);

  useEffect(() => {
    const unsub = subscribeSSE("/stream/alerts", "alerts", (data) => {
      if (data.alerts) {
        setAlerts((prev) => {
          const ids = new Set(prev.map((a) => a.id));
          const fresh = (data.alerts as AlertItem[]).filter((a) => !ids.has(a.id));
          return [...fresh, ...prev].slice(0, 500);
        });
      }
      if (data.stats) setStats(data.stats);
    }, interval);
    return unsub;
  }, [interval]);

  return { alerts, stats };
}

// ---------------------------------------------------------------------------
// Hook: subscribe to system telemetry stream
// ---------------------------------------------------------------------------
export function useSystemStream(interval = 2.0) {
  const [system, setSystem] = useState<SystemTelemetry | null>(null);

  useEffect(() => {
    const unsub = subscribeSSE("/stream/system", "system", (data) => {
      setSystem(data as SystemTelemetry);
    }, interval);
    return unsub;
  }, [interval]);

  return { system };
}

// ---------------------------------------------------------------------------
// Hook: poll REST endpoint at interval
// ---------------------------------------------------------------------------
export function usePolling<T>(
  fetcher: () => Promise<T>,
  intervalMs = 2000,
): { data: T | null; loading: boolean; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef(fetcher);
  ref.current = fetcher;

  useEffect(() => {
    let active = true;
    const tick = async () => {
      try {
        const d = await ref.current();
        if (active) { setData(d); setError(null); }
      } catch (e: any) {
        if (active) setError(e.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    tick();
    const id = setInterval(tick, intervalMs);
    return () => { active = false; clearInterval(id); };
  }, [intervalMs]);

  return { data, loading, error };
}

// ---------------------------------------------------------------------------
// Hook: fetch greeks history for a single symbol
// ---------------------------------------------------------------------------
export function useGreekHistory(symbol: string | null) {
  const fetcher = useCallback(
    () => symbol ? api.riskMetrics(symbol, 200) : Promise.resolve(null),
    [symbol],
  );
  return usePolling(fetcher, 3000);
}
