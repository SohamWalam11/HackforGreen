// ---------------------------------------------------------------------------
// API + SSE client for LiveRisk backend
// ---------------------------------------------------------------------------

const BASE = "";

// ----- REST helpers -------------------------------------------------------

async function get<T>(url: string): Promise<T> {
  const res = await fetch(`${BASE}${url}`);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

export const api = {
  livePrices: (symbol?: string, n = 50) => {
    const params = new URLSearchParams();
    if (symbol) params.set("symbol", symbol);
    params.set("n", String(n));
    return get<any>(`/live-prices?${params}`);
  },

  riskMetrics: (symbol?: string, history = 0) => {
    const params = new URLSearchParams();
    if (symbol) params.set("symbol", symbol);
    if (history) params.set("history", String(history));
    return get<any>(`/risk-metrics?${params}`);
  },

  alerts: (limit = 100, symbol?: string, severity?: string) => {
    const params = new URLSearchParams();
    params.set("limit", String(limit));
    if (symbol) params.set("symbol", symbol);
    if (severity) params.set("severity", severity);
    return get<any>(`/alerts?${params}`);
  },

  health: () => get<any>("/health"),
  updateThresholds: (payload: {
    volatility?: number;
    gamma?: number;
    delta?: number;
    shock_zscore?: number;
  }) => post<{ ok: boolean; thresholds: Record<string, number> }>("/config/thresholds", payload),
};

// ----- SSE helpers --------------------------------------------------------

export function subscribeSSE(
  path: string,
  event: string,
  onData: (data: any) => void,
  interval = 1.0,
): () => void {
  const url = `${BASE}${path}?interval=${interval}`;
  const source = new EventSource(url);

  source.addEventListener(event, (e: MessageEvent) => {
    try {
      onData(JSON.parse(e.data));
    } catch {
      // skip malformed frames
    }
  });

  source.onerror = () => {
    // EventSource auto-reconnects
  };

  return () => source.close();
}
