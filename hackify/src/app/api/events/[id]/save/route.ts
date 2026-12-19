import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 503 }
    );
  }
  const { id } = await context.params;
  let notes: string | undefined;
  try {
    const body = (await req.json()) as { notes?: string };
    notes = body.notes;
  } catch {
    // optional body
  }

  await db
    .insert(schema.savedEvents)
    .values({ eventId: id, notes: notes ?? null })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true, saved: true });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const db = getDb();
  if (!db) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 503 }
    );
  }
  const { id } = await context.params;
  await db.delete(schema.savedEvents).where(eq(schema.savedEvents.eventId, id));
  return NextResponse.json({ ok: true, saved: false });
}
