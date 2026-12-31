import { describe, expect, it } from "vitest";
import { classify } from "./intents";
import { respond, startConversation } from "./engine";
import { testConfig } from "./fixtures";
import {
  VERTICAL_KEYS,
  dispatchRequestPatternsFor,
  emergencyPatternsFor,
  isVerticalKey,
  verticalProfile,
} from "./verticals";
import type { VerticalKey } from "./verticals";

const state = () => startConversation(testConfig(), new Date("2026-01-05T15:00:00Z")).state;

function intentOf(utterance: string, vertical: VerticalKey) {
  return classify(utterance, state(), testConfig({ vertical })).intent;
}

describe("vertical profiles", () => {
  it("defines every declared key", () => {
    for (const k of VERTICAL_KEYS) {
      const p = verticalProfile(k);
      expect(p.key).toBe(k);
      expect(p.label.length).toBeGreaterThan(0);
      expect(p.tradeNouns.length).toBeGreaterThan(0);
      expect(p.emergencyPatterns.length).toBeGreaterThan(0);
    }
  });

  it("rejects a key that is not a vertical", () => {
    expect(isVerticalKey("plumbing")).toBe(true);
    expect(isVerticalKey("landscaping")).toBe(false);
    expect(isVerticalKey("")).toBe(false);
  });

  it("returns the same cached array rather than rebuilding per call", () => {
    expect(emergencyPatternsFor("roofing")).toBe(emergencyPatternsFor("roofing"));
    expect(dispatchRequestPatternsFor("hvac")).toBe(dispatchRequestPatternsFor("hvac"));
  });

  it("gives every vertical the universal emergency words", () => {
    for (const k of VERTICAL_KEYS) {
      expect(intentOf("this is an emergency", k)).toBe("emergency");
      expect(intentOf("this is urgent", k)).toBe("emergency");
    }
  });
});

describe("each trade triages its own emergencies", () => {
  // The bug this prevents: the emergency list was plumbing-only, so a roofer's
  // demo heard "water pouring through the ceiling" as a routine enquiry.
  const cases: [VerticalKey, string][] = [
    ["plumbing", "a pipe burst and there is water everywhere"],
    ["plumbing", "we have no water at all"],
    ["roofing", "rain is pouring through the ceiling"],
    ["roofing", "a tree fell on the roof last night"],
    ["roofing", "half the shingles blew off in the storm"],
    ["hvac", "we have no heat and it is freezing in here"],
    ["hvac", "the carbon monoxide detector is going off"],
    ["septic", "the septic tank is overflowing into the yard"],
    ["electrical", "the outlet is sparking"],
    ["electrical", "there are exposed wires in the basement"],
  ];
  for (const [vertical, utterance] of cases) {
    it(`${vertical}: "${utterance}"`, () => {
      expect(intentOf(utterance, vertical)).toBe("emergency");
    });
  }
});

describe("a trade does not inherit another trade's vocabulary", () => {
  it("a roofing phrase is not a plumbing emergency", () => {
    expect(intentOf("some shingles blew off", "plumbing")).not.toBe("emergency");
  });

  it("a plumbing phrase is not a roofing emergency", () => {
    expect(intentOf("there is no water", "roofing")).not.toBe("emergency");
  });

  it("an HVAC phrase is not a roofing emergency", () => {
    expect(intentOf("we have no heat", "roofing")).not.toBe("emergency");
  });
});

describe("callers ask for their own trade by name", () => {
  it("understands a roofer being asked for", () => {
    expect(intentOf("can you send a roofer out", "roofing")).toBe("book_appointment");
  });

  it("understands a plumber being asked for", () => {
    expect(intentOf("I need a plumber", "plumbing")).toBe("book_appointment");
  });

  it("understands an electrician being asked for", () => {
    expect(intentOf("I need an electrician", "electrical")).toBe("book_appointment");
  });

  it("handles each article before the trade noun", () => {
    // "a|an|the " once had the space on "the" only, so "send a roofer" missed.
    expect(intentOf("can you send an electrician", "electrical")).toBe("book_appointment");
    expect(intentOf("please send a roofer", "roofing")).toBe("book_appointment");
    expect(intentOf("send the crew out", "roofing")).toBe("book_appointment");
  });

  it("still understands the trade-neutral phrasing everywhere", () => {
    for (const k of VERTICAL_KEYS) {
      expect(intentOf("can you send someone out", k)).toBe("book_appointment");
    }
  });
});

describe("a denial is not an emergency", () => {
  // Found while adding verticals: the matcher read the caller's denial as the
  // thing being denied, so "it's not an emergency" paged the owner.
  const notEmergencies = [
    "it's not an emergency, I just want a quote",
    "not urgent at all",
    "no flooding thankfully, just a slow drain",
    "nothing is flooding, it's only damp",
    "there is no leak now, it stopped",
    "are you open right now",
  ];
  for (const u of notEmergencies) {
    it(`"${u}"`, () => {
      expect(intentOf(u, "plumbing")).not.toBe("emergency");
    });
  }

  it("does not suppress emergencies that legitimately begin with a negative", () => {
    // The guard looks only at text BEFORE the match, so these must survive.
    expect(intentOf("there is no water in the whole house", "plumbing")).toBe("emergency");
    expect(intentOf("we have no heat", "hvac")).toBe("emergency");
    expect(intentOf("no power anywhere in the house", "electrical")).toBe("emergency");
  });

  it("still catches a real emergency stated plainly", () => {
    expect(intentOf("a pipe burst, water everywhere", "plumbing")).toBe("emergency");
    expect(intentOf("this is an emergency", "roofing")).toBe("emergency");
  });
});

describe("the opening question names the right trade", () => {
  const now = new Date("2026-01-05T15:00:00Z");

  /** Two smalltalk turns: the first gives the generic opener, the second the
   *  trade-specific qualifying question from nextPrompt. */
  function secondTurnPrompt(vertical: VerticalKey): string {
    const cfg = testConfig({ vertical });
    let st = startConversation(cfg, now).state;
    st = respond({ state: st, utterance: "hello", config: cfg, now }).state;
    return respond({ state: st, utterance: "hello there", config: cfg, now }).replies.join(" ");
  }

  it("asks about the roof, not the plumbing", () => {
    const out = secondTurnPrompt("roofing");
    expect(out).toContain("the roof");
    expect(out).not.toContain("plumbing");
  });

  it("asks about heating or cooling for an HVAC business", () => {
    expect(secondTurnPrompt("hvac")).toContain("heating or cooling");
  });

  it("still says plumbing for a plumbing business", () => {
    expect(secondTurnPrompt("plumbing")).toContain("the plumbing");
  });
});
