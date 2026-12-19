import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { EventDTO, EventFilterParams, PreferencesDTO } from "./types";
import { getOrCreatePreferences } from "./analyzer";
import { computeLocationMetrics } from "./location";
import { calculateOpportunityScore } from "./ranking";
import { assertSafeExternalUrl, getSourceDomainLabel, normalizeEventUrl } from "./url-guard";

function mapEventRow(
  row: typeof schema.events.$inferSelect,
  savedSet: Set<string>,
  days?: (typeof schema.eventDays.$inferSelect)[]
): EventDTO {
  return {
    id: row.id,
    title: row.title,
    originalUrl: row.originalUrl,
    sourceWebsite: row.sourceWebsite,
    category: row.category,
    organizer: row.organizer,
    collegeOrInstitution: row.collegeOrInstitution,
    description: row.description,
    aiSummary: row.aiSummary,
    registrationOpenDate: row.registrationOpenDate,
    registrationDeadline: row.registrationDeadline,
    eventStartDate: row.eventStartDate,
    eventEndDate: row.eventEndDate,
    reportingTime: row.reportingTime,
    totalPrizePoolText: row.totalPrizePoolText,
    totalPrizePoolInr: row.totalPrizePoolInr,
    firstPrizeText: row.firstPrizeText,
    secondPrizeText: row.secondPrizeText,
    thirdPrizeText: row.thirdPrizeText,
    specialPrizes: row.specialPrizes ?? [],
    certificatesInfo: row.certificatesInfo,
    internshipInfo: row.internshipInfo,
    venue: row.venue,
    fullAddress: row.fullAddress,
    city: row.city,
    state: row.state,
    mode: row.mode ?? "unknown",
    mapsUrl: row.mapsUrl,
    latitude: row.latitude,
    longitude: row.longitude,
    distanceKm: row.distanceKm,
    estimatedTravelMinutes: row.estimatedTravelMinutes,
    locationPriorityTier: row.locationPriorityTier ?? 6,
    eligibility: row.eligibility,
    departmentsAllowed: row.departmentsAllowed ?? [],
    academicYearsAllowed: row.academicYearsAllowed ?? [],
    participationType: row.participationType,
    teamSizeMin: row.teamSizeMin,
    teamSizeMax: row.teamSizeMax,
    registrationFeeText: row.registrationFeeText,
    registrationFeeInr: row.registrationFeeInr,
    isFreeRegistration: row.isFreeRegistration,
    accommodationInfo: row.accommodationInfo,
    foodInfo: row.foodInfo,
    problemStatements: row.problemStatements ?? [],
    themes: row.themes ?? [],
    technologies: row.technologies ?? [],
    tracks: row.tracks ?? [],
    rules: row.rules ?? [],
    judgingCriteria: row.judgingCriteria ?? [],
    submissionRequirements: row.submissionRequirements ?? [],
    missingInformation: row.missingInformation ?? [],
    contradictoryDetails: row.contradictoryDetails ?? [],
    analyzedArtifacts: row.analyzedArtifacts ?? [],
    analysisStatus: row.analysisStatus,
    analysisError: row.analysisError,
    lastCheckedAt: row.lastCheckedAt ? row.lastCheckedAt.toISOString() : null,
    calendarStatus: (row.calendarStatus as EventDTO["calendarStatus"]) || "unknown",
    calendarConflicts: row.calendarConflicts ?? [],
    calendarCheckedAt: row.calendarCheckedAt ? row.calendarCheckedAt.toISOString() : null,
    opportunityScore: row.opportunityScore,
    scoreBreakdown: row.scoreBreakdown ?? null,
    isHighPriority: row.isHighPriority,
    isNew: row.isNew,
    isSaved: savedSet.has(row.id),
    days: days?.map((d) => ({
      id: d.id,
      dayNumber: d.dayNumber,
      dateLabel: d.dateLabel,
      title: d.title,
      activities: d.activities ?? [],
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listEvents(filters: EventFilterParams = {}): Promise<EventDTO[]> {
  const db = getDb();
  if (!db) return [];

  const [rows, savedRows] = await Promise.all([
    db.select().from(schema.events),
    db.select().from(schema.savedEvents),
  ]);

  const savedSet = new Set(savedRows.map((s) => s.eventId));
  let items = rows.map((r) => mapEventRow(r, savedSet));

  if (filters.savedOnly) {
    items = items.filter((e) => e.isSaved);
  }
  if (filters.search?.trim()) {
    const tokens = filters.search
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    items = items.filter((e) => {
      const hay = [
        e.title,
        e.description,
        e.aiSummary,
        e.organizer,
        e.collegeOrInstitution,
        e.city,
        e.venue,
        e.sourceWebsite,
        e.category,
        ...e.themes,
        ...e.technologies,
        ...e.tracks,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
  }
  if (filters.location?.trim()) {
    const loc = filters.location.toLowerCase();
    items = items.filter((e) => {
      const hay = `${e.city ?? ""} ${e.state ?? ""} ${e.venue ?? ""} ${e.collegeOrInstitution ?? ""}`.toLowerCase();
      return hay.includes(loc);
    });
  }
  if (filters.category?.trim() && filters.category !== "all") {
    items = items.filter((e) => e.category === filters.category);
  }
  if (filters.mode?.trim() && filters.mode !== "all") {
    items = items.filter((e) => e.mode === filters.mode);
  }
  if (typeof filters.minPrize === "number" && filters.minPrize > 0) {
    items = items.filter((e) => (e.totalPrizePoolInr ?? 0) >= filters.minPrize!);
  }
  if (filters.freeOnly) {
    items = items.filter((e) => e.isFreeRegistration === true);
  }
  if (typeof filters.maxDistanceKm === "number" && filters.maxDistanceKm > 0) {
    items = items.filter(
      (e) =>
        e.mode === "online" ||
        (e.distanceKm !== null && e.distanceKm <= filters.maxDistanceKm!)
    );
  }
  if (filters.calendarStatus?.trim() && filters.calendarStatus !== "all") {
    items = items.filter((e) => e.calendarStatus === filters.calendarStatus);
  }
  if (filters.registrationStatus?.trim() && filters.registrationStatus !== "all") {
    const now = Date.now();
    items = items.filter((e) => {
      if (!e.registrationDeadline) return filters.registrationStatus === "unknown";
      const d = Date.parse(e.registrationDeadline);
      if (Number.isNaN(d)) return filters.registrationStatus === "unknown";
      const daysLeft = Math.ceil((d - now) / (1000 * 60 * 60 * 24));
      if (filters.registrationStatus === "open") return daysLeft >= 0;
      if (filters.registrationStatus === "closing_soon")
        return daysLeft >= 0 && daysLeft <= 7;
      if (filters.registrationStatus === "closed") return daysLeft < 0;
      return true;
    });
  }
  if (filters.dateFrom) {
    const fromMs = Date.parse(filters.dateFrom);
    if (!Number.isNaN(fromMs)) {
      items = items.filter(
        (e) => e.eventStartDate && Date.parse(e.eventStartDate) >= fromMs
      );
    }
  }
  if (filters.dateTo) {
    const toMs = Date.parse(filters.dateTo);
    if (!Number.isNaN(toMs)) {
      items = items.filter(
        (e) => e.eventStartDate && Date.parse(e.eventStartDate) <= toMs
      );
    }
  }

  const sort = filters.sort ?? "score";
  items.sort((a, b) => {
    switch (sort) {
      case "distance": {
        if (a.locationPriorityTier !== b.locationPriorityTier) {
          return a.locationPriorityTier - b.locationPriorityTier;
        }
        return (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999);
      }
      case "deadline": {
        const da = a.registrationDeadline ? Date.parse(a.registrationDeadline) : Infinity;
        const db = b.registrationDeadline ? Date.parse(b.registrationDeadline) : Infinity;
        return (Number.isNaN(da) ? Infinity : da) - (Number.isNaN(db) ? Infinity : db);
      }
      case "prize":
        return (b.totalPrizePoolInr ?? -1) - (a.totalPrizePoolInr ?? -1);
      case "newest":
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      case "date": {
        const da = a.eventStartDate ? Date.parse(a.eventStartDate) : Infinity;
        const db = b.eventStartDate ? Date.parse(b.eventStartDate) : Infinity;
        return (Number.isNaN(da) ? Infinity : da) - (Number.isNaN(db) ? Infinity : db);
      }
      default:
        return b.opportunityScore - a.opportunityScore;
    }
  });

  return items;
}

export async function getEventById(id: string): Promise<EventDTO | null> {
  const db = getDb();
  if (!db) return null;

  const row = await db.query.events.findFirst({
    where: eq(schema.events.id, id),
  });
  if (!row) return null;

  const [days, saved] = await Promise.all([
    db
      .select()
      .from(schema.eventDays)
      .where(eq(schema.eventDays.eventId, id))
      .orderBy(asc(schema.eventDays.dayNumber)),
    db.query.savedEvents.findFirst({
      where: eq(schema.savedEvents.eventId, id),
    }),
  ]);

  return mapEventRow(row, new Set(saved ? [id] : []), days);
}

export async function createEventFromUrl(input: {
  url: string;
  title?: string;
  category?: string;
}): Promise<{ event: EventDTO; created: boolean }> {
  const db = getDb();
  if (!db) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const parsedUrl = await assertSafeExternalUrl(input.url);
  const normalizedUrl = normalizeEventUrl(parsedUrl.toString());

  const existing = await db.query.events.findFirst({
    where: eq(schema.events.normalizedUrl, normalizedUrl),
  });
  if (existing) {
    const saved = await db.query.savedEvents.findFirst({
      where: eq(schema.savedEvents.eventId, existing.id),
    });
    return {
      event: mapEventRow(existing, new Set(saved ? [existing.id] : [])),
      created: false,
    };
  }

  const prefs = await getOrCreatePreferences();
  const sourceWebsite = getSourceDomainLabel(normalizedUrl);
  const fallbackTitle =
    input.title?.trim() ||
    `${sourceWebsite} Event (${parsedUrl.pathname.split("/").filter(Boolean).pop() || "submission"})`;

  const ranking = calculateOpportunityScore(
    {
      title: fallbackTitle,
      category: input.category || "hackathon",
      mode: "unknown",
      calendarStatus: "unknown",
      analysisStatus: "unverified",
    },
    prefs
  );

  const [inserted] = await db
    .insert(schema.events)
    .values({
      title: fallbackTitle,
      originalUrl: parsedUrl.toString(),
      normalizedUrl,
      sourceWebsite,
      category: input.category || "hackathon",
      analysisStatus: "unverified",
      calendarStatus: "unknown",
      opportunityScore: ranking.score,
      scoreBreakdown: ranking.breakdown,
      isHighPriority: ranking.isHighPriority,
      isNew: true,
    })
    .returning();

  return { event: mapEventRow(inserted, new Set()), created: true };
}

export async function recomputeAllScoresForPreferences(prefs: PreferencesDTO) {
  const db = getDb();
  if (!db) return;

  const all = await db.select().from(schema.events);
  for (const ev of all) {
    const loc = computeLocationMetrics({
      baseCity: prefs.baseCity,
      baseLat: prefs.baseLatitude,
      baseLon: prefs.baseLongitude,
      mode: ev.mode,
      city: ev.city,
      state: ev.state,
      venue: ev.venue,
      college: ev.collegeOrInstitution,
      fullAddress: ev.fullAddress,
      existingMapsUrl: ev.mapsUrl,
    });
    const ranking = calculateOpportunityScore(
      {
        ...ev,
        distanceKm: loc.distanceKm,
        locationPriorityTier: loc.locationPriorityTier,
      },
      prefs
    );
    await db
      .update(schema.events)
      .set({
        latitude: loc.latitude,
        longitude: loc.longitude,
        distanceKm: loc.distanceKm,
        estimatedTravelMinutes: loc.estimatedTravelMinutes,
        locationPriorityTier: loc.locationPriorityTier,
        mapsUrl: loc.mapsUrl,
        opportunityScore: ranking.score,
        scoreBreakdown: ranking.breakdown,
        isHighPriority: ranking.isHighPriority,
        updatedAt: new Date(),
      })
      .where(eq(schema.events.id, ev.id));
  }
}
