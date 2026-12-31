import type { VerticalKey } from "./verticals";
/** Shared vocabulary for the conversation engine. */

export type Role = "caller" | "agent" | "system";

export type Urgency = "emergency" | "urgent" | "routine" | "quote";
export type PropertyType = "residential" | "commercial";

export type Outcome =
  | "in_progress"
  | "booked"
  | "message"
  | "escalated"
  | "spam"
  | "abandoned";

/** Where the state machine currently is. */
export type Step =
  | "greeting"
  | "triage"
  | "capture_name"
  | "capture_phone"
  | "capture_address"
  | "qualify_issue"
  | "qualify_urgency"
  | "qualify_property"
  | "offer_slot"
  | "confirm_booking"
  | "take_message"
  | "escalated"
  | "spam"
  | "closed";

export type Intent =
  | "emergency"
  | "book_appointment"
  | "ask_hours"
  | "ask_service_area"
  | "ask_pricing"
  | "ask_emergency_policy"
  | "faq"
  | "human_request"
  | "request_callback"
  | "spam"
  | "provide_name"
  | "provide_phone"
  | "provide_address"
  | "provide_issue"
  | "choose_slot"
  | "affirm"
  | "deny"
  | "goodbye"
  | "smalltalk"
  | "unknown";

export interface Classification {
  intent: Intent;
  /** Populated when the intent carries a value (a name, a slot index, a FAQ id). */
  faqId?: string;
  serviceId?: string;
  slotIndex?: number;
  value?: string;
  urgency?: Urgency;
  propertyType?: PropertyType;
  /** Set by the address parser alongside `value` (the street line). */
  city?: string;
  state?: string;
  zip?: string;
}

export interface Slots {
  name?: string;
  phone?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  zip?: string;
  issueType?: string;
  serviceId?: string;
  urgency?: Urgency;
  propertyType?: PropertyType;
  chosenSlotIso?: string;
}

export interface TranscriptTurn {
  role: Role;
  text: string;
  at: string;
  intent?: Intent;
}

export interface ConversationState {
  step: Step;
  slots: Slots;
  outcome: Outcome;
  /** Re-prompt guard: how many times we have asked for each field. */
  asked: Record<string, number>;
  /** ISO strings currently on the table, in the order they were offered. */
  offeredSlots: string[];
  escalationReason?: string;
  /** FAQ ids already answered, so we do not repeat ourselves. */
  faqsAnswered: string[];
  afterHours: boolean;
  turns: TranscriptTurn[];
}

/* ------------------------------------------------------------------ */
/* Engine configuration — plain data, so the engine needs no database.   */
/* ------------------------------------------------------------------ */

export interface EngineService {
  id: string;
  name: string;
  keywords: string[];
  description: string;
  priceLowCents: number;
  priceHighCents: number;
  durationMinutes: number;
  isEmergency: boolean;
}

export interface EngineFaq {
  id: string;
  question: string;
  answer: string;
  keywords: string[];
}

export interface EngineHour {
  dayOfWeek: number;
  openMinute: number;
  closeMinute: number;
  closed: boolean;
}

export interface EngineConfig {
  businessName: string;
  /** Which trade this business is in; decides the emergency vocabulary. */
  vertical: VerticalKey;
  phone: string;
  city: string;
  state: string;
  timezone: string;
  greetingScript: string;
  afterHoursGreeting: string;
  serviceAreaNote: string;
  emergencyPolicy: string;
  humanName: string;
  humanPhone: string;
  escalateKeywords: string[];
  escalateOnEmergency: boolean;
  slotMinutes: number;
  bookingLeadHours: number;
  hours: EngineHour[];
  services: EngineService[];
  faqs: EngineFaq[];
}

export interface RespondInput {
  state: ConversationState;
  utterance: string;
  config: EngineConfig;
  now: Date;
  /** ISO start times already taken, so the engine never double-books. */
  busySlots?: string[];
}

export interface RespondResult {
  state: ConversationState;
  /** One or more agent utterances, spoken in order. */
  replies: string[];
  classification: Classification;
}
