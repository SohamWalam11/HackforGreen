import { useState, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  TrendingUp,
  Shield,
  Zap,
  AlertTriangle,
  BarChart3,
} from "lucide-react";
import {
  usePriceStream,
  useGreeksStream,
  useAlertStream,
  useGreekHistory,
  usePolling,
  useSystemStream,
} from "@/hooks/useStreams";
import { api } from "@/api";
import type { PipelineHealth } from "@/types";

import StatusBar from "@/components/StatusBar";
import KpiCard from "@/components/KpiCard";
import RiskDonut from "@/components/RiskDonut";
import RiskBarChart from "@/components/RiskBarChart";
import CumulativeChart from "@/components/CumulativeChart";
import SidebarFilters from "@/components/SidebarFilters";
import MarketHeatmap from "@/components/MarketHeatmap";
import GreeksPanel from "@/components/GreeksPanel";
import AlertFeed from "@/components/AlertFeed";
import SymbolDetail from "@/components/SymbolDetail";
import PipelineFlow from "@/components/PipelineFlow";
import PathwayInsightCard from "@/components/PathwayInsightCard";
import ActivityRail from "@/components/ActivityRail";
import EventTimeline from "@/components/EventTimeline";
import ThresholdControls from "@/components/ThresholdControls";

type View = "dashboard" | "heatmap" | "greeks" | "alerts" | "detail";

export default function App() {
  const [view, setView] = useState<View>("dashboard");
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [alertSeverity, setAlertSeverity] = useState("all");

  // SSE streams
  const { prices, symbols } = usePriceStream(1.0);
  const { metrics } = useGreeksStream(2.0);
  const { alerts, stats } = useAlertStream(2.0);
  const { system } = useSystemStream(2.0);
  const { data: health } = usePolling<PipelineHealth>(api.health, 3000);

  // History for detail / cumulative chart
  const { data: detailData } = useGreekHistory(selectedSymbol);

  // -- Derived KPI values -------------------------------------------------
  const metricsList = useMemo(() => Object.values(metrics), [metrics]);

  const avgVol = useMemo(() => {
    if (metricsList.length === 0) return 0;
    return metricsList.reduce((s, m) => s + m.rolling_volatility, 0) / metricsList.length;
  }, [metricsList]);

  const maxDelta = useMemo(
    () => metricsList.reduce((mx, m) => Math.max(mx, Math.abs(m.delta)), 0),
    [metricsList]
  );

  const maxGamma = useMemo(
    () => metricsList.reduce((mx, m) => Math.max(mx, Math.abs(m.gamma)), 0),
    [metricsList]
  );

  const avgPrice = useMemo(() => {
    const valid = metricsList.filter((m) => m.price > 0);
    if (valid.length === 0) return 0;
    return valid.reduce((s, m) => s + m.price, 0) / valid.length;
  }, [metricsList]);

  const filteredAlerts = useMemo(() => {
    if (alertSeverity === "all") return alerts;
    return alerts.filter(
      (a) => a.severity.toLowerCase() === alertSeverity
    );
  }, [alerts, alertSeverity]);

  // -- Filtered metrics for selected symbol --------------------------------
  const filteredMetrics = useMemo(() => {
    if (!selectedSymbol) return metrics;
    const m = metrics[selectedSymbol];
    return m ? { [selectedSymbol]: m } : {};
  }, [metrics, selectedSymbol]);

  // -- History for cumulative chart ----------------------------------------
  const historyData = useMemo(() => {
    if (!detailData) return [];
    const d = detailData as any;
    return d.history ?? d ?? [];
  }, [detailData]);

  // -- Nav helpers ---------------------------------------------------------
  const handleSymbolSelect = useCallback(
    (sym: string) => {
      setSelectedSymbol(sym);
      setView("detail");
    },
    []
  );

  const NAV: { id: View; label: string }[] = [
    { id: "dashboard", label: "Dashboard" },
    { id: "heatmap", label: "Market" },
    { id: "greeks", label: "Greeks" },
    { id: "alerts", label: "Alerts" },
    { id: "detail", label: selectedSymbol ? selectedSymbol : "Detail" },
  ];

  // =======================================================================
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto max-w-[1400px] px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-bold tracking-tight">
              <span className="text-emerald-400">Live</span>Risk
            </h1>
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest hidden sm:inline-block">
              Real-Time Market Intelligence
            </span>
          </div>
          <StatusBar />
        </div>
      </header>

      {/* ── Tab Nav ────────────────────────────────────────────────────── */}
      <nav className="border-b bg-background/50">
        <div className="mx-auto max-w-[1400px] px-4 flex gap-1 overflow-x-auto">
          {NAV.map((t) => (
            <button
              key={t.id}
              onClick={() => setView(t.id)}
              className={`px-4 py-2.5 text-xs font-medium tracking-wide uppercase transition-colors relative whitespace-nowrap ${
                view === t.id
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground/70"
              }`}
            >
              {t.label}
              {view === t.id && (
                <motion.div
                  layoutId="tab-indicator"
                  className="absolute bottom-0 left-0 right-0 h-0.5 bg-emerald-500"
                  transition={{ type: "spring", stiffness: 500, damping: 30 }}
                />
              )}
              {t.id === "alerts" && alerts.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center h-4 min-w-[16px] rounded-full bg-red-900/70 text-red-300 text-[9px] font-bold px-1">
                  {alerts.length > 99 ? "99+" : alerts.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* ── Content ────────────────────────────────────────────────────── */}
      <main className="flex-1 mx-auto max-w-[1400px] w-full px-4 py-5">
        <AnimatePresence mode="wait">
          {/* ============ Dashboard (Finance-Summary style) ============ */}
          {view === "dashboard" && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
              className="flex gap-5"
            >
              {/* Left: main content */}
              <div className="flex-1 min-w-0 flex flex-col gap-5">
                {/* KPI row */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <KpiCard
                    title="Symbols"
                    value={String(symbols.length)}
                    subtitle="tracked"
                    icon={Activity}
                    color="emerald"
                    trend="neutral"
                    delay={0}
                  />
                  <KpiCard
                    title="Avg Price"
                    value={`$${avgPrice.toFixed(2)}`}
                    subtitle="across portfolio"
                    icon={TrendingUp}
                    color="blue"
                    trend={avgPrice > 0 ? "up" : "neutral"}
                    delay={0.05}
                  />
                  <KpiCard
                    title="Avg Vol"
                    value={`${(avgVol * 100).toFixed(1)}%`}
                    subtitle="rolling"
                    icon={BarChart3}
                    color="purple"
                    trend={avgVol > 0.25 ? "up" : "neutral"}
                    delay={0.1}
                  />
                  <KpiCard
                    title="Max |Δ|"
                    value={maxDelta.toFixed(4)}
                    subtitle="delta"
                    icon={Shield}
                    color="amber"
                    trend={maxDelta > 0.6 ? "up" : "neutral"}
                    delay={0.15}
                  />
                  <KpiCard
                    title="Max |Γ|"
                    value={maxGamma.toFixed(4)}
                    subtitle="gamma"
                    icon={Zap}
                    color="cyan"
                    trend={maxGamma > 0.05 ? "up" : "neutral"}
                    delay={0.2}
                  />
                  <KpiCard
                    title="Alerts"
                    value={String(alerts.length)}
                    subtitle={stats ? `${stats.lifetime_count} lifetime` : ""}
                    icon={AlertTriangle}
                    color="red"
                    trend={alerts.length > 0 ? "up" : "neutral"}
                    delay={0.25}
                  />
                </div>

                {/* Middle row: donuts + bar */}
                <PipelineFlow
                  health={health}
                  metricsCount={metricsList.length}
                  visibleSymbols={symbols.length}
                  alertCount={filteredAlerts.length}
                />

                <ActivityRail system={system} />

                <PathwayInsightCard
                  health={health}
                  metrics={filteredMetrics}
                  alerts={filteredAlerts}
                  selectedSymbol={selectedSymbol}
                />

                {/* Middle row: donuts + bar */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <RiskDonut
                    metrics={filteredMetrics}
                    title="Volatility Distribution"
                    dataKey="rolling_volatility"
                  />
                  <RiskDonut
                    metrics={filteredMetrics}
                    title="Gamma Exposure"
                    dataKey="gamma"
                  />
                  <RiskBarChart metrics={filteredMetrics} />
                </div>

                {/* Bottom: cumulative area chart */}
                <CumulativeChart
                  history={historyData}
                  title={
                    selectedSymbol
                      ? `Greeks Timeline — ${selectedSymbol}`
                      : "Greeks Timeline (select a symbol)"
                  }
                />

                <EventTimeline system={system} />

                {/* Compact heatmap */}
                <MarketHeatmap
                  prices={prices}
                  symbols={symbols}
                  onSelect={handleSymbolSelect}
                  selected={selectedSymbol}
                  configuredSymbols={health?.symbols_configured ?? []}
                  streamHealthy={health?.stream.healthy ?? false}
                  lastHeartbeat={health?.stream.last_heartbeat ?? null}
                  retryCount={health?.stream.retry_count ?? 0}
                />
              </div>

              {/* Right sidebar */}
              <div className="hidden lg:block w-56 shrink-0">
                <SidebarFilters
                  symbols={symbols}
                  selected={selectedSymbol}
                  onSelect={setSelectedSymbol}
                  alertSeverity={alertSeverity}
                  onSeverityChange={setAlertSeverity}
                />

                <div className="mt-3">
                  <ThresholdControls defaults={stats?.thresholds} />
                </div>

                {/* Compact alert list in sidebar */}
                <div className="mt-3">
                  <AlertFeed
                    alerts={filteredAlerts.slice(0, 8)}
                    stats={stats}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {/* ============ Market Heatmap ============================== */}
          {view === "heatmap" && (
            <motion.div
              key="heatmap"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <MarketHeatmap
                prices={prices}
                symbols={symbols}
                onSelect={handleSymbolSelect}
                selected={selectedSymbol}
                configuredSymbols={health?.symbols_configured ?? []}
                streamHealthy={health?.stream.healthy ?? false}
                lastHeartbeat={health?.stream.last_heartbeat ?? null}
                retryCount={health?.stream.retry_count ?? 0}
              />
            </motion.div>
          )}

          {/* ============ Greeks Panel ================================ */}
          {view === "greeks" && (
            <motion.div
              key="greeks"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <GreeksPanel metrics={metrics} health={health} />
            </motion.div>
          )}

          {/* ============ Alerts ====================================== */}
          {view === "alerts" && (
            <motion.div
              key="alerts"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className="space-y-4"
            >
              <ActivityRail system={system} />
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className="xl:col-span-2">
                  <AlertFeed alerts={filteredAlerts} stats={stats} />
                </div>
                <div className="space-y-4">
                  <ThresholdControls defaults={stats?.thresholds} />
                  <EventTimeline system={system} limit={10} />
                </div>
              </div>
            </motion.div>
          )}

          {/* ============ Symbol Detail =============================== */}
          {view === "detail" && (
            <motion.div
              key="detail"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
            >
              <SymbolDetail
                symbol={selectedSymbol ?? ""}
                current={
                  selectedSymbol
                    ? (metrics[selectedSymbol] ?? null)
                    : null
                }
                history={historyData}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="border-t py-2 text-center text-[10px] text-muted-foreground">
        LiveRisk v1.0 — Alpaca IEX Live Feed — Pathway Streaming — No Mock
        Data
      </footer>
    </div>
  );
}
