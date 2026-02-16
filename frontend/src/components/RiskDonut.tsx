import { useMemo } from "react";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { RiskMetrics } from "@/types";

interface Props {
  metrics: Record<string, RiskMetrics>;
  title: string;
  dataKey: "rolling_volatility" | "gamma" | "delta";
}

const PALETTE = [
  "#22c55e", // emerald
  "#3b82f6", // blue
  "#a855f7", // purple
  "#eab308", // amber
  "#ef4444", // red
  "#06b6d4", // cyan
  "#f97316", // orange
  "#ec4899", // pink
];

export default function RiskDonut({ metrics, title, dataKey }: Props) {
  const data = useMemo(() => {
    return Object.values(metrics)
      .filter((m) => m.price > 0)
      .map((m) => ({
        name: m.symbol,
        value: Math.abs(m[dataKey] as number),
      }))
      .sort((a, b) => b.value - a.value);
  }, [metrics, dataKey]);

  const total = useMemo(
    () => data.reduce((s, d) => s + d.value, 0),
    [data]
  );

  if (data.length === 0) {
    return (
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center h-44 text-sm text-muted-foreground">
          Waiting for data…
        </CardContent>
      </Card>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35 }}
    >
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-1">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-4">
          {/* Donut */}
          <div className="relative w-36 h-36 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  innerRadius={38}
                  outerRadius={58}
                  paddingAngle={2}
                  dataKey="value"
                  strokeWidth={0}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "hsl(224 71% 4%)",
                    border: "1px solid hsl(216 34% 17%)",
                    fontSize: 11,
                    borderRadius: 8,
                  }}
                  formatter={(v: number) => v.toFixed(4)}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* Center label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-lg font-bold tabular-nums">
                {(total * 100).toFixed(0)}%
              </span>
            </div>
          </div>

          {/* Legend */}
          <div className="flex flex-col gap-1.5 text-xs min-w-0">
            {data.slice(0, 5).map((d, i) => (
              <div key={d.name} className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ background: PALETTE[i % PALETTE.length] }}
                />
                <span className="font-medium">{d.name}</span>
                <span className="text-muted-foreground ml-auto tabular-nums">
                  {d.value.toFixed(4)}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
