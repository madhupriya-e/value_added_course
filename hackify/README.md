# Hackify — Voice-Enabled AI Hackathon & Technical Event Discovery Agent

A simple, Vercel-ready three-tier prototype built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Drizzle ORM + Neon PostgreSQL**, **Gemini API (`@google/genai`)**, **Web Speech API**, and **Google Calendar OAuth 2.0**.

## Architecture

1. **Tier 1 – Presentation (`src/app`, `src/components`)**
   - Dashboard (`/`): 8 sections covering recommendations, newly discovered, nearby hackathons, college symposiums, high-prize events, calendar-compatible events, closing deadlines, and saved events.
   - Discover (`/discover`): Search, multi-facet filters, sorting, honest source discovery logs, and manual refresh.
   - Event Details (`/events/[id]`): 12-section structured report with day-wise schedule (3+ days), prize breakdown, venue & Maps link, eligibility, missing info, contradictions, source artifacts, and confirmed Google Calendar add.
   - Saved Events (`/saved`): Bookmarked events sorted by soonest deadline.
   - Calendar & Preferences (`/calendar`): Google Calendar OAuth 2.0 for 2 team members, exam conflict detection, base location priority (Coimbatore → Tiruppur → Erode → Tamil Nadu → India → Online), and team profile.
   - Persistent Floating Voice Assistant: Browser speech recognition & synthesis with Gemini-powered natural-language intent parsing, confirmation prompts for calendar writes, mic error handling, and text-input fallback.

2. **Tier 2 – Application & AI Logic (`src/app/api`, `src/lib`)**
   - Multi-source discovery (`Devpost`, `Unstop`, `Devfolio`, `HackerEarth`, `MLH`, and optional `CUSTOM_DISCOVERY_URLS` for college symposium pages). Reports blocked/error sources honestly — zero fake events.
   - Event page analyzer: Safe URL fetch (SSRF guard) + `cheerio` HTML/JSON-LD extraction + linked subpages + `unpdf` brochure extraction + Gemini Vision OCR for posters + structured JSON report via `@google/genai`.
   - Transparent Opportunity Ranking (100%): Calendar 30%, Location 25%, Prize 15%, Relevance 15%, Deadline 10%, Eligibility 5%, with conservative caps for unverified data.
   - Daily monitoring via Vercel Cron (`vercel.json` → `GET /api/cron/discover`).

3. **Tier 3 – Data (`src/db`)**
   - Single **Neon PostgreSQL** database via **Drizzle ORM** (`events`, `event_days`, `user_preferences`, `saved_events`, `calendar_connections`, `notifications`, `discovery_runs`).

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and configure the keys you need:
   ```bash
   cp .env.example .env.local
   ```
   - `DATABASE_URL` — Neon PostgreSQL connection string (required to persist events).
   - `GEMINI_API_KEY` — Google AI Studio API key (server-only; required for AI analysis & natural-language voice intent parsing).
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` — Optional, for Google Calendar OAuth 2.0.
   - `CUSTOM_DISCOVERY_URLS` — Optional comma-separated college symposium or event listing URLs.
   - `CRON_SECRET` — Optional bearer token protecting `/api/cron/discover`.

3. Push the Drizzle schema to Neon:
   ```bash
   npm run db:push
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

## Deploying on Vercel

1. Push this repository to GitHub/GitLab and import it into Vercel.
2. Add the environment variables from `.env.example` in **Project Settings → Environment Variables**.
   - Set `APP_BASE_URL` and `GOOGLE_REDIRECT_URI` to your deployed `https://<project>.vercel.app` domain.
3. Deploy. `vercel.json` automatically configures a daily cron job at `03:00 UTC` hitting `/api/cron/discover`.
