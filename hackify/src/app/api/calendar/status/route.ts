import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isGoogleOAuthConfigured } from "@/lib/env";

export async function GET() {
  const oauthConfigured = isGoogleOAuthConfigured();
  const db = getDb();

  if (!db) {
    return NextResponse.json({
      oauthConfigured,
      databaseConfigured: false,
      slots: [
        { memberSlot: 1, memberLabel: "Team Member 1", isConnected: false, googleEmail: null, lastSyncedAt: null },
        { memberSlot: 2, memberLabel: "Team Member 2", isConnected: false, googleEmail: null, lastSyncedAt: null },
      ],
    });
  }

  const rows = await db
    .select({
      memberSlot: schema.calendarConnections.memberSlot,
      memberLabel: schema.calendarConnections.memberLabel,
      googleEmail: schema.calendarConnections.googleEmail,
      isConnected: schema.calendarConnections.isConnected,
      lastSyncedAt: schema.calendarConnections.lastSyncedAt,
    })
    .from(schema.calendarConnections)
    .orderBy(asc(schema.calendarConnections.memberSlot));

  const bySlot = new Map(rows.map((r) => [r.memberSlot, r]));
  const slots = [1, 2].map((slot) => {
    const existing = bySlot.get(slot);
    return (
      existing ?? {
        memberSlot: slot,
        memberLabel: `Team Member ${slot}`,
        googleEmail: null,
        isConnected: false,
        lastSyncedAt: null,
      }
    );
  });

  return NextResponse.json({
    oauthConfigured,
    databaseConfigured: true,
    slots,
  });
}
