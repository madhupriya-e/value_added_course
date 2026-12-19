import { Type } from "@google/genai";
import { isGeminiConfigured } from "./env";
import { generateStructuredJson } from "./gemini";
import type { EventFilterParams, VoiceAction } from "./types";

interface VoiceContext {
  currentPath: string;
  currentEventId?: string;
  currentEventSummary?: string;
  conversationHistory: { role: "user" | "assistant"; text: string }[];
  topEventsPreview?: string;
}

const VOICE_SCHEMA: Record<string, unknown> = {
  type: Type.OBJECT,
  properties: {
    type: {
      type: Type.STRING,
      description:
        "One of: navigate, filter_events, analyze_event, answer_event_question, check_calendar, recommend_events, save_event, request_calendar_add, refresh_discovery, none",
    },
    route: { type: Type.STRING, nullable: true },
    questionTopic: { type: Type.STRING, nullable: true },
    filters: {
      type: Type.OBJECT,
      nullable: true,
      properties: {
        search: { type: Type.STRING, nullable: true },
        location: { type: Type.STRING, nullable: true },
        category: { type: Type.STRING, nullable: true },
        minPrize: { type: Type.INTEGER, nullable: true },
        mode: { type: Type.STRING, nullable: true },
        freeOnly: { type: Type.BOOLEAN, nullable: true },
        calendarStatus: { type: Type.STRING, nullable: true },
        sort: { type: Type.STRING, nullable: true },
      },
    },
    requiresConfirmation: { type: Type.BOOLEAN, nullable: true },
    confirmationLabel: { type: Type.STRING, nullable: true },
    spokenResponse: { type: Type.STRING },
    displaySummary: { type: Type.STRING },
  },
  required: ["type", "spokenResponse", "displaySummary"],
};

function deterministicVoiceFallback(
  transcript: string,
  context: VoiceContext
): VoiceAction {
  const t = transcript.toLowerCase().trim();

  // Navigation
  if (t.includes("saved event") || t.includes("my saved")) {
    return {
      type: "navigate",
      route: "/saved",
      spokenResponse: "Opening your saved events.",
      displaySummary: "Navigate to Saved Events",
    };
  }
  if (t.includes("dashboard") || t.includes("go home") || t.includes("go back")) {
    return {
      type: "navigate",
      route: "/",
      spokenResponse: "Going back to the dashboard.",
      displaySummary: "Navigate to Dashboard",
    };
  }
  if (t.includes("calendar page") || t.includes("open calendar")) {
    return {
      type: "navigate",
      route: "/calendar",
      spokenResponse: "Opening team calendar and preferences.",
      displaySummary: "Navigate to Calendar & Settings",
    };
  }

  // Important action requiring confirmation
  if (t.includes("add") && t.includes("calendar")) {
    return {
      type: "request_calendar_add",
      eventId: context.currentEventId,
      requiresConfirmation: true,
      confirmationLabel: "Add this event to Google Calendar",
      spokenResponse: context.currentEventId
        ? "Please confirm on screen before I add this event to Google Calendar."
        : "Open an event details page first, then ask me to add it to Google Calendar.",
      displaySummary: "Confirmation required before adding to Google Calendar",
    };
  }

  // Calendar check
  if (
    t.includes("free on") ||
    t.includes("check calendar") ||
    t.includes("both team members") ||
    t.includes("without calendar conflict") ||
    t.includes("no conflict")
  ) {
    if (t.includes("without") || t.includes("both team") || t.includes("no conflict")) {
      return {
        type: "filter_events",
        route: "/discover",
        filters: { calendarStatus: "both_available", sort: "score" },
        spokenResponse: "Filtering for events where both team members are available.",
        displaySummary: "Filter: Both team members available",
      };
    }
    return {
      type: "check_calendar",
      spokenResponse: "Checking your team's Google Calendar availability.",
      displaySummary: "Sync & check Google Calendar availability",
    };
  }

  // Refresh discovery
  if (t.includes("refresh") || t.includes("discover new")) {
    return {
      type: "refresh_discovery",
      spokenResponse: "Starting event discovery across configured sources.",
      displaySummary: "Refresh event discovery",
    };
  }

  // Save current event
  if (t.includes("save this") && context.currentEventId) {
    return {
      type: "save_event",
      eventId: context.currentEventId,
      spokenResponse: "Saving this event to your list.",
      displaySummary: "Save current event",
    };
  }

  // Analyze current event
  if (t.includes("analyze") && context.currentEventId) {
    return {
      type: "analyze_event",
      eventId: context.currentEventId,
      spokenResponse: "Analyzing the event webpage now.",
      displaySummary: "Analyze current event webpage",
    };
  }

  // Event questions on event page
  if (context.currentEventId) {
    if (t.includes("schedule") || t.includes("three days") || t.includes("day 1") || t.includes("day 2")) {
      return {
        type: "answer_event_question",
        eventId: context.currentEventId,
        questionTopic: "schedule",
        spokenResponse: "Reading the day-wise schedule from the current event report.",
        displaySummary: "Answer schedule question",
      };
    }
    if (t.includes("prize")) {
      return {
        type: "answer_event_question",
        eventId: context.currentEventId,
        questionTopic: "prize",
        spokenResponse: "Checking the verified prize details for this event.",
        displaySummary: "Answer prize question",
      };
    }
    if (t.includes("where") || t.includes("venue") || t.includes("location")) {
      return {
        type: "answer_event_question",
        eventId: context.currentEventId,
        questionTopic: "location",
        spokenResponse: "Checking the venue and location details for this event.",
        displaySummary: "Answer location question",
      };
    }
    if (t.includes("eligib")) {
      return {
        type: "answer_event_question",
        eventId: context.currentEventId,
        questionTopic: "eligibility",
        spokenResponse: "Checking eligibility requirements for this event.",
        displaySummary: "Answer eligibility question",
      };
    }
  }

  // Recommendations
  if (
    t.includes("best for our team") ||
    t.includes("highest-priority") ||
    t.includes("highest priority") ||
    t.includes("recommend")
  ) {
    return {
      type: "recommend_events",
      route: "/discover",
      filters: { sort: "score" },
      spokenResponse: "Showing the highest-scoring opportunities based on verified data.",
      displaySummary: "Sort by highest opportunity score",
    };
  }

  // Filters & search
  const filters: EventFilterParams = {};
  let hasFilter = false;

  if (t.includes("coimbatore")) {
    filters.location = "Coimbatore";
    hasFilter = true;
  } else if (t.includes("tiruppur") && t.includes("erode")) {
    filters.search = "Tiruppur Erode";
    hasFilter = true;
  } else if (t.includes("tiruppur")) {
    filters.location = "Tiruppur";
    hasFilter = true;
  } else if (t.includes("erode")) {
    filters.location = "Erode";
    hasFilter = true;
  }

  if (t.includes("symposium")) {
    filters.category = "technical_symposium";
    hasFilter = true;
  } else if (t.includes("workshop")) {
    filters.category = "workshop";
    hasFilter = true;
  } else if (t.includes("ai") || t.includes("machine learning")) {
    filters.search = "AI";
    hasFilter = true;
  } else if (t.includes("hackathon")) {
    filters.category = "hackathon";
    hasFilter = true;
  }

  if (t.includes("offline")) {
    filters.mode = "offline";
    hasFilter = true;
  } else if (t.includes("online")) {
    filters.mode = "online";
    hasFilter = true;
  }

  if (t.includes("free")) {
    filters.freeOnly = true;
    hasFilter = true;
  }

  const prizeMatch = t.match(/(?:above|over|more than)\s*(\d[\d,]*)/);
  if (prizeMatch) {
    filters.minPrize = parseInt(prizeMatch[1].replace(/,/g, ""), 10);
    hasFilter = true;
  }

  if (t.includes("nearest") || t.includes("closest")) {
    filters.sort = "distance";
    hasFilter = true;
  } else if (t.includes("upcoming") || t.includes("deadline")) {
    filters.sort = "deadline";
    hasFilter = true;
  }

  if (hasFilter) {
    return {
      type: "filter_events",
      route: "/discover",
      filters,
      spokenResponse: `Updating event filters for: ${transcript}.`,
      displaySummary: `Filter events (${Object.entries(filters)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${k}: ${v}`)
        .join(", ")})`,
    };
  }

  return {
    type: "none",
    spokenResponse:
      "I can help discover or filter events, check calendar availability, analyze an event page, or navigate around the app. Try saying: find hackathons near Coimbatore, or go to my saved events.",
    displaySummary: "No matching command detected",
  };
}

export async function interpretVoiceCommand(
  transcript: string,
  context: VoiceContext
): Promise<VoiceAction> {
  if (!isGeminiConfigured()) {
    return deterministicVoiceFallback(transcript, context);
  }

  const historyText = context.conversationHistory
    .slice(-6)
    .map((m) => `${m.role}: ${m.text}`)
    .join("\n");

  try {
    const parsed = await generateStructuredJson<VoiceAction>({
      temperature: 0.1,
      responseJsonSchema: VOICE_SCHEMA,
      systemInstruction: `You are the voice assistant controlling Hackify, a hackathon and technical event discovery web app.
Map the user's natural language command into a concrete app action JSON.
Available routes: "/", "/discover", "/saved", "/calendar".
Event categories: hackathon, mini_symposium, technical_symposium, paper_presentation, project_presentation, coding_competition, ai_ml_competition, ideathon, workshop, technical_conference.
Modes: online, offline, hybrid.
Calendar statuses: both_available, partially_available, conflict, unknown.
Sort options: score, distance, deadline, prize, newest, date.
IMPORTANT RULES:
- Never claim an action already completed — say you are performing it or asking for confirmation.
- For adding/modifying Google Calendar events, ALWAYS set type="request_calendar_add" and requiresConfirmation=true.
- If the user is asking about the currently open event (schedule, prize, location, eligibility, summary, deadlines, rules, themes), set type="answer_event_question" and provide a concise spoken answer ONLY using the provided currentEventSummary (never invent facts; if missing, say it is not verified yet).
- Keep spokenResponse natural, concise (1–2 sentences), suitable for Text-to-Speech.`,
      prompt: `Current route: ${context.currentPath}
Current event ID: ${context.currentEventId ?? "none"}
Current event verified summary: ${context.currentEventSummary ?? "none"}
Top ranked events preview: ${context.topEventsPreview ?? "none"}
Recent conversation:
${historyText || "(none)"}

User command: "${transcript}"`,
    });

    if (parsed.type === "request_calendar_add") {
      parsed.requiresConfirmation = true;
      parsed.eventId = parsed.eventId ?? context.currentEventId;
    }
    if (
      (parsed.type === "analyze_event" ||
        parsed.type === "answer_event_question" ||
        parsed.type === "save_event") &&
      !parsed.eventId
    ) {
      parsed.eventId = context.currentEventId;
    }
    return parsed;
  } catch {
    return deterministicVoiceFallback(transcript, context);
  }
}
