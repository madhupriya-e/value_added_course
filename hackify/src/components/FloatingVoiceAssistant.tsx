"use client";

import { useState } from "react";
import {
  Loader2,
  Mic,
  MicOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useVoiceAssistant } from "./VoiceAssistantProvider";

const QUICK_COMMANDS = [
  "Find hackathons near Coimbatore",
  "Show offline events with free registration",
  "Show events without calendar conflicts",
  "Go to my saved events",
];

export function FloatingVoiceAssistant() {
  const {
    isOpen,
    setIsOpen,
    isListening,
    isProcessing,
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
  } = useVoiceAssistant();

  const [textInput, setTextInput] = useState("");

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!textInput.trim()) return;
    const cmd = textInput;
    setTextInput("");
    await sendCommand(cmd);
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          aria-label="Voice Assistant Panel"
          className="flex w-[340px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
            <div className="flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  isListening
                    ? "bg-rose-500"
                    : isProcessing
                    ? "bg-indigo-600"
                    : "bg-emerald-500"
                }`}
              />
              <div>
                <p className="text-xs font-semibold text-slate-900">Hackify Voice Assistant</p>
                <p className="text-[11px] text-slate-500">
                  {isListening
                    ? "Listening..."
                    : isProcessing
                    ? "Processing command..."
                    : speechSupported
                    ? "Ready for voice or text"
                    : "Text fallback mode"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSpeakEnabled(!speakEnabled)}
                title={speakEnabled ? "Mute spoken responses" : "Enable spoken responses"}
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              >
                {speakEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={clearHistory}
                title="Clear conversation"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Minimize voice assistant"
                className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="max-h-72 space-y-2.5 overflow-y-auto px-4 py-3 text-xs">
            {messages.length === 0 && !interimTranscript && !micError && (
              <div className="space-y-2">
                <p className="text-slate-500">
                  Control discovery, filters, event analysis, calendar checks, and navigation using
                  your voice. Try:
                </p>
                <div className="flex flex-col gap-1.5">
                  {QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => void sendCommand(cmd)}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60"
                    >
                      &ldquo;{cmd}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3 py-2 leading-relaxed ${
                    m.role === "user"
                      ? "bg-indigo-700 text-white"
                      : m.status === "error"
                      ? "border border-rose-200 bg-rose-50 text-rose-800"
                      : "border border-slate-200 bg-slate-50 text-slate-800"
                  }`}
                >
                  {m.text}
                </div>
                {m.actionSummary && m.role === "assistant" && (
                  <span className="mt-1 px-1 text-[10px] text-slate-400">
                    Action: {m.actionSummary}
                  </span>
                )}
              </div>
            ))}

            {isListening && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-indigo-900">
                <span className="font-medium">Hearing:</span>{" "}
                {interimTranscript || "Speak now..."}
              </div>
            )}

            {isProcessing && (
              <div className="flex items-center gap-2 text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-700" />
                <span>Understanding and executing command...</span>
              </div>
            )}

            {micError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
                {micError}
              </div>
            )}

            {pendingConfirmation && (
              <div className="rounded-xl border border-indigo-300 bg-indigo-50 p-3">
                <p className="font-semibold text-indigo-950">Confirmation required</p>
                <p className="mt-0.5 text-[11px] text-indigo-900">
                  {pendingConfirmation.label}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void confirmPendingAction()}
                    className="rounded-md bg-indigo-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-800"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={cancelPendingAction}
                    className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Text fallback input */}
          <form
            onSubmit={handleTextSubmit}
            className="flex items-center gap-2 border-t border-slate-100 bg-white px-3 py-2.5"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Or type a command..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || isProcessing}
              aria-label="Send command"
              className="rounded-lg bg-slate-900 p-1.5 text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      )}

      {/* Persistent floating microphone button */}
      <div className="relative flex items-center gap-2">
        {isListening && (
          <span className="animate-pulse-ring pointer-events-none absolute right-0 h-14 w-14 rounded-full bg-rose-400/60" />
        )}
        <button
          type="button"
          onClick={() => {
            if (isListening) {
              stopListening();
            } else {
              startListening();
            }
          }}
          aria-label={isListening ? "Stop listening" : "Activate voice assistant"}
          className={`relative flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition focus:outline-none focus:ring-4 focus:ring-indigo-200 ${
            isListening
              ? "bg-rose-600 text-white hover:bg-rose-700"
              : "bg-indigo-700 text-white hover:bg-indigo-800"
          }`}
        >
          {isProcessing ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : isListening ? (
            <MicOff className="h-6 w-6" />
          ) : (
            <Mic className="h-6 w-6" />
          )}
        </button>
      </div>
    </div>
  );
}
