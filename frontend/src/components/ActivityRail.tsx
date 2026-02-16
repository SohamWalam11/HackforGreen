import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Activity, Clock3, Cpu, AlertTriangle, Wifi } from "lucide-react";
import type { SystemTelemetry } from "@/types";

interface ActivityRailProps {
  system: SystemTelemetry | null;
}

function ageLabel(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined) return "n/a";
  if (seconds < 1) return "just now";
  return `${Math.round(seconds)}s ago`;
}

export default function ActivityRail({ system }: ActivityRailProps) {
  const items = [
    {
      icon: Wifi,
      label: "WS",
      value: system?.stream.healthy ? "Connected" : "Waiting",
      tone: system?.stream.healthy ? "success" : "warning",
    },
    {
      icon: Activity,
      label: "Last Tick",
      value: ageLabel(system?.stale_seconds.trade),
      tone: (system?.stale_seconds.trade ?? 999) < 8 ? "success" : "warning",
    },
    {
      icon: Cpu,
      label: "Last Compute",
      value: ageLabel(system?.stale_seconds.compute),
      tone: (system?.stale_seconds.compute ?? 999) < 10 ? "success" : "warning",
    },
    {
      icon: AlertTriangle,
      label: "Last Alert",
      value: system?.last_alert_time ? new Date(system.last_alert_time).toLocaleTimeString() : "none",
      tone: system?.last_alert_time ? "warning" : "secondary",
    },
    {
      icon: Clock3,
      label: "Reconnects",
      value: String(system?.stream.retry_count ?? 0),
      tone: (system?.stream.retry_count ?? 0) > 0 ? "destructive" : "success",
    },
  ] as const;

  return (
    <Card className="bg-card/60 border-border/70 backdrop-blur">
      <CardContent className="py-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
          {items.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04, duration: 0.2 }}
                className="rounded-lg border border-border/70 bg-muted/20 p-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground uppercase tracking-wide">
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </span>
                  <Badge variant={item.tone as any} className="text-[10px]">
                    {item.value}
                  </Badge>
                </div>
              </motion.div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
