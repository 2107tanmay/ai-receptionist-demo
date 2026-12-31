/**
 * What makes the receptionist a *plumbing* receptionist rather than a roofing
 * one. Services, hours, FAQs and greetings already come from the database per
 * business; what did not was the safety vocabulary — the words that mean "this
 * call is an emergency" differ completely by trade. "No water" is a plumbing
 * emergency and meaningless for a roofer; "shingles blown off" is the reverse.
 *
 * Patterns stay in code, not in the database. A business picks a vertical key;
 * it never supplies a regular expression. Storing caller-facing regexes in a
 * table would let a bad value break triage for every call, and a crafted one
 * hang the matcher.
 */

export const VERTICAL_KEYS = ["plumbing", "roofing", "hvac", "septic", "electrical"] as const;
export type VerticalKey = (typeof VERTICAL_KEYS)[number];

export function isVerticalKey(v: string): v is VerticalKey {
  return (VERTICAL_KEYS as readonly string[]).includes(v);
}

export interface VerticalProfile {
  key: VerticalKey;
  /** Shown in the UI, e.g. "Plumbing". */
  label: string;
  /** How a caller asks for a person to be sent. First is the preferred noun. */
  tradeNouns: string[];
  /** Fills "summaries of inbound calls for a ___ company's dispatcher". */
  dispatcherNoun: string;
  /** Fills "What's going on with ___?" — the opening qualifying question. */
  issueNoun: string;
  /** Emergencies specific to this trade. Universal ones are added to these. */
  emergencyPatterns: RegExp[];
}

/**
 * True in every trade: the caller says it is an emergency, or that they cannot
 * make it stop. Deliberately small — a word that means danger in one trade and
 * nothing in another belongs in that trade's list, not here.
 */
const UNIVERSAL_EMERGENCY: RegExp[] = [
  /\bemergency\b/,
  /\burgent\b/,
  /\bcan'?t (shut|turn) (it )?off\b/,
  /\b(someone|somebody) (is )?(hurt|injured)\b/,
  /\bnot safe\b/,
];

const PROFILES: Record<VerticalKey, VerticalProfile> = {
  plumbing: {
    key: "plumbing",
    label: "Plumbing",
    tradeNouns: ["plumber", "technician", "tech"],
    dispatcherNoun: "plumbing",
    issueNoun: "the plumbing",
    emergencyPatterns: [
      /\bburst\b/,
      /\bflood(ing|ed)?\b/,
      /\bgushing\b/,
      /\bpouring (out|through|in)\b/,
      /\bno water\b/,
      /\bsewage\b/,
      /\bsewer backup\b/,
      /\bbacking up\b/,
      /\bgas (leak|smell)\b/,
      /\bsmell(s)? (of )?gas\b/,
      /\bwater everywhere\b/,
    ],
  },
  roofing: {
    key: "roofing",
    label: "Roofing",
    tradeNouns: ["roofer", "technician", "crew"],
    dispatcherNoun: "roofing",
    issueNoun: "the roof",
    emergencyPatterns: [
      /\broof (collapsed|caving|caved|came down)\b/,
      /\b(water|rain) (is )?(coming|pouring|dripping) (through|in)\b/,
      /\bthrough the ceiling\b/,
      /\bceiling (is )?(sagging|bowing|falling)\b/,
      /\btree (fell|came down|through)\b/,
      /\bshingles? (blew|blown|came) off\b/,
      /\bactive leak\b/,
      /\bhole in (the|my) roof\b/,
      /\btarp\b/,
    ],
  },
  hvac: {
    key: "hvac",
    label: "Heating and cooling",
    tradeNouns: ["technician", "tech"],
    dispatcherNoun: "heating and cooling",
    issueNoun: "the heating or cooling",
    emergencyPatterns: [
      /\bno heat\b/,
      /\bno (a\/?c|air)\b/,
      /\bcarbon monoxide\b/,
      /\bco detector\b/,
      /\bfurnace (is )?(out|dead|down|not working)\b/,
      /\bburning smell\b/,
      /\bsmell(s)? (like )?burning\b/,
      /\bgas (leak|smell)\b/,
      /\bsmell(s)? (of )?gas\b/,
      /\bfroze(n)? (pipes|up)\b/,
      /\bfreezing (in here|inside)\b/,
    ],
  },
  septic: {
    key: "septic",
    label: "Septic",
    tradeNouns: ["technician", "tech", "pumper"],
    dispatcherNoun: "septic",
    issueNoun: "the septic system",
    emergencyPatterns: [
      /\bsewage\b/,
      /\bseptic (overflow|overflowing|backup|backing up)\b/,
      /\bbacking up\b/,
      /\bwaste (in|coming|all over)\b/,
      /\bsmell(s)? (like )?sewage\b/,
      /\byard (is )?(flooded|soaked|wet)\b/,
      /\btank (is )?(full|overflowing)\b/,
    ],
  },
  electrical: {
    key: "electrical",
    label: "Electrical",
    tradeNouns: ["electrician", "technician", "tech"],
    dispatcherNoun: "electrical",
    issueNoun: "the electrical",
    emergencyPatterns: [
      /\bspark(s|ing)?\b/,
      /\bsmoke\b/,
      /\bburning smell\b/,
      /\bsmell(s)? (like )?burning\b/,
      /\bshock(ed|ing)?\b/,
      /\bexposed wire(s)?\b/,
      /\barcing\b/,
      /\bbreaker (keeps tripping|won'?t reset)\b/,
      /\bno power\b/,
      /\bfire\b/,
    ],
  },
};

export function verticalProfile(key: VerticalKey): VerticalProfile {
  return PROFILES[key];
}

/** Built once per vertical, not per call: `classify` runs on every utterance. */
const emergencyCache = new Map<VerticalKey, RegExp[]>();

export function emergencyPatternsFor(key: VerticalKey): RegExp[] {
  let p = emergencyCache.get(key);
  if (!p) {
    p = [...PROFILES[key].emergencyPatterns, ...UNIVERSAL_EMERGENCY];
    emergencyCache.set(key, p);
  }
  return p;
}

const dispatchCache = new Map<VerticalKey, RegExp[]>();

/**
 * "send someone", "need a plumber", "can you get a roofer out here".
 * Built from the trade's own nouns so a roofing caller asking for a roofer is
 * understood, which the hardcoded plumbing version could not do.
 */
export function dispatchRequestPatternsFor(key: VerticalKey): RegExp[] {
  let p = dispatchCache.get(key);
  if (!p) {
    const nouns = [...PROFILES[key].tradeNouns, "someone", "somebody", "guy"]
      .map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|");
    p = [
      new RegExp(`\\b(come|send|get) (me )?(a |an |the )?(${nouns})\\b`),
      new RegExp(`\\bneed (a|an) (${nouns}|appointment)\\b`),
      new RegExp(`\\b(can|could|will) you (come|send|get) (me )?(a |an |the )?(${nouns})\\b`),
    ];
    dispatchCache.set(key, p);
  }
  return p;
}
