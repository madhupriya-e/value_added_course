import { NextRequest, NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db";
import { analyzeEventById } from "@/lib/analyzer";
import { getEventById } from "@/lib/events-service";

export const maxDuration = 60;

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "DATABASE_URL is not configured." },
      { status: 503 }
    );
  }

  const { id } = await context.params;
  const result = await analyzeEventById(id);
  const event = await getEventById(id);

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error, event },
      { status: 422 }
    );
  }

  return NextResponse.json({ ok: true, event });
}
