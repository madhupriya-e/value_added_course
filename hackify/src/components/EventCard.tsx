"use client";

import Link from "next/link";
import {
  Bookmark,
  Calendar,
  Clock,
  ExternalLink,
  MapPin,
  Sparkles,
  Trophy,
} from "lucide-react";
import { CATEGORY_LABELS, type EventDTO } from "@/lib/types";
import { formatTravelTime } from "@/lib/location";
import { CalendarBadge } from "./CalendarBadge";

function formatDeadline(deadline: string | null): string {
  if (!deadline) return "Deadline unknown";
  const d = Date.parse(deadline);
  if (Number.isNaN(d)) return deadline;
  const days = Math.ceil((d - Date.now()) / (1000 * 60 * 60 * 24));
  if (days < 0) return `Closed (${deadline})`;
  if (days === 0) return "Closes today";
  if (days <= 7) return `${days}d left · ${deadline}`;
  return deadline;
}

export function EventCard({
  event,
  onToggleSave,
}: {
  event: EventDTO;
  onToggleSave?: (eventId: string, currentlySaved: boolean) => void;
}) {
  const locationLabel =
    event.mode === "online"
      ? "Online"
      : [event.city, event.state].filter(Boolean).join(", ") || "Location unverified";

  return (
    <article className="group flex flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800">
              {CATEGORY_LABELS[event.category] || event.category}
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
              {event.sourceWebsite}
            </span>
            {event.isNew && (
              <span className="rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                NEW
              </span>
            )}
            {event.analysisStatus === "unverified" && (
              <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                Needs analysis
              </span>
            )}
          </div>
          <Link
            href={`/events/${event.id}`}
            className="mt-2 block truncate text-base font-semibold text-slate-900 group-hover:text-indigo-800"
          >
            {event.title}
          </Link>
          {event.collegeOrInstitution || event.organizer ? (
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {event.collegeOrInstitution || event.organizer}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <div
            title="Opportunity Score (out of 100)"
            className={`rounded-lg px-2.5 py-1 font-mono text-sm font-bold ${
              event.isHighPriority
                ? "bg-indigo-700 text-white"
                : event.opportunityScore >= 50
                ? "bg-slate-100 text-slate-800"
                : "bg-slate-50 text-slate-500"
            }`}
          >
            {Math.round(event.opportunityScore)}
          </div>
          {onToggleSave && (
            <button
              type="button"
              onClick={() => onToggleSave(event.id, event.isSaved)}
              aria-label={event.isSaved ? "Remove from saved events" : "Save event"}
              className={`rounded-md p-1 transition ${
                event.isSaved
                  ? "text-indigo-700 hover:bg-indigo-50"
                  : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              }`}
            >
              <Bookmark className={`h-4 w-4 ${event.isSaved ? "fill-indigo-700" : ""}`} />
            </button>
          )}
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
        <div className="flex items-center gap-1.5 truncate">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">
            {locationLabel}
            {event.distanceKm !== null
              ? ` · ${Math.round(event.distanceKm)} km (${formatTravelTime(
                  event.estimatedTravelMinutes
                )})`
              : ""}
          </span>
        </div>

        <div className="flex items-center gap-1.5 truncate">
          <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">
            {event.eventStartDate
              ? event.eventEndDate && event.eventEndDate !== event.eventStartDate
                ? `${event.eventStartDate} → ${event.eventEndDate}`
                : event.eventStartDate
              : "Dates unknown"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 truncate">
          <Trophy className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">
            {event.totalPrizePoolText ||
              (event.totalPrizePoolInr
                ? `₹${event.totalPrizePoolInr.toLocaleString("en-IN")}`
                : "Prize unknown")}
          </span>
        </div>

        <div className="flex items-center gap-1.5 truncate">
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{formatDeadline(event.registrationDeadline)}</span>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <CalendarBadge status={event.calendarStatus} compact />

        <div className="flex items-center gap-2">
          <a
            href={event.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
          >
            <span>Source</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <Link
            href={`/events/${event.id}`}
            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-indigo-800"
          >
            {event.analysisStatus === "unverified" && <Sparkles className="h-3 w-3" />}
            <span>{event.analysisStatus === "unverified" ? "Analyze" : "Details"}</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
