"use client";

import type { ScoreBreakdown } from "@/db/schema";

const ROWS: { key: keyof Omit<ScoreBreakdown, "verifiedDataRatio" | "summaryReason">; label: string }[] = [
  { key: "calendarAvailability", label: "Calendar Availability" },
  { key: "locationConvenience", label: "Location Convenience" },
  { key: "prizeAndBenefits", label: "Prize & Benefits" },
  { key: "eventRelevance", label: "Event Relevance" },
  { key: "registrationDeadline", label: "Registration Deadline" },
  { key: "eligibilityFeasibility", label: "Eligibility & Feasibility" },
];

export function ScoreBreakdown({
  score,
  breakdown,
}: {
  score: number;
  breakdown: ScoreBreakdown | null;
}) {
  if (!breakdown) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">
        Opportunity score breakdown is not available yet. Run event analysis to verify details.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Opportunity Score</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {breakdown.summaryReason} · Data verified: {Math.round(breakdown.verifiedDataRatio * 100)}%
          </p>
        </div>
        <div className="text-right">
          <span className="font-mono text-2xl font-bold text-indigo-800">{score}</span>
          <span className="text-xs text-slate-400"> / 100</span>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {ROWS.map(({ key, label }) => {
          const item = breakdown[key];
          return (
            <div key={key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">
                  {label} <span className="text-slate-400">({item.weight}%)</span>
                </span>
                <span className="font-mono font-semibold text-slate-900">{item.score}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-700 transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, item.score))}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">{item.reason}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
