import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatNumber, greekLabel } from "@/lib/utils";
import type { PipelineHealth, RiskMetrics } from "@/types";
import { Cpu, Sigma } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface Props {
  metrics: Record<string, RiskMetrics>;
  health?: PipelineHealth | null;
}

const GREEKS = ["delta", "gamma", "vega", "theta", "rolling_volatility"] as const;

export default function GreeksPanel({ metrics, health = null }: Props) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"cards" | "table" | "chart">("cards");
  const [pins, setPins] = useState<string[]>([]);
  const [chartGreek, setChartGreek] = useState<"delta" | "gamma" | "vega" | "theta" | "rolling_volatility">("rolling_volatility");

  const entries = useMemo(() => {
    const q = query.trim().toUpperCase();
    const all = Object.values(metrics);
    if (!q) return all;
    return all.filter((m) => m.symbol.includes(q));
  }, [metrics, query]);

  const pinnedEntries = useMemo(
    () => pins.map((sym) => metrics[sym]).filter(Boolean),
    [pins, metrics]
  );

  const chartData = useMemo(
    () => entries.map((m) => ({ symbol: m.symbol, value: Math.abs(m[chartGreek] as number) })),
    [entries, chartGreek]
  );

  const togglePin = (sym: string) => {
    setPins((prev) => {
      if (prev.includes(sym)) return prev.filter((p) => p !== sym);
      if (prev.length >= 3) return [...prev.slice(1), sym];
      return [...prev, sym];
    });
  };

  if (entries.length === 0) {
    return (
      <Card className="bg-card/60 backdrop-blur border-border/70">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Sigma className="h-4 w-4 text-cyan-400" />
              Greeks Engine
            </CardTitle>
            <Badge variant={health?.pipeline_running ? "warning" : "secondary"}>
              {health?.pipeline_running ? "Computing" : "Starting"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Computing greeks… values will appear as soon as first ticks are processed.
          </p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" />
              last compute: {health?.last_compute ? new Date(health.last_compute).toLocaleTimeString() : "n/a"}
            </span>
            <span>active symbols: {health?.symbols_active.length ?? 0}</span>
            <span>configured: {health?.symbols_configured.length ?? 0}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="bg-card/60 backdrop-blur border-border/70">
        <CardContent className="pt-4 flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol…"
              className="h-9 rounded-md border border-border/70 bg-background/60 px-3 text-sm outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="inline-flex rounded-md border border-border/70 overflow-hidden">
              {(["cards", "table", "chart"] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setView(v)}
                  className={`px-3 py-1.5 text-xs uppercase tracking-wide ${view === v ? "bg-primary/20 text-foreground" : "text-muted-foreground"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Pinned:</span>
            {pins.length === 0 && <Badge variant="secondary">none</Badge>}
            {pins.map((p) => (
              <Badge key={p} variant="outline">{p}</Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {view === "chart" && (
        <Card className="bg-card/60 backdrop-blur border-border/70">
          <CardHeader className="pb-2 flex-row items-center justify-between">
            <CardTitle className="text-sm">Greek Distribution by Symbol</CardTitle>
            <select
              value={chartGreek}
              onChange={(e) => setChartGreek(e.target.value as any)}
              className="h-8 rounded-md border border-border/70 bg-background/60 px-2 text-xs"
            >
              <option value="rolling_volatility">Vol</option>
              <option value="delta">Delta</option>
              <option value="gamma">Gamma</option>
              <option value="vega">Vega</option>
              <option value="theta">Theta</option>
            </select>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 20% 20%)" />
                <XAxis dataKey="symbol" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#14b8a6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {pinnedEntries.length > 0 && (
        <Card className="bg-card/60 backdrop-blur border-border/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Pinned Compare (max 3)</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {pinnedEntries.map((m) => (
              <div key={m.symbol} className="rounded-md border border-border/70 bg-muted/20 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{m.symbol}</span>
                  <span className="text-sm tabular-nums">${formatNumber(m.price, 2)}</span>
                </div>
                <div className="mt-2 text-xs text-muted-foreground space-y-0.5">
                  <div>Δ {m.delta.toFixed(4)}</div>
                  <div>Γ {m.gamma.toFixed(4)}</div>
                  <div>ν {m.vega.toFixed(4)}</div>
                  <div>θ {m.theta.toFixed(4)}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {view === "table" ? (
        <Card className="bg-card/60 backdrop-blur border-border/70">
          <CardContent className="pt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground text-xs uppercase">
                <tr>
                  <th className="pb-2">Symbol</th>
                  <th className="pb-2">Price</th>
                  <th className="pb-2">Vol</th>
                  <th className="pb-2">Delta</th>
                  <th className="pb-2">Gamma</th>
                  <th className="pb-2">Vega</th>
                  <th className="pb-2">Theta</th>
                  <th className="pb-2">Pin</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((m) => (
                  <tr key={m.symbol} className="border-t border-border/60">
                    <td className="py-2 font-medium">{m.symbol}</td>
                    <td className="py-2">${formatNumber(m.price, 2)}</td>
                    <td className="py-2">{m.rolling_volatility.toFixed(4)}</td>
                    <td className="py-2">{m.delta.toFixed(4)}</td>
                    <td className="py-2">{m.gamma.toFixed(4)}</td>
                    <td className="py-2">{m.vega.toFixed(4)}</td>
                    <td className="py-2">{m.theta.toFixed(4)}</td>
                    <td className="py-2">
                      <button
                        onClick={() => togglePin(m.symbol)}
                        className="text-xs rounded px-2 py-1 bg-muted/40 hover:bg-muted"
                      >
                        {pins.includes(m.symbol) ? "Unpin" : "Pin"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 grid-cols-1 md:grid-cols-2 xl:grid-cols-3">
          <AnimatePresence>
            {entries.map((m) => (
              <motion.div
                key={m.symbol}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                <Card className="bg-card/60 backdrop-blur">
                  <CardHeader className="pb-2 flex-row items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-base">{m.symbol}</CardTitle>
                      <button
                        onClick={() => togglePin(m.symbol)}
                        className="text-[10px] rounded px-2 py-0.5 bg-muted/40 hover:bg-muted"
                      >
                        {pins.includes(m.symbol) ? "Pinned" : "Pin"}
                      </button>
                    </div>
                    <span className="text-lg font-bold tabular-nums">
                      ${formatNumber(m.price, 2)}
                    </span>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-5 gap-2 text-center">
                      {GREEKS.map((g) => {
                        const val = m[g as keyof RiskMetrics] as number;
                        return (
                          <div key={g} className="space-y-1">
                            <div className="text-[10px] text-muted-foreground uppercase">
                              {greekLabel(g)}
                            </div>
                            <motion.div
                              key={val}
                              initial={{ scale: 1.08, color: "hsl(142 70% 45%)" }}
                              animate={{ scale: 1, color: "hsl(213 31% 91%)" }}
                              transition={{ duration: 0.35 }}
                              className="text-sm font-semibold tabular-nums"
                            >
                              {formatNumber(val, g === "rolling_volatility" ? 4 : 5)}
                            </motion.div>
                          </div>
                        );
                      })}
                    </div>
                    {m.shock.detected && (
                      <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        className="mt-3"
                      >
                        <Badge variant="destructive">
                          SHOCK {m.shock.direction.toUpperCase()} z={m.shock.zscore}
                        </Badge>
                      </motion.div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
