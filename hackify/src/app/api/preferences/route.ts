import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { getOrCreatePreferences } from "@/lib/analyzer";
import { recomputeAllScoresForPreferences } from "@/lib/events-service";
import { BASE_CITY_PRESETS } from "@/lib/location";

const updateSchema = z.object({
  baseCity: z.string().min(2).max(60),
  baseState: z.string().min(2).max(60).optional(),
  baseLatitude: z.number().optional(),
  baseLongitude: z.number().optional(),
  maxDistanceKm: z.number().int().min(10).max(3000),
  interests: z.array(z.string().min(1)).max(20),
  department: z.string().min(1).max(80),
  academicYear: z.string().min(1).max(40),
  preferredTeamSize: z.number().int().min(1).max(10),
});

export async function GET() {
  const prefs = await getOrCreatePreferences();
  return NextResponse.json({ preferences: prefs });
}

export async function PUT(req: NextRequest) {
  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid preferences." },
      { status: 400 }
    );
  }

  const preset = BASE_CITY_PRESETS.find(
    (c) => c.city.toLowerCase() === parsed.data.baseCity.toLowerCase()
  );

  const nextPrefs = {
    baseCity: parsed.data.baseCity,
    baseState: parsed.data.baseState ?? preset?.state ?? "Tamil Nadu",
    baseLatitude: parsed.data.baseLatitude ?? preset?.lat ?? 11.0168,
    baseLongitude: parsed.data.baseLongitude ?? preset?.lon ?? 76.9558,
    maxDistanceKm: parsed.data.maxDistanceKm,
    interests: parsed.data.interests,
    department: parsed.data.department,
    academicYear: parsed.data.academicYear,
    preferredTeamSize: parsed.data.preferredTeamSize,
  };

  await getOrCreatePreferences();
  await db
    .update(schema.userPreferences)
    .set({ ...nextPrefs, updatedAt: new Date() })
    .where(eq(schema.userPreferences.id, "default"));

  await recomputeAllScoresForPreferences(nextPrefs);

  return NextResponse.json({ ok: true, preferences: nextPrefs });
}
