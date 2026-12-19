import { NextRequest, NextResponse } from "next/server";
import { runDiscovery } from "@/lib/discovery";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (cronSecret) {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const result = await runDiscovery("cron");
  return NextResponse.json(result, { status: result.ok ? 200 : 503 });
}
