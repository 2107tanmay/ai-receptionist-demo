import type { EngineConfig } from "./types";

/** Cut-down Mercer Plumbing config used by the tests. */
export function testConfig(overrides: Partial<EngineConfig> = {}): EngineConfig {
  return {
    businessName: "Mercer Plumbing & Drain",
    vertical: "plumbing",
    phone: "(512) 555-0170",
    city: "Austin",
    state: "TX",
    timezone: "America/Chicago",
    greetingScript: "Thanks for calling {{business}}, this is Avery. How can I help?",
    afterHoursGreeting: "Thanks for calling {{business}}. The office is closed, but I can still book you in.",
    serviceAreaNote: "We cover Austin and about thirty miles out.",
    emergencyPolicy: "For a burst pipe or no water we run a same-day make-safe call.",
    humanName: "Dave Mercer",
    humanPhone: "(512) 555-0171",
    escalateKeywords: ["manager", "supervisor", "owner", "complaint", "lawyer"],
    escalateOnEmergency: false,
    slotMinutes: 120,
    bookingLeadHours: 2,
    hours: [
      { dayOfWeek: 0, openMinute: 0, closeMinute: 0, closed: true },
      { dayOfWeek: 1, openMinute: 450, closeMinute: 1080, closed: false },
      { dayOfWeek: 2, openMinute: 450, closeMinute: 1080, closed: false },
      { dayOfWeek: 3, openMinute: 450, closeMinute: 1080, closed: false },
      { dayOfWeek: 4, openMinute: 450, closeMinute: 1080, closed: false },
      { dayOfWeek: 5, openMinute: 450, closeMinute: 1080, closed: false },
      { dayOfWeek: 6, openMinute: 480, closeMinute: 840, closed: false },
    ],
    services: [
      {
        id: "svc-drain",
        name: "Drain clearing",
        keywords: ["drain", "clog", "clogged", "backed up", "sink"],
        description: "Cable or hydro-jet up to 100 feet.",
        priceLowCents: 18_900,
        priceHighCents: 38_500,
        durationMinutes: 120,
        isEmergency: false,
      },
      {
        id: "svc-heater",
        name: "Water heater repair or replacement",
        keywords: ["water heater", "hot water", "tank", "pilot light"],
        description: "Diagnostic and repair.",
        priceLowCents: 24_500,
        priceHighCents: 189_000,
        durationMinutes: 180,
        isEmergency: false,
      },
      {
        id: "svc-emergency",
        name: "Emergency call-out",
        keywords: ["burst", "flooding", "no water"],
        description: "Same-day make-safe.",
        priceLowCents: 32_500,
        priceHighCents: 95_000,
        durationMinutes: 120,
        isEmergency: true,
      },
    ],
    faqs: [
      {
        id: "faq-licence",
        question: "Are you licensed and insured?",
        answer: "Yes — Texas Master Plumber licence M-41882.",
        keywords: ["licensed", "licence", "insured", "insurance"],
      },
      {
        id: "faq-payment",
        question: "What payment do you take?",
        answer: "Cash, card or ACH, invoiced on completion.",
        keywords: ["payment", "card", "financing"],
      },
    ],
    ...overrides,
  };
}

/** Thursday 5 March 2026, 9:00 am in Austin — inside business hours. */
export const THURSDAY_9AM = new Date("2026-03-05T15:00:00.000Z");

/** Same Thursday, 9:40 pm in Austin — after hours. */
export const THURSDAY_940PM = new Date("2026-03-06T03:40:00.000Z");
