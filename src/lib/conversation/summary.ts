import { describeSlotLong } from "./hours";
import type { ConversationState, EngineConfig, Outcome } from "./types";

/**
 * Turns a finished call into the three things the dashboard shows: a one
 * paragraph summary, the key points, and the figures that feed analytics.
 *
 * Deterministic by design. With LLM_PROVIDER set, src/lib/llm.ts can
 * rewrite `summary` in nicer prose, but the extracted fields and every
 * number below come from here, so the dashboard never depends on a model.
 */

export interface CallSummary {
  summary: string;
  keyPoints: string[];
  outcome: Outcome;
  /** Cents that would have walked had nobody picked up. */
  recoveredValueCents: number;
  handleTimeSec: number;
}

function outcomeSentence(state: ConversationState, config: EngineConfig): string {
  switch (state.outcome) {
    case "booked":
      return state.slots.chosenSlotIso
        ? `Booked for ${describeSlotLong(new Date(state.slots.chosenSlotIso), config.timezone)}.`
        : "Booked.";
    case "escalated":
      return `Escalated to ${config.humanName}${
        state.escalationReason ? ` (${state.escalationReason})` : ""
      }.`;
    case "message":
      return `Message taken for callback${state.slots.phone ? ` on ${state.slots.phone}` : ""}.`;
    case "spam":
      return "Marketing call, ended by the receptionist.";
    case "abandoned":
      return "Caller hung up before giving any details.";
    default:
      return "Call still in progress.";
  }
}

/**
 * What the business keeps by answering rather than missing the call.
 * Booked = the midpoint of the matched service's price band. A message or an
 * escalation is a live lead but not yet revenue, so it is discounted. Spam
 * and hang-ups are worth nothing, and we say so rather than inflating the
 * headline number.
 */
export function recoveredValueCents(state: ConversationState, config: EngineConfig): number {
  const service = config.services.find((s) => s.id === state.slots.serviceId);
  const mid = service
    ? Math.round((service.priceLowCents + service.priceHighCents) / 2)
    : 28_000; // median Austin residential call-out when the service is unclear

  if (state.outcome === "booked") return mid;
  if (state.outcome === "escalated") return Math.round(mid * 0.6);
  if (state.outcome === "message") return Math.round(mid * 0.4);
  return 0;
}

export function summarize(
  state: ConversationState,
  config: EngineConfig,
  startedAt: Date,
  endedAt: Date,
): CallSummary {
  const s = state.slots;
  const service = config.services.find((x) => x.id === s.serviceId);

  const who = s.name ?? "Unidentified caller";
  const issue = s.issueType ?? service?.name ?? "no issue described";
  const where = s.addressLine
    ? `${s.addressLine}${s.city ? `, ${s.city}` : ""}${s.zip ? ` ${s.zip}` : ""}`
    : null;

  const parts = [
    `${who} called about ${issue.toLowerCase()}.`,
    s.urgency ? `Urgency: ${s.urgency}.` : null,
    s.propertyType ? `${s.propertyType === "commercial" ? "Commercial" : "Residential"} property.` : null,
    where ? `Address: ${where}.` : null,
    outcomeSentence(state, config),
    state.afterHours ? "Call arrived outside business hours." : null,
  ].filter(Boolean) as string[];

  const keyPoints = [
    s.phone ? `Callback: ${s.phone}` : "No callback number captured",
    service ? `Service: ${service.name}` : `Issue: ${issue}`,
    s.urgency === "emergency" ? "Flagged as an emergency" : null,
    where ? `Address: ${where}` : null,
    state.faqsAnswered.length > 0 ? `${state.faqsAnswered.length} question(s) answered from the FAQ` : null,
    state.afterHours ? "After hours" : null,
  ].filter(Boolean) as string[];

  return {
    summary: parts.join(" "),
    keyPoints,
    outcome: state.outcome,
    recoveredValueCents: recoveredValueCents(state, config),
    handleTimeSec: Math.max(1, Math.round((endedAt.getTime() - startedAt.getTime()) / 1000)),
  };
}

/** The extracted-fields panel on the call detail page. */
export function extractedFields(state: ConversationState) {
  const s = state.slots;
  return [
    { label: "Name", value: s.name ?? null },
    { label: "Phone", value: s.phone ?? null },
    { label: "Address", value: s.addressLine ?? null },
    { label: "City", value: s.city ?? null },
    { label: "ZIP", value: s.zip ?? null },
    { label: "Issue", value: s.issueType ?? null },
    { label: "Urgency", value: s.urgency ?? null },
    { label: "Property", value: s.propertyType ?? null },
  ];
}
