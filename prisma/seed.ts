/**
 * Seeds Mercer Plumbing & Drain with six weeks of inbound calls.
 *
 * Transcripts are not hand-written: each seeded call is replayed through the
 * real conversation engine, so every transcript, outcome, extracted field and
 * dashboard number traces back to behaviour the demo actually has. If the
 * engine changes, the seed changes with it.
 */
import { PrismaClient } from "@prisma/client";
import { respond, startConversation } from "../src/lib/conversation/engine";
import { summarize } from "../src/lib/conversation/summary";
import { toEngineConfig } from "../src/lib/config";
import type { ConversationState, EngineConfig } from "../src/lib/conversation/types";

const prisma = new PrismaClient();

const TZ = "America/Chicago";
const H = (h: number, m = 0) => h * 60 + m;

/* ------------------------------------------------------------------ */
/* Business profile                                                      */
/* ------------------------------------------------------------------ */

const SERVICES = [
  {
    name: "Drain clearing",
    keywords: "drain,clog,clogged,blocked,blockage,slow drain,backed up,backing up,sink,shower drain,snake",
    description: "Cable or hydro-jet up to 100 feet, including a camera check on the main line.",
    priceLowCents: 18_900,
    priceHighCents: 38_500,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 0,
  },
  {
    name: "Water heater repair or replacement",
    keywords: "water heater,hot water,no hot water,tank,tankless,pilot light,heater leaking",
    description: "Diagnostic and repair; full tank swaps quoted on site including haul-away and permit.",
    priceLowCents: 24_500,
    priceHighCents: 189_000,
    durationMinutes: 180,
    isEmergency: false,
    sortOrder: 1,
  },
  {
    name: "Leak detection and repair",
    keywords: "leak,leaking,dripping,water stain,wet spot,slab leak,pinhole,pipe leak,ceiling",
    description: "Acoustic and thermal location, then an open-and-repair quote before anything is cut.",
    priceLowCents: 22_500,
    priceHighCents: 145_000,
    durationMinutes: 180,
    isEmergency: false,
    sortOrder: 2,
  },
  {
    name: "Toilet repair",
    keywords: "toilet,running toilet,wax ring,flapper,won't flush,toilet leaking,overflowing",
    description: "Reseat, rebuild or replace, parts included for standard fixtures.",
    priceLowCents: 16_500,
    priceHighCents: 62_000,
    durationMinutes: 90,
    isEmergency: false,
    sortOrder: 3,
  },
  {
    name: "Faucet and fixture install",
    keywords: "faucet,fixture,shower head,garbage disposal,disposal,install,replace sink",
    description: "Customer-supplied or trade-supplied fixtures, old unit removed.",
    priceLowCents: 14_500,
    priceHighCents: 48_000,
    durationMinutes: 90,
    isEmergency: false,
    sortOrder: 4,
  },
  {
    name: "Sewer line and main drain",
    keywords: "sewer,sewage,main line,main drain,septic,roots,camera inspection,backflow",
    description: "Camera inspection, root cutting, and spot repair or lining quoted after the survey.",
    priceLowCents: 39_500,
    priceHighCents: 480_000,
    durationMinutes: 240,
    isEmergency: false,
    sortOrder: 5,
  },
  {
    name: "Emergency call-out",
    keywords: "burst,flooding,flood,gushing,no water,shut off valve,emergency",
    description: "Same-day make-safe: isolate, stop the water, and stabilise before repair is quoted.",
    priceLowCents: 32_500,
    priceHighCents: 95_000,
    durationMinutes: 120,
    isEmergency: true,
    sortOrder: 6,
  },
];

const FAQS = [
  {
    question: "Are you licensed and insured?",
    answer:
      "Yes — Texas Master Plumber licence M-41882, and we carry two million in general liability. The licence number is on every invoice.",
    keywords: "licensed,license,licence,insured,insurance,bonded,credentials,certified",
    sortOrder: 0,
  },
  {
    question: "Do you charge for the trip or the estimate?",
    answer:
      "There's a $49 trip charge for the diagnostic visit, and we waive it if you go ahead with the repair that day.",
    keywords: "trip charge,call out fee,service fee,diagnostic,free estimate,come out",
    sortOrder: 1,
  },
  {
    question: "What payment do you take?",
    answer:
      "Cash, card, or ACH, and we invoice on completion. No deposit on jobs under a thousand dollars.",
    keywords: "payment,pay,card,credit card,financing,deposit,invoice,cash,check",
    sortOrder: 2,
  },
  {
    question: "Is the work guaranteed?",
    answer:
      "Labour is guaranteed for one year, and manufacturer warranty on parts. Drain clearing carries a 30-day return-visit guarantee.",
    keywords: "warranty,guarantee,guaranteed,comeback,stand behind",
    sortOrder: 3,
  },
  {
    question: "Can you work with my home warranty company?",
    answer:
      "We're not a home warranty contractor, so you'd pay us directly and claim it back. We'll itemise the invoice however your provider needs it.",
    keywords: "home warranty,american home shield,claim,insurance claim",
    sortOrder: 4,
  },
  {
    question: "Do you pull permits?",
    answer:
      "Yes, on water heater replacements, re-pipes, and anything touching the sewer lateral. The permit cost is passed through at cost on the invoice.",
    keywords: "permit,permits,inspection,code,city of austin",
    sortOrder: 5,
  },
];

const HOURS = [
  { dayOfWeek: 0, openMinute: H(0), closeMinute: H(0), closed: true },
  { dayOfWeek: 1, openMinute: H(7, 30), closeMinute: H(18), closed: false },
  { dayOfWeek: 2, openMinute: H(7, 30), closeMinute: H(18), closed: false },
  { dayOfWeek: 3, openMinute: H(7, 30), closeMinute: H(18), closed: false },
  { dayOfWeek: 4, openMinute: H(7, 30), closeMinute: H(18), closed: false },
  { dayOfWeek: 5, openMinute: H(7, 30), closeMinute: H(18), closed: false },
  { dayOfWeek: 6, openMinute: H(8), closeMinute: H(14), closed: false },
];

/* ------------------------------------------------------------------ */
/* Callers — Austin-area, deliberately uneven                            */
/* ------------------------------------------------------------------ */

interface Caller {
  name: string;
  phone: string;
  address: string;
}

const CALLERS: Caller[] = [
  { name: "Denise Alvarado", phone: "(512) 555-0142", address: "1204 Parkfield Dr, Austin TX 78758" },
  { name: "Marcus Whitfield", phone: "(512) 555-0188", address: "3307 Red River St, Austin TX 78705" },
  { name: "Priya Raghunathan", phone: "(737) 555-0119", address: "8810 Tallwood Dr, Austin TX 78759" },
  { name: " Gerald Simms", phone: "(512) 555-0166", address: "609 Woodward St, Austin TX 78704" },
  { name: "Tamika Boone", phone: "(512) 555-0173", address: "11204 Jollyville Rd, Austin TX 78759" },
  { name: "Ron Pacheco", phone: "(737) 555-0104", address: "2021 Burton Dr, Austin TX 78741" },
  { name: "Elaine Kowalski", phone: "(512) 555-0151", address: "4405 Shoal Creek Blvd, Austin TX 78756" },
  { name: "Desmond Carter", phone: "(512) 555-0197", address: "1500 Wells Branch Pkwy, Pflugerville TX 78660" },
  { name: "Nora Benedetti", phone: "(512) 555-0135", address: "907 Rutherford Ln, Austin TX 78753" },
  { name: "Victor Ruiz", phone: "(737) 555-0182", address: "6100 Manchaca Rd, Austin TX 78745" },
  { name: "Hollis Grant", phone: "(512) 555-0128", address: "2300 Cedar Bend Dr, Cedar Park TX 78613" },
  { name: "Janet Okafor", phone: "(512) 555-0159", address: "5401 Duval St, Austin TX 78751" },
  { name: "Brett Lundgren", phone: "(737) 555-0146", address: "720 Barton Springs Rd, Austin TX 78704" },
  { name: "Carmen Delgado", phone: "(512) 555-0112", address: "13200 Dessau Rd, Austin TX 78754" },
  { name: "Stuart Pell", phone: "(512) 555-0191", address: "3015 Bee Caves Rd, Austin TX 78746" },
  { name: "Ayesha Siddiqui", phone: "(512) 555-0177", address: "1819 Slaughter Ln, Austin TX 78748" },
  { name: "Doyle Ferrante", phone: "(737) 555-0163", address: "402 Brushy Creek Rd, Round Rock TX 78681" },
  { name: "Linda Mbeki", phone: "(512) 555-0139", address: "9900 Spicewood Springs Rd, Austin TX 78759" },
  { name: "Travis Mahoney", phone: "(512) 555-0121", address: "1710 Airport Blvd, Austin TX 78702" },
  { name: "Oksana Petrova", phone: "(737) 555-0195", address: "6302 Berkman Dr, Austin TX 78723" },
];

/* ------------------------------------------------------------------ */
/* Scenarios — the caller's side of the call, in order                   */
/* ------------------------------------------------------------------ */

type ScenarioKind = "book" | "message" | "spam" | "escalate" | "abandon";

interface Scenario {
  id: string;
  kind: ScenarioKind;
  /** %NAME%, %PHONE%, %ADDRESS% are substituted per caller. */
  lines: string[];
  /** Overrides the caller number shown on the call record. */
  fromNumber?: string;
}

const SCENARIOS: Scenario[] = [
  {
    id: "clog-standard",
    kind: "book",
    lines: [
      "Hi, my kitchen sink is completely backed up, water won't go down at all",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "It can wait until tomorrow, it's not flooding or anything",
      "It's a house, residential",
      "The first one works",
      "No that's all, thanks",
    ],
  },
  {
    id: "water-heater-price-then-book",
    kind: "book",
    lines: [
      "How much do you charge to replace a water heater?",
      "Yeah I'd like to book someone to come look at it, there's no hot water at all",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Today if you can",
      "It's our home",
      "Second one please",
      "That's everything",
    ],
  },
  {
    id: "faq-licence-then-book",
    kind: "book",
    lines: [
      "Before I go any further, are you licensed and insured?",
      "Good. I've got a leak under the bathroom sink, there's a wet spot in the cabinet",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Next week is fine, no rush",
      "Residential",
      "Thursday is good",
      "Nope, bye",
    ],
  },
  {
    id: "hours-then-book",
    kind: "book",
    lines: [
      "What are your hours?",
      "My toilet is running constantly, I can hear it all night",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Whenever you've got something",
      "It's a house",
      "First one",
      "Thanks, bye",
    ],
  },
  {
    id: "commercial-sewer",
    kind: "book",
    lines: [
      "We've got a restaurant off Burnet and the main drain keeps backing up every couple of weeks",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "As soon as you can, we're losing covers every night",
      "It's commercial, a restaurant",
      "The soonest one",
      "That's it",
    ],
  },
  {
    id: "disposal-install",
    kind: "book",
    lines: [
      "I bought a garbage disposal at Home Depot, can someone install it?",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "No rush at all",
      "My house",
      "Second option",
      "Nothing else",
    ],
  },
  {
    id: "slab-leak-urgent",
    kind: "book",
    lines: [
      "My water bill tripled and there's a warm spot on the floor, I think it's a slab leak",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Today please",
      "Residential",
      "First one",
      "No thank you",
    ],
  },
  {
    id: "service-area-check",
    kind: "book",
    lines: [
      "Do you service Round Rock?",
      "The shower drain is draining really slowly",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Sometime next week",
      "A house",
      "Third one",
      "That's all",
    ],
  },
  {
    id: "warranty-question-then-book",
    kind: "book",
    lines: [
      "Is your work guaranteed?",
      "OK. The faucet in the guest bath is dripping and I can't stop it",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Not urgent",
      "Residential",
      "First",
      "Bye",
    ],
  },
  {
    id: "permit-question-then-book",
    kind: "book",
    lines: [
      "Do you pull permits for a water heater swap?",
      "Right, the tank is 14 years old and leaking from the bottom",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "Today, it's leaking",
      "Home",
      "First one works",
      "Thanks",
    ],
  },
  {
    id: "price-shopper-message",
    kind: "message",
    lines: [
      "How much is it to snake a drain?",
      "Hmm. And what's the trip charge?",
      "Let me think about it, can someone call me back",
      "%NAME%",
      "%PHONE%",
    ],
  },
  {
    id: "no-slot-suits-message",
    kind: "message",
    lines: [
      "I need someone to look at a sewer camera inspection before I close on a house",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "This week ideally",
      "Residential",
      "No, none of those work for me",
    ],
  },
  {
    id: "spam-seo",
    kind: "spam",
    fromNumber: "(888) 555-0101",
    lines: ["Hi, am I speaking with the owner? We can get your business on the first page of Google"],
  },
  {
    id: "spam-merchant",
    kind: "spam",
    fromNumber: "(866) 555-0190",
    lines: ["This is a courtesy call about lowering your credit card processing rate"],
  },
  {
    id: "escalate-complaint",
    kind: "escalate",
    lines: [
      "I had someone out last Tuesday and the drain is blocked again. I want to speak to a manager",
    ],
  },
  {
    id: "hang-up",
    kind: "abandon",
    lines: ["Uh, hi, is this... hold on", "Never mind, wrong number, bye"],
  },
  {
    id: "after-hours-burst",
    kind: "book",
    lines: [
      "There's water pouring out from under my water heater, the whole garage is soaked",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "It's my house",
      "First one, please",
      "OK thank you",
    ],
  },
  {
    id: "after-hours-routine",
    kind: "book",
    lines: [
      "Are you open right now?",
      "I figured. The upstairs toilet won't flush properly",
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      "It can wait",
      "Residential",
      "Second one",
      "Great, bye",
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Deterministic scheduling                                              */
/* ------------------------------------------------------------------ */

/** Which scenario each of the 40 calls runs, chosen for a realistic mix. */
const SCHEDULE: string[] = [
  "clog-standard", "water-heater-price-then-book", "price-shopper-message", "faq-licence-then-book",
  "spam-seo", "hours-then-book", "commercial-sewer", "slab-leak-urgent",
  "disposal-install", "after-hours-routine", "clog-standard", "warranty-question-then-book",
  "service-area-check", "no-slot-suits-message", "water-heater-price-then-book", "hang-up",
  "permit-question-then-book", "clog-standard", "after-hours-burst", "price-shopper-message",
  "faq-licence-then-book", "commercial-sewer", "hours-then-book", "spam-merchant",
  "slab-leak-urgent", "disposal-install", "clog-standard", "escalate-complaint",
  "water-heater-price-then-book", "service-area-check", "after-hours-routine", "warranty-question-then-book",
  "price-shopper-message", "clog-standard", "permit-question-then-book", "after-hours-burst",
  "commercial-sewer", "faq-licence-then-book", "disposal-install", "slab-leak-urgent",
];

/** Hour of the day for each call. After-hours scenarios get an evening slot. */
function hourFor(scenarioId: string, index: number): { hour: number; minute: number } {
  const evening = [20, 21, 6, 22];
  const daytime = [8, 9, 10, 11, 13, 14, 15, 16, 17];
  const pool = scenarioId.startsWith("after-hours") ? evening : daytime;
  return { hour: pool[index % pool.length] ?? 9, minute: (index * 13) % 60 };
}

/** Business-day offsets spread across six weeks, ending yesterday. */
function callDates(count: number, reference: Date): Date[] {
  const out: Date[] = [];
  let offset = 1; // start yesterday and walk backwards
  let i = 0;
  while (out.length < count) {
    const d = new Date(reference.getTime() - offset * 86_400_000);
    const dow = d.getUTCDay();
    // Two or three calls a weekday, one on Saturday, none on Sunday.
    const perDay = dow === 0 ? 0 : dow === 6 ? 1 : (i % 3 === 0 ? 3 : 2);
    for (let k = 0; k < perDay && out.length < count; k++) out.push(new Date(d));
    offset += 1;
    i += 1;
    if (offset > 44) break;
  }
  return out.reverse();
}

function at(day: Date, hour: number, minute: number): Date {
  // Austin is UTC-6/-5; building the instant from UTC parts plus the offset
  // keeps the seeded wall-clock hour stable whatever machine runs the seed.
  const offsetHours = 6;
  return new Date(
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour + offsetHours, minute),
  );
}

function fill(line: string, caller: Caller): string {
  return line
    .replaceAll("%NAME%", caller.name.trim())
    .replaceAll("%PHONE%", caller.phone)
    .replaceAll("%ADDRESS%", caller.address);
}

/* ------------------------------------------------------------------ */

async function main() {
  console.log("Resetting seeded data…");
  await prisma.appointment.deleteMany();
  await prisma.turn.deleteMany();
  await prisma.call.deleteMany();
  await prisma.webhookEvent.deleteMany();
  await prisma.faqEntry.deleteMany();
  await prisma.service.deleteMany();
  await prisma.businessHour.deleteMany();
  await prisma.businessConfig.deleteMany();

  await prisma.businessConfig.create({
    data: {
      id: "default",
      name: "Mercer Plumbing & Drain",
      tagline: "Licensed plumbing and drain work across greater Austin since 2009",
      phone: "(512) 555-0170",
      email: "dispatch@mercerplumbing.example",
      addressLine: "4512 Burnet Rd, Suite B",
      city: "Austin",
      state: "TX",
      zip: "78756",
      timezone: TZ,
      greetingScript:
        "Thanks for calling {{business}}, this is Avery on the desk. How can I help?",
      afterHoursGreeting:
        "Thanks for calling {{business}}. The office is closed right now, but I can book you in or get a technician paged if it's an emergency. What's going on?",
      serviceAreaNote:
        "We cover Austin and about thirty miles out — Round Rock, Cedar Park, Pflugerville, Buda, Kyle and Georgetown. Anything past that we'd refer out.",
      emergencyPolicy:
        "For a burst pipe, sewage backing up or no water at all we run a same-day make-safe call. After hours there's a $150 call-out on top of the work.",
      humanName: "Dave Mercer",
      humanPhone: "(512) 555-0171",
      escalateKeywords: "manager,supervisor,owner,complaint,lawyer,attorney,refund",
      // Seeded as false: Dave wants emergencies dispatched, not paged to him.
      // Flip it in Settings to watch emergency calls escalate instead.
      escalateOnEmergency: false,
      slotMinutes: 120,
      bookingLeadHours: 2,
      hours: { create: HOURS },
      services: { create: SERVICES.map((s) => ({ ...s, active: true })) },
      faqs: { create: FAQS.map((f) => ({ ...f, active: true })) },
    },
  });

  const row = await prisma.businessConfig.findUniqueOrThrow({
    where: { id: "default" },
    include: {
      hours: { orderBy: { dayOfWeek: "asc" } },
      services: { orderBy: { sortOrder: "asc" } },
      faqs: { orderBy: { sortOrder: "asc" } },
    },
  });
  const config: EngineConfig = toEngineConfig(row);
  const serviceByName = new Map(row.services.map((s) => [s.name, s.id]));

  const today = new Date();
  const reference = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  const days = callDates(SCHEDULE.length, reference);

  const busy: string[] = [];
  const counts: Record<string, number> = {};

  for (let i = 0; i < SCHEDULE.length; i++) {
    const scenario = SCENARIOS.find((s) => s.id === SCHEDULE[i]);
    if (!scenario) throw new Error(`Unknown scenario ${SCHEDULE[i]}`);
    const caller = CALLERS[i % CALLERS.length];
    const day = days[i];
    if (!caller || !day) throw new Error(`No caller or date for call ${i}`);
    const { hour, minute } = hourFor(scenario.id, i);
    const startedAt = at(day, hour, minute);

    let result = startConversation(config, startedAt);
    let state: ConversationState = result.state;
    let turnAt = startedAt;

    for (const raw of scenario.lines) {
      turnAt = new Date(turnAt.getTime() + 11_000 + (raw.length % 7) * 1000);
      result = respond({ state, utterance: fill(raw, caller), config, now: turnAt, busySlots: busy });
      state = result.state;
      if (state.step === "closed" || state.step === "escalated" || state.step === "spam") break;
    }

    const endedAt = new Date(turnAt.getTime() + 6000);
    const summary = summarize(state, config, startedAt, endedAt);
    counts[summary.outcome] = (counts[summary.outcome] ?? 0) + 1;

    const call = await prisma.call.create({
      data: {
        startedAt,
        endedAt,
        fromNumber: scenario.fromNumber ?? state.slots.phone ?? caller.phone,
        source: "seed",
        callerName: state.slots.name ?? null,
        callerPhone: state.slots.phone ?? null,
        addressLine: state.slots.addressLine ?? null,
        city: state.slots.city ?? null,
        state: state.slots.state ?? null,
        zip: state.slots.zip ?? null,
        issueType: state.slots.issueType ?? null,
        urgency: state.slots.urgency ?? null,
        propertyType: state.slots.propertyType ?? null,
        outcome: summary.outcome,
        summary: summary.summary,
        keyPoints: JSON.stringify(summary.keyPoints),
        afterHours: state.afterHours,
        handleTimeSec: summary.handleTimeSec,
        recoveredValueCents: summary.recoveredValueCents,
        turns: {
          create: state.turns.map((t, idx) => ({
            idx,
            role: t.role,
            text: t.text,
            at: new Date(t.at),
            intent: t.intent ?? null,
          })),
        },
      },
    });

    if (state.outcome === "booked" && state.slots.chosenSlotIso) {
      const start = new Date(state.slots.chosenSlotIso);
      const service = state.slots.serviceId
        ? row.services.find((s) => s.id === state.slots.serviceId)
        : undefined;
      const minutes = service?.durationMinutes ?? row.slotMinutes;
      busy.push(start.toISOString());
      await prisma.appointment.create({
        data: {
          callId: call.id,
          serviceId: service?.id ?? serviceByName.get("Drain clearing") ?? null,
          startAt: start,
          endAt: new Date(start.getTime() + minutes * 60_000),
          status: start.getTime() < Date.now() ? "completed" : "scheduled",
          technician: ["Luis Ortega", "Dave Mercer", "Shawna Pike"][i % 3],
          notes: state.slots.issueType ?? null,
        },
      });
    }
  }

  // One webhook event so the Vapi page shows the mapping without credentials.
  await prisma.webhookEvent.create({
    data: {
      provider: "vapi",
      eventType: "end-of-call-report",
      externalId: "sample-not-verified",
      payload: JSON.stringify(
        {
          message: {
            type: "end-of-call-report",
            endedReason: "customer-ended-call",
            call: { id: "sample-not-verified", customer: { number: "+15125550142" } },
            artifact: { messages: [{ role: "assistant", message: "Thanks for calling Mercer Plumbing & Drain." }] },
          },
        },
        null,
        2,
      ),
      processed: false,
      error: "Sample payload — no credentials configured, so this was never delivered by Vapi.",
    },
  });

  console.log(`Seeded ${SCHEDULE.length} calls:`, counts);
  const appts = await prisma.appointment.count();
  console.log(`Appointments: ${appts}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
