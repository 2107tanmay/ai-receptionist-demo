import {
  dispatchRequestPatternsFor,
  emergencyPatternsFor,
  type VerticalKey,
} from "./verticals";
import type {
  Classification,
  ConversationState,
  EngineConfig,
  PropertyType,
  Urgency,
} from "./types";

/**
 * Deterministic intent classification. No model call, no network, no
 * randomness: the same utterance in the same state always produces the same
 * intent, which is what makes the engine testable and the demo repeatable.
 *
 * Order matters. Safety-critical intents (emergency, human request, spam)
 * are matched before anything conversational, so "there's water pouring
 * through the ceiling, can you tell me your prices" triages as an emergency.
 */


/**
 * Words that flip a phrase's meaning. Checked only in the text BEFORE a match,
 * never inside it, because several real emergencies begin with a negative:
 * "no water", "no heat", "no power". For those the match starts at the "no",
 * so there is nothing before it and the phrase survives.
 */
const NEGATOR_BEFORE =
  /\b(not|no|nothing|none|never|without|isn'?t|wasn'?t|aren'?t|ain'?t|don'?t|doesn'?t|didn'?t)\b[\s\w]{0,14}$/;

/**
 * True when a pattern matches and the match is not negated.
 *
 * Without this, "it's not an emergency", "not urgent" and "no flooding
 * thankfully" all triaged as emergencies — the caller's denial was read as
 * the thing they were denying, and the owner got paged for a quote request.
 */
export function matchesUnnegated(lower: string, patterns: RegExp[]): boolean {
  for (const re of patterns) {
    const m = re.exec(lower);
    if (!m) continue;
    if (!NEGATOR_BEFORE.test(lower.slice(0, m.index))) return true;
  }
  return false;
}

const HUMAN_PATTERNS = [
  /\b(speak|talk) (to|with) (a|an|the) ?(real )?(person|human|manager|owner|supervisor|someone)\b/,
  /\bget me (a|an|the) (person|human|manager|owner|supervisor)\b/,
  /\bi(s| is)? (there )?(a )?human\b/,
  /\bare you (a )?(robot|bot|ai|machine|computer)\b/,
  /\btransfer me\b/,
  /\bfile a complaint\b/,
  /\bmy (lawyer|attorney)\b/,
];

const SPAM_PATTERNS = [
  /\bgoogle (business )?(listing|profile)\b/,
  /\bseo\b/,
  /\brank(ing)? (you|your (site|website|business))\b/,
  /\bfirst page of google\b/,
  /\bsolar (panel|quote|program)\b/,
  /\bextended (auto |vehicle )?warranty\b/,
  /\bbusiness (loan|funding|capital)\b/,
  /\bmerchant (services|account)\b/,
  /\bare you the (owner|decision maker)\b.*\b(marketing|advertis|leads)\b/,
  /\blower(ing)? your (credit card )?processing (rate|fee)/,
  /\bcourtesy call\b/,
];

const HOURS_PATTERNS = [
  /\b(what|when) (time|are|do) (you|your|yall|y'all)?\s*(open|close|closing|hours)\b/,
  /\b(are|r) (you|yall|y'all) open\b/,
  /\bbusiness hours\b/,
  /\bwhat are your hours\b/,
  /\bopen (on )?(sunday|saturday|weekend|today|tomorrow)\b/,
  /\bhours\b/,
];

const AREA_PATTERNS = [
  /\b(do|dont|don'?t) you (service|serve|cover|come (out )?to)\b/,
  /\bservice area\b/,
  /\bhow far\b/,
  /\bdo you (travel|go) (to|out)\b/,
  /\bare you in (the )?area\b/,
];

const PRICING_PATTERNS = [
  /\bhow much\b/,
  /\bprice(s|ing)?\b/,
  /\bcost(s)?\b/,
  /\brate(s)?\b/,
  /\bcharge\b/,
  /\bquote\b/,
  /\bestimate\b/,
  /\bballpark\b/,
  /\bfee\b/,
];

const EMERGENCY_POLICY_PATTERNS = [
  /\b(after|out of) hours\b/,
  /\b24[\/ ]?7\b/,
  /\bovernight\b/,
  /\b(middle of the )?night\b/,
  /\bemergency (policy|call ?out|rate|fee|service)\b/,
  /\bweekend (rate|fee|call)\b/,
];

const BOOKING_PATTERNS = [
  /\b(book|schedule|set ?up|make|get) (an? )?(appointment|appt|visit|service call|time|slot)\b/,
  /\bcan (someone|somebody|you) come (out|by|over)\b/,
  /\bi(')?d like (to )?(book|schedule)\b/,
  /\bget on the (schedule|books)\b/,
];

/** The caller wants a human to ring back rather than a slot now. */
const CALLBACK_PATTERNS = [
  /\b(call|ring|phone|get back to) me back\b/,
  /\b(can|could) (someone|somebody|you) call me\b/,
  /\bhave (someone|somebody|him|her|them) call me\b/,
  /\bleave (a )?message\b/,
  /\bi'?ll think about it\b/,
  /\blet me think\b/,
  /\btake my (number|details)\b/,
];

const GOODBYE_PATTERNS = [
  /^(bye|goodbye|thanks,? bye|that'?s (all|it)|nothing else|we'?re good|all good)\b/,
  /\bthat'?s everything\b/,
  /\bhave a (good|nice) (day|one)\b/,
  /\bwrong number\b/,
  /\b(bye|goodbye)\s*$/,
];

const AFFIRM = /^(yes|yeah|yep|yup|sure|ok(ay)?|sounds good|that works|correct|right|please do|go ahead|perfect|great|do it|confirm(ed)?|affirmative|uh huh|mhm|fine|works for me|y)\b/;
const DENY = /^(no|nope|nah|not really|don'?t|do not|negative|cancel|neither|none of those|n)\b/;

const SMALLTALK_PATTERNS = [
  /^(hi|hello|hey|howdy|good (morning|afternoon|evening))\b/,
  /\bhow are you\b/,
  /\bthank(s| you)\b/,
];

/** US phone: tolerates (512) 555-0147, 512-555-0147, 5125550147, spoken digits. */
const PHONE_RE = /(?:\+?1[\s.-]?)?\(?([2-9]\d{2})\)?[\s.-]?(\d{3})[\s.-]?(\d{4})(?!\d)/;

const SPOKEN_DIGITS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};

/** "five one two five five five oh one four seven" → "5125550147" */
function digitsFromWords(text: string): string {
  const tokens = text.toLowerCase().split(/[\s,-]+/);
  let run = "";
  let best = "";
  for (const t of tokens) {
    const d = SPOKEN_DIGITS[t] ?? (/^\d+$/.test(t) ? t : null);
    if (d) {
      run += d;
    } else {
      if (run.length > best.length) best = run;
      run = "";
    }
  }
  return run.length > best.length ? run : best;
}

/** Normalises any accepted phone spelling to "(512) 555-0147", or null. */
export function normalizePhone(text: string): string | null {
  const direct = PHONE_RE.exec(text.replace(/[^\d()+.\s-]/g, " "));
  if (direct) return `(${direct[1]}) ${direct[2]}-${direct[3]}`;

  const spoken = digitsFromWords(text);
  const ten = spoken.length === 11 && spoken.startsWith("1") ? spoken.slice(1) : spoken;
  if (ten.length === 10 && /^[2-9]/.test(ten)) {
    return `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}`;
  }
  return null;
}

const NAME_NOISE =
  /^(my name is|this is|it'?s|i'?m|im|name'?s|the name is|you can call me|call me)\s+/i;

const NAME_WORD = /^[A-Za-z][A-Za-z'.-]{1,24}$/;

/** Words that mean the caller answered with a sentence, not a name. */
const NOT_A_NAME = /\b(the|and|but|is|was|are|a|an|my|your|please|sorry|yes|no|not|it|of|for|to|with|that|this|here|there|just|need|want|have|can|will|would)\b/i;

/** Pulls a plausible person's name out of a reply to "who's calling?". */
export function extractName(text: string): string | null {
  const stripped = text.trim().replace(NAME_NOISE, "").replace(/[.,!?]+$/, "");
  if (NOT_A_NAME.test(stripped)) return null;
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return null;
  if (!words.every((w) => NAME_WORD.test(w))) return null;
  return words
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

const ADDRESS_RE =
  /\b(\d{1,6})\s+([A-Za-z0-9'.\s-]{2,60}?)\s*(st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|cir|circle|way|trail|trl|pkwy|parkway|cv|cove|loop|ter|terrace|place|pl)\b\.?/i;

export interface ParsedAddress {
  addressLine: string;
  city?: string;
  state?: string;
  zip?: string;
}

/** Parses "1204 Parkfield Dr, Austin TX 78758" into its parts. */
export function extractAddress(text: string, fallbackCity?: string, fallbackState?: string): ParsedAddress | null {
  const m = ADDRESS_RE.exec(text);
  if (!m) return null;

  const addressLine = `${m[1]} ${(m[2] ?? "").trim().replace(/\s+/g, " ")} ${m[3]}`
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

  const zip = /\b(\d{5})(?:-\d{4})?\b/.exec(text.slice(m.index + m[0].length))?.[1];
  const tail = text.slice(m.index + m[0].length);
  const cityMatch = /,\s*([A-Za-z][A-Za-z\s.'-]{2,30}?)\s*(?:,|\s)\s*(?:TX|Texas)\b/i.exec(tail);
  const city = cityMatch?.[1]?.trim() ??
    (/\b(austin|round rock|cedar park|pflugerville|georgetown|buda|kyle|leander|manor|del valle|lakeway)\b/i.exec(text)?.[1]);

  return {
    addressLine,
    city: city ? city.replace(/\b\w/g, (c) => c.toUpperCase()) : fallbackCity,
    state: /\b(TX|Texas)\b/i.test(text) ? "TX" : fallbackState,
    zip,
  };
}

function matchService(text: string, config: EngineConfig) {
  const lower = text.toLowerCase();
  let best: { id: string; name: string; hits: number } | null = null;
  for (const s of config.services) {
    const hits = s.keywords.filter((k) => k && lower.includes(k.toLowerCase())).length +
      (lower.includes(s.name.toLowerCase()) ? 2 : 0);
    if (hits > 0 && (!best || hits > best.hits)) best = { id: s.id, name: s.name, hits };
  }
  return best;
}

function matchFaq(text: string, config: EngineConfig, already: string[]) {
  const lower = text.toLowerCase();
  let best: { id: string; hits: number } | null = null;
  for (const f of config.faqs) {
    if (already.includes(f.id)) continue;
    const hits = f.keywords.filter((k) => k && lower.includes(k.toLowerCase())).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { id: f.id, hits };
  }
  return best;
}

function detectUrgency(text: string, vertical: VerticalKey): Urgency | undefined {
  const lower = text.toLowerCase();
  if (matchesUnnegated(lower, emergencyPatternsFor(vertical))) return "emergency";
  if (/\b(today|asap|as soon as possible|soon as you can|tonight|this morning|this afternoon|right now)\b/.test(lower)) return "urgent";
  if (/\b(quote|estimate|pricing|thinking about|planning|budget|ballpark)\b/.test(lower)) return "quote";
  if (/\b(whenever|no rush|next week|tomorrow|sometime|not urgent|any ?time|can wait|wait(s)? (until|till)|no hurry)\b/.test(lower)) return "routine";
  return undefined;
}

function detectPropertyType(text: string): PropertyType | undefined {
  const lower = text.toLowerCase();
  if (/\b(commercial|office|restaurant|shop|store|warehouse|business|tenant|strip (mall|center)|building)\b/.test(lower)) return "commercial";
  if (/\b(home|house|residential|apartment|condo|duplex|rental property|my place|townhouse)\b/.test(lower)) return "residential";
  return undefined;
}

/** Spoken ordinals and times a caller uses to pick one of the offered slots. */
function detectSlotChoice(text: string, offered: string[]): number | undefined {
  if (offered.length === 0) return undefined;
  const lower = text.toLowerCase();
  const ordinals: [RegExp, number][] = [
    [/\b(first|1st|number one|option one|the one|earliest|soonest)\b/, 0],
    [/\b(second|2nd|number two|option two)\b/, 1],
    [/\b(third|3rd|number three|option three|last one|latest)\b/, 2],
  ];
  for (const [re, idx] of ordinals) {
    if (re.test(lower) && idx < offered.length) return idx;
  }

  // Match on the spoken day or hour of each offered slot: "Thursday works",
  // "the 10 o'clock one".
  for (const [i, iso] of offered.entries()) {
    const day = new Date(iso)
      .toLocaleDateString("en-US", { weekday: "long", timeZone: "America/Chicago" })
      .toLowerCase();
    if (lower.includes(day)) return i;
  }
  for (const [i, iso] of offered.entries()) {
    const hour = new Date(iso).toLocaleString("en-US", {
      hour: "numeric",
      hour12: true,
      timeZone: "America/Chicago",
    });
    const h = hour.split(" ")[0] ?? "";
    if (new RegExp(`\\b${h}\\s*(o'?clock|am|pm|a\\.m|p\\.m)?\\b`).test(lower)) return i;
  }
  return undefined;
}

export function classify(
  utterance: string,
  state: ConversationState,
  config: EngineConfig,
): Classification {
  const text = utterance.trim();
  const lower = text.toLowerCase();

  // 1. Safety and routing first — these override whatever step we are on.
  if (SPAM_PATTERNS.some((re) => re.test(lower))) return { intent: "spam" };
  if (HUMAN_PATTERNS.some((re) => re.test(lower))) return { intent: "human_request" };

  const escalateHit = config.escalateKeywords.find(
    (k) => k.trim().length > 2 && lower.includes(k.trim().toLowerCase()),
  );
  if (escalateHit) return { intent: "human_request", value: escalateHit };

  if (matchesUnnegated(lower, emergencyPatternsFor(config.vertical))) {
    const svc = matchService(text, config);
    return { intent: "emergency", urgency: "emergency", serviceId: svc?.id, value: svc?.name };
  }

  // 2. Step-directed parsing: an answer to the question we just asked.
  if (state.step === "capture_phone") {
    const phone = normalizePhone(text);
    if (phone) return { intent: "provide_phone", value: phone };
  }
  if (state.step === "capture_address") {
    const addr = extractAddress(text, config.city, config.state);
    if (addr) return { intent: "provide_address", value: addr.addressLine, ...addr };
  }
  if (state.step === "capture_name") {
    const name = extractName(text);
    if (name) return { intent: "provide_name", value: name };
  }
  if (state.step === "offer_slot" || state.step === "confirm_booking") {
    const slotIndex = detectSlotChoice(text, state.offeredSlots);
    if (slotIndex !== undefined) return { intent: "choose_slot", slotIndex };
  }
  // Either qualifying question accepts an answer to the other one: callers
  // answer "it's a rental, whenever suits" in one breath.
  if (state.step === "qualify_property" || state.step === "qualify_urgency") {
    const urgency = detectUrgency(text, config.vertical);
    const propertyType = detectPropertyType(text);
    if (urgency || propertyType) return { intent: "provide_issue", urgency, propertyType };
  }

  // 3. Questions the receptionist must be able to answer at any point.
  if (EMERGENCY_POLICY_PATTERNS.some((re) => re.test(lower))) return { intent: "ask_emergency_policy" };
  if (PRICING_PATTERNS.some((re) => re.test(lower))) {
    const svc = matchService(text, config);
    return { intent: "ask_pricing", serviceId: svc?.id, value: svc?.name };
  }
  if (AREA_PATTERNS.some((re) => re.test(lower))) return { intent: "ask_service_area" };
  if (HOURS_PATTERNS.some((re) => re.test(lower))) return { intent: "ask_hours" };

  const faq = matchFaq(text, config, state.faqsAnswered);
  if (faq && /\?|\b(do|does|can|is|are|what|how|when|why|who)\b/.test(lower)) {
    return { intent: "faq", faqId: faq.id };
  }

  // 4. Intent to book, to be called back, or a described problem.
  if (CALLBACK_PATTERNS.some((re) => re.test(lower))) return { intent: "request_callback" };
  if (BOOKING_PATTERNS.some((re) => re.test(lower)) || dispatchRequestPatternsFor(config.vertical).some((re) => re.test(lower))) {
    const svc = matchService(text, config);
    return {
      intent: "book_appointment",
      serviceId: svc?.id,
      value: svc?.name,
      urgency: detectUrgency(text, config.vertical),
      propertyType: detectPropertyType(text),
    };
  }

  const svc = matchService(text, config);
  if (svc) {
    return {
      intent: "provide_issue",
      serviceId: svc.id,
      value: svc.name,
      urgency: detectUrgency(text, config.vertical),
      propertyType: detectPropertyType(text),
    };
  }

  // 5. Generic shapes.
  if (GOODBYE_PATTERNS.some((re) => re.test(lower))) return { intent: "goodbye" };
  if (AFFIRM.test(lower)) return { intent: "affirm" };
  if (DENY.test(lower)) return { intent: "deny" };
  if (SMALLTALK_PATTERNS.some((re) => re.test(lower))) return { intent: "smalltalk" };

  // A free-text problem description during triage still counts as the issue.
  if ((state.step === "triage" || state.step === "qualify_issue") && text.split(/\s+/).length >= 3) {
    return {
      intent: "provide_issue",
      value: text.slice(0, 120),
      urgency: detectUrgency(text, config.vertical),
      propertyType: detectPropertyType(text),
    };
  }

  return { intent: "unknown" };
}

export { detectUrgency, detectPropertyType, matchService, detectSlotChoice };
