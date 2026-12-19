import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function GET() {
  const db = getDb();
  if (!db) {
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }

  const rows = await db
    .select()
    .from(schema.notifications)
    .orderBy(desc(schema.notifications.createdAt))
    .limit(30);

  return NextResponse.json({
    notifications: rows,
    unreadCount: rows.filter((r) => !r.isRead).length,
  });
}

export async function PATCH(req: NextRequest) {
  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: "DATABASE_URL is not configured." }, { status: 503 });
  }

  let body: { id?: string; markAllRead?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    body = { markAllRead: true };
  }

  if (body.markAllRead) {
    await db.update(schema.notifications).set({ isRead: true });
  } else if (body.id) {
    await db
      .update(schema.notifications)
      .set({ isRead: true })
      .where(eq(schema.notifications.id, body.id));
  }

  return NextResponse.json({ ok: true });
}
