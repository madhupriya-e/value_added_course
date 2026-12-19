import dns from "node:dns/promises";
import net from "node:net";

const TRACKING_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
  "fbclid",
  "gclid",
]);

export function normalizeEventUrl(raw: string): string {
  const parsed = new URL(raw.trim());
  parsed.hash = "";
  parsed.hostname = parsed.hostname.toLowerCase();
  for (const key of Array.from(parsed.searchParams.keys())) {
    if (TRACKING_PARAMS.has(key.toLowerCase())) {
      parsed.searchParams.delete(key);
    }
  }
  const normalized = parsed.toString();
  return normalized.endsWith("/") && parsed.pathname !== "/"
    ? normalized.slice(0, -1)
    : normalized;
}

export function isPrivateIpAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    return (
      lower === "::1" ||
      lower === "::" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe80:") ||
      lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") ||
      lower.startsWith("::ffff:192.168.") ||
      lower.startsWith("::ffff:169.254.")
    );
  }
  return false;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Please enter a valid URL starting with https:// or http://.");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Local or internal URLs are not allowed.");
  }

  if (net.isIP(host) && isPrivateIpAddress(host)) {
    throw new Error("Private IP addresses are not allowed.");
  }

  try {
    const records = await dns.lookup(host, { all: true });
    for (const record of records) {
      if (isPrivateIpAddress(record.address)) {
        throw new Error("URL resolves to a private or internal network address.");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("private or internal")) {
      throw err;
    }
    // Let fetch report DNS failure clearly if domain doesn't resolve
  }

  return parsed;
}

export function getSourceDomainLabel(rawUrl: string): string {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    if (host.includes("unstop.com")) return "Unstop";
    if (host.includes("devfolio.co")) return "Devfolio";
    if (host.includes("devpost.com")) return "Devpost";
    if (host.includes("mlh.io")) return "MLH";
    if (host.includes("hackerearth.com")) return "HackerEarth";
    return host;
  } catch {
    return "External";
  }
}
