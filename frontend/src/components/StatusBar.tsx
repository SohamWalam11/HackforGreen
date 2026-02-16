import { usePolling } from "@/hooks/useStreams";
import { api } from "@/api";
import { Badge } from "@/components/ui/badge";
import type { PipelineHealth } from "@/types";

export default function StatusBar() {
  const { data } = usePolling<PipelineHealth>(() => api.health(), 5000);

  const running = data?.pipeline_running ?? false;
  const healthy = data?.stream?.healthy ?? false;
  const trades = data?.stream?.trade_count ?? 0;
  const active = data?.symbols_active?.length ?? 0;
  const alertCount = data?.alerts?.total_alerts ?? 0;

  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <div className="flex items-center gap-1.5">
        <span
          className={`h-2 w-2 rounded-full ${
            running && healthy ? "bg-emerald-500 pulse-dot" : "bg-red-500"
          }`}
        />
        {running ? "LIVE" : "OFFLINE"}
      </div>
      <span className="text-border">|</span>
      <span>{active} symbols</span>
      <span className="text-border">|</span>
      <span>{trades.toLocaleString()} trades</span>
      <span className="text-border">|</span>
      <span>{alertCount} alerts</span>
    </div>
  );
}
