import { GoogleGenAI } from "@google/genai";
import { getGeminiApiKey, getGeminiModel } from "./env";

let client: GoogleGenAI | null = null;
let lastKey: string | null = null;

function getClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add it to your environment variables to enable AI analysis and natural-language voice commands."
    );
  }
  if (!client || lastKey !== apiKey) {
    client = new GoogleGenAI({ apiKey });
    lastKey = apiKey;
  }
  return client;
}

export async function generateStructuredJson<T>(params: {
  prompt: string;
  systemInstruction?: string;
  responseJsonSchema: Record<string, unknown>;
  temperature?: number;
}): Promise<T> {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: params.prompt,
    config: {
      systemInstruction: params.systemInstruction,
      temperature: params.temperature ?? 0.1,
      responseMimeType: "application/json",
      responseJsonSchema: params.responseJsonSchema,
    },
  });

  const text = response.text;
  if (!text) {
    throw new Error("Gemini returned an empty response.");
  }
  return JSON.parse(text) as T;
}

export async function extractPosterTextWithGemini(params: {
  imageBase64: string;
  mimeType: string;
  eventTitleHint?: string;
}): Promise<string> {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: getGeminiModel(),
    contents: [
      {
        inlineData: {
          mimeType: params.mimeType,
          data: params.imageBase64,
        },
      },
      {
        text: `Transcribe all factual event details visible in this event poster${
          params.eventTitleHint ? ` (context: ${params.eventTitleHint})` : ""
        }. Include dates, timings, venue, registration fee, team size, prize money, themes, eligibility, and schedule if present. Do NOT guess or invent anything unreadable; mark unclear parts as [unreadable].`,
      },
    ],
    config: {
      temperature: 0,
    },
  });
  return response.text?.trim() ?? "";
}
