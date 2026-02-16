import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number, decimals = 4): string {
  return n.toFixed(decimals);
}

export function formatPercent(n: number, decimals = 2): string {
  return `${(n * 100).toFixed(decimals)}%`;
}

export function shortTime(iso: string | null): string {
  if (!iso) return "--:--:--";
  const d = new Date(iso);
  return d.toLocaleTimeString("en-US", { hour12: false });
}

export function severityColor(sev: string): string {
  switch (sev) {
    case "CRITICAL":
      return "text-red-400";
    case "WARNING":
      return "text-yellow-400";
    default:
      return "text-blue-400";
  }
}

export function deltaColor(v: number): string {
  if (v > 0.8) return "text-red-400";
  if (v > 0.5) return "text-yellow-400";
  return "text-emerald-400";
}

export function greekLabel(key: string): string {
  const m: Record<string, string> = {
    delta: "Δ",
    gamma: "Γ",
    vega: "ν",
    theta: "Θ",
    rolling_volatility: "σ",
  };
  return m[key] ?? key;
}
