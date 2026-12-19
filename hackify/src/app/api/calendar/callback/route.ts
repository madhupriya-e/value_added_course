import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { exchangeCodeForTokens } from "@/lib/calendar";
import { getAppBaseUrl } from "@/lib/env";

export async function GET(req: NextRequest) {
  const baseUrl = getAppBaseUrl();
  const code = req.nextUrl.searchParams.get("code");
  const stateRaw = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      `${baseUrl}/calendar?error=${encodeURIComponent(`Google OAuth declined: ${oauthError}`)}`
    );
  }

  if (!code || !stateRaw) {
    return NextResponse.redirect(
      `${baseUrl}/calendar?error=${encodeURIComponent("Missing OAuth authorization code.")}`
    );
  }

  let parsedState: { nonce: string; slot: number; label: string };
  try {
    parsedState = JSON.parse(Buffer.from(stateRaw, "base64url").toString("utf-8"));
  } catch {
    return NextResponse.redirect(
      `${baseUrl}/calendar?error=${encodeURIComponent("Invalid OAuth state parameter.")}`
    );
  }

  const cookieNonce = req.cookies.get("hackify_oauth_nonce")?.value;
  if (!cookieNonce || cookieNonce !== parsedState.nonce) {
    return NextResponse.redirect(
      `${baseUrl}/calendar?error=${encodeURIComponent("OAuth session expired or mismatched. Please retry.")}`
    );
  }

  const db = getDb();
  if (!db) {
    return NextResponse.redirect(
      `${baseUrl}/calendar?error=${encodeURIComponent("DATABASE_URL is not configured.")}`
    );
  }

  try {
    const tokens = await exchangeCodeForTokens(code);
    const slot = parsedState.slot === 2 ? 2 : 1;
    const label = parsedState.label || `Team Member ${slot}`;

    const existing = await db.query.calendarConnections.findFirst({
      where: eq(schema.calendarConnections.memberSlot, slot),
    });

    if (existing) {
      await db
        .update(schema.calendarConnections)
        .set({
          memberLabel: label,
          googleEmail: tokens.email,
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken ?? existing.refreshToken,
          expiresAt: tokens.expiresAt,
          isConnected: true,
          updatedAt: new Date(),
        })
        .where(eq(schema.calendarConnections.id, existing.id));
    } else {
      await db.insert(schema.calendarConnections).values({
        memberSlot: slot,
        memberLabel: label,
        googleEmail: tokens.email,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresAt: tokens.expiresAt,
        isConnected: true,
      });
    }

    const res = NextResponse.redirect(`${baseUrl}/calendar?connected=${slot}`);
    res.cookies.delete("hackify_oauth_nonce");
    return res;
  } catch (err) {
    return NextResponse.redirect(
      `${baseUrl}/calendar?error=${encodeURIComponent(
        err instanceof Error ? err.message : "Failed to connect Google Calendar."
      )}`
    );
  }
}
