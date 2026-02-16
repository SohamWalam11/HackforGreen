import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  TrendingUp,
  TrendingDown,
  Activity,
  AlertTriangle,
  BarChart3,
  type LucideIcon,
} from "lucide-react";

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  color: "emerald" | "blue" | "purple" | "amber" | "red" | "cyan";
  trend?: "up" | "down" | "neutral";
  delay?: number;
}

const colorMap = {
  emerald: {
    bg: "from-emerald-500/10 to-emerald-500/5",
    border: "border-emerald-500/20",
    icon: "text-emerald-400",
    glow: "shadow-emerald-500/5",
  },
  blue: {
    bg: "from-blue-500/10 to-blue-500/5",
    border: "border-blue-500/20",
    icon: "text-blue-400",
    glow: "shadow-blue-500/5",
  },
  purple: {
    bg: "from-purple-500/10 to-purple-500/5",
    border: "border-purple-500/20",
    icon: "text-purple-400",
    glow: "shadow-purple-500/5",
  },
  amber: {
    bg: "from-amber-500/10 to-amber-500/5",
    border: "border-amber-500/20",
    icon: "text-amber-400",
    glow: "shadow-amber-500/5",
  },
  red: {
    bg: "from-red-500/10 to-red-500/5",
    border: "border-red-500/20",
    icon: "text-red-400",
    glow: "shadow-red-500/5",
  },
  cyan: {
    bg: "from-cyan-500/10 to-cyan-500/5",
    border: "border-cyan-500/20",
    icon: "text-cyan-400",
    glow: "shadow-cyan-500/5",
  },
};

export default function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
  trend,
  delay = 0,
}: KpiCardProps) {
  const c = colorMap[color];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className={cn(
        "relative rounded-xl border bg-gradient-to-br p-4 shadow-lg overflow-hidden",
        c.bg,
        c.border,
        c.glow
      )}
    >
      {/* Icon top-right */}
      <div className={cn("absolute top-3 right-3 opacity-30", c.icon)}>
        <Icon size={28} strokeWidth={1.5} />
      </div>

      <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-medium">
        {title}
      </div>

      <motion.div
        key={value}
        initial={{ scale: 1.08, opacity: 0.6 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.4 }}
        className="text-2xl font-bold mt-1 tabular-nums leading-none"
      >
        {value}
      </motion.div>

      {subtitle && (
        <div className="flex items-center gap-1 mt-2 text-[11px] text-muted-foreground">
          {trend === "up" && <TrendingUp size={12} className="text-emerald-400" />}
          {trend === "down" && <TrendingDown size={12} className="text-red-400" />}
          {trend === "neutral" && <Activity size={12} className="text-muted-foreground" />}
          <span>{subtitle}</span>
        </div>
      )}
    </motion.div>
  );
}

export { KpiCard };
