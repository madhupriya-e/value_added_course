import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { CalendarConflictItem } from "@/db/schema";
import { getGoogleRedirectUri, isGoogleOAuthConfigured } from "./env";
import { getOrCreatePreferences } from "./analyzer";
import { calculateOpportunityScore } from "./ranking";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";

const EXAM_KEYWORDS =
  /\b(exam|examination|midterm|mid-term|end sem|semester|internal|cia|viva|lab test|assessment|quiz|model exam)\b/i;

export function buildGoogleOAuthUrl(state: string): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: getGoogleRedirectUri(),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: [
      "https://www.googleapis.com/auth/calendar.readonly",
      "https://www.googleapis.com/auth/calendar.events",
      "https://www.googleapis.com/auth/userinfo.email",
    ].join(" "),
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(code: string): Promise<{
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date;
  email: string | null;
}> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: getGoogleRedirectUri(),
      grant_type: "authorization_code",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google OAuth token exchange failed: ${errText}`);
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  let email: string | null = null;
  try {
    const userRes = await fetch(GOOGLE_USERINFO_URL, {
      headers: { Authorization: `Bearer ${data.access_token}` },
    });
    if (userRes.ok) {
      const userJson = (await userRes.json()) as { email?: string };
      email = userJson.email ?? null;
    }
  } catch {
    // non-fatal
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    expiresAt: new Date(Date.now() + (data.expires_in - 60) * 1000),
    email,
  };
}

async function getValidAccessToken(conn: typeof schema.calendarConnections.$inferSelect): Promise<string> {
  if (
    conn.accessToken &&
    conn.expiresAt &&
    conn.expiresAt.getTime() > Date.now() + 60_000
  ) {
    return conn.accessToken;
  }

  if (!conn.refreshToken) {
    throw new Error(`Reconnect Google Calendar for ${conn.memberLabel} (missing refresh token).`);
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: conn.refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    throw new Error(`Failed to refresh Google token for ${conn.memberLabel}.`);
  }

  const data = (await res.json()) as { access_token: string; expires_in: number };
  const expiresAt = new Date(Date.now() + (data.expires_in - 60) * 1000);

  const db = getDb();
  if (db) {
    await db
      .update(schema.calendarConnections)
      .set({ accessToken: data.access_token, expiresAt, updatedAt: new Date() })
      .where(eq(schema.calendarConnections.id, conn.id));
  }

  return data.access_token;
}

interface GoogleCalEvent {
  id: string;
  summary?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

async function fetchEventsInRange(
  accessToken: string,
  calendarId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<GoogleCalEvent[]> {
  const params = new URLSearchParams({
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "100",
  });
  const res = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    throw new Error(`Google Calendar API error (HTTP ${res.status}).`);
  }
  const json = (await res.json()) as { items?: GoogleCalEvent[] };
  return (json.items ?? []).filter((e) => e.status !== "cancelled");
}

function parseEventWindow(startStr?: string | null, endStr?: string | null): {
  start: Date;
  end: Date;
} | null {
  if (!startStr) return null;
  const startMs = Date.parse(startStr);
  if (Number.isNaN(startMs)) return null;
  const start = new Date(startMs);
  if (endStr) {
    const endMs = Date.parse(endStr);
    if (!Number.isNaN(endMs) && endMs >= startMs) {
      return { start, end: new Date(endMs + 24 * 60 * 60 * 1000 - 1000) };
    }
  }
  return { start, end: new Date(startMs + 24 * 60 * 60 * 1000 - 1000) };
}

export async function syncCalendarAvailabilityForAllEvents(): Promise<{
  ok: boolean;
  error?: string;
  checkedEvents: number;
  connectedMembers: number;
}> {
  const db = getDb();
  if (!db) {
    return { ok: false, error: "DATABASE_URL is not configured.", checkedEvents: 0, connectedMembers: 0 };
  }
  if (!isGoogleOAuthConfigured()) {
    return {
      ok: false,
      error: "Google Calendar OAuth is not configured on the server.",
      checkedEvents: 0,
      connectedMembers: 0,
    };
  }

  const connections = await db.query.calendarConnections.findMany();
  const active = connections.filter((c) => c.isConnected);
  if (active.length === 0) {
    return {
      ok: false,
      error: "No team member calendars are connected yet.",
      checkedEvents: 0,
      connectedMembers: 0,
    };
  }

  const now = new Date();
  const sixMonthsLater = new Date(Date.now() + 180 * 24 * 60 * 60 * 1000);

  const memberEvents = new Map<
    number,
    { label: string; events: GoogleCalEvent[] }
  >();

  for (const conn of active) {
    const token = await getValidAccessToken(conn);
    const items = await fetchEventsInRange(
      token,
      conn.calendarId,
      now.toISOString(),
      sixMonthsLater.toISOString()
    );
    memberEvents.set(conn.memberSlot, { label: conn.memberLabel, events: items });
    await db
      .update(schema.calendarConnections)
      .set({ lastSyncedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.calendarConnections.id, conn.id));
  }

  const prefs = await getOrCreatePreferences();
  const allEvents = await db.select().from(schema.events);
  let checkedCount = 0;

  for (const ev of allEvents) {
    const win = parseEventWindow(ev.eventStartDate, ev.eventEndDate);
    if (!win) {
      // Never assume missing event dates mean free
      await db
        .update(schema.events)
        .set({
          calendarStatus: "unknown",
          calendarConflicts: [],
          calendarCheckedAt: new Date(),
        })
        .where(eq(schema.events.id, ev.id));
      continue;
    }

    const conflicts: CalendarConflictItem[] = [];
    const busySlots = new Set<number>();

    for (const [slot, info] of memberEvents.entries()) {
      for (const calEv of info.events) {
        const cStartStr = calEv.start?.dateTime || calEv.start?.date;
        const cEndStr = calEv.end?.dateTime || calEv.end?.date;
        if (!cStartStr || !cEndStr) continue;
        const cStart = new Date(cStartStr);
        const cEnd = new Date(cEndStr);
        if (cStart < win.end && cEnd > win.start) {
          busySlots.add(slot as 1 | 2);
          const title = calEv.summary || "Busy event";
          conflicts.push({
            slot: slot as 1 | 2,
            memberLabel: info.label,
            title,
            start: cStartStr,
            end: cEndStr,
            isExamLike: EXAM_KEYWORDS.test(title),
          });
        }
      }
    }

    let status: "both_available" | "partially_available" | "conflict" | "unknown";
    if (active.length === 2) {
      if (busySlots.size === 0) status = "both_available";
      else if (busySlots.size === 1) status = "partially_available";
      else status = "conflict";
    } else {
      // Only 1 member connected: cannot claim "both available"
      status = busySlots.size === 0 ? "partially_available" : "conflict";
    }

    const ranking = calculateOpportunityScore(
      { ...ev, calendarStatus: status },
      prefs
    );

    await db
      .update(schema.events)
      .set({
        calendarStatus: status,
        calendarConflicts: conflicts,
        calendarCheckedAt: new Date(),
        opportunityScore: ranking.score,
        scoreBreakdown: ranking.breakdown,
        isHighPriority: ranking.isHighPriority,
        updatedAt: new Date(),
      })
      .where(eq(schema.events.id, ev.id));

    checkedCount++;
  }

  return {
    ok: true,
    checkedEvents: checkedCount,
    connectedMembers: active.length,
  };
}

export async function addEventToGoogleCalendar(params: {
  eventId: string;
  slot: 1 | 2;
}): Promise<{ ok: boolean; htmlLink?: string; error?: string }> {
  const db = getDb();
  if (!db) return { ok: false, error: "DATABASE_URL is not configured." };
  if (!isGoogleOAuthConfigured()) {
    return { ok: false, error: "Google Calendar OAuth is not configured." };
  }

  const event = await db.query.events.findFirst({
    where: eq(schema.events.id, params.eventId),
  });
  if (!event) return { ok: false, error: "Event not found." };
  if (!event.eventStartDate) {
    return { ok: false, error: "This event has no verified start date to add to Google Calendar." };
  }

  const conn = await db.query.calendarConnections.findFirst({
    where: eq(schema.calendarConnections.memberSlot, params.slot),
  });
  if (!conn || !conn.isConnected) {
    return { ok: false, error: `Member ${params.slot}'s Google Calendar is not connected.` };
  }

  const token = await getValidAccessToken(conn);
  const startDateOnly = event.eventStartDate.slice(0, 10);
  const endDateBase = event.eventEndDate ? event.eventEndDate.slice(0, 10) : startDateOnly;
  const endExclusive = new Date(Date.parse(endDateBase) + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  const res = await fetch(
    `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(conn.calendarId)}/events`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        summary: event.title,
        location: [event.venue, event.collegeOrInstitution, event.city, event.state]
          .filter(Boolean)
          .join(", "),
        description: `${event.aiSummary || event.description || ""}\n\nSource: ${event.originalUrl}`,
        start: { date: startDateOnly },
        end: { date: endExclusive },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    return { ok: false, error: `Google Calendar refused event creation: ${errText}` };
  }

  const created = (await res.json()) as { htmlLink?: string };
  return { ok: true, htmlLink: created.htmlLink };
}
