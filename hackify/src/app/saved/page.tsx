"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark } from "lucide-react";
import type { EventDTO } from "@/lib/types";
import { EventCard } from "@/components/EventCard";

export default function SavedEventsPage() {
  const [events, setEvents] = useState<EventDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/events?savedOnly=true&sort=deadline");
      if (res.ok) {
        const data = (await res.json()) as { events?: EventDTO[] };
        setEvents(data.events ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  async function handleToggleSave(eventId: string, currentlySaved: boolean) {
    const res = await fetch(`/api/events/${eventId}/save`, {
      method: currentlySaved ? "DELETE" : "POST",
    });
    if (res.ok) {
      setEvents((prev) => prev.filter((e) => e.id !== eventId));
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <div className="flex items-center gap-2">
          <Bookmark className="h-5 w-5 text-indigo-700" />
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Saved Events</h1>
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Sorted by soonest registration deadline so your team does not miss a cutoff.
        </p>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Loading saved events...</div>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-700">No saved events yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Save hackathons or symposiums from the dashboard, discovery page, or by voice command.
          </p>
          <Link
            href="/discover"
            className="mt-4 inline-block rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <EventCard key={ev.id} event={ev} onToggleSave={handleToggleSave} />
          ))}
        </div>
      )}
    </div>
  );
}
