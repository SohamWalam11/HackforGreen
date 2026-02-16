import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { shortTime } from "@/lib/utils";
import type { AlertItem, AlertStats } from "@/types";
import { Bell, Siren, ShieldCheck } from "lucide-react";

interface Props {
  alerts: AlertItem[];
  stats: AlertStats | null;
}

function sevVariant(s: string) {
  if (s === "CRITICAL") return "destructive" as const;
  if (s === "WARNING") return "warning" as const;
  return "secondary" as const;
}

export default function AlertFeed({ alerts, stats }: Props) {
  const [severityFilter, setSeverityFilter] = useState<"ALL" | "CRITICAL" | "WARNING" | "INFO">("ALL");
  const [symbolFilter, setSymbolFilter] = useState<string>("ALL");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [acked, setAcked] = useState<Set<string>>(new Set());
  const [snoozed, setSnoozed] = useState<Set<string>>(new Set());

  const critical = alerts.filter((a) => a.severity === "CRITICAL").length;
  const warning = alerts.filter((a) => a.severity === "WARNING").length;
  const info = alerts.filter((a) => a.severity === "INFO").length;

  const symbols = useMemo(
    () => ["ALL", ...Array.from(new Set(alerts.map((a) => a.symbol))).sort()],
    [alerts]
  );

  const visibleAlerts = useMemo(
    () =>
      alerts.filter((a) => {
        if (acked.has(a.id) || snoozed.has(a.id)) return false;
        if (severityFilter !== "ALL" && a.severity !== severityFilter) return false;
        if (symbolFilter !== "ALL" && a.symbol !== symbolFilter) return false;
        return true;
      }),
    [alerts, acked, snoozed, severityFilter, symbolFilter]
  );

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const acknowledge = (id: string) => {
    setAcked((prev) => new Set(prev).add(id));
  };

  const snooze = (id: string) => {
    setSnoozed((prev) => new Set(prev).add(id));
    setTimeout(() => {
      setSnoozed((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 60_000);
  };

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="text-xs text-muted-foreground">
          {stats ? `${stats.total_alerts} total alerts` : "Waiting…"}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["ALL", "CRITICAL", "WARNING", "INFO"] as const).map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            className={`text-[10px] px-2 py-1 rounded border ${severityFilter === sev ? "bg-primary/20 border-primary/30" : "border-border/70 text-muted-foreground"}`}
          >
            {sev}
          </button>
        ))}
        <select
          value={symbolFilter}
          onChange={(e) => setSymbolFilter(e.target.value)}
          className="h-7 rounded border border-border/70 bg-background/60 px-2 text-[11px]"
        >
          {symbols.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Card className="bg-card/45 border-border/60">
          <CardContent className="py-2 px-3">
            <div className="text-[10px] text-muted-foreground uppercase">Critical</div>
            <div className="text-sm font-semibold text-red-300 inline-flex items-center gap-1">
              <Siren className="h-3.5 w-3.5" /> {critical}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/45 border-border/60">
          <CardContent className="py-2 px-3">
            <div className="text-[10px] text-muted-foreground uppercase">Warning</div>
            <div className="text-sm font-semibold text-yellow-300 inline-flex items-center gap-1">
              <Bell className="h-3.5 w-3.5" /> {warning}
            </div>
          </CardContent>
        </Card>
        <Card className="bg-card/45 border-border/60">
          <CardContent className="py-2 px-3">
            <div className="text-[10px] text-muted-foreground uppercase">Info</div>
            <div className="text-sm font-semibold text-emerald-300 inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" /> {info}
            </div>
          </CardContent>
        </Card>
      </div>

      {visibleAlerts.length === 0 && (
        <Card className="bg-card/40 border-border/60">
          <CardContent className="py-6 text-center space-y-2">
            <div className="text-sm text-muted-foreground">
              No alerts yet — pipeline is monitoring live risk conditions.
            </div>
            {stats && (
              <div className="text-xs text-muted-foreground">
                thresholds • vol {stats.thresholds.volatility} • gamma {stats.thresholds.gamma} • delta {stats.thresholds.delta} • z-score {stats.thresholds.shock_zscore}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
        <AnimatePresence initial={false}>
          {visibleAlerts.map((a) => (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, x: -20, height: 0 }}
              animate={{ opacity: 1, x: 0, height: "auto" }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.25 }}
              className="flex items-start gap-3 rounded-md border border-border/60 bg-card/40 backdrop-blur p-3"
            >
              <Badge variant={sevVariant(a.severity)} className="mt-0.5 shrink-0">
                {a.severity}
              </Badge>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm">{a.symbol}</span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider">
                    {a.type.replace(/_/g, " ")}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5 truncate">
                  {a.message}
                </div>
                {expanded[a.id] && (
                  <div className="mt-2 text-[11px] text-muted-foreground space-y-1">
                    <div>value: {a.value}</div>
                    <div>threshold: {a.threshold}</div>
                    <div>trigger: {a.type.replace(/_/g, " ")}</div>
                  </div>
                )}
                <div className="mt-2 flex items-center gap-2">
                  <button
                    onClick={() => toggleExpanded(a.id)}
                    className="text-[10px] rounded px-2 py-1 bg-muted/40 hover:bg-muted"
                  >
                    {expanded[a.id] ? "Hide Why" : "Why Triggered"}
                  </button>
                  <button
                    onClick={() => acknowledge(a.id)}
                    className="text-[10px] rounded px-2 py-1 bg-emerald-900/40 text-emerald-300 hover:bg-emerald-900/60"
                  >
                    Acknowledge
                  </button>
                  <button
                    onClick={() => snooze(a.id)}
                    className="text-[10px] rounded px-2 py-1 bg-amber-900/40 text-amber-300 hover:bg-amber-900/60"
                  >
                    Snooze 60s
                  </button>
                </div>
              </div>
              <div className="text-[10px] text-muted-foreground whitespace-nowrap">
                {shortTime(a.timestamp)}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
