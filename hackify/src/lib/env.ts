import { isDatabaseConfigured } from "@/db";

export interface SystemStatus {
  databaseConfigured: boolean;
  geminiConfigured: boolean;
  geminiModel: string;
  googleOAuthConfigured: boolean;
  cronSecretConfigured: boolean;
  customDiscoveryUrlsCount: number;
  missingSetup: {
    key: string;
    label: string;
    purpose: string;
    hint: string;
  }[];
}

export function getGeminiApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  return key ? key : null;
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-flash-latest";
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function getAppBaseUrl(): string {
  const explicit = process.env.APP_BASE_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}

export function getGoogleRedirectUri(): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${getAppBaseUrl()}/api/calendar/callback`;
}

export function getCustomDiscoveryUrls(): string[] {
  const raw = process.env.CUSTOM_DISCOVERY_URLS?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((u) => u.trim())
    .filter((u) => u.startsWith("http://") || u.startsWith("https://"));
}

export function getSystemStatus(): SystemStatus {
  const databaseConfigured = isDatabaseConfigured();
  const geminiConfigured = isGeminiConfigured();
  const googleOAuthConfigured = isGoogleOAuthConfigured();
  const cronSecretConfigured = Boolean(process.env.CRON_SECRET?.trim());
  const customDiscoveryUrlsCount = getCustomDiscoveryUrls().length;

  const missingSetup: SystemStatus["missingSetup"] = [];

  if (!databaseConfigured) {
    missingSetup.push({
      key: "DATABASE_URL",
      label: "Neon PostgreSQL",
      purpose: "Store discovered events, schedules, saved events, preferences, and scores.",
      hint: "Add a Neon PostgreSQL connection string to .env.local and run `npm run db:push`.",
    });
  }
  if (!geminiConfigured) {
    missingSetup.push({
      key: "GEMINI_API_KEY",
      label: "Gemini AI API",
      purpose: "Analyze event webpages, extract day-wise schedules, OCR posters, and understand natural-language voice commands.",
      hint: "Create a key in Google AI Studio and set GEMINI_API_KEY on the server.",
    });
  }
  if (!googleOAuthConfigured) {
    missingSetup.push({
      key: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET",
      label: "Google Calendar OAuth 2.0",
      purpose: "Check availability and exam conflicts across two team members' Google Calendars.",
      hint: "Enable Google Calendar API in Google Cloud Console and add OAuth credentials.",
    });
  }

  return {
    databaseConfigured,
    geminiConfigured,
    geminiModel: getGeminiModel(),
    googleOAuthConfigured,
    cronSecretConfigured,
    customDiscoveryUrlsCount,
    missingSetup,
  };
}
