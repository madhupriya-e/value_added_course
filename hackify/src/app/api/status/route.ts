import { NextResponse } from "next/server";
import { getSystemStatus } from "@/lib/env";

export async function GET() {
  return NextResponse.json(getSystemStatus());
}
