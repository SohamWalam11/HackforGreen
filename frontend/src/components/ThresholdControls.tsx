import { useState } from "react";
import { motion } from "framer-motion";
import { SlidersHorizontal } from "lucide-react";
import { api } from "@/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface ThresholdControlsProps {
  defaults?: {
    volatility: number;
    gamma: number;
    delta: number;
    shock_zscore: number;
  };
}

export default function ThresholdControls({ defaults }: ThresholdControlsProps) {
  const [volatility, setVolatility] = useState(defaults?.volatility ?? 0.5);
  const [gamma, setGamma] = useState(defaults?.gamma ?? 0.05);
  const [delta, setDelta] = useState(defaults?.delta ?? 0.9);
  const [shock, setShock] = useState(defaults?.shock_zscore ?? 3);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const save = async () => {
    try {
      setSaving(true);
      await api.updateThresholds({
        volatility,
        gamma,
        delta,
        shock_zscore: shock,
      });
      setSavedAt(new Date().toLocaleTimeString());
    } finally {
      setSaving(false);
    }
  };

  const rows = [
    { label: "Volatility", value: volatility, min: 0.1, max: 1.5, step: 0.01, set: setVolatility },
    { label: "Gamma", value: gamma, min: 0.005, max: 0.3, step: 0.001, set: setGamma },
    { label: "Delta", value: delta, min: 0.2, max: 1.0, step: 0.01, set: setDelta },
    { label: "Shock z-score", value: shock, min: 1, max: 10, step: 0.1, set: setShock },
  ] as const;

  return (
    <Card className="bg-card/60 border-border/70 backdrop-blur">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground inline-flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Live Alert Thresholds
          </CardTitle>
          {savedAt && <Badge variant="success">Saved {savedAt}</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map((row, idx) => (
          <motion.div
            key={row.label}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.03, duration: 0.18 }}
            className="space-y-1"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{row.label}</span>
              <span className="font-semibold tabular-nums">{row.value.toFixed(3)}</span>
            </div>
            <input
              type="range"
              min={row.min}
              max={row.max}
              step={row.step}
              value={row.value}
              onChange={(e) => row.set(parseFloat(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </motion.div>
        ))}

        <button
          onClick={save}
          disabled={saving}
          className="w-full rounded-md bg-primary text-primary-foreground py-2 text-sm font-medium disabled:opacity-60"
        >
          {saving ? "Applying…" : "Apply Thresholds"}
        </button>
      </CardContent>
    </Card>
  );
}
