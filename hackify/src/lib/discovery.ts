import * as cheerio from "cheerio";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { DiscoverySourceResult } from "@/db/schema";
import { getCustomDiscoveryUrls } from "./env";
import { getOrCreatePreferences } from "./analyzer";
import { computeLocationMetrics } from "./location";
import { calculateOpportunityScore } from "./ranking";
import { assertSafeExternalUrl, getSourceDomainLabel, normalizeEventUrl } from "./url-guard";

interface DiscoveredCandidate {
  title: string;
  url: string;
  sourceWebsite: string;
  category: string;
  organizer?: string | null;
  description?: string | null;
  eventStartDate?: string | null;
  eventEndDate?: string | null;
  registrationDeadline?: string | null;
  totalPrizePoolText?: string | null;
  totalPrizePoolInr?: number | null;
  city?: string | null;
  state?: string | null;
  mode?: "online" | "offline" | "hybrid" | "unknown";
  themes?: string[];
  isFreeRegistration?: boolean | null;
}

const DISCOVERY_TIMEOUT = 10000;
const UA =
  "Mozilla/5.0 (compatible; HackifyOpportunityBot/1.0; +https://github.com/hackify-app)";

function parseInrAmount(raw?: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "");
  const inrMatch = cleaned.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)\s*(k|lakh|lakhs|cr|crore)?/i);
  if (!inrMatch) return null;
  let value = parseFloat(inrMatch[1]);
  const unit = (inrMatch[2] || "").toLowerCase();
  if (unit === "k") value *= 1000;
  else if (unit === "lakh" || unit === "lakhs") value *= 100000;
  else if (unit === "cr" || unit === "crore") value *= 10000000;
  return Number.isFinite(value) ? Math.round(value) : null;
}

function inferCategory(title: string, desc = ""): string {
  const text = `${title} ${desc}`.toLowerCase();
  if (text.includes("paper presentation")) return "paper_presentation";
  if (text.includes("project presentation") || text.includes("project expo"))
    return "project_presentation";
  if (text.includes("mini symposium")) return "mini_symposium";
  if (text.includes("symposium")) return "technical_symposium";
  if (text.includes("ideathon")) return "ideathon";
  if (text.includes("workshop") || text.includes("bootcamp")) return "workshop";
  if (text.includes("conference") || text.includes("summit")) return "technical_conference";
  if (text.includes("ai") || text.includes("ml") || text.includes("machine learning")) {
    return text.includes("hackathon") ? "hackathon" : "ai_ml_competition";
  }
  if (text.includes("coding") || text.includes("competitive") || text.includes("contest"))
    return "coding_competition";
  return "hackathon";
}

async function fetchJsonSafe(url: string): Promise<{ ok: boolean; status: number; data: unknown; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      data: null,
      error: err instanceof Error ? err.message : "Network error",
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDevpost(): Promise<{
  items: DiscoveredCandidate[];
  result: DiscoverySourceResult;
}> {
  const url =
    "https://devpost.com/api/hackathons?status[]=open&status[]=upcoming&order_by=deadline&per_page=15";
  const res = await fetchJsonSafe(url);
  if (!res.ok || !res.data || typeof res.data !== "object") {
    return {
      items: [],
      result: {
        source: "Devpost",
        url: "https://devpost.com/hackathons",
        status: res.status === 403 || res.status === 401 ? "blocked" : "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: res.error || "Devpost API could not be accessed.",
      },
    };
  }

  const hackathons = (res.data as { hackathons?: Record<string, unknown>[] }).hackathons ?? [];
  const items: DiscoveredCandidate[] = [];
  for (const h of hackathons) {
    const title = typeof h.title === "string" ? h.title.trim() : "";
    const eventUrl = typeof h.url === "string" ? h.url.trim() : "";
    if (!title || !eventUrl) continue;

    const displayedLoc =
      typeof h.displayed_location === "object" && h.displayed_location
        ? String((h.displayed_location as Record<string, unknown>).location ?? "")
        : "";
    const isOnline = displayedLoc.toLowerCase().includes("online");
    const prizeRaw =
      typeof h.prize_amount === "string"
        ? h.prize_amount.replace(/<[^>]+>/g, "").trim()
        : null;
    const themes = Array.isArray(h.themes)
      ? h.themes
          .map((t) =>
            typeof t === "object" && t ? String((t as Record<string, unknown>).name ?? "") : ""
          )
          .filter(Boolean)
      : [];

    items.push({
      title,
      url: eventUrl,
      sourceWebsite: "Devpost",
      category: inferCategory(title, themes.join(" ")),
      organizer: typeof h.organization_name === "string" ? h.organization_name : null,
      description:
        typeof h.submission_period_dates === "string"
          ? `Submission period: ${h.submission_period_dates}`
          : null,
      totalPrizePoolText: prizeRaw,
      totalPrizePoolInr: parseInrAmount(prizeRaw),
      city: isOnline ? null : displayedLoc || null,
      mode: isOnline ? "online" : displayedLoc ? "offline" : "unknown",
      themes,
    });
  }

  return {
    items,
    result: {
      source: "Devpost",
      url: "https://devpost.com/hackathons",
      status: "ok",
      discoveredCount: items.length,
      newCount: 0,
      updatedCount: 0,
    },
  };
}

async function fetchUnstop(): Promise<{
  items: DiscoveredCandidate[];
  result: DiscoverySourceResult;
}> {
  const url =
    "https://unstop.com/api/public/opportunity/search-result?opportunity=hackathons&per_page=15&oppstatus=open";
  const res = await fetchJsonSafe(url);
  if (!res.ok || !res.data || typeof res.data !== "object") {
    return {
      items: [],
      result: {
        source: "Unstop",
        url: "https://unstop.com/hackathons",
        status: res.status === 403 || res.status === 401 ? "blocked" : "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: `Unstop public endpoint unavailable (${res.error || "blocked"}). Submit Unstop URLs manually if needed.`,
      },
    };
  }

  const root = res.data as { data?: { data?: Record<string, unknown>[] } };
  const list = root.data?.data ?? [];
  const items: DiscoveredCandidate[] = [];
  for (const row of list) {
    const title = typeof row.title === "string" ? row.title.trim() : "";
    const publicUrl = typeof row.public_url === "string" ? row.public_url.trim() : "";
    if (!title || !publicUrl) continue;
    const fullUrl = publicUrl.startsWith("http")
      ? publicUrl
      : `https://unstop.com/${publicUrl.replace(/^\//, "")}`;

    const regn = row.regnRequirements as Record<string, unknown> | undefined;
    const deadline = typeof regn?.end_regn_dt === "string" ? regn.end_regn_dt.slice(0, 10) : null;
    const start = typeof row.start_date === "string" ? row.start_date.slice(0, 10) : null;
    const end = typeof row.end_date === "string" ? row.end_date.slice(0, 10) : null;
    const region = typeof row.region === "string" ? row.region.toLowerCase() : "";
    const mode =
      region === "online" ? "online" : region === "offline" ? "offline" : "unknown";
    const org =
      typeof row.organisation === "object" && row.organisation
        ? String((row.organisation as Record<string, unknown>).name ?? "")
        : null;

    items.push({
      title,
      url: fullUrl,
      sourceWebsite: "Unstop",
      category: inferCategory(title, String(row.type ?? "")),
      organizer: org || null,
      eventStartDate: start,
      eventEndDate: end,
      registrationDeadline: deadline,
      mode,
    });
  }

  return {
    items,
    result: {
      source: "Unstop",
      url: "https://unstop.com/hackathons",
      status: items.length > 0 ? "ok" : "error",
      discoveredCount: items.length,
      newCount: 0,
      updatedCount: 0,
      message: items.length === 0 ? "Unstop returned 0 open items." : undefined,
    },
  };
}

async function fetchHackerEarth(): Promise<{
  items: DiscoveredCandidate[];
  result: DiscoverySourceResult;
}> {
  const url = "https://www.hackerearth.com/chrome-extension/events/";
  const res = await fetchJsonSafe(url);
  if (!res.ok || !res.data || typeof res.data !== "object") {
    return {
      items: [],
      result: {
        source: "HackerEarth",
        url: "https://www.hackerearth.com/challenges/",
        status: res.status === 403 || res.status === 401 ? "blocked" : "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: `HackerEarth endpoint unavailable (${res.error || "blocked"}).`,
      },
    };
  }

  const list = (res.data as { response?: Record<string, unknown>[] }).response ?? [];
  const items: DiscoveredCandidate[] = [];
  for (const row of list.slice(0, 15)) {
    const title = typeof row.title === "string" ? row.title.trim() : "";
    const eventUrl = typeof row.url === "string" ? row.url.trim() : "";
    if (!title || !eventUrl) continue;
    const challengeType = typeof row.challenge_type === "string" ? row.challenge_type : "";
    const status = typeof row.status === "string" ? row.status.toUpperCase() : "";
    if (status === "PAST") continue;

    items.push({
      title,
      url: eventUrl,
      sourceWebsite: "HackerEarth",
      category: inferCategory(title, challengeType),
      description:
        typeof row.description === "string" ? row.description.slice(0, 300) : null,
      eventStartDate:
        typeof row.start_utc_tz === "string" ? row.start_utc_tz.slice(0, 10) : null,
      eventEndDate:
        typeof row.end_utc_tz === "string" ? row.end_utc_tz.slice(0, 10) : null,
      mode: "online",
    });
  }

  return {
    items,
    result: {
      source: "HackerEarth",
      url: "https://www.hackerearth.com/challenges/",
      status: "ok",
      discoveredCount: items.length,
      newCount: 0,
      updatedCount: 0,
    },
  };
}

async function fetchMlh(): Promise<{
  items: DiscoveredCandidate[];
  result: DiscoverySourceResult;
}> {
  const year = new Date().getFullYear();
  const targetUrl = `https://mlh.io/seasons/${year}/events`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT);
  try {
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        items: [],
        result: {
          source: "MLH",
          url: targetUrl,
          status: res.status === 403 || res.status === 401 ? "blocked" : "error",
          discoveredCount: 0,
          newCount: 0,
          updatedCount: 0,
          message: `MLH returned HTTP ${res.status}.`,
        },
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const items: DiscoveredCandidate[] = [];
    $(".event").each((_, el) => {
      if (items.length >= 15) return;
      const anchor = $(el).find("a.event-link").first();
      const href = anchor.attr("href")?.trim();
      const title = $(el).find(".event-name").first().text().trim();
      if (!href || !title) return;
      const locText = $(el).find(".event-location").text().replace(/\s+/g, " ").trim();
      const hybridText = $(el).find(".event-hybrid-notes").text().toLowerCase();
      const mode: "online" | "offline" | "hybrid" | "unknown" = hybridText.includes("hybrid")
        ? "hybrid"
        : hybridText.includes("digital") || hybridText.includes("online")
        ? "online"
        : locText
        ? "offline"
        : "unknown";
      items.push({
        title,
        url: href,
        sourceWebsite: "MLH",
        category: "hackathon",
        city: mode === "online" ? null : locText || null,
        mode,
        description: $(el).find(".event-date").text().replace(/\s+/g, " ").trim() || null,
      });
    });

    return {
      items,
      result: {
        source: "MLH",
        url: targetUrl,
        status: items.length > 0 ? "ok" : "error",
        discoveredCount: items.length,
        newCount: 0,
        updatedCount: 0,
        message:
          items.length === 0
            ? "MLH page loaded but no matching event cards were found (markup may have changed)."
            : undefined,
      },
    };
  } catch (err) {
    return {
      items: [],
      result: {
        source: "MLH",
        url: targetUrl,
        status: "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: err instanceof Error ? err.message : "Failed to fetch MLH.",
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchDevfolio(): Promise<{
  items: DiscoveredCandidate[];
  result: DiscoverySourceResult;
}> {
  const url = "https://api.devfolio.co/api/hackathons?filter=all&page=1&limit=12";
  const res = await fetchJsonSafe(url);
  if (!res.ok || !res.data || typeof res.data !== "object") {
    return {
      items: [],
      result: {
        source: "Devfolio",
        url: "https://devfolio.co/hackathons",
        status: res.status === 403 || res.status === 401 ? "blocked" : "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: `Devfolio API unavailable (${res.error || "blocked"}). Submit Devfolio URLs manually if needed.`,
      },
    };
  }

  const list = (res.data as { result?: Record<string, unknown>[] }).result ?? [];
  const items: DiscoveredCandidate[] = [];
  for (const row of list) {
    const title = typeof row.name === "string" ? row.name.trim() : "";
    const slug = typeof row.slug === "string" ? row.slug.trim() : "";
    if (!title || !slug) continue;
    const isOnline = row.is_online === true;
    items.push({
      title,
      url: `https://${slug}.devfolio.co/`,
      sourceWebsite: "Devfolio",
      category: inferCategory(title, String(row.tagline ?? "")),
      description: typeof row.tagline === "string" ? row.tagline : null,
      eventStartDate: typeof row.starts_at === "string" ? row.starts_at.slice(0, 10) : null,
      eventEndDate: typeof row.ends_at === "string" ? row.ends_at.slice(0, 10) : null,
      city: typeof row.city === "string" ? row.city : null,
      state: typeof row.state === "string" ? row.state : null,
      mode: isOnline ? "online" : row.city ? "offline" : "unknown",
    });
  }

  return {
    items,
    result: {
      source: "Devfolio",
      url: "https://devfolio.co/hackathons",
      status: items.length > 0 ? "ok" : "error",
      discoveredCount: items.length,
      newCount: 0,
      updatedCount: 0,
      message: items.length === 0 ? "Devfolio returned no public events." : undefined,
    },
  };
}

async function fetchCustomCollegeUrl(targetUrl: string): Promise<{
  items: DiscoveredCandidate[];
  result: DiscoverySourceResult;
}> {
  const sourceLabel = getSourceDomainLabel(targetUrl);
  try {
    await assertSafeExternalUrl(targetUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT);
    const res = await fetch(targetUrl, {
      headers: { "User-Agent": UA, Accept: "text/html" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return {
        items: [],
        result: {
          source: sourceLabel,
          url: targetUrl,
          status: res.status === 403 || res.status === 401 ? "blocked" : "error",
          discoveredCount: 0,
          newCount: 0,
          updatedCount: 0,
          message: `HTTP ${res.status}`,
        },
      };
    }

    const html = await res.text();
    const $ = cheerio.load(html);
    const keywordRegex =
      /(hackathon|symposium|ideathon|workshop|coding|paper presentation|project expo|conference|tech fest)/i;
    const seen = new Set<string>();
    const items: DiscoveredCandidate[] = [];

    $("a[href]").each((_, el) => {
      if (items.length >= 12) return;
      const label = $(el).text().replace(/\s+/g, " ").trim();
      const href = $(el).attr("href")?.trim();
      if (!href || label.length < 4 || label.length > 140) return;
      if (!keywordRegex.test(label) && !keywordRegex.test(href)) return;
      try {
        const resolved = new URL(href, targetUrl).toString();
        if (seen.has(resolved)) return;
        seen.add(resolved);
        items.push({
          title: label,
          url: resolved,
          sourceWebsite: sourceLabel,
          category: inferCategory(label),
        });
      } catch {
        // ignore invalid href
      }
    });

    // If the URL itself looks like a single event page, add it directly
    if (items.length === 0) {
      const pageTitle = $("title").text().trim() || $("h1").first().text().trim();
      if (pageTitle) {
        items.push({
          title: pageTitle.slice(0, 120),
          url: targetUrl,
          sourceWebsite: sourceLabel,
          category: inferCategory(pageTitle),
        });
      }
    }

    return {
      items,
      result: {
        source: sourceLabel,
        url: targetUrl,
        status: "ok",
        discoveredCount: items.length,
        newCount: 0,
        updatedCount: 0,
      },
    };
  } catch (err) {
    return {
      items: [],
      result: {
        source: sourceLabel,
        url: targetUrl,
        status: "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: err instanceof Error ? err.message : "Could not fetch custom college URL.",
      },
    };
  }
}

export async function runDiscovery(trigger: "manual" | "cron" = "manual"): Promise<{
  ok: boolean;
  error?: string;
  runId?: string;
  totalDiscovered: number;
  totalNew: number;
  totalUpdated: number;
  sourceResults: DiscoverySourceResult[];
}> {
  const db = getDb();
  if (!db) {
    return {
      ok: false,
      error: "DATABASE_URL is not configured. Add a Neon PostgreSQL connection string to store discovered events.",
      totalDiscovered: 0,
      totalNew: 0,
      totalUpdated: 0,
      sourceResults: [],
    };
  }

  const prefs = await getOrCreatePreferences();
  const customUrls = getCustomDiscoveryUrls();

  const tasks = [
    fetchDevpost(),
    fetchUnstop(),
    fetchDevfolio(),
    fetchHackerEarth(),
    fetchMlh(),
    ...customUrls.map((u) => fetchCustomCollegeUrl(u)),
  ];

  const settled = await Promise.allSettled(tasks);
  const sourceResults: DiscoverySourceResult[] = [];
  let totalDiscovered = 0;
  let totalNew = 0;
  let totalUpdated = 0;

  for (const outcome of settled) {
    if (outcome.status !== "fulfilled") {
      sourceResults.push({
        source: "Unknown source",
        url: "",
        status: "error",
        discoveredCount: 0,
        newCount: 0,
        updatedCount: 0,
        message: outcome.reason instanceof Error ? outcome.reason.message : "Discovery task failed.",
      });
      continue;
    }

    const { items, result } = outcome.value;
    totalDiscovered += items.length;

    for (const candidate of items) {
      let normalizedUrl: string;
      try {
        normalizedUrl = normalizeEventUrl(candidate.url);
      } catch {
        continue;
      }

      const existing = await db.query.events.findFirst({
        where: eq(schema.events.normalizedUrl, normalizedUrl),
      });

      const locMetrics = computeLocationMetrics({
        baseCity: prefs.baseCity,
        baseLat: prefs.baseLatitude,
        baseLon: prefs.baseLongitude,
        mode: candidate.mode ?? "unknown",
        city: candidate.city ?? null,
        state: candidate.state ?? null,
      });

      if (!existing) {
        const ranking = calculateOpportunityScore(
          {
            title: candidate.title,
            category: candidate.category,
            description: candidate.description,
            themes: candidate.themes,
            eventStartDate: candidate.eventStartDate,
            registrationDeadline: candidate.registrationDeadline,
            totalPrizePoolInr: candidate.totalPrizePoolInr,
            mode: candidate.mode ?? "unknown",
            distanceKm: locMetrics.distanceKm,
            locationPriorityTier: locMetrics.locationPriorityTier,
            calendarStatus: "unknown",
            analysisStatus: "unverified",
          },
          prefs
        );

        const [inserted] = await db
          .insert(schema.events)
          .values({
            title: candidate.title,
            originalUrl: candidate.url,
            normalizedUrl,
            sourceWebsite: candidate.sourceWebsite,
            category: candidate.category,
            organizer: candidate.organizer ?? null,
            description: candidate.description ?? null,
            eventStartDate: candidate.eventStartDate ?? null,
            eventEndDate: candidate.eventEndDate ?? null,
            registrationDeadline: candidate.registrationDeadline ?? null,
            totalPrizePoolText: candidate.totalPrizePoolText ?? null,
            totalPrizePoolInr: candidate.totalPrizePoolInr ?? null,
            city: candidate.city ?? null,
            state: candidate.state ?? null,
            mode: candidate.mode ?? "unknown",
            mapsUrl: locMetrics.mapsUrl,
            latitude: locMetrics.latitude,
            longitude: locMetrics.longitude,
            distanceKm: locMetrics.distanceKm,
            estimatedTravelMinutes: locMetrics.estimatedTravelMinutes,
            locationPriorityTier: locMetrics.locationPriorityTier,
            themes: candidate.themes ?? [],
            isFreeRegistration: candidate.isFreeRegistration ?? null,
            analysisStatus: "unverified",
            calendarStatus: "unknown",
            opportunityScore: ranking.score,
            scoreBreakdown: ranking.breakdown,
            isHighPriority: ranking.isHighPriority,
            isNew: true,
          })
          .onConflictDoNothing()
          .returning();

        if (inserted) {
          result.newCount++;
          totalNew++;
          await db
            .insert(schema.notifications)
            .values({
              eventId: inserted.id,
              kind: "new_event",
              title: `New event: ${inserted.title}`,
              message: `Discovered on ${inserted.sourceWebsite}. Click Analyze Event to verify schedule, prizes, and eligibility.`,
              dedupeKey: `new_event:${inserted.id}`,
            })
            .onConflictDoNothing();
        }
      } else {
        const deadlineChanged =
          Boolean(candidate.registrationDeadline) &&
          candidate.registrationDeadline !== existing.registrationDeadline;

        if (deadlineChanged) {
          await db
            .update(schema.events)
            .set({
              registrationDeadline: candidate.registrationDeadline,
              updatedAt: new Date(),
            })
            .where(eq(schema.events.id, existing.id));
          result.updatedCount++;
          totalUpdated++;
          await db
            .insert(schema.notifications)
            .values({
              eventId: existing.id,
              kind: "deadline_change",
              title: `Deadline updated: ${existing.title}`,
              message: `Updated to ${candidate.registrationDeadline} from ${candidate.sourceWebsite}.`,
              dedupeKey: `deadline:${existing.id}:${candidate.registrationDeadline}`,
            })
            .onConflictDoNothing();
        }
      }
    }

    sourceResults.push(result);
  }

  const [run] = await db
    .insert(schema.discoveryRuns)
    .values({
      trigger,
      status: "completed",
      totalDiscovered,
      totalNew,
      totalUpdated,
      sourceResults,
      completedAt: new Date(),
    })
    .returning();

  return {
    ok: true,
    runId: run?.id,
    totalDiscovered,
    totalNew,
    totalUpdated,
    sourceResults,
  };
}
