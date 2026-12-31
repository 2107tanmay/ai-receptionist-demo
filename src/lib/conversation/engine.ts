import { verticalProfile } from "./verticals";
import { availableSlots, describeHours, describeSlot, describeSlotLong, isOpenAt } from "./hours";
import { classify } from "./intents";
import type {
  ConversationState,
  EngineConfig,
  EngineService,
  RespondInput,
  RespondResult,
  Step,
} from "./types";

/**
 * The receptionist, as a deterministic state machine over intents.
 *
 * Every turn is pure: (state, utterance, config, now) -> (state, replies).
 * No I/O, no clock reads, no randomness — so the dashboard, the browser
 * simulator, the Vapi webhook path and the test suite all drive the exact
 * same behaviour, and a seeded transcript can be replayed turn for turn.
 *
 * The optional LLM layer (src/lib/llm.ts) never decides anything here; it
 * only rephrases what this machine has already chosen to say.
 */

const MAX_REPROMPTS = 2;

function money(cents: number): string {
  return `$${Math.round(cents / 100)}`;
}

export function priceBand(service: EngineService): string {
  if (service.priceLowCents === service.priceHighCents) return money(service.priceLowCents);
  return `${money(service.priceLowCents)} to ${money(service.priceHighCents)}`;
}

function serviceById(config: EngineConfig, id?: string): EngineService | undefined {
  return id ? config.services.find((s) => s.id === id) : undefined;
}

function substitute(script: string, config: EngineConfig): string {
  return script
    .replaceAll("{{business}}", config.businessName)
    .replaceAll("{{city}}", config.city)
    .replaceAll("{{human}}", config.humanName)
    .replaceAll("{{phone}}", config.phone);
}

function firstName(full?: string): string {
  return full ? (full.split(" ")[0] ?? "") : "";
}

/** Opens a call: after-hours detection plus the configured greeting. */
export function startConversation(config: EngineConfig, now: Date): RespondResult {
  const afterHours = !isOpenAt(config, now);
  const greeting = substitute(
    afterHours ? config.afterHoursGreeting : config.greetingScript,
    config,
  );

  const state: ConversationState = {
    step: "triage",
    slots: {},
    outcome: "in_progress",
    asked: {},
    offeredSlots: [],
    faqsAnswered: [],
    afterHours,
    turns: [{ role: "agent", text: greeting, at: now.toISOString() }],
  };

  return { state, replies: [greeting], classification: { intent: "smalltalk" } };
}

interface Prompt {
  step: Step;
  text: string;
  /** Slots offered to the caller by this prompt, in order. */
  offered?: string[];
}

/**
 * The next thing to ask, given what we already know. One place decides the
 * running order, so an answer that arrives out of order (a caller who gives
 * their address before their name) simply skips a question.
 */
function nextPrompt(
  state: ConversationState,
  config: EngineConfig,
  now: Date,
  busySlots: string[],
): Prompt {
  const s = state.slots;
  const emergencyPath = s.urgency === "emergency" && config.escalateOnEmergency;
  // Once we have decided to take a message, stop asking booking questions —
  // the step itself gets overwritten as we collect name and number.
  const messageOnly = state.step === "take_message" || state.outcome === "message";

  if (!s.issueType) {
    return {
      step: "qualify_issue",
      text: `What's going on with ${verticalProfile(config.vertical).issueNoun}?`,
    };
  }
  if (!s.name) {
    return { step: "capture_name", text: "Can I get your name?" };
  }
  if (!s.phone) {
    return {
      step: "capture_phone",
      text: `Thanks${firstName(s.name) ? `, ${firstName(s.name)}` : ""}. What's the best number to reach you on?`,
    };
  }
  if (messageOnly) {
    return { step: "take_message", text: "" };
  }
  if (!s.addressLine) {
    return { step: "capture_address", text: "And what's the service address?" };
  }
  if (emergencyPath) {
    return { step: "escalated", text: "" };
  }
  if (!s.urgency) {
    return {
      step: "qualify_urgency",
      text: "Is this something that needs attention today, or can it wait for the next routine slot?",
    };
  }
  if (!s.propertyType) {
    return { step: "qualify_property", text: "Is this a home or a commercial property?" };
  }
  if (!s.chosenSlotIso) {
    const service = serviceById(config, s.serviceId);
    const slots = availableSlots(
      { ...config, slotMinutes: service?.durationMinutes ?? config.slotMinutes },
      now,
      busySlots,
      3,
    );
    if (slots.length === 0) {
      return {
        step: "take_message",
        text: `I don't have anything open on the schedule in the next two weeks. Let me take the details and have ${config.humanName} call you back.`,
      };
    }
    const list = slots.map((x) => x.label);
    const spoken =
      list.length === 1
        ? list[0]
        : `${list.slice(0, -1).join(", ")}, or ${list[list.length - 1]}`;
    return {
      step: "offer_slot",
      text: `I can get a technician out ${spoken}. Which works best?`,
      offered: slots.map((x) => x.iso),
    };
  }
  return { step: "confirm_booking", text: "" };
}

function askedTooOften(state: ConversationState, step: Step): boolean {
  return (state.asked[step] ?? 0) > MAX_REPROMPTS;
}

/** Applies the next prompt, counting re-asks so the agent never loops forever. */
function pushPrompt(
  state: ConversationState,
  replies: string[],
  config: EngineConfig,
  now: Date,
  busySlots: string[],
): void {
  const prompt = nextPrompt(state, config, now, busySlots);

  // Emergency hand-off and completed bookings are terminal: say the closing
  // line rather than another question.
  if (prompt.step === "escalated") {
    escalate(state, replies, config, "emergency");
    return;
  }
  if (prompt.step === "confirm_booking") {
    confirmBooking(state, replies, config);
    return;
  }

  if (askedTooOften(state, prompt.step)) {
    // Three refusals on one field: stop interrogating, take a message.
    state.step = "take_message";
    state.outcome = "message";
    replies.push(
      `No problem — I'll pass what I have to ${config.humanName} and he'll follow up${
        state.slots.phone ? ` on ${state.slots.phone}` : ""
      }.`,
    );
    state.step = "closed";
    return;
  }

  state.asked[prompt.step] = (state.asked[prompt.step] ?? 0) + 1;
  state.step = prompt.step;
  state.offeredSlots = prompt.offered ?? [];
  if (prompt.text) replies.push(prompt.text);
}

function confirmBooking(state: ConversationState, replies: string[], config: EngineConfig): void {
  const s = state.slots;
  const service = serviceById(config, s.serviceId);
  const when = s.chosenSlotIso ? describeSlotLong(new Date(s.chosenSlotIso), config.timezone) : "";
  replies.push(
    `You're booked for ${when}. A technician will call ${s.phone} when they're on the way to ${s.addressLine}.` +
      (service ? ` We charge ${priceBand(service)} for ${service.name.toLowerCase()}, confirmed on site before any work starts.` : ""),
  );
  replies.push(`Anything else I can help with, ${firstName(s.name) || "before you go"}?`);
  state.step = "confirm_booking";
  state.outcome = "booked";
}

function escalate(
  state: ConversationState,
  replies: string[],
  config: EngineConfig,
  reason: string,
): void {
  state.step = "escalated";
  state.outcome = "escalated";
  state.escalationReason = reason;
  if (reason === "emergency") {
    replies.push(
      `${substitute(config.emergencyPolicy, config)} I'm paging ${config.humanName} now — he'll call you on ${
        state.slots.phone ?? "this number"
      } within a few minutes.`,
    );
  } else {
    replies.push(
      `Of course. I'm putting you through to ${config.humanName} on ${config.humanPhone}. If he doesn't pick up, he'll call you straight back.`,
    );
  }
}

/** One caller turn. Returns a new state — the input state is not mutated. */
export function respond(input: RespondInput): RespondResult {
  const { utterance, config, now } = input;
  const busySlots = input.busySlots ?? [];
  const state: ConversationState = structuredClone(input.state);
  const replies: string[] = [];

  const classification = classify(utterance, state, config);
  state.turns.push({
    role: "caller",
    text: utterance,
    at: now.toISOString(),
    intent: classification.intent,
  });

  // Carry every value the classifier found, whichever intent delivered it.
  if (classification.urgency) state.slots.urgency = classification.urgency;
  if (classification.propertyType) state.slots.propertyType = classification.propertyType;
  if (classification.serviceId) {
    state.slots.serviceId = classification.serviceId;
    state.slots.issueType ??= serviceById(config, classification.serviceId)?.name;
  }

  switch (classification.intent) {
    case "spam": {
      state.step = "spam";
      state.outcome = "spam";
      replies.push(
        `We're not taking marketing calls. Please add this number to your do-not-call list. Goodbye.`,
      );
      break;
    }

    case "human_request": {
      escalate(state, replies, config, classification.value ?? "caller asked for a person");
      break;
    }

    case "emergency": {
      state.slots.urgency = "emergency";
      state.slots.issueType ??= classification.value ?? utterance.slice(0, 120);
      if (!config.escalateOnEmergency) {
        replies.push(substitute(config.emergencyPolicy, config));
      }
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "request_callback": {
      state.step = "take_message";
      state.outcome = "message";
      state.slots.issueType ??= "callback requested, issue not described";
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "ask_hours": {
      replies.push(
        `${describeHours(config)}.` +
          (state.afterHours ? ` You've reached us outside those hours, but I can still book you in.` : ""),
      );
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "ask_service_area": {
      replies.push(substitute(config.serviceAreaNote, config));
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "ask_pricing": {
      const service = serviceById(config, classification.serviceId);
      if (service) {
        replies.push(
          `${service.name} runs ${priceBand(service)}. ${service.description} The technician confirms the exact figure on site before starting.`,
        );
      } else {
        const bands = config.services
          .filter((s) => !s.isEmergency)
          .slice(0, 3)
          .map((s) => `${s.name.toLowerCase()} ${priceBand(s)}`);
        replies.push(
          `It depends on the job — ${bands.join(", ")}. Tell me what's happening and I'll give you the right band.`,
        );
      }
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "ask_emergency_policy": {
      replies.push(substitute(config.emergencyPolicy, config));
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "faq": {
      const faq = config.faqs.find((f) => f.id === classification.faqId);
      if (faq) {
        replies.push(faq.answer);
        state.faqsAnswered.push(faq.id);
      }
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "provide_name": {
      state.slots.name = classification.value;
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "provide_phone": {
      state.slots.phone = classification.value;
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "provide_address": {
      state.slots.addressLine = classification.value;
      state.slots.city = classification.city ?? config.city;
      state.slots.state = classification.state ?? config.state;
      state.slots.zip = classification.zip;
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "book_appointment":
    case "provide_issue": {
      if (!state.slots.issueType) {
        state.slots.issueType = classification.value ?? utterance.slice(0, 120);
      }
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "choose_slot": {
      const iso = state.offeredSlots[classification.slotIndex ?? 0];
      if (!iso) {
        pushPrompt(state, replies, config, now, busySlots);
        break;
      }
      if (busySlots.includes(iso)) {
        // Someone took it between the offer and the answer.
        replies.push(`${describeSlot(new Date(iso), config.timezone)} has just gone. Let me find the next one.`);
        state.offeredSlots = [];
        state.asked.offer_slot = 0;
        pushPrompt(state, replies, config, now, busySlots);
        break;
      }
      state.slots.chosenSlotIso = iso;
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "affirm": {
      if (state.step === "confirm_booking") {
        // "Anything else?" → yes. Keep the booking, keep listening.
        replies.push("Go ahead.");
        state.step = "triage";
        break;
      }
      if (state.step === "offer_slot" && state.offeredSlots.length > 0) {
        state.slots.chosenSlotIso = state.offeredSlots[0];
      }
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "deny": {
      if (state.step === "confirm_booking" || state.outcome === "booked") {
        replies.push(
          `You're all set then. We'll see you ${
            state.slots.chosenSlotIso
              ? describeSlot(new Date(state.slots.chosenSlotIso), config.timezone)
              : "soon"
          }. Thanks for calling ${config.businessName}.`,
        );
        state.step = "closed";
        break;
      }
      if (state.step === "offer_slot") {
        replies.push(
          `No problem. I'll take your details and have ${config.humanName} call you to find a time that suits.`,
        );
        state.step = "take_message";
        state.outcome = "message";
        pushPrompt(state, replies, config, now, busySlots);
        break;
      }
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }

    case "goodbye": {
      if (state.outcome === "booked") {
        replies.push(`Thanks for calling ${config.businessName}. See you ${
          state.slots.chosenSlotIso
            ? describeSlot(new Date(state.slots.chosenSlotIso), config.timezone)
            : "soon"
        }.`);
      } else if (state.slots.phone || state.slots.name) {
        replies.push(
          `I'll pass your details to ${config.humanName} and he'll follow up. Thanks for calling.`,
        );
        state.outcome = "message";
      } else {
        replies.push(`Thanks for calling ${config.businessName}.`);
        state.outcome = "abandoned";
      }
      state.step = "closed";
      break;
    }

    case "smalltalk": {
      if (state.step === "triage" && !state.slots.issueType) {
        replies.push("What can I help you with today?");
        state.asked.qualify_issue = (state.asked.qualify_issue ?? 0) + 1;
        state.step = "qualify_issue";
      } else {
        pushPrompt(state, replies, config, now, busySlots);
      }
      break;
    }

    default: {
      // Unknown: acknowledge, do not pretend, and re-ask the open question.
      replies.push("Sorry, I didn't catch that.");
      pushPrompt(state, replies, config, now, busySlots);
      break;
    }
  }

  // The take_message path has no further questions once we hold a callback
  // number — close it out rather than asking for an address we won't use.
  if (
    state.outcome === "message" &&
    state.step !== "closed" &&
    state.slots.phone &&
    state.slots.issueType
  ) {
    replies.push(
      `Got it. ${config.humanName} will call you on ${state.slots.phone}. Thanks for calling ${config.businessName}.`,
    );
    state.outcome = "message";
    state.step = "closed";
  }

  for (const text of replies) {
    state.turns.push({ role: "agent", text, at: now.toISOString() });
  }

  return { state, replies, classification };
}

/** True once no further caller turn is expected. */
export function isTerminal(state: ConversationState): boolean {
  return state.step === "closed" || state.step === "escalated" || state.step === "spam";
}
