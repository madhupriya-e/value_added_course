"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Calendar, CheckCircle2, Loader2, MapPin, RefreshCw, Unlink } from "lucide-react";
import { BASE_CITY_PRESETS } from "@/lib/location";
import type { PreferencesDTO } from "@/lib/types";

interface CalendarSlot {
  memberSlot: number;
  memberLabel: string;
  googleEmail: string | null;
  isConnected: boolean;
  lastSyncedAt: string | null;
}

function CalendarContent() {
  const searchParams = useSearchParams();
  const [oauthConfigured, setOauthConfigured] = useState(false);
  const [slots, setSlots] = useState<CalendarSlot[]>([]);
  const [prefs, setPrefs] = useState<PreferencesDTO>({
    baseCity: "Coimbatore",
    baseState: "Tamil Nadu",
    baseLatitude: 11.0168,
    baseLongitude: 76.9558,
    maxDistanceKm: 250,
    interests: ["AI/ML", "Hackathon", "Web Development", "Cloud", "Systems"],
    department: "Computer Science",
    academicYear: "3rd Year",
    preferredTeamSize: 2,
  });
  const [interestsText, setInterestsText] = useState(
    "AI/ML, Hackathon, Web Development, Cloud, Systems"
  );
  const [syncing, setSyncing] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    const [calRes, prefRes] = await Promise.all([
      fetch("/api/calendar/status"),
      fetch("/api/preferences"),
    ]);
    if (calRes.ok) {
      const data = (await calRes.json()) as {
        oauthConfigured: boolean;
        slots: CalendarSlot[];
      };
      setOauthConfigured(data.oauthConfigured);
      setSlots(data.slots ?? []);
    }
    if (prefRes.ok) {
      const data = (await prefRes.json()) as { preferences: PreferencesDTO };
      if (data.preferences) {
        setPrefs(data.preferences);
        setInterestsText((data.preferences.interests ?? []).join(", "));
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const err = searchParams.get("error");
    const connected = searchParams.get("connected");
    if (err) setMsg({ kind: "error", text: err });
    else if (connected)
      setMsg({
        kind: "ok",
        text: `Team Member ${connected} connected successfully. Click Check Availability to scan events.`,
      });
  }, [searchParams]);

  async function handleSync() {
    setSyncing(true);
    setMsg(null);
    try {
      const res = await fetch("/api/calendar/sync", { method: "POST" });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        checkedEvents?: number;
        connectedMembers?: number;
      };
      if (!res.ok || !data.ok) {
        setMsg({ kind: "error", text: data.error || "Calendar sync failed." });
      } else {
        setMsg({
          kind: "ok",
          text: `Checked ${data.checkedEvents ?? 0} events against ${
            data.connectedMembers ?? 0
          } connected calendar(s) and updated opportunity scores.`,
        });
        await loadAll();
      }
    } finally {
      setSyncing(false);
    }
  }

  async function handleDisconnect(slot: number) {
    const res = await fetch("/api/calendar/disconnect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slot }),
    });
    if (res.ok) {
      setMsg({
        kind: "ok",
        text: `Disconnected Team Member ${slot}. Missing calendars are treated as unknown availability.`,
      });
      await loadAll();
    }
  }

  async function handleSavePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSavingPrefs(true);
    setMsg(null);
    try {
      const preset = BASE_CITY_PRESETS.find((c) => c.city === prefs.baseCity);
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...prefs,
          baseState: preset?.state ?? prefs.baseState,
          baseLatitude: preset?.lat ?? prefs.baseLatitude,
          baseLongitude: preset?.lon ?? prefs.baseLongitude,
          interests: interestsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setMsg({ kind: "error", text: data.error || "Could not save preferences." });
      } else {
        setMsg({
          kind: "ok",
          text: "Preferences saved. Distances and opportunity scores have been recalculated.",
        });
      }
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Team Calendar & Location Priority
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Connect two team members&apos; Google Calendars and set base location and eligibility
            preferences for ranking.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSync()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          <span>{syncing ? "Checking..." : "Check Availability Now"}</span>
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            msg.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      {!oauthConfigured && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">Google Calendar OAuth is not configured yet</p>
          <p className="mt-1">
            Add <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">GOOGLE_CLIENT_ID</code>,{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">GOOGLE_CLIENT_SECRET</code>,
            and <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">GOOGLE_REDIRECT_URI</code>{" "}
            in <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code> (or
            Vercel). Until then, event availability honestly displays as{" "}
            <strong>Availability unknown</strong>.
          </p>
        </div>
      )}

      {/* Two team member calendar slots */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {slots.map((slot) => (
          <div
            key={slot.memberSlot}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-indigo-700" />
                  <h2 className="text-sm font-semibold text-slate-900">{slot.memberLabel}</h2>
                </div>
                {slot.isConnected ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    Connected
                  </span>
                ) : (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">
                    Not connected
                  </span>
                )}
              </div>

              <p className="mt-2 text-xs text-slate-600">
                {slot.isConnected
                  ? slot.googleEmail || "Google Calendar linked"
                  : "Connect to detect exam conflicts and busy dates."}
              </p>
              {slot.lastSyncedAt && (
                <p className="mt-1 text-[11px] text-slate-400">
                  Last checked {new Date(slot.lastSyncedAt).toLocaleString()}
                </p>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              {slot.isConnected ? (
                <button
                  type="button"
                  onClick={() => void handleDisconnect(slot.memberSlot)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  <span>Disconnect</span>
                </button>
              ) : (
                <a
                  href={`/api/calendar/auth?slot=${slot.memberSlot}&label=${encodeURIComponent(
                    slot.memberLabel
                  )}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
                    oauthConfigured
                      ? "bg-indigo-700 text-white hover:bg-indigo-800"
                      : "pointer-events-none bg-slate-100 text-slate-400"
                  }`}
                >
                  <span>Connect Google Account</span>
                </a>
              )}
            </div>
          </div>
        ))}
      </section>

      {/* Location & Team Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <MapPin className="h-4 w-4 text-indigo-700" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Location Priority & Team Preferences
            </h2>
            <p className="text-xs text-slate-500">
              Priority tiers: Coimbatore → Tiruppur → Erode → Tamil Nadu districts → India → Online.
            </p>
          </div>
        </div>

        <form onSubmit={handleSavePreferences} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">Base location</label>
            <select
              value={prefs.baseCity}
              onChange={(e) => setPrefs({ ...prefs, baseCity: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-600"
            >
              {BASE_CITY_PRESETS.map((c) => (
                <option key={c.city} value={c.city}>
                  {c.city}, {c.state}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Preferred maximum distance (km)
            </label>
            <input
              type="number"
              min={10}
              max={3000}
              value={prefs.maxDistanceKm}
              onChange={(e) => setPrefs({ ...prefs, maxDistanceKm: Number(e.target.value) })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Department</label>
            <input
              type="text"
              value={prefs.department}
              onChange={(e) => setPrefs({ ...prefs, department: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Academic year</label>
              <input
                type="text"
                value={prefs.academicYear}
                onChange={(e) => setPrefs({ ...prefs, academicYear: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Team size</label>
              <input
                type="number"
                min={1}
                max={10}
                value={prefs.preferredTeamSize}
                onChange={(e) =>
                  setPrefs({ ...prefs, preferredTeamSize: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Interests / themes (comma-separated)
            </label>
            <input
              type="text"
              value={interestsText}
              onChange={(e) => setInterestsText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-indigo-600"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={savingPrefs}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              {savingPrefs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Save & Recalculate Scores</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

export default function CalendarPage() {
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-slate-500">Loading calendar...</div>}>
      <CalendarContent />
    </Suspense>
  );
}
