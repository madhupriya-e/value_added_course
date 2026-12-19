"use client";

import { CalendarCheck2, CalendarClock, CalendarX2, HelpCircle } from "lucide-react";
import { CALENDAR_STATUS_LABELS, type CalendarStatus } from "@/lib/types";

export function CalendarBadge({
  status,
  compact = false,
}: {
  status: CalendarStatus;
  compact?: boolean;
}) {
  const styles: Record<CalendarStatus, string> = {
    both_available: "bg-emerald-50 text-emerald-700 border-emerald-200",
    partially_available: "bg-amber-50 text-amber-800 border-amber-200",
    conflict: "bg-rose-50 text-rose-700 border-rose-200",
    unknown: "bg-slate-50 text-slate-600 border-slate-200",
  };

  const Icon =
    status === "both_available"
      ? CalendarCheck2
      : status === "partially_available"
      ? CalendarClock
      : status === "conflict"
      ? CalendarX2
      : HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      } ${styles[status] || styles.unknown}`}
    >
      <Icon className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} />
      <span>{CALENDAR_STATUS_LABELS[status] || "Availability unknown"}</span>
    </span>
  );
}
