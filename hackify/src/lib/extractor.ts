import * as cheerio from "cheerio";
import crypto from "node:crypto";
import { assertSafeExternalUrl } from "./url-guard";
import type { SourceExtractedArtifact } from "@/db/schema";

const FETCH_TIMEOUT_MS = 12000;
const MAX_HTML_BYTES = 1_500_000;
const MAX_PDF_BYTES = 5_000_000;
const MAX_IMAGE_BYTES = 3_500_000;
const MAX_SUBPAGES = 2;
const MAX_PDFS = 2;
const MAX_POSTERS = 2;

const USER_AGENT =
  "Mozilla/5.0 (compatible; HackifyOpportunityBot/1.0; +https://github.com/hackify-app)";

export interface ExtractedPoster {
  url: string;
  mimeType: string;
  base64: string;
}

export interface ExtractedPageBundle {
  url: string;
  pageTitle: string;
  combinedText: string;
  contentHash: string;
  mapsUrl: string | null;
  artifacts: SourceExtractedArtifact[];
  posters: ExtractedPoster[];
  fetchError: string | null;
}

async function fetchWithTimeout(
  url: string,
  maxBytes: number,
  accept = "text/html,application/xhtml+xml,application/pdf,*/*;q=0.8"
): Promise<{ ok: boolean; status: number; contentType: string; buffer: Buffer; finalUrl: string }> {
  await assertSafeExternalUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: accept,
      },
      redirect: "follow",
      signal: controller.signal,
    });
    const contentType = res.headers.get("content-type") || "";
    const arrayBuffer = await res.arrayBuffer();
    const sliced =
      arrayBuffer.byteLength > maxBytes
        ? Buffer.from(arrayBuffer.slice(0, maxBytes))
        : Buffer.from(arrayBuffer);
    return {
      ok: res.ok,
      status: res.status,
      contentType,
      buffer: sliced,
      finalUrl: res.url || url,
    };
  } finally {
    clearTimeout(timer);
  }
}

function cleanHtmlToText(html: string): {
  title: string;
  text: string;
  jsonLd: string;
  links: { href: string; label: string }[];
  images: { src: string; alt: string }[];
  mapsUrl: string | null;
} {
  const $ = cheerio.load(html);

  const jsonLdParts: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html()?.trim();
    if (raw) jsonLdParts.push(raw.slice(0, 4000));
  });

  const title =
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $("title").text().trim() ||
    $("h1").first().text().trim() ||
    "";

  const metaDesc =
    $('meta[property="og:description"]').attr("content")?.trim() ||
    $('meta[name="description"]').attr("content")?.trim() ||
    "";

  const links: { href: string; label: string }[] = [];
  let mapsUrl: string | null = null;
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    const label = $(el).text().replace(/\s+/g, " ").trim();
    if (!href) return;
    if (href.includes("google.com/maps") || href.includes("maps.app.goo.gl")) {
      mapsUrl = mapsUrl || href;
    }
    links.push({ href, label });
  });

  const images: { src: string; alt: string }[] = [];
  $("img[src]").each((_, el) => {
    const src = $(el).attr("src")?.trim();
    const alt = $(el).attr("alt")?.trim() || "";
    if (!src) return;
    images.push({ src, alt });
  });

  $("script, style, noscript, svg, iframe").remove();
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();

  const text = [title ? `Title: ${title}` : "", metaDesc ? `Meta: ${metaDesc}` : "", bodyText]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 26000);

  return {
    title,
    text,
    jsonLd: jsonLdParts.join("\n").slice(0, 6000),
    links,
    images,
    mapsUrl,
  };
}

async function extractPdfText(buffer: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  return (text || "").replace(/\s+/g, " ").trim().slice(0, 14000);
}

function resolveUrl(base: string, maybeRelative: string): string | null {
  try {
    const resolved = new URL(maybeRelative, base);
    if (resolved.protocol !== "https:" && resolved.protocol !== "http:") return null;
    return resolved.toString();
  } catch {
    return null;
  }
}

export async function extractEventPageBundle(
  url: string,
  options?: { includePosters?: boolean }
): Promise<ExtractedPageBundle> {
  const artifacts: SourceExtractedArtifact[] = [];
  const posters: ExtractedPoster[] = [];
  const textSections: string[] = [];

  let mainRes: Awaited<ReturnType<typeof fetchWithTimeout>>;
  try {
    mainRes = await fetchWithTimeout(url, MAX_HTML_BYTES);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch the event URL.";
    return {
      url,
      pageTitle: "",
      combinedText: "",
      contentHash: "",
      mapsUrl: null,
      artifacts: [{ url, kind: "page", status: "error", note: message }],
      posters: [],
      fetchError: message,
    };
  }

  if (!mainRes.ok) {
    const note =
      mainRes.status === 403 || mainRes.status === 401
        ? `Source blocked automated access (HTTP ${mainRes.status}). Try another public event link or brochure URL.`
        : `Website returned HTTP ${mainRes.status}.`;
    return {
      url: mainRes.finalUrl,
      pageTitle: "",
      combinedText: "",
      contentHash: "",
      mapsUrl: null,
      artifacts: [{ url: mainRes.finalUrl, kind: "page", status: "error", note }],
      posters: [],
      fetchError: note,
    };
  }

  // Handle direct PDF URL submissions
  if (
    mainRes.contentType.includes("application/pdf") ||
    mainRes.finalUrl.toLowerCase().endsWith(".pdf")
  ) {
    try {
      const pdfText = await extractPdfText(mainRes.buffer);
      artifacts.push({ url: mainRes.finalUrl, kind: "pdf", status: "ok" });
      textSections.push(`=== PDF Brochure (${mainRes.finalUrl}) ===\n${pdfText}`);
      const combined = textSections.join("\n\n");
      return {
        url: mainRes.finalUrl,
        pageTitle: "",
        combinedText: combined,
        contentHash: crypto.createHash("sha256").update(combined).digest("hex").slice(0, 16),
        mapsUrl: null,
        artifacts,
        posters: [],
        fetchError: null,
      };
    } catch (err) {
      const note = err instanceof Error ? err.message : "Failed to parse PDF.";
      return {
        url: mainRes.finalUrl,
        pageTitle: "",
        combinedText: "",
        contentHash: "",
        mapsUrl: null,
        artifacts: [{ url: mainRes.finalUrl, kind: "pdf", status: "error", note }],
        posters: [],
        fetchError: note,
      };
    }
  }

  const html = mainRes.buffer.toString("utf-8");
  const parsed = cleanHtmlToText(html);
  artifacts.push({ url: mainRes.finalUrl, kind: "page", status: "ok" });
  textSections.push(`=== Primary Page (${mainRes.finalUrl}) ===\n${parsed.text}`);
  if (parsed.jsonLd) {
    textSections.push(`=== Structured JSON-LD ===\n${parsed.jsonLd}`);
  }

  // Find relevant same-origin subpages (schedule, rules, prize, agenda, brochure)
  const mainOrigin = new URL(mainRes.finalUrl).origin;
  const subpageRegex = /(schedule|agenda|timeline|rules|eligibility|prize|theme|track|problem|faq|about)/i;
  const subpageCandidates = new Set<string>();
  const pdfCandidates = new Set<string>();

  for (const link of parsed.links) {
    const resolved = resolveUrl(mainRes.finalUrl, link.href);
    if (!resolved || resolved === mainRes.finalUrl) continue;
    const isPdf = /\.pdf(\?|$)/i.test(resolved) || /brochure|poster|rulebook/i.test(link.label);
    if (isPdf && /\.pdf(\?|$)/i.test(resolved)) {
      pdfCandidates.add(resolved);
      continue;
    }
    try {
      if (
        new URL(resolved).origin === mainOrigin &&
        (subpageRegex.test(resolved) || subpageRegex.test(link.label))
      ) {
        subpageCandidates.add(resolved);
      }
    } catch {
      // ignore invalid URL
    }
  }

  // Fetch up to 2 relevant subpages
  for (const subUrl of Array.from(subpageCandidates).slice(0, MAX_SUBPAGES)) {
    try {
      const subRes = await fetchWithTimeout(subUrl, 700_000);
      if (subRes.ok && subRes.contentType.includes("html")) {
        const subParsed = cleanHtmlToText(subRes.buffer.toString("utf-8"));
        textSections.push(`=== Linked Page (${subUrl}) ===\n${subParsed.text.slice(0, 7000)}`);
        artifacts.push({ url: subUrl, kind: "page", status: "ok" });
      }
    } catch {
      artifacts.push({ url: subUrl, kind: "page", status: "error", note: "Could not load subpage" });
    }
  }

  // Fetch & parse up to 2 PDF brochures
  for (const pdfUrl of Array.from(pdfCandidates).slice(0, MAX_PDFS)) {
    try {
      const pdfRes = await fetchWithTimeout(pdfUrl, MAX_PDF_BYTES, "application/pdf,*/*");
      if (pdfRes.ok) {
        const pdfText = await extractPdfText(pdfRes.buffer);
        if (pdfText.length > 40) {
          textSections.push(`=== PDF Brochure (${pdfUrl}) ===\n${pdfText}`);
          artifacts.push({ url: pdfUrl, kind: "pdf", status: "ok" });
        }
      }
    } catch {
      artifacts.push({ url: pdfUrl, kind: "pdf", status: "error", note: "Could not read PDF brochure" });
    }
  }

  // Optionally fetch likely event poster images for Gemini Vision OCR
  if (options?.includePosters) {
    const posterRegex = /(poster|brochure|flyer|banner|schedule|timeline|event)/i;
    const posterUrls = parsed.images
      .filter((img) => posterRegex.test(img.src) || posterRegex.test(img.alt))
      .map((img) => resolveUrl(mainRes.finalUrl, img.src))
      .filter((u): u is string => Boolean(u && /\.(png|jpe?g|webp)(\?|$)/i.test(u)));

    for (const imgUrl of Array.from(new Set(posterUrls)).slice(0, MAX_POSTERS)) {
      try {
        const imgRes = await fetchWithTimeout(imgUrl, MAX_IMAGE_BYTES, "image/*");
        const mime = imgRes.contentType.split(";")[0].trim();
        if (
          imgRes.ok &&
          (mime === "image/png" || mime === "image/jpeg" || mime === "image/webp") &&
          imgRes.buffer.byteLength > 20_000
        ) {
          posters.push({
            url: imgUrl,
            mimeType: mime,
            base64: imgRes.buffer.toString("base64"),
          });
        }
      } catch {
        // skip unreadable image silently
      }
    }
  }

  const combinedText = textSections.join("\n\n").slice(0, 40000);
  const contentHash = crypto.createHash("sha256").update(combinedText).digest("hex").slice(0, 16);

  return {
    url: mainRes.finalUrl,
    pageTitle: parsed.title,
    combinedText,
    contentHash,
    mapsUrl: parsed.mapsUrl,
    artifacts,
    posters,
    fetchError: null,
  };
}
