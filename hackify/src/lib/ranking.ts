import type { ScoreBreakdown } from "@/db/schema";

interface RankableEvent {
  title: string;
  category: string;
  description?: string | null;
  aiSummary?: string | null;
  themes?: string[] | null;
  technologies?: string[] | null;
  tracks?: string[] | null;
  eventStartDate?: string | null;
  registrationDeadline?: string | null;
  totalPrizePoolInr?: number | null;
  certificatesInfo?: string | null;
  internshipInfo?: string | null;
  mode?: string | null;
  distanceKm?: number | null;
  locationPriorityTier?: number | null;
  eligibility?: string | null;
  departmentsAllowed?: string[] | null;
  academicYearsAllowed?: string[] | null;
  teamSizeMin?: number | null;
  teamSizeMax?: number | null;
  calendarStatus?: string | null;
  analysisStatus?: string | null;
}

interface RankPreferences {
  maxDistanceKm: number;
  interests: string[];
  department: string;
  academicYear: string;
  preferredTeamSize: number;
}

function daysUntil(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const parsed = Date.parse(dateStr);
  if (Number.isNaN(parsed)) return null;
  return Math.ceil((parsed - Date.now()) / (1000 * 60 * 60 * 24));
}

export function calculateOpportunityScore(
  event: RankableEvent,
  prefs: RankPreferences
): { score: number; breakdown: ScoreBreakdown; isHighPriority: boolean } {
  // 1. Calendar availability (30%)
  let calScore = 30;
  let calReason = "Calendar availability not yet checked.";
  switch (event.calendarStatus) {
    case "both_available":
      calScore = 100;
      calReason = "Both team members are free on these dates.";
      break;
    case "partially_available":
      calScore = 60;
      calReason = "One team member is free; partial conflict detected.";
      break;
    case "conflict":
      calScore = 10;
      calReason = "Direct scheduling conflict detected on team calendar.";
      break;
    default:
      calScore = 25;
      calReason = "Availability unknown (connect Google Calendar or verify dates).";
  }

  // 2. Location convenience (25%)
  let locScore = 30;
  let locReason = "Location not yet verified.";
  const tier = event.locationPriorityTier ?? 6;
  if ((event.mode || "").toLowerCase() === "online") {
    locScore = 72;
    locReason = "Online event — no travel required.";
  } else if (event.distanceKm !== null && event.distanceKm !== undefined) {
    if (tier === 1 || event.distanceKm <= 25) {
      locScore = 100;
      locReason = `In Coimbatore priority zone (~${Math.round(event.distanceKm)} km).`;
    } else if (tier === 2 || event.distanceKm <= 65) {
      locScore = 90;
      locReason = `Tiruppur / nearby zone (~${Math.round(event.distanceKm)} km).`;
    } else if (tier === 3 || event.distanceKm <= 120) {
      locScore = 80;
      locReason = `Erode / close district (~${Math.round(event.distanceKm)} km).`;
    } else if (event.distanceKm <= prefs.maxDistanceKm) {
      locScore = 62;
      locReason = `Within ${prefs.maxDistanceKm} km limit (~${Math.round(event.distanceKm)} km).`;
    } else if (tier === 4) {
      locScore = 45;
      locReason = `Elsewhere in Tamil Nadu (~${Math.round(event.distanceKm)} km).`;
    } else {
      locScore = 25;
      locReason = `Outside preferred distance (~${Math.round(event.distanceKm)} km).`;
    }
  } else if (tier === 1) {
    locScore = 92;
    locReason = "Priority 1 location: Coimbatore.";
  } else if (tier === 2) {
    locScore = 82;
    locReason = "Priority 2 location: Tiruppur.";
  } else if (tier === 3) {
    locScore = 72;
    locReason = "Priority 3 location: Erode.";
  } else if (tier === 4) {
    locScore = 50;
    locReason = "Located in Tamil Nadu.";
  }

  // 3. Prize & benefits (15%)
  let prizeScore = 20;
  let prizeReason = "Prize pool not verified yet.";
  const inr = event.totalPrizePoolInr;
  if (typeof inr === "number" && inr > 0) {
    if (inr >= 100000) prizeScore = 100;
    else if (inr >= 50000) prizeScore = 88;
    else if (inr >= 25000) prizeScore = 74;
    else if (inr >= 10000) prizeScore = 58;
    else prizeScore = 40;
    prizeReason = `Prize pool: ₹${inr.toLocaleString("en-IN")}.`;
  } else if (event.internshipInfo || event.certificatesInfo) {
    prizeScore = 45;
    prizeReason = "Certificates or internship perks listed (cash prize unknown).";
  }

  // 4. Event relevance (15%)
  const corpus = [
    event.title,
    event.category,
    event.description ?? "",
    event.aiSummary ?? "",
    ...(event.themes ?? []),
    ...(event.technologies ?? []),
    ...(event.tracks ?? []),
  ]
    .join(" ")
    .toLowerCase();

  const matchedInterests = prefs.interests.filter((interest) =>
    corpus.includes(interest.toLowerCase())
  );
  let relScore = 35;
  let relReason = "General technical relevance.";
  if (matchedInterests.length > 0) {
    relScore = Math.min(100, 50 + matchedInterests.length * 20);
    relReason = `Matches interests: ${matchedInterests.slice(0, 3).join(", ")}.`;
  } else if (
    event.category === "hackathon" ||
    event.category === "ai_ml_competition" ||
    event.category === "technical_symposium"
  ) {
    relScore = 55;
    relReason = "Matches core hackathon/symposium focus.";
  }

  // 5. Registration deadline (10%)
  let deadlineScore = 30;
  let deadlineReason = "Registration deadline unknown.";
  const dLeft = daysUntil(event.registrationDeadline);
  if (dLeft !== null) {
    if (dLeft < 0) {
      deadlineScore = 0;
      deadlineReason = "Registration deadline has passed.";
    } else if (dLeft <= 3) {
      deadlineScore = 95;
      deadlineReason = `Closing very soon (${dLeft} day${dLeft === 1 ? "" : "s"} left).`;
    } else if (dLeft <= 10) {
      deadlineScore = 88;
      deadlineReason = `Upcoming deadline (${dLeft} days left).`;
    } else if (dLeft <= 30) {
      deadlineScore = 76;
      deadlineReason = `Comfortable window (${dLeft} days left).`;
    } else {
      deadlineScore = 60;
      deadlineReason = `Open (${dLeft} days until deadline).`;
    }
  }

  // 6. Eligibility & feasibility (5%)
  let eligScore = 40;
  let eligReason = "Eligibility details not yet confirmed.";
  if (event.analysisStatus === "analyzed" || event.analysisStatus === "partial") {
    let matches = 0;
    let checks = 0;

    if (event.departmentsAllowed && event.departmentsAllowed.length > 0) {
      checks++;
      const dept = prefs.department.toLowerCase();
      const deptOk = event.departmentsAllowed.some(
        (d) =>
          d.toLowerCase().includes("all") ||
          d.toLowerCase().includes("any") ||
          d.toLowerCase().includes(dept) ||
          dept.includes(d.toLowerCase())
      );
      if (deptOk) matches++;
    }

    if (event.academicYearsAllowed && event.academicYearsAllowed.length > 0) {
      checks++;
      const yr = prefs.academicYear.toLowerCase();
      const yrOk = event.academicYearsAllowed.some(
        (y) =>
          y.toLowerCase().includes("all") ||
          y.toLowerCase().includes("any") ||
          y.toLowerCase().includes(yr)
      );
      if (yrOk) matches++;
    }

    if (event.teamSizeMin !== null || event.teamSizeMax !== null) {
      checks++;
      const min = event.teamSizeMin ?? 1;
      const max = event.teamSizeMax ?? 10;
      if (prefs.preferredTeamSize >= min && prefs.preferredTeamSize <= max) {
        matches++;
      }
    }

    if (checks > 0) {
      eligScore = Math.round((matches / checks) * 100);
      eligReason =
        matches === checks
          ? "Eligible and fits preferred team size."
          : `${matches}/${checks} eligibility/team checks matched.`;
    } else if (event.eligibility) {
      eligScore = 65;
      eligReason = "Eligibility stated; review details to confirm.";
    }
  }

  // Weighted raw score (total weight = 100%)
  const rawScore =
    calScore * 0.3 +
    locScore * 0.25 +
    prizeScore * 0.15 +
    relScore * 0.15 +
    deadlineScore * 0.1 +
    eligScore * 0.05;

  // Honest verification factor: never award high scores to unknown/unverified events
  const knownFields = [
    event.eventStartDate,
    event.registrationDeadline,
    event.mode && event.mode !== "unknown" ? event.mode : null,
    event.totalPrizePoolInr && event.totalPrizePoolInr > 0 ? "prize" : null,
    event.eligibility,
    event.analysisStatus === "analyzed" ? "analyzed" : null,
  ].filter(Boolean).length;
  const verifiedDataRatio = Math.round((knownFields / 6) * 100) / 100;

  // If unverified (no AI page analysis yet), cap score conservatively
  let finalScore = rawScore;
  if (event.analysisStatus === "unverified" || event.analysisStatus === "failed") {
    finalScore = Math.min(rawScore * 0.65, 52);
  } else if (verifiedDataRatio < 0.5) {
    finalScore = Math.min(rawScore * 0.8, 65);
  }

  // Passed deadline sharply lowers final score
  if (dLeft !== null && dLeft < 0) {
    finalScore = Math.min(finalScore, 20);
  }

  const score = Math.round(finalScore * 10) / 10;

  const summaryParts: string[] = [];
  if (event.calendarStatus === "both_available") summaryParts.push("both team members free");
  if (event.calendarStatus === "conflict") summaryParts.push("has calendar conflict");
  if (tier <= 3) summaryParts.push("nearby priority location");
  if (typeof inr === "number" && inr >= 50000) summaryParts.push("high prize pool");
  if (event.analysisStatus !== "analyzed") summaryParts.push("needs page verification");

  const isHighPriority =
    score >= 70 &&
    event.analysisStatus === "analyzed" &&
    event.calendarStatus !== "conflict" &&
    (dLeft === null || dLeft >= 0);

  return {
    score,
    isHighPriority,
    breakdown: {
      calendarAvailability: { score: calScore, weight: 30, reason: calReason },
      locationConvenience: { score: locScore, weight: 25, reason: locReason },
      prizeAndBenefits: { score: prizeScore, weight: 15, reason: prizeReason },
      eventRelevance: { score: relScore, weight: 15, reason: relReason },
      registrationDeadline: { score: deadlineScore, weight: 10, reason: deadlineReason },
      eligibilityFeasibility: { score: eligScore, weight: 5, reason: eligReason },
      verifiedDataRatio,
      summaryReason:
        summaryParts.length > 0
          ? summaryParts.join(" · ")
          : "Based on currently verified event data.",
    },
  };
}
