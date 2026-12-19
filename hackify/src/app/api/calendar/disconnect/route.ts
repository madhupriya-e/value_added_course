import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";

const disconnectSchema = z.object({
  slot: z.union([z.literal(1), z.literal(2)]),
});

export async function POST(req: NextRequest) {
  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: "DATABASE_URL is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = disconnectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Slot must be 1 or 2." }, { status: 400 });
  }

  await db
    .update(schema.calendarConnections)
    .set({
      isConnected: false,
      googleEmail: null,
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(schema.calendarConnections.memberSlot, parsed.data.slot));

  // If no members remain connected, reset calendar status to unknown (never assume free!)
  const remaining = await db.query.calendarConnections.findMany();
  if (!remaining.some((c) => c.isConnected)) {
    await db
      .update(schema.events)
      .set({ calendarStatus: "unknown", calendarConflicts: [], calendarCheckedAt: null });
  }

  return NextResponse.json({ ok: true });
}
