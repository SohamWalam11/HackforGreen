import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Filter, Layers } from "lucide-react";

interface Props {
  symbols: string[];
  selected: string | null;
  onSelect: (sym: string | null) => void;
  alertSeverity: string;
  onSeverityChange: (s: string) => void;
}

const SEVERITY_OPTIONS = ["all", "info", "warning", "critical"] as const;

export default function SidebarFilters({
  symbols,
  selected,
  onSelect,
  alertSeverity,
  onSeverityChange,
}: Props) {
  return (
    <motion.aside
      className="flex flex-col gap-3 w-full"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3 }}
    >
      {/* Symbol selector */}
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
            <Layers className="h-3.5 w-3.5" />
            Symbols
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          <button
            onClick={() => onSelect(null)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
              selected === null
                ? "bg-primary text-primary-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted"
            }`}
          >
            All
          </button>
          {symbols.map((s) => (
            <button
              key={s}
              onClick={() => onSelect(s === selected ? null : s)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                s === selected
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/50 text-muted-foreground hover:bg-muted"
              }`}
            >
              {s}
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Severity filter */}
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
            <Filter className="h-3.5 w-3.5" />
            Alert Severity
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1">
          {SEVERITY_OPTIONS.map((sev) => (
            <button
              key={sev}
              onClick={() => onSeverityChange(sev)}
              className={`flex items-center justify-between px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                sev === alertSeverity
                  ? "bg-primary/10 text-primary ring-1 ring-primary/30"
                  : "text-muted-foreground hover:bg-muted/50"
              }`}
            >
              <span className="capitalize">{sev}</span>
              {sev === alertSeverity && (
                <Badge variant="default" className="text-[9px] h-4">
                  Active
                </Badge>
              )}
            </button>
          ))}
        </CardContent>
      </Card>

      {/* Quick stats */}
      <Card className="bg-card/60 backdrop-blur">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs uppercase tracking-wider text-muted-foreground">
            Quick Info
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-1">
          <p>
            Tracking{" "}
            <span className="text-foreground font-semibold">{symbols.length}</span>{" "}
            symbols
          </p>
          <p>
            Selected:{" "}
            <span className="text-foreground font-semibold">
              {selected ?? "All"}
            </span>
          </p>
        </CardContent>
      </Card>
    </motion.aside>
  );
}
