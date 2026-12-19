import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/db";
import { getEventById, listEvents } from "@/lib/events-service";
import { interpretVoiceCommand } from "@/lib/voice-intent";

const voiceSchema = z.object({
  transcript: z.string().min(1).max(600),
  currentPath: z.string().default("/"),
  currentEventId: z.string().optional(),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        text: z.string(),
      })
    )
    .default([]),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const parsed = voiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid voice request." },
      { status: 400 }
    );
  }

  let currentEventSummary: string | undefined;
  let currentEvent = null;
  if (parsed.data.currentEventId && isDatabaseConfigured()) {
    try {
      currentEvent = await getEventById(parsed.data.currentEventId);
      if (currentEvent) {
        const scheduleSummary = (currentEvent.days ?? [])
          .map(
            (d) =>
              `Day ${d.dayNumber}${d.dateLabel ? ` (${d.dateLabel})` : ""}: ${d.activities
                .map((a) => `${a.time ?? ""} ${a.title}`.trim())
                .join("; ")}`
          )
          .join(" | ");
        currentEventSummary = [
          `Title: ${currentEvent.title}`,
          `Category: ${currentEvent.category}`,
          `Status: ${currentEvent.analysisStatus}`,
          `Summary: ${currentEvent.aiSummary ?? currentEvent.description ?? "unknown"}`,
          `Dates: ${currentEvent.eventStartDate ?? "unknown"} to ${currentEvent.eventEndDate ?? "unknown"}`,
          `Deadline: ${currentEvent.registrationDeadline ?? "unknown"}`,
          `Prize: ${currentEvent.totalPrizePoolText ?? "unknown"} (1st: ${currentEvent.firstPrizeText ?? "unknown"})`,
          `Location: ${currentEvent.venue ?? ""}, ${currentEvent.city ?? ""}, ${currentEvent.state ?? ""} (Mode: ${currentEvent.mode})`,
          `Eligibility: ${currentEvent.eligibility ?? "unknown"}; Team: ${currentEvent.teamSizeMin ?? "?"}-${currentEvent.teamSizeMax ?? "?"}; Fee: ${currentEvent.registrationFeeText ?? "unknown"}`,
          `Calendar: ${currentEvent.calendarStatus}`,
          `Schedule: ${scheduleSummary || "No verified schedule extracted yet"}`,
          `Score: ${currentEvent.opportunityScore}/100 (${currentEvent.scoreBreakdown?.summaryReason ?? ""})`,
        ].join("\n");
      }
    } catch {
      // keep undefined
    }
  }

  let topEventsPreview: string | undefined;
  if (isDatabaseConfigured()) {
    try {
      const top = (await listEvents({ sort: "score" })).slice(0, 5);
      if (top.length > 0) {
        topEventsPreview = top
          .map(
            (e, i) =>
              `${i + 1}. ${e.title} (${e.city ?? e.mode}, score ${e.opportunityScore}, calendar: ${e.calendarStatus}, prize: ${e.totalPrizePoolText ?? "unknown"})`
          )
          .join(" | ");
      }
    } catch {
      // ignore
    }
  }

  const action = await interpretVoiceCommand(parsed.data.transcript, {
    currentPath: parsed.data.currentPath,
    currentEventId: parsed.data.currentEventId,
    currentEventSummary,
    conversationHistory: parsed.data.conversationHistory,
    topEventsPreview,
  });

  // If deterministic fallback triggered an event question, populate a factual answer from DB
  if (
    action.type === "answer_event_question" &&
    currentEvent &&
    (action.spokenResponse.startsWith("Checking") ||
      action.spokenResponse.startsWith("Reading"))
  ) {
    if (action.questionTopic === "schedule") {
      if (currentEvent.days && currentEvent.days.length > 0) {
        const text = currentEvent.days
          .map(
            (d) =>
              `Day ${d.dayNumber}: ${d.activities
                .slice(0, 4)
                .map((a) => `${a.time ? `${a.time} ` : ""}${a.title}`)
                .join(", ")}`
          )
          .join(". ");
        action.spokenResponse = text;
        action.displaySummary = text;
      } else {
        action.spokenResponse =
          "No day-wise schedule has been verified yet. Try clicking Analyze Event first.";
        action.displaySummary = action.spokenResponse;
      }
    } else if (action.questionTopic === "prize") {
      action.spokenResponse = currentEvent.firstPrizeText
        ? `First prize is ${currentEvent.firstPrizeText}. Total prize pool: ${currentEvent.totalPrizePoolText ?? "not listed"}.`
        : currentEvent.totalPrizePoolText
        ? `Total prize pool is ${currentEvent.totalPrizePoolText}. Individual first prize breakdown is not listed.`
        : "Prize details are not verified yet for this event.";
      action.displaySummary = action.spokenResponse;
    } else if (action.questionTopic === "location") {
      action.spokenResponse =
        currentEvent.mode === "online"
          ? "This is an online event."
          : currentEvent.venue || currentEvent.city
          ? `It is located at ${[currentEvent.venue, currentEvent.collegeOrInstitution, currentEvent.city, currentEvent.state].filter(Boolean).join(", ")}.`
          : "The exact venue and location are not verified yet.";
      action.displaySummary = action.spokenResponse;
    } else if (action.questionTopic === "eligibility") {
      action.spokenResponse = currentEvent.eligibility
        ? `Eligibility: ${currentEvent.eligibility}. Registration fee: ${currentEvent.registrationFeeText ?? "not listed"}.`
        : "Eligibility requirements are not verified yet for this event.";
      action.displaySummary = action.spokenResponse;
    }
  }

  return NextResponse.json({ action });
}
