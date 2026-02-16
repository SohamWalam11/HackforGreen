import { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { GreekHistory } from "@/types";

interface Props {
  history: GreekHistory[];
  title?: string;
}

const AREA_SERIES = [
  { key: "delta", color: "#3b82f6", label: "Delta" },
  { key: "gamma", color: "#22c55e", label: "Gamma" },
  { key: "vega", color: "#a855f7", label: "Vega" },
  { key: "theta", color: "#eab308", label: "Theta" },
] as const;

export default function CumulativeChart({ history, title = "Greeks Over Time" }: Props) {
  const data = useMemo(() => {
    return history.map((h) => {
      // h.t is an ISO string or epoch — handle both
      const d = typeof h.t === "number" ? new Date(h.t * 1000) : new Date(h.t);
      return {
        time: d.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }),
        delta: +(h.delta ?? 0).toFixed(4),
        gamma: +(h.gamma ?? 0).toFixed(4),
        vega: +(h.vega ?? 0).toFixed(4),
        theta: +(h.theta ?? 0).toFixed(4),
      };
    });
  }, [history]);

  if (data.length < 2) {
    return (
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-44 text-sm text-muted-foreground">
          Collecting data points…
        </CardContent>
      </Card>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.15 }}
    >
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-1 flex flex-row items-center justify-between">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            {title}
          </CardTitle>
          {/* Inline legend */}
          <div className="flex gap-3">
            {AREA_SERIES.map((s) => (
              <span key={s.key} className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data} margin={{ left: 0, right: 4, top: 8, bottom: 0 }}>
              <defs>
                {AREA_SERIES.map((s) => (
                  <linearGradient key={s.key} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(215 20% 20%)" />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 10, fill: "#71717a" }}
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis
                tick={{ fontSize: 10, fill: "#71717a" }}
                axisLine={false}
                tickLine={false}
                width={48}
                tickFormatter={(v) => v.toFixed(2)}
              />
              <Tooltip
                contentStyle={{
                  background: "hsl(224 71% 4%)",
                  border: "1px solid hsl(216 34% 17%)",
                  fontSize: 11,
                  borderRadius: 8,
                }}
              />
              {AREA_SERIES.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  stroke={s.color}
                  fill={`url(#grad-${s.key})`}
                  strokeWidth={1.5}
                  dot={false}
                  animationDuration={600}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </motion.div>
  );
}
