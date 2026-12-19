import { NextResponse } from "next/server";
import { syncCalendarAvailabilityForAllEvents } from "@/lib/calendar";

export async function POST() {
  try {
    const result = await syncCalendarAvailabilityForAllEvents();
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Calendar sync failed." },
      { status: 500 }
    );
  }
}
