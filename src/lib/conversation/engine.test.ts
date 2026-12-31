import { describe, expect, it } from "vitest";
import { isTerminal, respond, startConversation } from "./engine";
import { classify, extractAddress, extractName, normalizePhone } from "./intents";
import { availableSlots, isOpenAt } from "./hours";
import { THURSDAY_940PM, THURSDAY_9AM, testConfig } from "./fixtures";
import type { ConversationState } from "./types";

const config = testConfig();

/** Drives a scripted caller through the engine and returns the end state. */
function run(lines: string[], opts: { now?: Date; busySlots?: string[]; config?: ReturnType<typeof testConfig> } = {}) {
  const cfg = opts.config ?? config;
  const now = opts.now ?? THURSDAY_9AM;
  let state: ConversationState = startConversation(cfg, now).state;
  const replies: string[] = [];
  for (const line of lines) {
    const r = respond({ state, utterance: line, config: cfg, now, busySlots: opts.busySlots });
    state = r.state;
    replies.push(...r.replies);
    if (isTerminal(state)) break;
  }
  return { state, replies, said: replies.join(" | ") };
}

describe("hours", () => {
  it("knows when the business is open", () => {
    expect(isOpenAt(config, THURSDAY_9AM)).toBe(true);
    expect(isOpenAt(config, THURSDAY_940PM)).toBe(false);
  });

  it("offers only slots inside opening hours and after the lead time", () => {
    const slots = availableSlots(config, THURSDAY_9AM, [], 3);
    expect(slots).toHaveLength(3);
    for (const s of slots) {
      const at = new Date(s.iso);
      expect(at.getTime()).toBeGreaterThanOrEqual(THURSDAY_9AM.getTime() + 2 * 3600_000);
      expect(isOpenAt(config, at)).toBe(true);
    }
  });
});

describe("greeting", () => {
  it("uses the business greeting during hours and substitutes the name", () => {
    const { replies, state } = startConversation(config, THURSDAY_9AM);
    expect(replies[0]).toContain("Mercer Plumbing & Drain");
    expect(replies[0]).not.toContain("{{business}}");
    expect(state.afterHours).toBe(false);
  });

  it("switches to the after-hours script outside hours", () => {
    const { replies, state } = startConversation(config, THURSDAY_940PM);
    expect(state.afterHours).toBe(true);
    expect(replies[0]).toContain("office is closed");
  });
});

describe("intent classification", () => {
  const blank = startConversation(config, THURSDAY_9AM).state;

  it.each([
    ["my pipe burst and water is everywhere", "emergency"],
    ["I want to speak to a manager", "human_request"],
    ["are you a robot?", "human_request"],
    ["we can get your business on the first page of Google", "spam"],
    ["what are your hours?", "ask_hours"],
    ["do you service Round Rock?", "ask_service_area"],
    ["how much to snake a drain?", "ask_pricing"],
    ["do you do after hours calls?", "ask_emergency_policy"],
    ["are you licensed and insured?", "faq"],
    ["I'd like to book an appointment", "book_appointment"],
    ["thanks, bye", "goodbye"],
  ])("classifies %j as %s", (utterance, intent) => {
    expect(classify(utterance, blank, config).intent).toBe(intent);
  });

  it("puts safety before curiosity", () => {
    // A pricing question wrapped around an emergency is still an emergency.
    const c = classify("water is gushing out, how much is this going to cost me", blank, config);
    expect(c.intent).toBe("emergency");
  });

  it("respects configured escalation keywords", () => {
    const custom = testConfig({ escalateKeywords: ["refund"] });
    expect(classify("I want a refund", blank, custom).intent).toBe("human_request");
    // A keyword that is not configured is not an escalation.
    expect(classify("I want a refund", blank, testConfig({ escalateKeywords: ["manager"] })).intent)
      .not.toBe("human_request");
  });
});

describe("field extraction", () => {
  it("normalises US phone numbers however they are spoken", () => {
    expect(normalizePhone("(512) 555-0142")).toBe("(512) 555-0142");
    expect(normalizePhone("512-555-0142")).toBe("(512) 555-0142");
    expect(normalizePhone("my number is 5125550142")).toBe("(512) 555-0142");
    expect(normalizePhone("+1 512 555 0142")).toBe("(512) 555-0142");
    expect(normalizePhone("five one two five five five zero one four two")).toBe("(512) 555-0142");
    expect(normalizePhone("no idea")).toBeNull();
  });

  it("extracts names and rejects sentences", () => {
    expect(extractName("my name is Denise Alvarado")).toBe("Denise Alvarado");
    expect(extractName("this is Marcus")).toBe("Marcus");
    expect(extractName("the kitchen sink is backed up and I need help today")).toBeNull();
  });

  it("parses an Austin address into its parts", () => {
    const addr = extractAddress("1204 Parkfield Dr, Austin TX 78758");
    expect(addr?.addressLine).toBe("1204 Parkfield Dr");
    expect(addr?.city).toBe("Austin");
    expect(addr?.state).toBe("TX");
    expect(addr?.zip).toBe("78758");
  });
});

describe("slot filling and booking", () => {
  it("captures every field and books a slot", () => {
    const { state, said } = run([
      "my kitchen sink is completely backed up",
      "Denise Alvarado",
      "(512) 555-0142",
      "1204 Parkfield Dr, Austin TX 78758",
      "it can wait until tomorrow",
      "it's a house",
      "the first one works",
    ]);

    expect(state.outcome).toBe("booked");
    expect(state.slots).toMatchObject({
      name: "Denise Alvarado",
      phone: "(512) 555-0142",
      addressLine: "1204 Parkfield Dr",
      city: "Austin",
      zip: "78758",
      serviceId: "svc-drain",
      propertyType: "residential",
    });
    expect(state.slots.chosenSlotIso).toBeTruthy();
    expect(said).toContain("You're booked for");
  });

  it("answers a question mid-flow and then re-asks the open question", () => {
    const { said } = run([
      "my drain is clogged",
      "Denise Alvarado",
      "actually, are you licensed and insured?",
    ]);
    expect(said).toContain("M-41882");
    // The phone number question is still outstanding and is asked again.
    expect(said).toContain("best number to reach you");
  });

  it("quotes the price band for the matched service, never a firm figure", () => {
    const { said } = run(["how much to replace a water heater?"]);
    expect(said).toContain("$245 to $1890");
    expect(said).toContain("confirms the exact figure on site");
  });

  it("skips questions a caller has already answered", () => {
    const { state, said } = run([
      "I need someone out today for a commercial kitchen drain that's backed up",
      "Marcus Whitfield",
      "512-555-0188",
      "3307 Red River St, Austin TX 78705",
    ]);
    expect(state.slots.urgency).toBe("urgent");
    expect(state.slots.propertyType).toBe("commercial");
    // Urgency and property were never asked, so the next thing said is a slot offer.
    expect(said).not.toContain("home or a commercial property");
    expect(said).toContain("I can get a technician out");
  });

  it("takes a message when the caller rejects every slot", () => {
    const { state, said } = run([
      "my drain is clogged",
      "Hollis Grant",
      "(512) 555-0128",
      "2300 Cedar Bend Dr, Cedar Park TX 78613",
      "next week is fine",
      "residential",
      "no, none of those work for me",
    ]);
    expect(state.outcome).toBe("message");
    expect(said).toContain("Dave Mercer");
  });

  it("takes a message when the caller asks for a call back instead of a slot", () => {
    const { state, said } = run([
      "how much is it to snake a drain?",
      "let me think about it, can someone call me back",
      "Travis Mahoney",
      "(512) 555-0121",
    ]);
    expect(state.outcome).toBe("message");
    expect(state.step).toBe("closed");
    // It stops before asking for a service address it will never use.
    expect(said).not.toContain("service address");
    expect(said).toContain("Dave Mercer will call you on (512) 555-0121");
  });

  it("stops interrogating after three refusals and takes a message", () => {
    const { state } = run([
      "my drain is clogged",
      "Janet Okafor",
      "mmmmm",
      "mmmmm",
      "mmmmm",
      "mmmmm",
    ]);
    expect(["message", "in_progress"]).toContain(state.outcome);
    expect(state.step).toBe("closed");
  });
});

describe("booking conflicts", () => {
  it("never offers a slot that is already on the calendar", () => {
    const taken = availableSlots(config, THURSDAY_9AM, [], 1)[0]!.iso;
    const { state } = run(
      [
        "my drain is clogged",
        "Victor Ruiz",
        "(737) 555-0182",
        "6100 Manchaca Rd, Austin TX 78745",
        "no rush",
        "residential",
        "the first one",
      ],
      { busySlots: [taken] },
    );
    expect(state.outcome).toBe("booked");
    expect(state.slots.chosenSlotIso).not.toBe(taken);
  });

  it("recovers when the chosen slot is taken between the offer and the answer", () => {
    const first = availableSlots(config, THURSDAY_9AM, [], 1)[0]!.iso;
    let state = startConversation(config, THURSDAY_9AM).state;
    for (const line of [
      "my drain is clogged",
      "Nora Benedetti",
      "(512) 555-0135",
      "907 Rutherford Ln, Austin TX 78753",
      "no rush",
      "residential",
    ]) {
      state = respond({ state, utterance: line, config, now: THURSDAY_9AM }).state;
    }
    expect(state.offeredSlots[0]).toBe(first);

    // The slot sells out while the caller is thinking about it.
    const r = respond({
      state,
      utterance: "the first one",
      config,
      now: THURSDAY_9AM,
      busySlots: [first],
    });
    expect(r.replies.join(" ")).toContain("has just gone");
    expect(r.state.slots.chosenSlotIso).toBeUndefined();
    expect(r.state.offeredSlots).not.toContain(first);
  });
});

describe("escalation and out-of-scope calls", () => {
  it("escalates when the caller asks for a person", () => {
    const { state, said } = run(["I want to speak to a manager about last Tuesday"]);
    expect(state.outcome).toBe("escalated");
    expect(state.step).toBe("escalated");
    expect(said).toContain("(512) 555-0171");
  });

  it("dispatches emergencies when escalateOnEmergency is off", () => {
    const { state, said } = run(["my pipe burst, water everywhere"]);
    expect(state.slots.urgency).toBe("emergency");
    expect(state.outcome).toBe("in_progress");
    expect(said).toContain("same-day make-safe");
  });

  it("pages the owner on an emergency when escalateOnEmergency is on", () => {
    const cfg = testConfig({ escalateOnEmergency: true });
    const { state, said } = run(
      [
        "there's sewage backing up into the shower",
        "Ron Pacheco",
        "(737) 555-0104",
        "2021 Burton Dr, Austin TX 78741",
      ],
      { config: cfg },
    );
    expect(state.outcome).toBe("escalated");
    expect(state.escalationReason).toBe("emergency");
    expect(said).toContain("paging Dave Mercer");
    // It still captured who to call back before handing over.
    expect(state.slots.phone).toBe("(737) 555-0104");
  });

  it("ends marketing calls without taking details", () => {
    const { state, said } = run(["this is a courtesy call about lowering your processing rate"]);
    expect(state.outcome).toBe("spam");
    expect(said).toContain("do-not-call");
    expect(state.slots.name).toBeUndefined();
  });

  it("marks a hang-up with nothing captured as abandoned", () => {
    const { state } = run(["never mind, wrong number, bye"]);
    expect(state.outcome).toBe("abandoned");
  });
});

describe("configuration changes behaviour", () => {
  it("speaks the edited greeting script", () => {
    const cfg = testConfig({ greetingScript: "Mercer Plumbing, Avery speaking — what's the problem?" });
    expect(startConversation(cfg, THURSDAY_9AM).replies[0]).toBe(
      "Mercer Plumbing, Avery speaking — what's the problem?",
    );
  });

  it("respects edited opening hours when offering slots", () => {
    const cfg = testConfig({
      hours: config.hours.map((h) => (h.dayOfWeek === 4 ? { ...h, closed: true } : h)),
    });
    const slots = availableSlots(cfg, THURSDAY_9AM, [], 3);
    // Thursday is now closed, so nothing is offered on the day of the call.
    for (const s of slots) {
      expect(new Date(s.iso).getUTCDay()).not.toBe(4);
    }
  });

  it("quotes the edited price band", () => {
    const cfg = testConfig({
      services: config.services.map((s) =>
        s.id === "svc-drain" ? { ...s, priceLowCents: 9900, priceHighCents: 19900 } : s,
      ),
    });
    const { said } = run(["how much to clear a clogged drain?"], { config: cfg });
    expect(said).toContain("$99 to $199");
  });

  it("answers a newly added FAQ entry", () => {
    const cfg = testConfig({
      faqs: [
        ...config.faqs,
        {
          id: "faq-dogs",
          question: "Are your technicians okay with dogs?",
          answer: "All our techs are fine with dogs, just let us know at the door.",
          keywords: ["dog", "dogs", "pet"],
        },
      ],
    });
    const { said } = run(["do your guys mind dogs?"], { config: cfg });
    expect(said).toContain("fine with dogs");
  });
});
