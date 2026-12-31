"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Mic, MicOff, PhoneOff, Send, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Status } from "@/components/primitives";
import { cn } from "@/lib/utils";
import type { ConversationState, TranscriptTurn } from "@/lib/conversation/types";

/* -------------------------------------------------------------- */
/* Web Speech API — typed just enough, since TS ships no lib types.   */
/* -------------------------------------------------------------- */

interface SpeechResultList {
  length: number;
  item(i: number): { 0: { transcript: string }; isFinal: boolean };
}
interface SpeechEvent {
  resultIndex: number;
  results: SpeechResultList;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/* -------------------------------------------------------------- */

const SUGGESTIONS = [
  "My kitchen sink is completely backed up",
  "How much do you charge to replace a water heater?",
  "Are you licensed and insured?",
  "Do you service Round Rock?",
  "There's water pouring out from under the heater",
  "I want to speak to a manager",
  "We can get your business on the first page of Google",
];

type Mode = "voice" | "type";

export function CallerSimulator({ callerNumber }: { callerNumber: string }) {
  const [state, setState] = useState<ConversationState | null>(null);
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [mode, setMode] = useState<Mode>("type");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [savedCallId, setSavedCallId] = useState<string | null>(null);
  const [micSupported, setMicSupported] = useState(true);

  const startedAt = useRef<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const stateRef = useRef<ConversationState | null>(null);
  stateRef.current = state;

  const live = state !== null && !["closed", "escalated", "spam"].includes(state.step);

  useEffect(() => {
    setMicSupported(recognitionCtor() !== null);
  }, []);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [turns, interim]);

  const speak = useCallback(
    (lines: string[]) => {
      if (muted || typeof window === "undefined" || !window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      for (const line of lines) {
        const u = new SpeechSynthesisUtterance(line);
        u.rate = 1.05;
        u.pitch = 1;
        window.speechSynthesis.speak(u);
      }
    },
    [muted],
  );

  const send = useCallback(
    async (utterance?: string) => {
      setBusy(true);
      setInterim("");
      try {
        const res = await fetch("/api/conversation", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            utterance
              ? { state: stateRef.current, utterance, callerNumber }
              : { callerNumber },
          ),
        });
        const data = (await res.json()) as {
          state?: ConversationState;
          replies?: string[];
          error?: string;
        };
        if (!res.ok || !data.state) {
          toast.error(data.error ?? "The receptionist did not answer. Check the dev server log.");
          return;
        }
        setState(data.state);
        setTurns(data.state.turns);
        speak(data.replies ?? []);
      } catch (err) {
        console.error(err);
        toast.error("Could not reach the receptionist.");
      } finally {
        setBusy(false);
      }
    },
    [callerNumber, speak],
  );

  const startCall = useCallback(async () => {
    startedAt.current = new Date().toISOString();
    setSavedCallId(null);
    setTurns([]);
    setState(null);
    stateRef.current = null;
    await send();
  }, [send]);

  const stopListening = useCallback(() => {
    recognition.current?.stop();
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setMicSupported(false);
      setMode("type");
      toast.error("This browser has no speech recognition. Use 'Type instead'.");
      return;
    }
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let finalText = "";
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results.item(i);
        if (r.isFinal) finalText += r[0].transcript;
        else interimText += r[0].transcript;
      }
      setInterim(interimText);
      if (finalText.trim()) {
        setListening(false);
        void send(finalText.trim());
      }
    };
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === "not-allowed") {
        toast.error("Microphone blocked. Allow access, or switch to 'Type instead'.");
        setMode("type");
      } else if (e.error !== "aborted" && e.error !== "no-speech") {
        toast.error(`Speech recognition error: ${e.error}`);
      }
    };
    rec.onend = () => setListening(false);
    recognition.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }, [send]);

  useEffect(() => () => recognition.current?.abort(), []);

  const endCall = useCallback(async () => {
    const current = stateRef.current;
    if (!current || !startedAt.current) return;
    stopListening();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setBusy(true);
    try {
      const res = await fetch("/api/calls", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          state: current,
          callerNumber,
          startedAtIso: startedAt.current,
          endedAtIso: new Date().toISOString(),
        }),
      });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        toast.error(data.error ?? "Could not save the call.");
        return;
      }
      setSavedCallId(data.id);
      setState(null);
      stateRef.current = null;
      toast.success("Call saved to the dashboard.");
    } catch (err) {
      console.error(err);
      toast.error("Could not save the call.");
    } finally {
      setBusy(false);
    }
  }, [callerNumber, stopListening]);

  const fields = useMemo(() => {
    const s = state?.slots ?? {};
    return [
      { label: "Name", value: s.name },
      { label: "Phone", value: s.phone },
      { label: "Address", value: s.addressLine },
      { label: "Issue", value: s.issueType },
      { label: "Urgency", value: s.urgency },
      { label: "Property", value: s.propertyType },
      {
        label: "Appointment",
        value: s.chosenSlotIso
          ? new Date(s.chosenSlotIso).toLocaleString("en-US", {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })
          : undefined,
      },
    ];
  }, [state]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      {/* ---------------- transcript ---------------- */}
      <section className="flex min-h-[520px] flex-col rounded-lg border border-line bg-surface">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span
              className={cn("status-dot", live ? "bg-ok" : state ? "bg-warn" : "bg-ink-3")}
              aria-hidden
            />
            <span className="text-sm font-medium">
              {live ? "Call in progress" : state ? "Call ended" : "Line idle"}
            </span>
            <span className="text-xs tabular-nums text-ink-3">{callerNumber}</span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label={muted ? "Unmute the receptionist" : "Mute the receptionist"}
              onClick={() => {
                setMuted((m) => !m);
                if (typeof window !== "undefined") window.speechSynthesis?.cancel();
              }}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </Button>
          </div>
        </header>

        <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          {turns.length === 0 && !savedCallId ? (
            <div className="flex h-full flex-col items-start justify-center gap-3 py-10">
              <h2 className="text-lg">Call the receptionist</h2>
              <p className="max-w-[60ch] text-sm text-ink-2">
                You are the caller. Start the call, then either talk through your microphone or
                type what you would say. The receptionist answers, qualifies the job, and books it
                into a real slot on the calendar.
              </p>
              <Button onClick={startCall} disabled={busy}>
                Start the call
              </Button>
            </div>
          ) : null}

          {turns.map((t, i) => (
            <TranscriptLine key={`${t.at}-${i}`} turn={t} />
          ))}

          {interim ? (
            <p className="ml-auto max-w-[80%] rounded-lg border border-dashed border-line px-3 py-2 text-sm text-ink-3">
              {interim}
            </p>
          ) : null}

          {savedCallId ? (
            <div className="rounded-lg border border-line bg-line-2 px-4 py-3 text-sm">
              Call saved.{" "}
              <Link href={`/calls/${savedCallId}`} className="font-medium text-signal underline">
                Open the call record
              </Link>{" "}
              to see the summary, extracted fields and outcome.
            </div>
          ) : null}
        </div>

        {/* ---------------- controls ---------------- */}
        <footer className="border-t border-line px-5 py-3">
          {state === null ? (
            <Button onClick={startCall} disabled={busy}>
              {savedCallId ? "Start another call" : "Start the call"}
            </Button>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Input mode"
                  className="flex overflow-hidden rounded-md border border-line"
                >
                  <button
                    type="button"
                    onClick={() => setMode("voice")}
                    disabled={!micSupported}
                    aria-pressed={mode === "voice"}
                    className={cn(
                      "px-3 py-1.5 text-xs transition-colors duration-150 disabled:opacity-40",
                      mode === "voice" ? "bg-signal text-signal-ink" : "text-ink-2 hover:bg-line-2",
                    )}
                  >
                    Talk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("type");
                      stopListening();
                    }}
                    aria-pressed={mode === "type"}
                    className={cn(
                      "border-l border-line px-3 py-1.5 text-xs transition-colors duration-150",
                      mode === "type" ? "bg-signal text-signal-ink" : "text-ink-2 hover:bg-line-2",
                    )}
                  >
                    Type instead
                  </button>
                </div>

                {mode === "voice" ? (
                  <Button
                    onClick={listening ? stopListening : startListening}
                    disabled={busy || !live}
                    variant={listening ? "secondary" : "default"}
                  >
                    {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                    {listening ? "Stop" : "Hold to speak"}
                  </Button>
                ) : null}

                <Button variant="outline" onClick={endCall} disabled={busy}>
                  <PhoneOff className="size-4" />
                  End call and save
                </Button>
              </div>

              {mode === "type" ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const text = draft.trim();
                    if (!text || busy || !live) return;
                    setDraft("");
                    void send(text);
                  }}
                >
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={live ? "Say something to the receptionist…" : "The call has ended"}
                    disabled={busy || !live}
                    aria-label="What you say to the receptionist"
                  />
                  <Button type="submit" disabled={busy || !live || draft.trim().length === 0}>
                    <Send className="size-4" />
                    Say it
                  </Button>
                </form>
              ) : null}

              {live ? (
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => void send(s)}
                      className="rounded-full border border-line px-2.5 py-1 text-2xs text-ink-2 transition-colors duration-150 hover:bg-line-2 hover:text-ink disabled:opacity-40"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </footer>
      </section>

      {/* ---------------- live extraction ---------------- */}
      <aside className="space-y-5">
        <div className="rounded-lg border border-line bg-surface p-5">
          <p className="metric-label">Captured this call</p>
          <dl className="mt-3 space-y-2.5">
            {fields.map((f) => (
              <div key={f.label} className="flex items-baseline justify-between gap-3 text-sm">
                <dt className="text-ink-3">{f.label}</dt>
                <dd
                  className={cn(
                    "text-right",
                    f.value ? "font-medium text-ink" : "text-ink-3",
                  )}
                >
                  {f.value ?? "—"}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="rounded-lg border border-line bg-surface p-5">
          <p className="metric-label">Call state</p>
          <div className="mt-3 space-y-2 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-ink-3">Step</span>
              <span className="font-mono text-xs">{state?.step ?? "idle"}</span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-ink-3">Outcome</span>
              <Status value={state?.outcome ?? "in_progress"} />
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-ink-3">Arrived</span>
              <span>{state?.afterHours ? "After hours" : "In hours"}</span>
            </div>
          </div>
          {!micSupported ? (
            <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
              This browser has no Web Speech API. Typing works exactly the same — the engine never
              sees the difference. Chrome and Edge support the microphone path.
            </p>
          ) : null}
        </div>
      </aside>
    </div>
  );
}

function TranscriptLine({ turn }: { turn: TranscriptTurn }) {
  const isCaller = turn.role === "caller";
  return (
    <div className={cn("flex flex-col gap-1", isCaller ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[80%] rounded-lg border px-3 py-2 text-sm",
          isCaller ? "border-line bg-line-2" : "border-line bg-surface",
        )}
      >
        {turn.text}
      </div>
      <span className="px-1 text-2xs text-ink-3">
        {isCaller ? "Caller" : "Receptionist"}
        {turn.intent ? ` · ${turn.intent}` : ""}
      </span>
    </div>
  );
}
