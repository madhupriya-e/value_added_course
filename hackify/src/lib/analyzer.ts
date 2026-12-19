import { Type } from "@google/genai";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { isGeminiConfigured } from "./env";
import { extractEventPageBundle } from "./extractor";
import { extractPosterTextWithGemini, generateStructuredJson } from "./gemini";
import { computeLocationMetrics } from "./location";
import { calculateOpportunityScore } from "./ranking";
import { EVENT_CATEGORIES } from "./types";
import type { ContradictionItem, ScheduleActivity } from "@/db/schema";

interface AnalyzedEventOutput {
  title: string | null;
  organizer: string | null;
  collegeOrInstitution: string | null;
  category: string;
  description: string | null;
  aiSummary: string;
  registrationOpenDate: string | null;
  registrationDeadline: string | null;
  eventStartDate: string | null;
  eventEndDate: string | null;
  reportingTime: string | null;
  totalPrizePoolText: string | null;
  totalPrizePoolInr: number | null;
  firstPrizeText: string | null;
  secondPrizeText: string | null;
  thirdPrizeText: string | null;
  specialPrizes: string[];
  certificatesInfo: string | null;
  internshipInfo: string | null;
  venue: string | null;
  fullAddress: string | null;
  city: string | null;
  state: string | null;
  mode: "online" | "offline" | "hybrid" | "unknown";
  mapsUrl: string | null;
  eligibility: string | null;
  departmentsAllowed: string[];
  academicYearsAllowed: string[];
  participationType: "individual" | "team" | "both" | "unknown";
  teamSizeMin: number | null;
  teamSizeMax: number | null;
  registrationFeeText: string | null;
  registrationFeeInr: number | null;
  isFreeRegistration: boolean | null;
  accommodationInfo: string | null;
  foodInfo: string | null;
  problemStatements: string[];
  themes: string[];
  technologies: string[];
  tracks: string[];
  rules: string[];
  judgingCriteria: string[];
  submissionRequirements: string[];
  dayWiseSchedule: {
    dayNumber: number;
    dateLabel: string | null;
    title: string | null;
    activities: ScheduleActivity[];
  }[];
  missingInformation: string[];
  contradictoryDetails: ContradictionItem[];
}

const ANALYSIS_SCHEMA: Record<string, unknown> = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, nullable: true },
    organizer: { type: Type.STRING, nullable: true },
    collegeOrInstitution: { type: Type.STRING, nullable: true },
    category: {
      type: Type.STRING,
      description: `One of: ${EVENT_CATEGORIES.join(", ")}`,
    },
    description: { type: Type.STRING, nullable: true },
    aiSummary: { type: Type.STRING },
    registrationOpenDate: { type: Type.STRING, nullable: true },
    registrationDeadline: { type: Type.STRING, nullable: true },
    eventStartDate: { type: Type.STRING, nullable: true },
    eventEndDate: { type: Type.STRING, nullable: true },
    reportingTime: { type: Type.STRING, nullable: true },
    totalPrizePoolText: { type: Type.STRING, nullable: true },
    totalPrizePoolInr: { type: Type.INTEGER, nullable: true },
    firstPrizeText: { type: Type.STRING, nullable: true },
    secondPrizeText: { type: Type.STRING, nullable: true },
    thirdPrizeText: { type: Type.STRING, nullable: true },
    specialPrizes: { type: Type.ARRAY, items: { type: Type.STRING } },
    certificatesInfo: { type: Type.STRING, nullable: true },
    internshipInfo: { type: Type.STRING, nullable: true },
    venue: { type: Type.STRING, nullable: true },
    fullAddress: { type: Type.STRING, nullable: true },
    city: { type: Type.STRING, nullable: true },
    state: { type: Type.STRING, nullable: true },
    mode: { type: Type.STRING, description: "online, offline, hybrid, or unknown" },
    mapsUrl: { type: Type.STRING, nullable: true },
    eligibility: { type: Type.STRING, nullable: true },
    departmentsAllowed: { type: Type.ARRAY, items: { type: Type.STRING } },
    academicYearsAllowed: { type: Type.ARRAY, items: { type: Type.STRING } },
    participationType: { type: Type.STRING, description: "individual, team, both, or unknown" },
    teamSizeMin: { type: Type.INTEGER, nullable: true },
    teamSizeMax: { type: Type.INTEGER, nullable: true },
    registrationFeeText: { type: Type.STRING, nullable: true },
    registrationFeeInr: { type: Type.INTEGER, nullable: true },
    isFreeRegistration: { type: Type.BOOLEAN, nullable: true },
    accommodationInfo: { type: Type.STRING, nullable: true },
    foodInfo: { type: Type.STRING, nullable: true },
    problemStatements: { type: Type.ARRAY, items: { type: Type.STRING } },
    themes: { type: Type.ARRAY, items: { type: Type.STRING } },
    technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
    tracks: { type: Type.ARRAY, items: { type: Type.STRING } },
    rules: { type: Type.ARRAY, items: { type: Type.STRING } },
    judgingCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
    submissionRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
    dayWiseSchedule: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayNumber: { type: Type.INTEGER },
          dateLabel: { type: Type.STRING, nullable: true },
          title: { type: Type.STRING, nullable: true },
          activities: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                time: { type: Type.STRING, nullable: true },
                title: { type: Type.STRING },
                type: { type: Type.STRING, nullable: true },
                description: { type: Type.STRING, nullable: true },
              },
              required: ["title"],
            },
          },
        },
        required: ["dayNumber", "activities"],
      },
    },
    missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
    contradictoryDetails: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          field: { type: Type.STRING },
          details: { type: Type.STRING },
        },
        required: ["field", "details"],
      },
    },
  },
  required: ["category", "aiSummary", "dayWiseSchedule", "missingInformation", "contradictoryDetails"],
};

export async function getOrCreatePreferences() {
  const db = getDb();
  if (!db) {
    return {
      id: "default",
      baseCity: "Coimbatore",
      baseState: "Tamil Nadu",
      baseLatitude: 11.0168,
      baseLongitude: 76.9558,
      maxDistanceKm: 250,
      interests: ["AI/ML", "Hackathon", "Web Development", "Cloud", "Systems"],
      department: "Computer Science",
      academicYear: "3rd Year",
      preferredTeamSize: 2,
    };
  }
  const existing = await db.query.userPreferences.findFirst({
    where: eq(schema.userPreferences.id, "default"),
  });
  if (existing) return existing;

  const [created] = await db
    .insert(schema.userPreferences)
    .values({ id: "default" })
    .onConflictDoNothing()
    .returning();

  return (
    created ??
    (await db.query.userPreferences.findFirst({
      where: eq(schema.userPreferences.id, "default"),
    }))!
  );
}

export async function analyzeEventById(eventId: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const db = getDb();
  if (!db) {
    return { ok: false, error: "DATABASE_URL is not configured." };
  }

  const event = await db.query.events.findFirst({
    where: eq(schema.events.id, eventId),
  });
  if (!event) {
    return { ok: false, error: "Event not found." };
  }

  const includePosters = isGeminiConfigured();
  const bundle = await extractEventPageBundle(event.originalUrl, { includePosters });

  if (bundle.fetchError && !bundle.combinedText) {
    await db
      .update(schema.events)
      .set({
        analysisStatus: "failed",
        analysisError: bundle.fetchError,
        analyzedArtifacts: bundle.artifacts,
        lastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.events.id, eventId));
    return { ok: false, error: bundle.fetchError };
  }

  if (!isGeminiConfigured()) {
    await db
      .update(schema.events)
      .set({
        title: bundle.pageTitle || event.title,
        analysisStatus: "partial",
        analysisError:
          "Page text was fetched successfully, but GEMINI_API_KEY is not configured so structured AI summarization and schedule extraction were skipped.",
        analyzedArtifacts: bundle.artifacts,
        mapsUrl: bundle.mapsUrl ?? event.mapsUrl,
        contentHash: bundle.contentHash,
        lastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.events.id, eventId));
    return {
      ok: false,
      error: "GEMINI_API_KEY is not configured. Configure it to enable full AI analysis.",
    };
  }

  // Run poster OCR via Gemini Vision where feasible
  let ocrText = "";
  const updatedArtifacts = [...bundle.artifacts];
  for (const poster of bundle.posters) {
    try {
      const text = await extractPosterTextWithGemini({
        imageBase64: poster.base64,
        mimeType: poster.mimeType,
        eventTitleHint: event.title,
      });
      if (text.length > 20) {
        ocrText += `\n\n=== Poster OCR (${poster.url}) ===\n${text}`;
        updatedArtifacts.push({ url: poster.url, kind: "poster", status: "ok" });
      }
    } catch {
      updatedArtifacts.push({
        url: poster.url,
        kind: "poster",
        status: "error",
        note: "Poster OCR failed",
      });
    }
  }

  const fullText = `${bundle.combinedText}${ocrText}`.slice(0, 44000);

  const systemInstruction = `You are a strict, factual technical event analyst.
Extract ONLY information explicitly present in the provided webpage text, JSON-LD, PDF brochures, and poster OCR.
CRITICAL RULES:
- Never invent or estimate missing dates, prize amounts, schedules, fees, venues, or eligibility criteria.
- If a value is not clearly stated, return null (or empty array []).
- For dates, prefer ISO YYYY-MM-DD format if clearly specified; otherwise keep the exact unambiguous date string.
- For totalPrizePoolInr and registrationFeeInr, return an integer only if explicitly stated in INR (₹ / Rs / INR). Do NOT convert USD unless you leave INR null and keep totalPrizePoolText as USD.
- For dayWiseSchedule, extract EVERY day mentioned (supports 1, 2, 3, 4+ days). Include session timings, workshops, presentations, final judging, prize distribution when listed.
- List key absent details (like deadline, prize pool, venue, schedule, eligibility, fee) in missingInformation.
- If two sections/PDFs/posters disagree on dates, venue, team size, or prize amount, report each disagreement in contradictoryDetails.`;

  let extracted: AnalyzedEventOutput;
  try {
    extracted = await generateStructuredJson<AnalyzedEventOutput>({
      systemInstruction,
      responseJsonSchema: ANALYSIS_SCHEMA,
      prompt: `Analyze this event page and return a complete, factual structured report.\nSource URL: ${event.originalUrl}\nExisting title hint: ${event.title}\n\nEXTRACTED CONTENT:\n${fullText}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gemini analysis failed.";
    await db
      .update(schema.events)
      .set({
        analysisStatus: "failed",
        analysisError: msg,
        analyzedArtifacts: updatedArtifacts,
        lastCheckedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.events.id, eventId));
    return { ok: false, error: msg };
  }

  const prefs = await getOrCreatePreferences();
  const normalizedCategory = EVENT_CATEGORIES.includes(
    extracted.category as (typeof EVENT_CATEGORIES)[number]
  )
    ? extracted.category
    : event.category || "other";

  const normalizedMode = ["online", "offline", "hybrid"].includes(
    (extracted.mode || "").toLowerCase()
  )
    ? extracted.mode.toLowerCase()
    : event.mode || "unknown";

  const locMetrics = computeLocationMetrics({
    baseCity: prefs.baseCity,
    baseLat: prefs.baseLatitude,
    baseLon: prefs.baseLongitude,
    mode: normalizedMode,
    city: extracted.city ?? event.city,
    state: extracted.state ?? event.state,
    venue: extracted.venue ?? event.venue,
    college: extracted.collegeOrInstitution ?? event.collegeOrInstitution,
    fullAddress: extracted.fullAddress ?? event.fullAddress,
    existingMapsUrl: extracted.mapsUrl ?? bundle.mapsUrl ?? event.mapsUrl,
  });

  // Detect deadline or venue change for notifications
  if (
    event.registrationDeadline &&
    extracted.registrationDeadline &&
    event.registrationDeadline !== extracted.registrationDeadline
  ) {
    await db
      .insert(schema.notifications)
      .values({
        eventId: event.id,
        kind: "deadline_change",
        title: `Deadline updated: ${extracted.title || event.title}`,
        message: `Registration deadline changed from ${event.registrationDeadline} to ${extracted.registrationDeadline}.`,
        dedupeKey: `deadline:${event.id}:${extracted.registrationDeadline}`,
      })
      .onConflictDoNothing();
  }
  if (event.venue && extracted.venue && event.venue !== extracted.venue) {
    await db
      .insert(schema.notifications)
      .values({
        eventId: event.id,
        kind: "venue_change",
        title: `Venue updated: ${extracted.title || event.title}`,
        message: `Venue changed from ${event.venue} to ${extracted.venue}.`,
        dedupeKey: `venue:${event.id}:${extracted.venue}`,
      })
      .onConflictDoNothing();
  }

  const nextStatus =
    (extracted.missingInformation?.length ?? 0) >= 6 ? "partial" : "analyzed";

  const ranking = calculateOpportunityScore(
    {
      title: extracted.title || event.title,
      category: normalizedCategory,
      description: extracted.description ?? event.description,
      aiSummary: extracted.aiSummary,
      themes: extracted.themes,
      technologies: extracted.technologies,
      tracks: extracted.tracks,
      eventStartDate: extracted.eventStartDate ?? event.eventStartDate,
      registrationDeadline: extracted.registrationDeadline ?? event.registrationDeadline,
      totalPrizePoolInr: extracted.totalPrizePoolInr ?? event.totalPrizePoolInr,
      certificatesInfo: extracted.certificatesInfo,
      internshipInfo: extracted.internshipInfo,
      mode: normalizedMode,
      distanceKm: locMetrics.distanceKm,
      locationPriorityTier: locMetrics.locationPriorityTier,
      eligibility: extracted.eligibility,
      departmentsAllowed: extracted.departmentsAllowed,
      academicYearsAllowed: extracted.academicYearsAllowed,
      teamSizeMin: extracted.teamSizeMin,
      teamSizeMax: extracted.teamSizeMax,
      calendarStatus: event.calendarStatus,
      analysisStatus: nextStatus,
    },
    prefs
  );

  await db
    .update(schema.events)
    .set({
      title: extracted.title || event.title,
      organizer: extracted.organizer ?? event.organizer,
      collegeOrInstitution: extracted.collegeOrInstitution ?? event.collegeOrInstitution,
      category: normalizedCategory,
      description: extracted.description ?? event.description,
      aiSummary: extracted.aiSummary,
      registrationOpenDate: extracted.registrationOpenDate ?? event.registrationOpenDate,
      registrationDeadline: extracted.registrationDeadline ?? event.registrationDeadline,
      eventStartDate: extracted.eventStartDate ?? event.eventStartDate,
      eventEndDate: extracted.eventEndDate ?? event.eventEndDate,
      reportingTime: extracted.reportingTime ?? event.reportingTime,
      totalPrizePoolText: extracted.totalPrizePoolText ?? event.totalPrizePoolText,
      totalPrizePoolInr: extracted.totalPrizePoolInr ?? event.totalPrizePoolInr,
      firstPrizeText: extracted.firstPrizeText,
      secondPrizeText: extracted.secondPrizeText,
      thirdPrizeText: extracted.thirdPrizeText,
      specialPrizes: extracted.specialPrizes ?? [],
      certificatesInfo: extracted.certificatesInfo,
      internshipInfo: extracted.internshipInfo,
      venue: extracted.venue ?? event.venue,
      fullAddress: extracted.fullAddress ?? event.fullAddress,
      city: extracted.city ?? event.city,
      state: extracted.state ?? event.state,
      mode: normalizedMode,
      mapsUrl: locMetrics.mapsUrl,
      latitude: locMetrics.latitude,
      longitude: locMetrics.longitude,
      distanceKm: locMetrics.distanceKm,
      estimatedTravelMinutes: locMetrics.estimatedTravelMinutes,
      locationPriorityTier: locMetrics.locationPriorityTier,
      eligibility: extracted.eligibility,
      departmentsAllowed: extracted.departmentsAllowed ?? [],
      academicYearsAllowed: extracted.academicYearsAllowed ?? [],
      participationType: extracted.participationType || "unknown",
      teamSizeMin: extracted.teamSizeMin,
      teamSizeMax: extracted.teamSizeMax,
      registrationFeeText: extracted.registrationFeeText,
      registrationFeeInr: extracted.registrationFeeInr,
      isFreeRegistration: extracted.isFreeRegistration,
      accommodationInfo: extracted.accommodationInfo,
      foodInfo: extracted.foodInfo,
      problemStatements: extracted.problemStatements ?? [],
      themes: extracted.themes ?? [],
      technologies: extracted.technologies ?? [],
      tracks: extracted.tracks ?? [],
      rules: extracted.rules ?? [],
      judgingCriteria: extracted.judgingCriteria ?? [],
      submissionRequirements: extracted.submissionRequirements ?? [],
      missingInformation: extracted.missingInformation ?? [],
      contradictoryDetails: extracted.contradictoryDetails ?? [],
      analyzedArtifacts: updatedArtifacts,
      analysisStatus: nextStatus,
      analysisError: null,
      lastCheckedAt: new Date(),
      opportunityScore: ranking.score,
      scoreBreakdown: ranking.breakdown,
      isHighPriority: ranking.isHighPriority,
      contentHash: bundle.contentHash,
      updatedAt: new Date(),
    })
    .where(eq(schema.events.id, eventId));

  // Replace day-wise schedule rows cleanly
  await db.delete(schema.eventDays).where(eq(schema.eventDays.eventId, eventId));
  if (extracted.dayWiseSchedule && extracted.dayWiseSchedule.length > 0) {
    await db.insert(schema.eventDays).values(
      extracted.dayWiseSchedule.map((day, idx) => ({
        eventId,
        dayNumber: day.dayNumber || idx + 1,
        dateLabel: day.dateLabel ?? null,
        title: day.title ?? null,
        activities: day.activities ?? [],
      }))
    );
  }

  return { ok: true };
}
