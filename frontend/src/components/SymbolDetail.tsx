import { useMemo } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { formatNumber, shortTime } from "@/lib/utils";
import type { RiskMetrics, GreekHistory } from "@/types";

interface Props {
  symbol: string;
  current: RiskMetrics | null;
  history: GreekHistory[];
}

const COLORS = {
  price: "#22c55e",
  delta: "#3b82f6",
  gamma: "#a855f7",
  vega: "#eab308",
  theta: "#ef4444",
  vol: "#06b6d4",
};

export default function SymbolDetail({ symbol, current, history }: Props) {
  const chartData = useMemo(
    () =>
      history.map((h) => ({
        ...h,
        time: shortTime(h.t),
      })),
    [history],
  );

  if (!current) {
    return (
      <div className="text-sm text-muted-foreground py-8 text-center">
        Select a symbol to view details.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Summary bar */}
      <div className="flex flex-wrap gap-4 text-sm">
        <Stat label="Price" value={`$${formatNumber(current.price, 2)}`} />
        <Stat label="Δ Delta" value={formatNumber(current.delta, 5)} />
        <Stat label="Γ Gamma" value={formatNumber(current.gamma, 5)} />
        <Stat label="ν Vega" value={formatNumber(current.vega, 5)} />
        <Stat label="Θ Theta" value={formatNumber(current.theta, 5)} />
        <Stat label="σ Vol" value={formatNumber(current.rolling_volatility, 4)} />
        <Stat label="Pts" value={String(current.data_points)} />
      </div>

      {/* Price chart */}
      {chartData.length > 2 && (
        <Card className="bg-card/60 backdrop-blur">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
              {symbol} — Price
            </CardTitle>
          </CardHeader>
          <CardContent className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(216 34% 17%)" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#555" />
                <YAxis domain={["auto", "auto"]} tick={{ fontSize: 10 }} stroke="#555" />
                <Tooltip
                  contentStyle={{
                    background: "hsl(224 71% 4%)",
                    border: "1px solid hsl(216 34% 17%)",
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="price"
                  stroke={COLORS.price}
                  dot={false}
                  strokeWidth={2}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Greeks chart */}
      {chartData.length > 2 && (
        <Card className="bg-card/60 backdrop-blur">
          <CardHeader className="pb-1">
            <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
              {symbol} — Greeks Over Time
            </CardTitle>
          </CardHeader>
          <CardContent className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(216 34% 17%)" />
                <XAxis dataKey="time" tick={{ fontSize: 10 }} stroke="#555" />
                <YAxis tick={{ fontSize: 10 }} stroke="#555" />
                <Tooltip
                  contentStyle={{
                    background: "hsl(224 71% 4%)",
                    border: "1px solid hsl(216 34% 17%)",
                    fontSize: 11,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Line type="monotone" dataKey="delta" stroke={COLORS.delta} dot={false} strokeWidth={1.5} />
                <Line type="monotone" dataKey="gamma" stroke={COLORS.gamma} dot={false} strokeWidth={1.5} />
                <Line type="monotone" dataKey="vega" stroke={COLORS.vega} dot={false} strokeWidth={1.5} />
                <Line type="monotone" dataKey="theta" stroke={COLORS.theta} dot={false} strokeWidth={1.5} />
                <Line type="monotone" dataKey="vol" stroke={COLORS.vol} dot={false} strokeWidth={1.5} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <div className="text-[10px] text-muted-foreground uppercase tracking-wider">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}
