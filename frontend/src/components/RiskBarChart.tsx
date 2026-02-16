import { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Cell,
} from "recharts";
import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { RiskMetrics } from "@/types";

interface Props {
  metrics: Record<string, RiskMetrics>;
}

const BAR_COLORS = [
  "#22c55e",
  "#3b82f6",
  "#a855f7",
  "#eab308",
  "#ef4444",
  "#06b6d4",
  "#f97316",
  "#ec4899",
];

export default function RiskBarChart({ metrics }: Props) {
  const data = useMemo(
    () =>
      Object.values(metrics)
        .filter((m) => m.price > 0)
        .map((m) => ({
          symbol: m.symbol,
          vol: +(m.rolling_volatility * 100).toFixed(2),
          delta: +Math.abs(m.delta).toFixed(4),
          gamma: +Math.abs(m.gamma).toFixed(4),
        }))
        .sort((a, b) => b.vol - a.vol),
    [metrics]
  );

  if (data.length === 0) {
    return (
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            Volatility by Symbol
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
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.1 }}
    >
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-1">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            Volatility by Symbol (%)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={data.length * 36 + 16}>
            <BarChart data={data} layout="vertical" margin={{ left: 8, right: 12, top: 4, bottom: 4 }}>
              <XAxis type="number" hide />
              <YAxis
                dataKey="symbol"
                type="category"
                width={52}
                tick={{ fontSize: 11, fill: "#a1a1aa" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: "hsl(224 71% 4%)",
                  border: "1px solid hsl(216 34% 17%)",
                  fontSize: 11,
                  borderRadius: 8,
                }}
                formatter={(v: number) => `${v.toFixed(2)}%`}
              />
              <Bar dataKey="vol" radius={[0, 6, 6, 0]} barSize={20}>
                {data.map((_, i) => (
                  <Cell key={i} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </motion.div>
  );
}
