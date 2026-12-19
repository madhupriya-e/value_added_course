import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/db";
import { analyzeEventById } from "@/lib/analyzer";
import { createEventFromUrl, listEvents } from "@/lib/events-service";
import type { EventFilterParams } from "@/lib/types";

const createSchema = z.object({
  url: z.string().url("Please provide a valid http/https event URL."),
  title: z.string().max(180).optional(),
  category: z.string().optional(),
  analyzeNow: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { events: [], configured: false, error: "DATABASE_URL is not configured." },
      { status: 200 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const minPrizeRaw = sp.get("minPrize");
  const maxDistRaw = sp.get("maxDistanceKm");

  const filters: EventFilterParams = {
    search: sp.get("search") || undefined,
    location: sp.get("location") || undefined,
    category: sp.get("category") || undefined,
    minPrize: minPrizeRaw ? Number(minPrizeRaw) : undefined,
    mode: sp.get("mode") || undefined,
    freeOnly: sp.get("freeOnly") === "true",
    maxDistanceKm: maxDistRaw ? Number(maxDistRaw) : undefined,
    calendarStatus: sp.get("calendarStatus") || undefined,
    registrationStatus: sp.get("registrationStatus") || undefined,
    dateFrom: sp.get("dateFrom") || undefined,
    dateTo: sp.get("dateTo") || undefined,
    savedOnly: sp.get("savedOnly") === "true",
    sort: (sp.get("sort") as EventFilterParams["sort"]) || "score",
  };

  try {
    const events = await listEvents(filters);
    return NextResponse.json({ events, configured: true });
  } catch (err) {
    return NextResponse.json(
      {
        events: [],
        configured: true,
        error: err instanceof Error ? err.message : "Failed to load events.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured. Add a Neon PostgreSQL connection string first." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid event URL submission." },
      { status: 400 }
    );
  }

  try {
    const { event, created } = await createEventFromUrl({
      url: parsed.data.url,
      title: parsed.data.title,
      category: parsed.data.category,
    });

    let analysisResult: { ok: boolean; error?: string } | null = null;
    if (parsed.data.analyzeNow) {
      analysisResult = await analyzeEventById(event.id);
    }

    return NextResponse.json(
      { eventId: event.id, event, created, analysisResult },
      { status: created ? 201 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save event URL." },
      { status: 400 }
    );
  }
}
