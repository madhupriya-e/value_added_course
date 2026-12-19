import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { addEventToGoogleCalendar } from "@/lib/calendar";

const addSchema = z.object({
  eventId: z.string().uuid(),
  slot: z.union([z.literal(1), z.literal(2)]).default(1),
  confirmed: z.literal(true, {
    errorMap: () => ({
      message: "Explicit user confirmation is required before adding an event to Google Calendar.",
    }),
  }),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = addSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Confirmation required." },
      { status: 400 }
    );
  }

  const result = await addEventToGoogleCalendar({
    eventId: parsed.data.eventId,
    slot: parsed.data.slot,
  });

  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
