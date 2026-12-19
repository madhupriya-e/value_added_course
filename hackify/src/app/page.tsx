"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Mic, RefreshCw } from "lucide-react";
import type { SystemStatus } from "@/lib/env";
import type { EventDTO } from "@/lib/types";
import { EventCard } from "@/components/EventCard";
import { SetupNotice } from "@/components/SetupNotice";
import { useVoiceAssistant } from "@/components/VoiceAssistantProvider";

function Section({
  title,
  subtitle,
  events,
  href,
  emptyText,
  onToggleSave,
}: {
  title: string;
  subtitle: string;
  events: EventDTO[];
  href: string;
  emptyText: string;
  onToggleSave: (id: string, saved: boolean) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-900"
        >
          <span>View all</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-xs text-slate-500">
          {emptyText}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.slice(0, 3).map((ev) => (
            <EventCard key={ev.id} event={ev} onToggleSave={onToggleSave} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { startListening, registerRefreshHandler } = useVoiceAssistant();
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [statusRes, eventsRes] = await Promise.all([
        fetch("/api/status"),
        fetch("/api/events?sort=score"),
      ]);
      if (statusRes.ok) setStatus((await statusRes.json()) as SystemStatus);
      if (eventsRes.ok) {
        const data = (await eventsRes.json()) as { events?: EventDTO[] };
        setEvents(data.events ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRefreshDiscovery = useCallback(async () => {
    setDiscovering(true);
    setBannerMsg(null);
    try {
      const res = await fetch("/api/discover", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        totalDiscovered?: number;
        totalNew?: number;
      };
      if (!res.ok || !data.ok) {
        setBannerMsg({ kind: "error", text: data.error || "Discovery could not run." });
      } else {
        setBannerMsg({
          kind: "ok",
          text: `Discovery completed: ${data.totalDiscovered ?? 0} checked, ${
            data.totalNew ?? 0
          } new events saved.`,
        });
        await loadData();
      }
    } catch (err) {
      setBannerMsg({
        kind: "error",
        text: err instanceof Error ? err.message : "Network error running discovery.",
      });
    } finally {
      setDiscovering(false);
    }
  }, [loadData]);

  useEffect(() => {
    registerRefreshHandler(handleRefreshDiscovery);
    return () => registerRefreshHandler(null);
  }, [handleRefreshDiscovery, registerRefreshHandler]);

  async function handleToggleSave(eventId: string, currentlySaved: boolean) {
    const res = await fetch(`/api/events/${eventId}/save`, {
      method: currentlySaved ? "DELETE" : "POST",
    });
    if (res.ok) {
      setEvents((prev) =>
        prev.map((e) => (e.id === eventId ? { ...e, isSaved: !currentlySaved } : e))
      );
    }
  }

  const now = Date.now();
  const recommended = events.filter((e) => e.opportunityScore >= 40).slice(0, 3);
  const newlyDiscovered = [...events]
    .filter((e) => e.isNew)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const nearbyHackathons = events.filter(
    (e) =>
      e.locationPriorityTier <= 4 &&
      (e.category === "hackathon" || e.category === "ai_ml_competition")
  );
  const symposiums = events.filter(
    (e) =>
      e.category === "technical_symposium" ||
      e.category === "mini_symposium" ||
      e.category === "paper_presentation" ||
      e.category === "project_presentation"
  );
  const highPrize = events
    .filter((e) => (e.totalPrizePoolInr ?? 0) >= 25000)
    .sort((a, b) => (b.totalPrizePoolInr ?? 0) - (a.totalPrizePoolInr ?? 0));
  const calendarCompatible = events.filter(
    (e) => e.calendarStatus === "both_available" || e.calendarStatus === "partially_available"
  );
  const deadlinesSoon = events
    .filter((e) => {
      if (!e.registrationDeadline) return false;
      const ms = Date.parse(e.registrationDeadline);
      if (Number.isNaN(ms)) return false;
      const days = Math.ceil((ms - now) / (1000 * 60 * 60 * 24));
      return days >= 0 && days <= 14;
    })
    .sort((a, b) => Date.parse(a.registrationDeadline!) - Date.parse(b.registrationDeadline!));
  const saved = events.filter((e) => e.isSaved);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Opportunity Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Voice-controlled discovery, webpage verification, and team calendar ranking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startListening}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            <Mic className="h-3.5 w-3.5" />
            <span>Voice command</span>
          </button>
          <button
            type="button"
            onClick={() => void handleRefreshDiscovery()}
            disabled={discovering}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${discovering ? "animate-spin" : ""}`} />
            <span>{discovering ? "Discovering..." : "Refresh Discovery"}</span>
          </button>
        </div>
      </div>

      {status && status.missingSetup.length > 0 && (
        <SetupNotice items={status.missingSetup} compact />
      )}

      {bannerMsg && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            bannerMsg.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {bannerMsg.text}
        </div>
      )}

      {/* Metrics strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Tracked events</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {loading ? "—" : events.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Verified by AI</p>
          <p className="mt-1 font-mono text-2xl font-bold text-indigo-800">
            {loading ? "—" : events.filter((e) => e.analysisStatus === "analyzed").length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Calendar compatible</p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-700">
            {loading ? "—" : events.filter((e) => e.calendarStatus === "both_available").length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Saved opportunities</p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {loading ? "—" : saved.length}
          </p>
        </div>
      </div>

      {/* 8 Dashboard Sections */}
      <div className="space-y-8">
        <Section
          title="Recommended events"
          subtitle="Highest opportunity scores combining availability, location, prizes, and relevance"
          events={recommended}
          href="/discover?sort=score"
          emptyText="No ranked opportunities yet. Click Refresh Discovery or submit an event URL to get started."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="Newly discovered events"
          subtitle="Fresh listings waiting for verification and schedule extraction"
          events={newlyDiscovered}
          href="/discover?sort=newest"
          emptyText="No newly discovered events yet."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="Nearby hackathons"
          subtitle="Prioritizing Coimbatore, Tiruppur, Erode, and nearby Tamil Nadu districts"
          events={nearbyHackathons}
          href="/discover?sort=distance&category=hackathon"
          emptyText="No verified nearby hackathons yet. Submit a college hackathon link or run discovery."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="College symposiums"
          subtitle="Technical symposiums, mini symposiums, paper and project presentations"
          events={symposiums}
          href="/discover?category=technical_symposium"
          emptyText="No symposiums tracked yet. Configure CUSTOM_DISCOVERY_URLS or submit a symposium URL."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="High-prize opportunities"
          subtitle="Verified cash prize pools of ₹25,000 or more"
          events={highPrize}
          href="/discover?minPrize=25000&sort=prize"
          emptyText="No verified high-prize events yet. Analyze event webpages to extract INR prize pools."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="Calendar-compatible events"
          subtitle="Events checked against connected Google Calendars with free availability"
          events={calendarCompatible}
          href="/discover?calendarStatus=both_available"
          emptyText="Availability unknown. Connect team Google Calendars in the Calendar tab to detect conflicts."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="Registration deadlines approaching"
          subtitle="Closing within the next 14 days"
          events={deadlinesSoon}
          href="/discover?registrationStatus=closing_soon&sort=deadline"
          emptyText="No upcoming verified deadlines in the next 14 days."
          onToggleSave={handleToggleSave}
        />
        <Section
          title="Saved events"
          subtitle="Opportunities bookmarked by your team"
          events={saved}
          href="/saved"
          emptyText="You have not saved any events yet."
          onToggleSave={handleToggleSave}
        />
      </div>
    </div>
  );
}
