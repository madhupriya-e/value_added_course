"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { EventFilterParams, VoiceAction } from "@/lib/types";

interface VoiceMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  actionSummary?: string;
  status?: "ok" | "error" | "pending";
}

interface PendingConfirmation {
  label: string;
  eventId?: string;
  slot?: 1 | 2;
}

interface VoiceContextValue {
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isListening: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  speechSupported: boolean;
  speakEnabled: boolean;
  setSpeakEnabled: (enabled: boolean) => void;
  interimTranscript: string;
  micError: string | null;
  messages: VoiceMessage[];
  pendingConfirmation: PendingConfirmation | null;
  startListening: () => void;
  stopListening: () => void;
  sendCommand: (text: string) => Promise<void>;
  confirmPendingAction: () => Promise<void>;
  cancelPendingAction: () => void;
  clearHistory: () => void;
  registerEventContext: (eventId: string | null, onAnalyze?: () => Promise<void>) => void;
  registerFilterHandler: (handler: ((filters: EventFilterParams) => void) | null) => void;
  registerRefreshHandler: (handler: (() => Promise<void>) | null) => void;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResult {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternative;
}
interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: SpeechRecognitionResult;
  };
}
interface SpeechRecognitionErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const VoiceContext = createContext<VoiceContextValue | null>(null);

export function VoiceAssistantProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [isOpen, setIsOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(true);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(
    null
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const eventIdRef = useRef<string | null>(null);
  const analyzeHandlerRef = useRef<(() => Promise<void>) | null>(null);
  const filterHandlerRef = useRef<((filters: EventFilterParams) => void) | null>(null);
  const refreshHandlerRef = useRef<(() => Promise<void>) | null>(null);
  const historyRef = useRef<{ role: "user" | "assistant"; text: string }[]>([]);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!speakEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "en-IN";
        utter.rate = 1.02;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [speakEnabled]
  );

  const appendMessage = useCallback((msg: Omit<VoiceMessage, "id">) => {
    const entry: VoiceMessage = {
      ...msg,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setMessages((prev) => [...prev.slice(-19), entry]);
    historyRef.current = [
      ...historyRef.current.slice(-9),
      { role: msg.role, text: msg.text },
    ];
  }, []);

  const buildFilterQuery = (filters: EventFilterParams) => {
    const sp = new URLSearchParams();
    if (filters.search) sp.set("search", filters.search);
    if (filters.location) sp.set("location", filters.location);
    if (filters.category) sp.set("category", filters.category);
    if (filters.minPrize) sp.set("minPrize", String(filters.minPrize));
    if (filters.mode) sp.set("mode", filters.mode);
    if (filters.freeOnly) sp.set("freeOnly", "true");
    if (filters.calendarStatus) sp.set("calendarStatus", filters.calendarStatus);
    if (filters.sort) sp.set("sort", filters.sort);
    return sp.toString();
  };

  const executeAction = useCallback(
    async (action: VoiceAction) => {
      let finalReply = action.spokenResponse;
      let status: "ok" | "error" | "pending" = "ok";

      try {
        switch (action.type) {
          case "navigate": {
            if (action.route) {
              router.push(action.route);
            }
            break;
          }
          case "filter_events":
          case "recommend_events": {
            const filters = action.filters ?? {};
            if (pathname === "/discover" && filterHandlerRef.current) {
              filterHandlerRef.current(filters);
            } else {
              const qs = buildFilterQuery(filters);
              router.push(qs ? `/discover?${qs}` : "/discover");
            }
            break;
          }
          case "analyze_event": {
            const targetId = action.eventId || eventIdRef.current;
            if (!targetId) {
              finalReply = "Open an event details page first, then ask me to analyze it.";
              status = "error";
            } else if (analyzeHandlerRef.current) {
              await analyzeHandlerRef.current();
              finalReply = "Event webpage analysis completed. Check the updated report on screen.";
            } else {
              const res = await fetch(`/api/events/${targetId}/analyze`, { method: "POST" });
              const data = (await res.json()) as { ok?: boolean; error?: string };
              if (!res.ok || !data.ok) {
                finalReply = data.error || "Could not analyze this event page.";
                status = "error";
              } else {
                finalReply = "Analysis completed and saved.";
                router.refresh();
              }
            }
            break;
          }
          case "save_event": {
            const targetId = action.eventId || eventIdRef.current;
            if (!targetId) {
              finalReply = "Open an event details page first so I know which event to save.";
              status = "error";
            } else {
              const res = await fetch(`/api/events/${targetId}/save`, { method: "POST" });
              if (!res.ok) {
                const err = (await res.json()) as { error?: string };
                finalReply = err.error || "Failed to save this event.";
                status = "error";
              } else {
                finalReply = "Event saved to your saved list.";
              }
            }
            break;
          }
          case "check_calendar": {
            const res = await fetch("/api/calendar/sync", { method: "POST" });
            const data = (await res.json()) as {
              ok?: boolean;
              error?: string;
              checkedEvents?: number;
              connectedMembers?: number;
            };
            if (!res.ok || !data.ok) {
              finalReply =
                data.error || "Google Calendar is not connected yet. Open Calendar to connect.";
              status = "error";
            } else {
              finalReply = `Checked ${data.checkedEvents ?? 0} events against ${
                data.connectedMembers ?? 0
              } connected team calendar${data.connectedMembers === 1 ? "" : "s"}.`;
            }
            break;
          }
          case "request_calendar_add": {
            const targetId = action.eventId || eventIdRef.current;
            if (!targetId) {
              finalReply = "Open an event details page first before adding it to Google Calendar.";
              status = "error";
            } else {
              setPendingConfirmation({
                label: action.confirmationLabel || "Add this event to Team Member 1's Google Calendar?",
                eventId: targetId,
                slot: 1,
              });
              status = "pending";
            }
            break;
          }
          case "refresh_discovery": {
            if (refreshHandlerRef.current) {
              await refreshHandlerRef.current();
              finalReply = "Event discovery refreshed.";
            } else {
              const res = await fetch("/api/discover", { method: "POST" });
              const data = (await res.json()) as {
                ok?: boolean;
                error?: string;
                totalNew?: number;
              };
              if (!res.ok || !data.ok) {
                finalReply = data.error || "Event discovery could not run.";
                status = "error";
              } else {
                finalReply = `Discovery finished. Found ${data.totalNew ?? 0} new events.`;
                router.refresh();
              }
            }
            break;
          }
          default:
            break;
        }
      } catch (err) {
        finalReply =
          err instanceof Error ? err.message : "Something went wrong while running that action.";
        status = "error";
      }

      appendMessage({
        role: "assistant",
        text: finalReply,
        actionSummary: action.displaySummary,
        status,
      });
      speak(finalReply);
    },
    [appendMessage, pathname, router, speak]
  );

  const sendCommand = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setIsOpen(true);
      setMicError(null);
      setInterimTranscript("");
      appendMessage({ role: "user", text: cleaned });
      setIsProcessing(true);

      try {
        const res = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: cleaned,
            currentPath: pathname,
            currentEventId: eventIdRef.current ?? undefined,
            conversationHistory: historyRef.current.slice(-6),
          }),
        });
        const data = (await res.json()) as { action?: VoiceAction; error?: string };
        if (!res.ok || !data.action) {
          const msg = data.error || "Voice command service failed.";
          appendMessage({ role: "assistant", text: msg, status: "error" });
          speak(msg);
          return;
        }
        await executeAction(data.action);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error processing voice command.";
        appendMessage({ role: "assistant", text: msg, status: "error" });
        speak(msg);
      } finally {
        setIsProcessing(false);
      }
    },
    [appendMessage, executeAction, pathname, speak]
  );

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(() => {
    setIsOpen(true);
    setMicError(null);
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecognitionCtor) {
      setMicError(
        "Speech recognition is not supported in this browser. Use the text input below instead (Chrome/Edge recommended)."
      );
      return;
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.lang = "en-IN";
      recognitionRef.current = recognition;

      let finalText = "";
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = "";
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || "";
          if (result.isFinal) {
            finalText += text;
          } else {
            interim += text;
          }
        }
        setInterimTranscript(finalText || interim);
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicError(
            "Microphone permission was denied. Allow microphone access in your browser settings or type your command below."
          );
        } else if (event.error === "no-speech") {
          setMicError("No speech detected. Tap the mic and try again.");
        } else {
          setMicError(`Microphone error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const toSend = finalText.trim();
        if (toSend) {
          void sendCommand(toSend);
        }
      };

      setIsListening(true);
      setInterimTranscript("");
      recognition.start();
    } catch (err) {
      setIsListening(false);
      setMicError(
        err instanceof Error ? err.message : "Could not start speech recognition."
      );
    }
  }, [sendCommand]);

  const confirmPendingAction = useCallback(async () => {
    const pending = pendingConfirmation;
    if (!pending || !pending.eventId) return;
    setPendingConfirmation(null);
    setIsProcessing(true);
    try {
      const res = await fetch("/api/calendar/add", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: pending.eventId,
          slot: pending.slot ?? 1,
          confirmed: true,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; htmlLink?: string };
      if (!res.ok || !data.ok) {
        const msg = data.error || "Could not add event to Google Calendar.";
        appendMessage({ role: "assistant", text: msg, status: "error" });
        speak(msg);
      } else {
        const msg = "Confirmed! Event has been added to Google Calendar.";
        appendMessage({
          role: "assistant",
          text: msg,
          actionSummary: "Added to Google Calendar",
          status: "ok",
        });
        speak(msg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to add event to Google Calendar.";
      appendMessage({ role: "assistant", text: msg, status: "error" });
      speak(msg);
    } finally {
      setIsProcessing(false);
    }
  }, [appendMessage, pendingConfirmation, speak]);

  const cancelPendingAction = useCallback(() => {
    setPendingConfirmation(null);
    appendMessage({ role: "assistant", text: "Cancelled. Nothing was added to Google Calendar." });
  }, [appendMessage]);

  const clearHistory = useCallback(() => {
    setMessages([]);
    historyRef.current = [];
    setPendingConfirmation(null);
    setMicError(null);
  }, []);

  const registerEventContext = useCallback(
    (eventId: string | null, onAnalyze?: () => Promise<void>) => {
      eventIdRef.current = eventId;
      analyzeHandlerRef.current = onAnalyze ?? null;
    },
    []
  );

  const registerFilterHandler = useCallback(
    (handler: ((filters: EventFilterParams) => void) | null) => {
      filterHandlerRef.current = handler;
    },
    []
  );

  const registerRefreshHandler = useCallback((handler: (() => Promise<void>) | null) => {
    refreshHandlerRef.current = handler;
  }, []);

  return (
    <VoiceContext.Provider
      value={{
        isOpen,
        setIsOpen,
        isListening,
        isProcessing,
        isSpeaking,
        speechSupported,
        speakEnabled,
        setSpeakEnabled,
        interimTranscript,
        micError,
        messages,
        pendingConfirmation,
        startListening,
        stopListening,
        sendCommand,
        confirmPendingAction,
        cancelPendingAction,
        clearHistory,
        registerEventContext,
        registerFilterHandler,
        registerRefreshHandler,
      }}
    >
      {children}
    </VoiceContext.Provider>
  );
}

export function useVoiceAssistant() {
  const ctx = useContext(VoiceContext);
  if (!ctx) {
    throw new Error("useVoiceAssistant must be used within VoiceAssistantProvider");
  }
  return ctx;
}
