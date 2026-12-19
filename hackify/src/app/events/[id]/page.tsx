"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import { CATEGORY_LABELS, type EventDTO } from "@/lib/types";
import { formatTravelTime, locationTierLabel } from "@/lib/location";
import { CalendarBadge } from "@/components/CalendarBadge";
import { ScoreBreakdown } from "@/components/ScoreBreakdown";
import { useVoiceAssistant } from "@/components/VoiceAssistantProvider";

export default function EventDetailsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const eventId = params.id;
  const { registerEventContext } = useVoiceAssistant();

  const [event, setEvent] = useState<EventDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null
  );
  const [confirmCalOpen, setConfirmCalOpen] = useState(false);
  const [confirmSlot, setConfirmSlot] = useState<1 | 2>(1);
  const [addingToCal, setAddingToCal] = useState(false);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/events/${eventId}`);
      const data = (await res.json()) as { event?: EventDTO; error?: string };
      if (res.ok && data.event) {
        setEvent(data.event);
      } else {
        setStatusMsg({ kind: "error", text: data.error || "Event not found." });
      }
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    void loadEvent();
  }, [loadEvent]);

  const handleAnalyze = useCallback(async () => {
    setAnalyzing(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/events/${eventId}/analyze`, { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        event?: EventDTO;
      };
      if (data.event) setEvent(data.event);
      if (!res.ok || !data.ok) {
        setStatusMsg({
          kind: "error",
          text: data.error || "Event analysis encountered an issue.",
        });
      } else {
        setStatusMsg({
          kind: "ok",
          text: "Event webpage, linked brochures, and schedule analyzed successfully.",
        });
      }
    } catch (err) {
      setStatusMsg({
        kind: "error",
        text: err instanceof Error ? err.message : "Network error during analysis.",
      });
    } finally {
      setAnalyzing(false);
    }
  }, [eventId]);

  // Register event context so voice assistant knows which event is open
  useEffect(() => {
    registerEventContext(eventId, handleAnalyze);
    return () => registerEventContext(null);
  }, [eventId, handleAnalyze, registerEventContext]);

  async function handleToggleSave() {
    if (!event) return;
    const res = await fetch(`/api/events/${event.id}/save`, {
      method: event.isSaved ? "DELETE" : "POST",
    });
    if (res.ok) {
      setEvent({ ...event, isSaved: !event.isSaved });
    }
  }

  async function handleDelete() {
    if (!event) return;
    if (!window.confirm("Remove this event from your database?")) return;
    const res = await fetch(`/api/events/${event.id}`, { method: "DELETE" });
    if (res.ok) router.push("/discover");
  }

  async function handleConfirmedAddToCalendar() {
    if (!event) return;
    setAddingToCal(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/calendar/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id, slot: confirmSlot, confirmed: true }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; htmlLink?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({
          kind: "error",
          text: data.error || "Could not add event to Google Calendar.",
        });
      } else {
        setStatusMsg({
          kind: "ok",
          text: `Added to Team Member ${confirmSlot}'s Google Calendar.`,
        });
      }
    } finally {
      setAddingToCal(false);
      setConfirmCalOpen(false);
    }
  }

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading event report...</div>;
  }

  if (!event) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm font-medium text-slate-800">Event not found</p>
        <Link href="/discover" className="mt-3 inline-block text-xs text-indigo-700 hover:underline">
          Back to Discover
        </Link>
      </div>
    );
  }

  const Unknown = () => <span className="italic text-slate-400">Unknown / not verified</span>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Discover</span>
        </Link>
        <span className="text-[11px] text-slate-400">
          {event.lastCheckedAt
            ? `Last checked ${new Date(event.lastCheckedAt).toLocaleString()}`
            : "Not analyzed yet"}
        </span>
      </div>

      {/* 1. Event Overview Header */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-800">
                {CATEGORY_LABELS[event.category] || event.category}
              </span>
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                {event.sourceWebsite}
              </span>
              <CalendarBadge status={event.calendarStatus} />
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  event.analysisStatus === "analyzed"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : event.analysisStatus === "failed"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                }`}
              >
                {event.analysisStatus === "analyzed"
                  ? "Verified"
                  : event.analysisStatus === "partial"
                  ? "Partially verified"
                  : event.analysisStatus === "failed"
                  ? "Analysis failed"
                  : "Unverified"}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{event.title}</h1>
            <p className="text-sm text-slate-600">
              {event.collegeOrInstitution || event.organizer || "Organizer not verified"}
            </p>

            {/* 12. Original source link */}
            <a
              href={event.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
            >
              <span>{event.originalUrl}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAnalyze()}
              disabled={analyzing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {analyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{analyzing ? "Analyzing..." : "Analyze Event"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleToggleSave()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                event.isSaved
                  ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${event.isSaved ? "fill-indigo-700" : ""}`} />
              <span>{event.isSaved ? "Saved" : "Save"}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmCalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Add to Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              aria-label="Delete event"
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs ${
              statusMsg.kind === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {statusMsg.text}
          </div>
        )}

        {event.analysisError && !statusMsg && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
            {event.analysisError}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main report column */}
        <div className="space-y-6 lg:col-span-2">
          {/* 2. Complete AI Summary */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-semibold text-slate-900">AI Summary & Description</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">
              {event.aiSummary || event.description || <Unknown />}
            </p>
          </section>

          {/* 3. Day-wise Schedule */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-indigo-700" />
              <h2 className="text-sm font-semibold text-slate-900">Day-wise Schedule</h2>
            </div>

            {!event.days || event.days.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">
                No day-wise schedule verified yet. Click <strong>Analyze Event</strong> to extract
                timings from the event webpage, linked pages, PDF brochures, and posters.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {event.days.map((day) => (
                  <div key={day.id} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-xs font-semibold text-indigo-900">
                        Day {day.dayNumber}
                        {day.title ? ` — ${day.title}` : ""}
                      </h3>
                      {day.dateLabel && (
                        <span className="font-mono text-[11px] text-slate-500">
                          {day.dateLabel}
                        </span>
                      )}
                    </div>
                    <ul className="mt-3 space-y-2">
                      {day.activities.map((act, idx) => (
                        <li
                          key={idx}
                          className="flex flex-col gap-0.5 border-l-2 border-indigo-200 pl-3 text-xs sm:flex-row sm:gap-3"
                        >
                          <span className="w-28 shrink-0 font-mono text-[11px] text-slate-500">
                            {act.time || "Time TBA"}
                          </span>
                          <div>
                            <span className="font-medium text-slate-900">{act.title}</span>
                            {act.type && (
                              <span className="ml-2 rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500">
                                {act.type}
                              </span>
                            )}
                            {act.description && (
                              <p className="mt-0.5 text-[11px] text-slate-600">{act.description}</p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 4. Prize Breakdown */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-indigo-700" />
              <h2 className="text-sm font-semibold text-slate-900">Prize Breakdown & Benefits</h2>
            </div>
            <dl className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Total prize pool</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {event.totalPrizePoolText ||
                    (event.totalPrizePoolInr
                      ? `₹${event.totalPrizePoolInr.toLocaleString("en-IN")}`
                      : <Unknown />)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">First prize</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {event.firstPrizeText || <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Second prize</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {event.secondPrizeText || <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Third prize</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {event.thirdPrizeText || <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Certificates</dt>
                <dd className="mt-0.5 text-slate-800">{event.certificatesInfo || <Unknown />}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Internship opportunities</dt>
                <dd className="mt-0.5 text-slate-800">{event.internshipInfo || <Unknown />}</dd>
              </div>
            </dl>
            {event.specialPrizes.length > 0 && (
              <div className="mt-3 border-t border-slate-100 pt-3 text-xs">
                <p className="text-slate-500">Special prizes</p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-700">
                  {event.specialPrizes.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 9. Themes, Problem Statements, Technologies */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Themes, Tracks & Problem Statements</h2>
            <div className="flex flex-wrap gap-1.5">
              {[...event.themes, ...event.tracks, ...event.technologies].length === 0 ? (
                <p className="text-xs"><Unknown /></p>
              ) : (
                [...event.themes, ...event.tracks, ...event.technologies].map((tag, i) => (
                  <span
                    key={i}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-700"
                  >
                    {tag}
                  </span>
                ))
              )}
            </div>
            {event.problemStatements.length > 0 && (
              <div className="text-xs">
                <h3 className="font-medium text-slate-700">Problem statements</h3>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-600">
                  {event.problemStatements.map((ps, i) => (
                    <li key={i}>{ps}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 10. Rules, Judging & Submissions */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Rules, Judging & Submission</h2>
            {event.rules.length === 0 &&
            event.judgingCriteria.length === 0 &&
            event.submissionRequirements.length === 0 ? (
              <p className="text-xs"><Unknown /></p>
            ) : (
              <div className="space-y-3 text-xs">
                {event.rules.length > 0 && (
                  <div>
                    <h3 className="font-medium text-slate-700">Rules & regulations</h3>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                      {event.rules.map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {event.judgingCriteria.length > 0 && (
                  <div>
                    <h3 className="font-medium text-slate-700">Judging criteria</h3>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                      {event.judgingCriteria.map((j, i) => (
                        <li key={i}>{j}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {event.submissionRequirements.length > 0 && (
                  <div>
                    <h3 className="font-medium text-slate-700">Submission requirements</h3>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                      {event.submissionRequirements.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 11. Missing Information & Contradictions */}
          <section className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-700" />
              <h2 className="text-sm font-semibold text-amber-950">
                Missing Information & Contradictions
              </h2>
            </div>

            {event.contradictoryDetails.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <p className="font-semibold">Contradictory details detected</p>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {event.contradictoryDetails.map((c, i) => (
                    <li key={i}>
                      <strong>{c.field}:</strong> {c.details}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {event.missingInformation.length === 0 ? (
              <p className="text-xs text-amber-900/80">
                {event.analysisStatus === "analyzed"
                  ? "No major missing fields flagged by the analyzer."
                  : "Run Analyze Event to check which details are missing from the source webpage."}
              </p>
            ) : (
              <ul className="list-disc space-y-1 pl-4 text-xs text-amber-900">
                {event.missingInformation.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            )}

            {event.analyzedArtifacts.length > 0 && (
              <div className="border-t border-amber-200/70 pt-3">
                <p className="text-[11px] font-medium text-amber-950">Checked source artifacts</p>
                <ul className="mt-1 space-y-1 text-[11px] text-amber-900/80">
                  {event.analyzedArtifacts.map((a, i) => (
                    <li key={i} className="flex items-center gap-1.5 truncate">
                      {a.status === "ok" ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertTriangle className="h-3 w-3 shrink-0 text-rose-600" />
                      )}
                      <span className="uppercase text-[10px] font-semibold">{a.kind}</span>
                      <FileText className="h-3 w-3 shrink-0 text-slate-400" />
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate hover:underline"
                      >
                        {a.url}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Sidebar column */}
        <div className="space-y-6">
          <ScoreBreakdown score={event.opportunityScore} breakdown={event.scoreBreakdown} />

          {/* 5. Venue & Location */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-indigo-700" />
              <h2 className="text-sm font-semibold text-slate-900">Venue & Location</h2>
            </div>
            <p className="text-slate-600">{locationTierLabel(event.locationPriorityTier)}</p>
            <dl className="space-y-1.5">
              <div>
                <dt className="text-slate-500">Mode</dt>
                <dd className="capitalize font-medium text-slate-900">{event.mode}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Venue / Address</dt>
                <dd className="text-slate-800">
                  {event.fullAddress || event.venue || <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">City / State</dt>
                <dd className="text-slate-800">
                  {[event.city, event.state].filter(Boolean).join(", ") || <Unknown />}
                </dd>
              </div>
              {event.distanceKm !== null && (
                <div>
                  <dt className="text-slate-500">Estimated distance & travel</dt>
                  <dd className="font-mono text-slate-800">
                    ~{event.distanceKm} km ({formatTravelTime(event.estimatedTravelMinutes)})
                  </dd>
                </div>
              )}
            </dl>
            {event.mapsUrl && (
              <a
                href={event.mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
              >
                <span>Open in Google Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </section>

          {/* 8. Dates & Registration Details */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-indigo-700" />
              <h2 className="text-sm font-semibold text-slate-900">Dates & Registration</h2>
            </div>
            <dl className="space-y-1.5">
              <div>
                <dt className="text-slate-500">Registration opens</dt>
                <dd className="text-slate-800">{event.registrationOpenDate || <Unknown />}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Registration deadline</dt>
                <dd className="font-medium text-slate-900">
                  {event.registrationDeadline || <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Event dates</dt>
                <dd className="text-slate-800">
                  {event.eventStartDate
                    ? event.eventEndDate && event.eventEndDate !== event.eventStartDate
                      ? `${event.eventStartDate} → ${event.eventEndDate}`
                      : event.eventStartDate
                    : <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Reporting time</dt>
                <dd className="text-slate-800">{event.reportingTime || <Unknown />}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Registration fee</dt>
                <dd className="font-medium text-slate-900">
                  {event.registrationFeeText ||
                    (event.isFreeRegistration === true
                      ? "Free"
                      : event.registrationFeeInr !== null
                      ? `₹${event.registrationFeeInr}`
                      : <Unknown />)}
                </dd>
              </div>
            </dl>
          </section>

          {/* 6 & 7. Eligibility & Team Requirements */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-700" />
              <h2 className="text-sm font-semibold text-slate-900">Eligibility & Team</h2>
            </div>
            <dl className="space-y-1.5">
              <div>
                <dt className="text-slate-500">Eligibility</dt>
                <dd className="text-slate-800">{event.eligibility || <Unknown />}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Departments allowed</dt>
                <dd className="text-slate-800">
                  {event.departmentsAllowed.length > 0
                    ? event.departmentsAllowed.join(", ")
                    : <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Academic years</dt>
                <dd className="text-slate-800">
                  {event.academicYearsAllowed.length > 0
                    ? event.academicYearsAllowed.join(", ")
                    : <Unknown />}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Participation / Team size</dt>
                <dd className="text-slate-800">
                  {event.participationType || "unknown"}
                  {event.teamSizeMin || event.teamSizeMax
                    ? ` (${event.teamSizeMin ?? "?"}–${event.teamSizeMax ?? "?"} members)`
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Accommodation</dt>
                <dd className="text-slate-800">{event.accommodationInfo || <Unknown />}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Food availability</dt>
                <dd className="text-slate-800">{event.foodInfo || <Unknown />}</dd>
              </div>
            </dl>
          </section>

          {/* Calendar Conflicts */}
          {event.calendarConflicts.length > 0 && (
            <section className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <h3 className="font-semibold">Detected Calendar Conflicts</h3>
              <ul className="mt-2 space-y-1.5">
                {event.calendarConflicts.map((c, idx) => (
                  <li key={idx}>
                    <strong>{c.memberLabel}:</strong> {c.title}{" "}
                    {c.isExamLike && (
                      <span className="rounded bg-rose-200 px-1 py-0.5 text-[10px] font-semibold">
                        EXAM
                      </span>
                    )}
                    <div className="text-[11px] text-rose-700">
                      {c.start} → {c.end}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {/* Confirmation dialog before adding to Google Calendar */}
      {confirmCalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Confirm Google Calendar entry</h2>
            <p className="mt-1 text-xs text-slate-600">
              Hackify never modifies your calendar without explicit confirmation. Add{" "}
              <strong>{event.title}</strong> ({event.eventStartDate || "no verified date"}) to:
            </p>
            <div className="mt-3 flex gap-2">
              {[1, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setConfirmSlot(s as 1 | 2)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-xs font-medium ${
                    confirmSlot === s
                      ? "border-indigo-600 bg-indigo-50 text-indigo-900"
                      : "border-slate-200 text-slate-700"
                  }`}
                >
                  Team Member {s}
                </button>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCalOpen(false)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addingToCal}
                onClick={() => void handleConfirmedAddToCalendar()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
              >
                {addingToCal && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirm & Add</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
