import { describe, expect, it } from "vitest";
import { respond, startConversation } from "./engine";
import { extractedFields, recoveredValueCents, summarize } from "./summary";
import { THURSDAY_940PM, THURSDAY_9AM, testConfig } from "./fixtures";
import type { ConversationState } from "./types";

const config = testConfig();

function drive(lines: string[], now = THURSDAY_9AM): ConversationState {
  let state = startConversation(config, now).state;
  for (const line of lines) {
    state = respond({ state, utterance: line, config, now }).state;
  }
  return state;
}

const BOOKED = [
  "my kitchen sink is completely backed up",
  "Denise Alvarado",
  "(512) 555-0142",
  "1204 Parkfield Dr, Austin TX 78758",
  "it can wait until tomorrow",
  "it's a house",
  "the first one works",
];

describe("summarize", () => {
  it("writes a summary that names the caller, the issue and the outcome", () => {
    const state = drive(BOOKED);
    const s = summarize(state, config, THURSDAY_9AM, new Date(THURSDAY_9AM.getTime() + 142_000));

    expect(s.outcome).toBe("booked");
    expect(s.summary).toContain("Denise Alvarado");
    expect(s.summary).toContain("drain clearing");
    expect(s.summary).toContain("Booked for");
    expect(s.summary).toContain("1204 Parkfield Dr");
    expect(s.handleTimeSec).toBe(142);
  });

  it("lists the callback number and the matched service as key points", () => {
    const state = drive(BOOKED);
    const { keyPoints } = summarize(state, config, THURSDAY_9AM, THURSDAY_9AM);
    expect(keyPoints).toContain("Callback: (512) 555-0142");
    expect(keyPoints).toContain("Service: Drain clearing");
  });

  it("flags emergencies and after-hours calls", () => {
    const cfg = testConfig({ escalateOnEmergency: true });
    let state = startConversation(cfg, THURSDAY_940PM).state;
    const lines = [
      "there's sewage backing up into the shower",
      "Ron Pacheco",
      "(737) 555-0104",
      "2021 Burton Dr, Austin TX 78741",
    ];
    for (const line of lines) {
      state = respond({ state, utterance: line, config: cfg, now: THURSDAY_940PM }).state;
    }
    const s = summarize(state, cfg, THURSDAY_940PM, THURSDAY_940PM);
    expect(s.keyPoints).toContain("Flagged as an emergency");
    expect(s.keyPoints).toContain("After hours");
    expect(s.summary).toContain("outside business hours");
    expect(s.summary).toContain("Escalated to Dave Mercer");
  });

  it("says plainly when nothing was captured", () => {
    const state = drive(["never mind, wrong number, bye"]);
    const s = summarize(state, config, THURSDAY_9AM, THURSDAY_9AM);
    expect(s.summary).toContain("hung up before giving any details");
    expect(s.keyPoints).toContain("No callback number captured");
  });

  it("never reports a handle time of zero", () => {
    const state = drive(["what are your hours?"]);
    expect(summarize(state, config, THURSDAY_9AM, THURSDAY_9AM).handleTimeSec).toBe(1);
  });
});

describe("recovered value", () => {
  it("values a booking at the midpoint of the matched price band", () => {
    const state = drive(BOOKED);
    // Drain clearing is $189–$385, midpoint $287.
    expect(recoveredValueCents(state, config)).toBe(28_700);
  });

  it("discounts a message below a booking, and pays nothing for spam", () => {
    const booked = recoveredValueCents(drive(BOOKED), config);
    const message = recoveredValueCents(
      drive([
        "my drain is clogged",
        "Hollis Grant",
        "(512) 555-0128",
        "2300 Cedar Bend Dr, Cedar Park TX 78613",
        "next week is fine",
        "residential",
        "no, none of those work for me",
      ]),
      config,
    );
    const spam = recoveredValueCents(drive(["this is a courtesy call about SEO"]), config);

    expect(message).toBeGreaterThan(0);
    expect(message).toBeLessThan(booked);
    expect(spam).toBe(0);
  });

  it("falls back to a median call-out when no service was matched", () => {
    const state = drive([
      "something is wrong with the plumbing upstairs somewhere",
      "Linda Mbeki",
      "(512) 555-0139",
      "9900 Spicewood Springs Rd, Austin TX 78759",
      "no rush",
      "residential",
      "the first one",
    ]);
    expect(state.slots.serviceId).toBeUndefined();
    expect(recoveredValueCents(state, config)).toBe(28_000);
  });
});

describe("extracted fields", () => {
  it("reports every field, with nulls where the caller never said", () => {
    const fields = extractedFields(drive(BOOKED));
    expect(fields.find((f) => f.label === "Name")?.value).toBe("Denise Alvarado");
    expect(fields.find((f) => f.label === "ZIP")?.value).toBe("78758");
    expect(fields.find((f) => f.label === "Urgency")?.value).toBe("routine");

    const empty = extractedFields(drive(["never mind, bye"]));
    expect(empty.every((f) => f.value === null)).toBe(true);
    expect(empty).toHaveLength(8);
  });
});
