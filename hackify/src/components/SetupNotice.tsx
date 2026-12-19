"use client";

import { AlertCircle, Terminal } from "lucide-react";

interface SetupItem {
  key: string;
  label: string;
  purpose: string;
  hint: string;
}

export function SetupNotice({
  items,
  title = "Setup required for live services",
  compact = false,
}: {
  items: SetupItem[];
  title?: string;
  compact?: boolean;
}) {
  if (!items || items.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-amber-200 bg-amber-50/70 ${
        compact ? "p-3.5" : "p-5"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-950">{title}</p>
          <p className="mt-0.5 text-xs text-amber-900/80">
            Hackify never displays fake placeholder events. Configure the environment variables below in{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">.env.local</code>{" "}
            or your Vercel project settings.
          </p>

          <div className={`mt-3 grid gap-2 ${compact ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
            {items.map((item) => (
              <div
                key={item.key}
                className="rounded-lg border border-amber-200/80 bg-white/80 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-900">{item.label}</span>
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700">
                    {item.key}
                  </code>
                </div>
                {!compact && <p className="mt-1 text-slate-600">{item.purpose}</p>}
                <p className="mt-0.5 text-[11px] text-slate-500">{item.hint}</p>
              </div>
            ))}
          </div>

          {!compact && (
            <div className="mt-3 flex items-center gap-2 text-[11px] text-amber-900">
              <Terminal className="h-3.5 w-3.5" />
              <span>
                After setting <code className="font-mono">DATABASE_URL</code>, run{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">npm run db:push</code>.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
