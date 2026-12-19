import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { runDiscovery } from "@/lib/discovery";

export const maxDuration = 60;

export async function GET() {
  const db = getDb();
  if (!db) {
    return NextResponse.json({ runs: [], configured: false });
  }
  const runs = await db
    .select()
    .from(schema.discoveryRuns)
    .orderBy(desc(schema.discoveryRuns.startedAt))
    .limit(10);

  return NextResponse.json({ runs, configured: true });
}

export async function POST() {
  const result = await runDiscovery("manual");
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
