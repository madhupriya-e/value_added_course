"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Filter,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  CATEGORY_LABELS,
  EVENT_CATEGORIES,
  type DiscoveryRunDTO,
  type EventDTO,
  type EventFilterParams,
} from "@/lib/types";
import { EventCard } from "@/components/EventCard";
import { useVoiceAssistant } from "@/components/VoiceAssistantProvider";

function DiscoverContent() {
  const searchParams = useSearchParams();
  const { registerFilterHandler, registerRefreshHandler } = useVoiceAssistant();

  const [events, setEvents] = useState<EventDTO[]>([]);
  const [runs, setRuns] = useState<DiscoveryRunDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [discovering, setDiscovering] = useState(false);
  const [showFilters, setShowFilters] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<EventFilterParams>({
    search: searchParams.get("search") || "",
    location: searchParams.get("location") || "",
    category: searchParams.get("category") || "all",
    mode: searchParams.get("mode") || "all",
    minPrize: searchParams.get("minPrize") ? Number(searchParams.get("minPrize")) : undefined,
    freeOnly: searchParams.get("freeOnly") === "true",
    maxDistanceKm: searchParams.get("maxDistanceKm")
      ? Number(searchParams.get("maxDistanceKm"))
      : undefined,
    calendarStatus: searchParams.get("calendarStatus") || "all",
    registrationStatus: searchParams.get("registrationStatus") || "all",
    dateFrom: searchParams.get("dateFrom") || "",
    dateTo: searchParams.get("dateTo") || "",
    sort: (searchParams.get("sort") as EventFilterParams["sort"]) || "score",
  });

  const loadEvents = useCallback(async (activeFilters: EventFilterParams) => {
    setLoading(true);
    setError(null);
    const sp = new URLSearchParams();
    if (activeFilters.search) sp.set("search", activeFilters.search);
    if (activeFilters.location) sp.set("location", activeFilters.location);
    if (activeFilters.category && activeFilters.category !== "all")
      sp.set("category", activeFilters.category);
    if (activeFilters.mode && activeFilters.mode !== "all") sp.set("mode", activeFilters.mode);
    if (activeFilters.minPrize) sp.set("minPrize", String(activeFilters.minPrize));
    if (activeFilters.freeOnly) sp.set("freeOnly", "true");
    if (activeFilters.maxDistanceKm)
      sp.set("maxDistanceKm", String(activeFilters.maxDistanceKm));
    if (activeFilters.calendarStatus && activeFilters.calendarStatus !== "all")
      sp.set("calendarStatus", activeFilters.calendarStatus);
    if (activeFilters.registrationStatus && activeFilters.registrationStatus !== "all")
      sp.set("registrationStatus", activeFilters.registrationStatus);
    if (activeFilters.dateFrom) sp.set("dateFrom", activeFilters.dateFrom);
    if (activeFilters.dateTo) sp.set("dateTo", activeFilters.dateTo);
    if (activeFilters.sort) sp.set("sort", activeFilters.sort);

    try {
      const res = await fetch(`/api/events?${sp.toString()}`);
      const data = (await res.json()) as {
        events?: EventDTO[];
        configured?: boolean;
        error?: string;
      };
      if (data.error && !data.configured) {
        setError(data.error);
      } else if (!res.ok) {
        setError(data.error || "Failed to load events.");
      }
      setEvents(data.events ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error loading events.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRuns = useCallback(async () => {
    try {
      const res = await fetch("/api/discover");
      if (res.ok) {
        const data = (await res.json()) as { runs?: DiscoveryRunDTO[] };
        setRuns(data.runs ?? []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadEvents(filters);
  }, [filters, loadEvents]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const handleRefreshDiscovery = useCallback(async () => {
    setDiscovering(true);
    setError(null);
    try {
      const res = await fetch("/api/discover", { method: "POST" });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Discovery run failed.");
      }
      await Promise.all([loadEvents(filters), loadRuns()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error running discovery.");
    } finally {
      setDiscovering(false);
    }
  }, [filters, loadEvents, loadRuns]);

  // Connect voice assistant filter & refresh hooks
  useEffect(() => {
    registerFilterHandler((incoming) => {
      setFilters((prev) => ({
        ...prev,
        ...incoming,
      }));
    });
    registerRefreshHandler(handleRefreshDiscovery);
    return () => {
      registerFilterHandler(null);
      registerRefreshHandler(null);
    };
  }, [handleRefreshDiscovery, registerFilterHandler, registerRefreshHandler]);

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

  function resetFilters() {
    setFilters({
      search: "",
      location: "",
      category: "all",
      mode: "all",
      minPrize: undefined,
      freeOnly: false,
      maxDistanceKm: undefined,
      calendarStatus: "all",
      registrationStatus: "all",
      dateFrom: "",
      dateTo: "",
      sort: "score",
    });
  }

  const latestRun = runs[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Discover Events</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and rank events from permitted sources and submitted college pages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{showFilters ? "Hide filters" : "Show filters"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleRefreshDiscovery()}
            disabled={discovering}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${discovering ? "animate-spin" : ""}`} />
            <span>{discovering ? "Refreshing..." : "Refresh Discovery"}</span>
          </button>
        </div>
      </div>

      {/* Filters panel */}
      {showFilters && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={filters.search ?? ""}
                onChange={(e) => setFilters({ ...filters, search: e.target.value })}
                placeholder="Search title, themes, college, or city..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 focus:bg-white"
              />
            </div>

            <input
              type="text"
              value={filters.location ?? ""}
              onChange={(e) => setFilters({ ...filters, location: e.target.value })}
              placeholder="Location (e.g., Coimbatore)"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            />

            <select
              value={filters.category ?? "all"}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="all">All categories</option>
              {EVENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>

            <select
              value={filters.mode ?? "all"}
              onChange={(e) => setFilters({ ...filters, mode: e.target.value })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="all">Any mode</option>
              <option value="offline">Offline</option>
              <option value="online">Online</option>
              <option value="hybrid">Hybrid</option>
            </select>

            <select
              value={filters.calendarStatus ?? "all"}
              onChange={(e) => setFilters({ ...filters, calendarStatus: e.target.value })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="all">Any availability</option>
              <option value="both_available">Both available</option>
              <option value="partially_available">Partially available</option>
              <option value="conflict">Scheduling conflict</option>
              <option value="unknown">Availability unknown</option>
            </select>

            <select
              value={filters.registrationStatus ?? "all"}
              onChange={(e) => setFilters({ ...filters, registrationStatus: e.target.value })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="all">Any registration status</option>
              <option value="open">Open</option>
              <option value="closing_soon">Closing soon (≤7 days)</option>
              <option value="closed">Closed</option>
              <option value="unknown">Deadline unknown</option>
            </select>

            <select
              value={filters.sort ?? "score"}
              onChange={(e) =>
                setFilters({ ...filters, sort: e.target.value as EventFilterParams["sort"] })
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            >
              <option value="score">Sort: Opportunity Score</option>
              <option value="distance">Sort: Nearest Location</option>
              <option value="deadline">Sort: Soonest Deadline</option>
              <option value="prize">Sort: Highest Prize</option>
              <option value="date">Sort: Event Date</option>
              <option value="newest">Sort: Newly Discovered</option>
            </select>

            <input
              type="number"
              min={0}
              step={5000}
              value={filters.minPrize ?? ""}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  minPrize: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="Min prize (₹)"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            />

            <input
              type="number"
              min={10}
              step={25}
              value={filters.maxDistanceKm ?? ""}
              onChange={(e) =>
                setFilters({
                  ...filters,
                  maxDistanceKm: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="Max distance (km)"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
            />

            <input
              type="date"
              value={filters.dateFrom ?? ""}
              onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-indigo-500 focus:bg-white"
              title="Start date from"
            />

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={Boolean(filters.freeOnly)}
                  onChange={(e) => setFilters({ ...filters, freeOnly: e.target.checked })}
                  className="rounded border-slate-300 text-indigo-700"
                />
                <span>Free only</span>
              </label>

              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-indigo-700 hover:underline"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {error}
        </div>
      )}

      {/* Results */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            {loading ? "Loading events..." : `${events.length} event${events.length === 1 ? "" : "s"} found`}
          </span>
        </div>

        {!loading && events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">No matching events found</p>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing filters, clicking Refresh Discovery, or submitting an event URL directly.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => (
              <EventCard key={ev.id} event={ev} onToggleSave={handleToggleSave} />
            ))}
          </div>
        )}
      </div>

      {/* Transparent source status log */}
      {latestRun && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Latest discovery source status</h2>
              <p className="text-[11px] text-slate-500">
                Trigger: {latestRun.trigger} · Checked{" "}
                {new Date(latestRun.startedAt).toLocaleString()} · {latestRun.totalNew} new,{" "}
                {latestRun.totalUpdated} updated
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {latestRun.sourceResults.map((src, idx) => (
              <div
                key={`${src.source}-${idx}`}
                className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
              >
                {src.status === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                )}
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    {src.source}{" "}
                    <span className="font-normal text-slate-500">
                      ({src.discoveredCount} listed, {src.newCount} new)
                    </span>
                  </p>
                  {src.message && (
                    <p className="mt-0.5 text-[11px] text-slate-500">{src.message}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading discovery...</div>}>
      <DiscoverContent />
    </Suspense>
  );
}
