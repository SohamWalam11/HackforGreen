import { useMemo } from "react";
import { motion } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { SystemTelemetry } from "@/types";

interface EventTimelineProps {
  system: SystemTelemetry | null;
  limit?: number;
}

function eventVariant(type: string) {
  if (type === "alert") return "destructive";
  if (type === "compute") return "warning";
  if (type === "tick") return "success";
  return "secondary";
}

export default function EventTimeline({ system, limit = 14 }: EventTimelineProps) {
  const events = useMemo(() => (system?.events ?? []).slice(0, limit), [system, limit]);

  return (
    <Card className="bg-card/60 border-border/70 backdrop-blur">
      <CardHeader className="pb-2">
        <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
          Recent Events
        </CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <div className="text-xs text-muted-foreground py-3">Waiting for pipeline events…</div>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {events.map((event, idx) => (
              <motion.div
                key={event.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.02, duration: 0.18 }}
                className="rounded-md border border-border/60 bg-muted/20 px-2.5 py-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2">
                    <Badge variant={eventVariant(event.type) as any} className="text-[10px]">
                      {event.type}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(event.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
                <div className="mt-1 text-[11px] text-muted-foreground break-all">
                  {Object.entries(event.payload)
                    .map(([k, v]) => `${k}: ${String(v)}`)
                    .join(" • ")}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
