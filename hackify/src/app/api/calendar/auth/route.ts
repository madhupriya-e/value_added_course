import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { buildGoogleOAuthUrl } from "@/lib/calendar";
import { isGoogleOAuthConfigured } from "@/lib/env";
import { isDatabaseConfigured } from "@/db";

export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "DATABASE_URL must be configured before connecting Google Calendar." },
      { status: 503 }
    );
  }
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are not configured." },
      { status: 503 }
    );
  }

  const slotRaw = req.nextUrl.searchParams.get("slot");
  const slot = slotRaw === "2" ? "2" : "1";
  const label = (req.nextUrl.searchParams.get("label") || `Team Member ${slot}`).slice(0, 50);

  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = JSON.stringify({ nonce, slot: Number(slot), label });
  const encodedState = Buffer.from(payload).toString("base64url");

  const res = NextResponse.redirect(buildGoogleOAuthUrl(encodedState));
  res.cookies.set("hackify_oauth_nonce", nonce, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
