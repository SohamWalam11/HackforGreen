import { motion } from "framer-motion";
import { cn, formatNumber, shortTime } from "@/lib/utils";
import type { TradePrice } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Activity, Radio, RefreshCw } from "lucide-react";

interface HeatmapProps {
  prices: Record<string, TradePrice>;
  symbols: string[];
  onSelect: (symbol: string) => void;
  selected: string | null;
  configuredSymbols?: string[];
  streamHealthy?: boolean;
  lastHeartbeat?: string | null;
  retryCount?: number;
}

function priceChangeColor(price: number): string {
  // Static color based on last digit parity — in production you'd track prev price
  const frac = (price * 100) % 10;
  if (frac > 5) return "from-emerald-900/40 to-emerald-950/20 border-emerald-800/40";
  return "from-blue-900/40 to-blue-950/20 border-blue-800/40";
}

export default function MarketHeatmap({
  prices,
  symbols,
  onSelect,
  selected,
  configuredSymbols = [],
  streamHealthy = false,
  lastHeartbeat = null,
  retryCount = 0,
}: HeatmapProps) {
  if (symbols.length === 0) {
    return (
      <div className="space-y-4">
        <Card className="bg-card/60 backdrop-blur border-border/70">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Activity className="h-4 w-4 text-emerald-400" />
                Market Stream Status
              </CardTitle>
              <Badge variant={streamHealthy ? "success" : "warning"}>
                {streamHealthy ? "Connected" : "Waiting First Ticks"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Live feed is online. No recent trade ticks received yet for display cards.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5" /> configured: {configuredSymbols.length}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" /> retries: {retryCount}
              </span>
              <span>
                last heartbeat: {lastHeartbeat ? shortTime(lastHeartbeat) : "n/a"}
              </span>
            </div>
          </CardContent>
        </Card>

        {configuredSymbols.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {configuredSymbols.map((sym) => (
              <div
                key={sym}
                className="rounded-lg border border-border/70 bg-muted/20 p-4 min-h-[96px]"
              >
                <div className="text-xs text-muted-foreground uppercase tracking-wider">{sym}</div>
                <div className="mt-3 h-4 w-16 rounded bg-muted animate-pulse" />
                <div className="mt-2 h-3 w-24 rounded bg-muted/70 animate-pulse" />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {symbols.map((sym) => {
        const t = prices[sym];
        if (!t) return null;
        const isSelected = sym === selected;
        return (
          <motion.button
            key={sym}
            onClick={() => onSelect(sym)}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            className={cn(
              "relative rounded-lg border p-4 text-left bg-gradient-to-br transition-all cursor-pointer",
              priceChangeColor(t.price),
              isSelected && "ring-2 ring-primary"
            )}
          >
            <div className="text-xs text-muted-foreground uppercase tracking-wider">{sym}</div>
            <motion.div
              key={t.price}
              initial={{ color: "hsl(142 70% 45%)" }}
              animate={{ color: "hsl(213 31% 91%)" }}
              transition={{ duration: 0.6 }}
              className="text-2xl font-bold mt-1 tabular-nums"
            >
              ${formatNumber(t.price, 2)}
            </motion.div>
            <div className="text-[10px] text-muted-foreground mt-1">
              {shortTime(t.timestamp)}
            </div>
            {/* Live dot */}
            <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-emerald-500 pulse-dot" />
          </motion.button>
        );
      })}
    </div>
  );
}
