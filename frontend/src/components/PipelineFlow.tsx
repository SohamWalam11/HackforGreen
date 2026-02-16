import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import type { PipelineHealth } from "@/types";

type StageState = "idle" | "running" | "healthy";

interface PipelineFlowProps {
  health: PipelineHealth | null;
  metricsCount: number;
  visibleSymbols: number;
  alertCount: number;
}

function stageBadge(state: StageState) {
  if (state === "healthy") return <Badge variant="success">Healthy</Badge>;
  if (state === "running") return <Badge variant="warning">Running</Badge>;
  return <Badge variant="secondary">Idle</Badge>;
}

export default function PipelineFlow({
  health,
  metricsCount,
  visibleSymbols,
  alertCount,
}: PipelineFlowProps) {
  const ingestionState: StageState = health?.stream.healthy
    ? "healthy"
    : health?.stream.running
      ? "running"
      : "idle";

  const preprocessingState: StageState =
    visibleSymbols > 0 ? "healthy" : health?.pipeline_running ? "running" : "idle";

  const analysisState: StageState =
    metricsCount > 0 ? "healthy" : health?.pipeline_running ? "running" : "idle";

  const alertingState: StageState =
    alertCount > 0 ? "healthy" : health?.pipeline_running ? "running" : "idle";

  const stages = [
    {
      name: "Ingestion",
      subtitle: "Alpaca trade stream",
      state: ingestionState,
      value: `${health?.stream.trade_count ?? 0} ticks`,
    },
    {
      name: "Preprocessing",
      subtitle: "Pathway normalization",
      state: preprocessingState,
      value: `${visibleSymbols} active symbols`,
    },
    {
      name: "Analysis",
      subtitle: "Greeks + volatility",
      state: analysisState,
      value: `${metricsCount} computed`,
    },
    {
      name: "Alerting",
      subtitle: "Rule engine",
      state: alertingState,
      value: `${alertCount} live alerts`,
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <Card className="bg-card/70 backdrop-blur border-border/70">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
              Pathway Pipeline
            </CardTitle>
            {health?.pipeline_running ? (
              <Badge variant="success">Live</Badge>
            ) : (
              <Badge variant="secondary">Starting</Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {stages.map((stage, idx) => (
              <motion.div
                key={stage.name}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.06, duration: 0.25 }}
                className="rounded-lg border border-border/70 bg-muted/20 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{stage.name}</p>
                  {stageBadge(stage.state)}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{stage.subtitle}</p>
                <p className="mt-2 text-xs font-medium text-foreground">{stage.value}</p>
              </motion.div>
            ))}
          </div>

          <Separator className="bg-border/60" />

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
            <span>last compute: {health?.last_compute ?? "n/a"}</span>
            <span>•</span>
            <span>retry count: {health?.stream.retry_count ?? 0}</span>
            <span>•</span>
            <span>configured symbols: {health?.symbols_configured?.length ?? 0}</span>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
