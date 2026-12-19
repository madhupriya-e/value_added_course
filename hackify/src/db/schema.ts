import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export interface ScheduleActivity {
  time: string | null;
  title: string;
  type: string | null;
  description: string | null;
}

export interface ContradictionItem {
  field: string;
  details: string;
}

export interface SourceExtractedArtifact {
  url: string;
  kind: "page" | "pdf" | "poster";
  status: "ok" | "error";
  note?: string;
}

export interface ScoreBreakdown {
  calendarAvailability: { score: number; weight: number; reason: string };
  locationConvenience: { score: number; weight: number; reason: string };
  prizeAndBenefits: { score: number; weight: number; reason: string };
  eventRelevance: { score: number; weight: number; reason: string };
  registrationDeadline: { score: number; weight: number; reason: string };
  eligibilityFeasibility: { score: number; weight: number; reason: string };
  verifiedDataRatio: number;
  summaryReason: string;
}

export interface CalendarConflictItem {
  slot: 1 | 2;
  memberLabel: string;
  title: string;
  start: string;
  end: string;
  isExamLike: boolean;
}

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    originalUrl: text("original_url").notNull(),
    normalizedUrl: text("normalized_url").notNull(),
    sourceWebsite: text("source_website").notNull(),
    category: text("category").notNull().default("hackathon"),

    organizer: text("organizer"),
    collegeOrInstitution: text("college_or_institution"),
    description: text("description"),
    aiSummary: text("ai_summary"),

    // Dates (stored as ISO strings or YYYY-MM-DD when time unknown)
    registrationOpenDate: text("registration_open_date"),
    registrationDeadline: text("registration_deadline"),
    eventStartDate: text("event_start_date"),
    eventEndDate: text("event_end_date"),
    reportingTime: text("reporting_time"),

    // Prizes (INR numeric values when reliably known)
    totalPrizePoolText: text("total_prize_pool_text"),
    totalPrizePoolInr: integer("total_prize_pool_inr"),
    firstPrizeText: text("first_prize_text"),
    secondPrizeText: text("second_prize_text"),
    thirdPrizeText: text("third_prize_text"),
    specialPrizes: jsonb("special_prizes").$type<string[]>().default([]),
    certificatesInfo: text("certificates_info"),
    internshipInfo: text("internship_info"),

    // Location
    venue: text("venue"),
    fullAddress: text("full_address"),
    city: text("city"),
    state: text("state"),
    mode: text("mode").default("unknown"), // online | offline | hybrid | unknown
    mapsUrl: text("maps_url"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    distanceKm: doublePrecision("distance_km"),
    estimatedTravelMinutes: integer("estimated_travel_minutes"),
    locationPriorityTier: integer("location_priority_tier").default(6),

    // Participation
    eligibility: text("eligibility"),
    departmentsAllowed: jsonb("departments_allowed").$type<string[]>().default([]),
    academicYearsAllowed: jsonb("academic_years_allowed").$type<string[]>().default([]),
    participationType: text("participation_type"), // individual | team | both | unknown
    teamSizeMin: integer("team_size_min"),
    teamSizeMax: integer("team_size_max"),
    registrationFeeText: text("registration_fee_text"),
    registrationFeeInr: integer("registration_fee_inr"),
    isFreeRegistration: boolean("is_free_registration"),
    accommodationInfo: text("accommodation_info"),
    foodInfo: text("food_info"),

    // Technical details
    problemStatements: jsonb("problem_statements").$type<string[]>().default([]),
    themes: jsonb("themes").$type<string[]>().default([]),
    technologies: jsonb("technologies").$type<string[]>().default([]),
    tracks: jsonb("tracks").$type<string[]>().default([]),
    rules: jsonb("rules").$type<string[]>().default([]),
    judgingCriteria: jsonb("judging_criteria").$type<string[]>().default([]),
    submissionRequirements: jsonb("submission_requirements").$type<string[]>().default([]),

    // Analysis & verification
    missingInformation: jsonb("missing_information").$type<string[]>().default([]),
    contradictoryDetails: jsonb("contradictory_details").$type<ContradictionItem[]>().default([]),
    analyzedArtifacts: jsonb("analyzed_artifacts").$type<SourceExtractedArtifact[]>().default([]),
    analysisStatus: text("analysis_status").notNull().default("unverified"), // unverified | analyzed | partial | failed
    analysisError: text("analysis_error"),
    lastCheckedAt: timestamp("last_checked_at"),

    // Calendar availability cache
    calendarStatus: text("calendar_status").notNull().default("unknown"), // both_available | partially_available | conflict | unknown
    calendarConflicts: jsonb("calendar_conflicts").$type<CalendarConflictItem[]>().default([]),
    calendarCheckedAt: timestamp("calendar_checked_at"),

    // Opportunity ranking cache
    opportunityScore: doublePrecision("opportunity_score").notNull().default(0),
    scoreBreakdown: jsonb("score_breakdown").$type<ScoreBreakdown>(),
    isHighPriority: boolean("is_high_priority").notNull().default(false),

    // Monitoring metadata
    isNew: boolean("is_new").notNull().default(true),
    contentHash: text("content_hash"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("events_normalized_url_idx").on(table.normalizedUrl)]
);

export const eventDays = pgTable("event_days", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  dayNumber: integer("day_number").notNull(),
  dateLabel: text("date_label"),
  title: text("title"),
  activities: jsonb("activities").$type<ScheduleActivity[]>().notNull().default([]),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const userPreferences = pgTable("user_preferences", {
  id: text("id").primaryKey().default("default"),
  baseCity: text("base_city").notNull().default("Coimbatore"),
  baseState: text("base_state").notNull().default("Tamil Nadu"),
  baseLatitude: doublePrecision("base_latitude").notNull().default(11.0168),
  baseLongitude: doublePrecision("base_longitude").notNull().default(76.9558),
  maxDistanceKm: integer("max_distance_km").notNull().default(250),
  interests: jsonb("interests")
    .$type<string[]>()
    .notNull()
    .default(["AI/ML", "Hackathon", "Web Development", "Cloud", "Systems"]),
  department: text("department").notNull().default("Computer Science"),
  academicYear: text("academic_year").notNull().default("3rd Year"),
  preferredTeamSize: integer("preferred_team_size").notNull().default(2),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const savedEvents = pgTable(
  "saved_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("saved_events_event_id_idx").on(table.eventId)]
);

export const calendarConnections = pgTable(
  "calendar_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    memberSlot: integer("member_slot").notNull(), // 1 or 2
    memberLabel: text("member_label").notNull(),
    googleEmail: text("google_email"),
    calendarId: text("calendar_id").notNull().default("primary"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    expiresAt: timestamp("expires_at"),
    isConnected: boolean("is_connected").notNull().default(false),
    lastSyncedAt: timestamp("last_synced_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("calendar_connections_slot_idx").on(table.memberSlot)]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // new_event | deadline_change | venue_change | discovery_error | calendar_conflict
    title: text("title").notNull(),
    message: text("message").notNull(),
    dedupeKey: text("dedupe_key").notNull(),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("notifications_dedupe_key_idx").on(table.dedupeKey)]
);

export interface DiscoverySourceResult {
  source: string;
  url: string;
  status: "ok" | "blocked" | "error" | "skipped";
  discoveredCount: number;
  newCount: number;
  updatedCount: number;
  message?: string;
}

export const discoveryRuns = pgTable("discovery_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  trigger: text("trigger").notNull().default("manual"), // manual | cron
  status: text("status").notNull().default("completed"),
  totalDiscovered: integer("total_discovered").notNull().default(0),
  totalNew: integer("total_new").notNull().default(0),
  totalUpdated: integer("total_updated").notNull().default(0),
  sourceResults: jsonb("source_results").$type<DiscoverySourceResult[]>().notNull().default([]),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});
