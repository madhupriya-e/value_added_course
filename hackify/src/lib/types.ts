import type {
  CalendarConflictItem,
  ContradictionItem,
  DiscoverySourceResult,
  ScheduleActivity,
  ScoreBreakdown,
  SourceExtractedArtifact,
} from "@/db/schema";

export const EVENT_CATEGORIES = [
  "hackathon",
  "mini_symposium",
  "technical_symposium",
  "paper_presentation",
  "project_presentation",
  "coding_competition",
  "ai_ml_competition",
  "ideathon",
  "workshop",
  "technical_conference",
  "other",
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<string, string> = {
  hackathon: "Hackathon",
  mini_symposium: "Mini Symposium",
  technical_symposium: "Technical Symposium",
  paper_presentation: "Paper Presentation",
  project_presentation: "Project Presentation",
  coding_competition: "Coding Competition",
  ai_ml_competition: "AI/ML Competition",
  ideathon: "Ideathon",
  workshop: "Workshop",
  technical_conference: "Technical Conference",
  other: "Other Tech Event",
};

export type CalendarStatus =
  | "both_available"
  | "partially_available"
  | "conflict"
  | "unknown";

export const CALENDAR_STATUS_LABELS: Record<CalendarStatus, string> = {
  both_available: "Both available",
  partially_available: "Partially available",
  conflict: "Scheduling conflict",
  unknown: "Availability unknown",
};

export interface EventDayDTO {
  id: string;
  dayNumber: number;
  dateLabel: string | null;
  title: string | null;
  activities: ScheduleActivity[];
}

export interface EventDTO {
  id: string;
  title: string;
  originalUrl: string;
  sourceWebsite: string;
  category: string;
  organizer: string | null;
  collegeOrInstitution: string | null;
  description: string | null;
  aiSummary: string | null;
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
  mode: string;
  mapsUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  estimatedTravelMinutes: number | null;
  locationPriorityTier: number;
  eligibility: string | null;
  departmentsAllowed: string[];
  academicYearsAllowed: string[];
  participationType: string | null;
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
  missingInformation: string[];
  contradictoryDetails: ContradictionItem[];
  analyzedArtifacts: SourceExtractedArtifact[];
  analysisStatus: string;
  analysisError: string | null;
  lastCheckedAt: string | null;
  calendarStatus: CalendarStatus;
  calendarConflicts: CalendarConflictItem[];
  calendarCheckedAt: string | null;
  opportunityScore: number;
  scoreBreakdown: ScoreBreakdown | null;
  isHighPriority: boolean;
  isNew: boolean;
  isSaved: boolean;
  days?: EventDayDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface EventFilterParams {
  search?: string;
  location?: string;
  category?: string;
  minPrize?: number;
  mode?: string; // online | offline | hybrid
  freeOnly?: boolean;
  maxDistanceKm?: number;
  calendarStatus?: string;
  registrationStatus?: string; // open | closing_soon | closed | unknown
  dateFrom?: string;
  dateTo?: string;
  savedOnly?: boolean;
  sort?: "score" | "distance" | "deadline" | "prize" | "newest" | "date";
}

export interface VoiceAction {
  type:
    | "navigate"
    | "filter_events"
    | "analyze_event"
    | "answer_event_question"
    | "check_calendar"
    | "recommend_events"
    | "save_event"
    | "request_calendar_add"
    | "refresh_discovery"
    | "none";
  route?: "/" | "/discover" | "/saved" | "/calendar" | string;
  eventId?: string;
  filters?: EventFilterParams;
  questionTopic?:
    | "schedule"
    | "prize"
    | "location"
    | "eligibility"
    | "summary"
    | "deadlines"
    | "rules"
    | "themes"
    | "recommendation"
    | "general";
  requiresConfirmation?: boolean;
  confirmationLabel?: string;
  spokenResponse: string;
  displaySummary: string;
}

export interface DiscoveryRunDTO {
  id: string;
  trigger: string;
  status: string;
  totalDiscovered: number;
  totalNew: number;
  totalUpdated: number;
  sourceResults: DiscoverySourceResult[];
  startedAt: string;
  completedAt: string | null;
}

export interface PreferencesDTO {
  baseCity: string;
  baseState: string;
  baseLatitude: number;
  baseLongitude: number;
  maxDistanceKm: number;
  interests: string[];
  department: string;
  academicYear: string;
  preferredTeamSize: number;
}
