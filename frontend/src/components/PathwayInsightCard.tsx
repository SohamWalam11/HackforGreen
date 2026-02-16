import { useMemo } from "react";
import { motion } from "framer-motion";
import { Brain, Radar, ShieldAlert, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { AlertItem, PipelineHealth, RiskMetrics } from "@/types";

interface PathwayInsightCardProps {
  health: PipelineHealth | null;
  metrics: Record<string, RiskMetrics>;
  alerts: AlertItem[];
  selectedSymbol: string | null;
}

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function ScoreBar({ label, value, tone }: { label: string; value: number; tone: "emerald" | "amber" | "red" }) {
  const toneMap = {
    emerald: "from-emerald-500/80 to-emerald-400/50",
    amber: "from-amber-500/80 to-yellow-400/50",
    red: "from-rose-500/80 to-red-400/50",
  } as const;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold tabular-nums">{Math.round(value)}%</span>
      </div>
      <div className="h-2 rounded-full bg-muted/50 overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${clamp(value)}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          className={`h-full bg-gradient-to-r ${toneMap[tone]}`}
        />
      </div>
    </div>
  );
}

export default function PathwayInsightCard({
  health,
  metrics,
  alerts,
  selectedSymbol,
}: PathwayInsightCardProps) {
  const metricsList = useMemo(() => Object.values(metrics), [metrics]);

  const insight = useMemo(() => {
    const configured = health?.symbols_configured.length ?? 0;
    const active = health?.symbols_active.length ?? 0;
    const coverage = configured > 0 ? (active / configured) * 100 : 0;

    const avgVol = metricsList.length
      ? metricsList.reduce((sum, m) => sum + m.rolling_volatility, 0) / metricsList.length
      : 0;

    const maxGamma = metricsList.length
      ? Math.max(...metricsList.map((m) => Math.abs(m.gamma)))
      : 0;

    const shocks = metricsList.filter((m) => m.shock?.detected).length;
    const critical = alerts.filter((a) => a.severity === "CRITICAL").length;

    const lastComputeMs = health?.last_compute ? Date.now() - new Date(health.last_compute).getTime() : 1e9;
    const freshness = lastComputeMs < 10_000 ? 100 : lastComputeMs < 20_000 ? 75 : lastComputeMs < 40_000 ? 50 : 20;

    const preprocessingQuality = clamp(
      (health?.stream.healthy ? 30 : 10) + coverage * 0.35 + freshness * 0.35
    );

    const streamStability = clamp(
      (health?.stream.running ? 45 : 10) + (health?.stream.healthy ? 35 : 0) - (health?.stream.retry_count ?? 0) * 6
    );

    const riskPressure = clamp(
      avgVol * 140 + maxGamma * 1200 + critical * 12 + shocks * 9
    );

    const regime =
      riskPressure >= 70 ? "High Risk" : riskPressure >= 45 ? "Elevated" : "Controlled";

    const confidence = preprocessingQuality >= 75 ? "High" : preprocessingQuality >= 50 ? "Medium" : "Low";

    const drivers: string[] = [];
    if (avgVol > 0.28) drivers.push("volatility elevated");
    if (maxGamma > 0.04) drivers.push("gamma convexity rising");
    if (critical > 0) drivers.push(`${critical} critical alerts`);
    if (shocks > 0) drivers.push(`${shocks} symbols with price shocks`);
    if (drivers.length === 0) drivers.push("signal regime stable");

    const narrative = selectedSymbol
      ? `Pathway preprocessing for ${selectedSymbol} is ${confidence.toLowerCase()} confidence with ${Math.round(preprocessingQuality)}% quality. Current risk regime is ${regime.toLowerCase()} driven by ${drivers.slice(0, 2).join(" and ")}.`
      : `Pathway preprocessing quality is ${Math.round(preprocessingQuality)}% with ${Math.round(coverage)}% symbol coverage. Market risk regime is ${regime.toLowerCase()} with ${Math.round(riskPressure)}% pressure, mainly from ${drivers.slice(0, 2).join(" and ")}.`;

    return {
      preprocessingQuality,
      streamStability,
      riskPressure,
      regime,
      confidence,
      drivers,
      narrative,
    };
  }, [health, metricsList, alerts, selectedSymbol]);

  const ringStyle = {
    background: `conic-gradient(hsl(160 84% 39%) ${insight.preprocessingQuality * 3.6}deg, hsl(var(--muted)) 0deg)`,
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.05 }}
    >
      <Card className="bg-card/70 backdrop-blur border-border/70">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <Brain className="h-3.5 w-3.5" />
              LLM Insight • Pathway Analysis
            </CardTitle>
            <div className="flex items-center gap-1.5">
              <Badge variant={insight.regime === "High Risk" ? "destructive" : insight.regime === "Elevated" ? "warning" : "success"}>
                {insight.regime}
              </Badge>
              <Badge variant="outline">{insight.confidence} Confidence</Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-4 items-center">
            <div className="flex items-center justify-center">
              <div className="relative h-28 w-28 rounded-full p-2" style={ringStyle}>
                <div className="h-full w-full rounded-full bg-background/95 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold tabular-nums">
                    {Math.round(insight.preprocessingQuality)}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Quality
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <ScoreBar label="Preprocessing Quality" value={insight.preprocessingQuality} tone="emerald" />
              <ScoreBar label="Stream Stability" value={insight.streamStability} tone="amber" />
              <ScoreBar label="Risk Pressure" value={insight.riskPressure} tone="red" />
            </div>
          </div>

          <Separator className="bg-border/60" />

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-3 items-start">
            <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
              <p className="text-sm leading-relaxed text-foreground">
                {insight.narrative}
              </p>
            </div>

            <div className="flex flex-wrap gap-2 lg:max-w-[260px]">
              {insight.drivers.slice(0, 4).map((driver) => (
                <Badge key={driver} variant="secondary" className="text-[10px]">
                  <Sparkles className="h-3 w-3 mr-1" />
                  {driver}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1"><Radar className="h-3 w-3" /> live pipeline synthesis</span>
            <span className="inline-flex items-center gap-1"><ShieldAlert className="h-3 w-3" /> narrative updates every 3s</span>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
