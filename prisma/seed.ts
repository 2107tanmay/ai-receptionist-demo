/**
 * Seeds one fictional trade business with six weeks of inbound calls.
 * Pick it with `npm run seed -- --vertical=roofing` (default: plumbing).
 *
 * Transcripts are not hand-written: each seeded call is replayed through the
 * real conversation engine, so every transcript, outcome, extracted field and
 * dashboard number traces back to behaviour the demo actually has. If the
 * engine changes, the seed changes with it.
 */
import { parseArgs } from "node:util";
import { PrismaClient, type Prisma } from "@prisma/client";
import { respond, startConversation } from "../src/lib/conversation/engine";
import { summarize } from "../src/lib/conversation/summary";
import { toEngineConfig } from "../src/lib/config";
import type { ConversationState, EngineConfig } from "../src/lib/conversation/types";

const prisma = new PrismaClient();

// shortcut: every profile is Austin-based, because at() assumes a Central offset,
// the engine only parses TX addresses and the app header says Austin. Fix those first.
const TZ = "America/Chicago";
const H = (h: number, m = 0) => h * 60 + m;

/* ------------------------------------------------------------------ */
/* Plumbing: Mercer Plumbing & Drain                                     */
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
/* Roofing: Quillon Ridge Roofing (fictional, demo prices)               */
/* ------------------------------------------------------------------ */

const ROOFING_SERVICES = [
  {
    name: "Roof leak repair",
    keywords: "leak,leaking,drip,water stain,wet spot,ceiling,flashing,attic",
    description: "Trace the leak, reseal or replace flashing and boots, and patch the affected area.",
    priceLowCents: 37_500,
    priceHighCents: 165_000,
    durationMinutes: 180,
    isEmergency: false,
    sortOrder: 0,
  },
  {
    name: "Shingle and storm damage repair",
    keywords: "shingle,storm,hail,wind damage,blown off,missing,tree",
    description: "Replace damaged shingles and decking, with photos of the damage for your records.",
    priceLowCents: 45_000,
    priceHighCents: 380_000,
    durationMinutes: 180,
    isEmergency: false,
    sortOrder: 1,
  },
  {
    name: "Roof replacement",
    keywords: "replace,replacement,new roof,re-roof,reroof",
    description: "Tear-off and new roof, measured and quoted on site before anything is ordered.",
    priceLowCents: 900_000,
    priceHighCents: 2_600_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 2,
  },
  {
    name: "Roof inspection",
    keywords: "inspect,inspection,certification,roof report",
    description: "Full walk of the roof and attic with a written condition report.",
    priceLowCents: 15_000,
    priceHighCents: 35_000,
    durationMinutes: 90,
    isEmergency: false,
    sortOrder: 3,
  },
  {
    name: "Gutter repair and install",
    keywords: "gutter,downspout,fascia,soffit",
    description: "Rehang, reseal or replace gutters and downspouts.",
    priceLowCents: 17_500,
    priceHighCents: 240_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 4,
  },
  {
    name: "Emergency tarping",
    keywords: "tarp,emergency,hole in,pouring,collapsed,caving",
    description: "Same-day cover to keep water out until a permanent repair is quoted.",
    priceLowCents: 40_000,
    priceHighCents: 140_000,
    durationMinutes: 120,
    isEmergency: true,
    sortOrder: 5,
  },
];

const ROOFING_FAQS = [
  {
    question: "Are you licensed and insured?",
    answer:
      "Texas doesn't issue a state roofing licence. We carry general liability and workers' comp, and we'll send the certificate before work starts.",
    keywords: "licensed,license,licence,insured,insurance,bonded,credentials,certified",
    sortOrder: 0,
  },
  {
    question: "Do you offer financing?",
    answer:
      "Yes, on replacements we offer monthly plans subject to approval. Repairs are due on completion by card, check or ACH.",
    keywords: "financing,finance,payment,pay,credit card,deposit,invoice",
    sortOrder: 1,
  },
  {
    question: "Is the work guaranteed?",
    answer:
      "Repairs carry a one-year workmanship guarantee and replacements five years, on top of the manufacturer's shingle warranty.",
    keywords: "warranty,guarantee,guaranteed,comeback,stand behind",
    sortOrder: 2,
  },
  {
    question: "Do you pull permits?",
    answer:
      "Where the city or your HOA requires one, we file it and pass the cost through on the invoice.",
    keywords: "permit,permits,hoa,city of austin",
    sortOrder: 3,
  },
];

const ROOFING_HOURS = [
  { dayOfWeek: 0, openMinute: H(0), closeMinute: H(0), closed: true },
  { dayOfWeek: 1, openMinute: H(7), closeMinute: H(17, 30), closed: false },
  { dayOfWeek: 2, openMinute: H(7), closeMinute: H(17, 30), closed: false },
  { dayOfWeek: 3, openMinute: H(7), closeMinute: H(17, 30), closed: false },
  { dayOfWeek: 4, openMinute: H(7), closeMinute: H(17, 30), closed: false },
  { dayOfWeek: 5, openMinute: H(7), closeMinute: H(17, 30), closed: false },
  { dayOfWeek: 6, openMinute: H(8), closeMinute: H(12), closed: false },
];

/* ------------------------------------------------------------------ */
/* HVAC: Thistlewick Heating & Air (fictional, demo prices)              */
/* ------------------------------------------------------------------ */

// Keywords match as substrings, so no bare "ac" or "air" ("back", "repair").
const HVAC_SERVICES = [
  {
    name: "AC repair",
    keywords: "air conditioner,air conditioning,ac unit,my ac,not cooling,blowing warm,warm air,coil",
    description: "Diagnostic and repair of cooling faults, including capacitors, contactors and refrigerant leaks.",
    priceLowCents: 15_900,
    priceHighCents: 110_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 0,
  },
  {
    name: "Furnace and heating repair",
    keywords: "furnace,heater,heating,heat pump,pilot light,blowing cold",
    description: "Diagnostic and repair of gas, electric and heat pump systems, with a safety check.",
    priceLowCents: 15_900,
    priceHighCents: 125_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 1,
  },
  {
    name: "System replacement",
    keywords: "replace,replacement,new system,new unit",
    description: "Sizing calculation and on-site quote, old equipment removed and hauled away.",
    priceLowCents: 650_000,
    priceHighCents: 1_600_000,
    durationMinutes: 240,
    isEmergency: false,
    sortOrder: 2,
  },
  {
    name: "Seasonal tune-up",
    keywords: "tune up,tune-up,maintenance,filter,checkup",
    description: "Clean, test and report on one system before the season.",
    priceLowCents: 8_900,
    priceHighCents: 18_900,
    durationMinutes: 60,
    isEmergency: false,
    sortOrder: 3,
  },
  {
    name: "Thermostat and ductwork",
    keywords: "thermostat,duct,vents,airflow,air flow",
    description: "Thermostat installs, duct sealing and airflow balancing.",
    priceLowCents: 17_500,
    priceHighCents: 450_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 4,
  },
  {
    name: "Emergency no-heat or no-cooling call",
    keywords: "no heat,no ac,no air,emergency,carbon monoxide,burning smell",
    description: "Same-day visit to make the system safe and get it running where possible.",
    priceLowCents: 22_500,
    priceHighCents: 85_000,
    durationMinutes: 120,
    isEmergency: true,
    sortOrder: 5,
  },
];

const HVAC_FAQS = [
  {
    question: "Are you licensed and insured?",
    answer:
      "Yes, we hold a Texas air conditioning and refrigeration contractor licence and carry general liability. The licence number is on every invoice.",
    keywords: "licensed,license,licence,insured,insurance,bonded,credentials,certified",
    sortOrder: 0,
  },
  {
    question: "Do you offer financing?",
    answer:
      "Yes, on new systems we offer monthly plans subject to approval. Repairs are due on completion by card, check or ACH.",
    keywords: "financing,finance,payment,pay,credit card,deposit,invoice",
    sortOrder: 1,
  },
  {
    question: "Is the work guaranteed?",
    answer:
      "Labour is guaranteed for one year, and parts carry the manufacturer's warranty.",
    keywords: "warranty,guarantee,guaranteed,comeback,stand behind",
    sortOrder: 2,
  },
  {
    question: "Do you pull permits?",
    answer:
      "Yes, on system replacements. The permit cost is passed through at cost on the invoice.",
    keywords: "permit,permits,city of austin",
    sortOrder: 3,
  },
];

const HVAC_HOURS = [
  { dayOfWeek: 0, openMinute: H(0), closeMinute: H(0), closed: true },
  { dayOfWeek: 1, openMinute: H(8), closeMinute: H(18), closed: false },
  { dayOfWeek: 2, openMinute: H(8), closeMinute: H(18), closed: false },
  { dayOfWeek: 3, openMinute: H(8), closeMinute: H(18), closed: false },
  { dayOfWeek: 4, openMinute: H(8), closeMinute: H(18), closed: false },
  { dayOfWeek: 5, openMinute: H(8), closeMinute: H(18), closed: false },
  { dayOfWeek: 6, openMinute: H(9), closeMinute: H(13), closed: false },
];

/* ------------------------------------------------------------------ */
/* Profiles                                                              */
/* ------------------------------------------------------------------ */

/** The trade-specific caller lines. Everything else in SCENARIOS is shared. */

/* ------------------------------------------------------------------ */
/* Septic profile                                                        */
/* ------------------------------------------------------------------ */

const SEPTIC_SERVICES = [
  {
    name: "Septic tank pumping",
    keywords: "pump,pumping,empty,full,tank,clean out,cleanout,due,maintenance",
    description: "Locate and uncover the tank, pump both compartments, and check baffles and filter.",
    priceLowCents: 42_500,
    priceHighCents: 75_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 0,
  },
  {
    name: "Emergency backup clearing",
    keywords: "backup,backing up,sewage,overflow,overflowing,toilet,waste,smell",
    description: "Same-day pump-down and line check to get the house usable again.",
    priceLowCents: 45_000,
    priceHighCents: 140_000,
    durationMinutes: 180,
    isEmergency: true,
    sortOrder: 1,
  },
  {
    name: "Drain field diagnosis and repair",
    keywords: "drain field,leach field,soggy,wet spot,standing water,yard,saturated",
    description: "Dye test and probe the field, then quote repair or replacement with the county permit.",
    priceLowCents: 180_000,
    priceHighCents: 1_250_000,
    durationMinutes: 480,
    isEmergency: false,
    sortOrder: 2,
  },
  {
    name: "Real estate septic inspection",
    keywords: "inspection,inspect,real estate,closing,sale,buying,certification,report",
    description: "Full tank and field inspection with the written report lenders and title companies ask for.",
    priceLowCents: 35_000,
    priceHighCents: 60_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 3,
  },
  {
    name: "Riser and lid replacement",
    keywords: "lid,riser,cover,access,broken lid,cracked,sunken",
    description: "Replace a cracked or buried lid with a sealed riser brought to grade.",
    priceLowCents: 32_500,
    priceHighCents: 90_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 4,
  },
];

const SEPTIC_FAQS = [
  {
    question: "Are you licensed and insured?",
    answer:
      "Yes. Our installers are registered with the TCEQ and we carry general liability and workers' comp. We'll send the certificate before work starts.",
    keywords: "licensed,license,licence,insured,insurance,bonded,credentials,registered,tceq",
    sortOrder: 0,
  },
  {
    question: "How often should a septic tank be pumped?",
    answer:
      "Most households every three to five years, depending on tank size and how many people are in the house. We'll tell you what we find and when to book the next one.",
    keywords: "how often,frequency,every,years,when,schedule,maintenance",
    sortOrder: 1,
  },
  {
    question: "Do you handle the county permit?",
    answer:
      "For a field repair or replacement, yes — we pull the permit and meet the inspector. Pumping and lid work don't need one.",
    keywords: "permit,permits,county,inspection,inspector,approval,code",
    sortOrder: 2,
  },
  {
    question: "How do you take payment?",
    answer:
      "Card, check or ACH on completion. Field replacements are staged: a deposit at permit, the balance at final inspection.",
    keywords: "payment,pay,financing,finance,credit card,deposit,invoice,cost",
    sortOrder: 3,
  },
];

const SEPTIC_HOURS = [
  { dayOfWeek: 0, openMinute: H(0), closeMinute: H(0), closed: true },
  { dayOfWeek: 1, openMinute: H(7), closeMinute: H(16, 30), closed: false },
  { dayOfWeek: 2, openMinute: H(7), closeMinute: H(16, 30), closed: false },
  { dayOfWeek: 3, openMinute: H(7), closeMinute: H(16, 30), closed: false },
  { dayOfWeek: 4, openMinute: H(7), closeMinute: H(16, 30), closed: false },
  { dayOfWeek: 5, openMinute: H(7), closeMinute: H(16, 30), closed: false },
  { dayOfWeek: 6, openMinute: H(8), closeMinute: H(12), closed: false },
];

/* ------------------------------------------------------------------ */
/* Electrical profile                                                    */
/* ------------------------------------------------------------------ */

const ELECTRICAL_SERVICES = [
  {
    name: "Troubleshooting and repair",
    keywords: "not working,outlet,switch,breaker,tripping,flickering,dead,no power,circuit",
    description: "Trace the fault, repair the circuit, and test every device on it before leaving.",
    priceLowCents: 18_500,
    priceHighCents: 65_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 0,
  },
  {
    name: "Emergency power restoration",
    keywords: "sparking,sparks,burning smell,exposed wire,arcing,smoke,shock,outage",
    description: "Make the circuit safe, isolate the fault, and restore what can be restored the same visit.",
    priceLowCents: 22_500,
    priceHighCents: 90_000,
    durationMinutes: 180,
    isEmergency: true,
    sortOrder: 1,
  },
  {
    name: "Panel upgrade",
    keywords: "panel,breaker box,upgrade,200 amp,fuse box,service upgrade,federal pacific",
    description: "Replace the service panel, bond and ground to current code, with the permit and inspection.",
    priceLowCents: 185_000,
    priceHighCents: 480_000,
    durationMinutes: 480,
    isEmergency: false,
    sortOrder: 2,
  },
  {
    name: "EV charger installation",
    keywords: "ev,charger,tesla,car charger,level 2,electric vehicle,nema",
    description: "Dedicated 240V circuit and charger mount, including the load calculation.",
    priceLowCents: 75_000,
    priceHighCents: 240_000,
    durationMinutes: 240,
    isEmergency: false,
    sortOrder: 3,
  },
  {
    name: "Lighting and fixture installation",
    keywords: "light,lighting,fixture,ceiling fan,recessed,can lights,chandelier,dimmer",
    description: "Hang or replace fixtures and fans, including switch and dimmer changes.",
    priceLowCents: 22_500,
    priceHighCents: 160_000,
    durationMinutes: 180,
    isEmergency: false,
    sortOrder: 4,
  },
  {
    name: "Whole-home surge protection",
    keywords: "surge,protector,protection,spike,lightning,electronics",
    description: "Panel-mounted surge device to protect appliances and electronics.",
    priceLowCents: 42_500,
    priceHighCents: 85_000,
    durationMinutes: 120,
    isEmergency: false,
    sortOrder: 5,
  },
];

const ELECTRICAL_FAQS = [
  {
    question: "Are you licensed and insured?",
    answer:
      "Yes. Texas licenses electricians through the TDLR and our master licence number is on every invoice. We carry general liability and workers' comp.",
    keywords: "licensed,license,licence,insured,insurance,bonded,credentials,master,tdlr",
    sortOrder: 0,
  },
  {
    question: "Do you pull permits?",
    answer:
      "For panel work, service changes and new circuits, yes — we pull the permit and meet the inspector. Fixture swaps and repairs usually don't need one.",
    keywords: "permit,permits,inspection,inspector,code,city,approval",
    sortOrder: 1,
  },
  {
    question: "Can you tell me the cost over the phone?",
    answer:
      "For straightforward work like a fixture or a charger, yes, a range. Anything behind a wall needs eyes on it first, so we quote after the diagnostic.",
    keywords: "cost,price,quote,estimate,how much,ballpark,charge",
    sortOrder: 2,
  },
  {
    question: "How do you take payment?",
    answer:
      "Card, check or ACH on completion. Panel upgrades take a deposit at permit and the balance at final inspection.",
    keywords: "payment,pay,financing,finance,credit card,deposit,invoice",
    sortOrder: 3,
  },
];

const ELECTRICAL_HOURS = [
  { dayOfWeek: 0, openMinute: H(0), closeMinute: H(0), closed: true },
  { dayOfWeek: 1, openMinute: H(7, 30), closeMinute: H(17), closed: false },
  { dayOfWeek: 2, openMinute: H(7, 30), closeMinute: H(17), closed: false },
  { dayOfWeek: 3, openMinute: H(7, 30), closeMinute: H(17), closed: false },
  { dayOfWeek: 4, openMinute: H(7, 30), closeMinute: H(17), closed: false },
  { dayOfWeek: 5, openMinute: H(7, 30), closeMinute: H(17), closed: false },
  { dayOfWeek: 6, openMinute: H(8), closeMinute: H(13), closed: false },
];

interface Script {
  standardIssue: string;
  standardCanWait: string;
  bigJobPrice: string;
  bigJobBook: string;
  afterLicence: string;
  afterHoursQuestion: string;
  commercialIssue: string;
  install: string;
  urgentIssue: string;
  afterServiceArea: string;
  afterWarranty: string;
  warrantyNoRush: string;
  permitQuestion: string;
  permitIssue: string;
  permitToday: string;
  smallJobPrice: string;
  preSaleCheck: string;
  complaint: string;
  emergency: string;
  afterHoursRoutine: string;
}

interface Profile {
  business: Omit<Prisma.BusinessConfigCreateInput, "hours" | "services" | "faqs">;
  technicians: string[];
  services: typeof SERVICES;
  faqs: typeof FAQS;
  hours: typeof HOURS;
  script: Script;
}

const PROFILES: Record<string, Profile> = {
  plumbing: {
    business: {
      vertical: "plumbing",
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
    },
    technicians: ["Luis Ortega", "Dave Mercer", "Shawna Pike"],
    services: SERVICES,
    faqs: FAQS,
    hours: HOURS,
    script: {
      standardIssue: "Hi, my kitchen sink is completely backed up, water won't go down at all",
      standardCanWait: "It can wait until tomorrow, it's not flooding or anything",
      bigJobPrice: "How much do you charge to replace a water heater?",
      bigJobBook: "Yeah I'd like to book someone to come look at it, there's no hot water at all",
      afterLicence: "Good. I've got a leak under the bathroom sink, there's a wet spot in the cabinet",
      afterHoursQuestion: "My toilet is running constantly, I can hear it all night",
      commercialIssue: "We've got a restaurant off Burnet and the main drain keeps backing up every couple of weeks",
      install: "I bought a garbage disposal at Home Depot, can someone install it?",
      urgentIssue: "My water bill tripled and there's a warm spot on the floor, I think it's a slab leak",
      afterServiceArea: "The shower drain is draining really slowly",
      afterWarranty: "OK. The faucet in the guest bath is dripping and I can't stop it",
      warrantyNoRush: "Not urgent",
      permitQuestion: "Do you pull permits for a water heater swap?",
      permitIssue: "Right, the tank is 14 years old and leaking from the bottom",
      permitToday: "Today, it's leaking",
      smallJobPrice: "How much is it to snake a drain?",
      preSaleCheck: "I need someone to look at a sewer camera inspection before I close on a house",
      complaint: "I had someone out last Tuesday and the drain is blocked again. I want to speak to a manager",
      emergency: "There's water pouring out from under my water heater, the whole garage is soaked",
      afterHoursRoutine: "I figured. The upstairs toilet won't flush properly",
    },
  },
  roofing: {
    business: {
      vertical: "roofing",
      name: "Quillon Ridge Roofing",
      tagline: "Roof repair and replacement across greater Austin since 2012",
      phone: "(512) 555-0107",
      email: "office@quillonridge.example",
      addressLine: "2210 Larkspur Gate Rd, Suite C",
      city: "Austin",
      state: "TX",
      zip: "78757",
      timezone: TZ,
      greetingScript:
        "Thanks for calling {{business}}, this is Avery on the desk. How can I help?",
      afterHoursGreeting:
        "Thanks for calling {{business}}. The office is closed right now, but I can book you in or get a crew paged if it's an emergency. What's going on?",
      serviceAreaNote:
        "We cover Austin and about thirty miles out — Round Rock, Cedar Park, Pflugerville, Buda, Kyle and Georgetown. Anything past that we'd refer out.",
      emergencyPolicy:
        "If water is coming inside or something has come through the roof, we send a crew the same day to tarp it. After hours there's a $175 call-out on top of the work.",
      humanName: "Wade Quillon",
      humanPhone: "(512) 555-0108",
    },
    technicians: ["Manny Ochoa", "Wade Quillon", "Kelsey Draper"],
    services: ROOFING_SERVICES,
    faqs: ROOFING_FAQS,
    hours: ROOFING_HOURS,
    script: {
      standardIssue: "Hi, there's a water stain on my bedroom ceiling and it keeps getting bigger",
      standardCanWait: "It can wait until tomorrow, it's not raining or anything",
      bigJobPrice: "How much do you charge to replace a roof?",
      bigJobBook: "Yeah I'd like to book someone to come look at it, it's twenty years old and worn out",
      afterLicence: "Good. I've got a leak around the chimney flashing, there's a wet spot on the ceiling",
      afterHoursQuestion: "We lost some shingles in that last wind storm, I can see bare patches",
      commercialIssue: "We've got a restaurant off Burnet and the roof keeps leaking over the kitchen every time it rains",
      install: "Some of my gutters pulled loose, can someone fix them?",
      urgentIssue: "Hail came through yesterday and there are missing shingles all over",
      afterServiceArea: "There's a piece of flashing lifting by one of the roof vents",
      afterWarranty: "OK. The downspout by the garage has come apart and I can't reattach it",
      warrantyNoRush: "No hurry on it",
      permitQuestion: "Do you pull permits for a roof replacement?",
      permitIssue: "Right, the roof is 22 years old and leaking into the attic",
      permitToday: "Today, it's leaking",
      smallJobPrice: "How much is it to fix a few shingles?",
      preSaleCheck: "I need someone to do a roof inspection before closing next month",
      complaint: "I had someone out last Tuesday and the roof is leaking again. I want to speak to a manager",
      emergency: "Rain is pouring through the ceiling, a tree limb went right into the roof",
      afterHoursRoutine: "I figured. There's a gutter hanging loose out back",
    },
  },
  hvac: {
    business: {
      vertical: "hvac",
      name: "Thistlewick Heating & Air",
      tagline: "Heating and cooling service across greater Austin since 2011",
      phone: "(512) 555-0130",
      email: "service@thistlewickair.example",
      addressLine: "7815 Copperleaf Trace, Unit 4",
      city: "Austin",
      state: "TX",
      zip: "78758",
      timezone: TZ,
      greetingScript:
        "Thanks for calling {{business}}, this is Avery on the desk. How can I help?",
      afterHoursGreeting:
        "Thanks for calling {{business}}. The office is closed right now, but I can book you in or get a technician paged if it's an emergency. What's going on?",
      serviceAreaNote:
        "We cover Austin and about thirty miles out — Round Rock, Cedar Park, Pflugerville, Buda, Kyle and Georgetown. Anything past that we'd refer out.",
      emergencyPolicy:
        "For no heat, no cooling or a burning smell we run a same-day visit. If you smell gas, leave the building and call the gas company first. After hours there's a $140 call-out on top of the work.",
      humanName: "Neil Thistlewick",
      humanPhone: "(512) 555-0131",
    },
    technicians: ["Andre Kimball", "Neil Thistlewick", "Rosa Villanueva"],
    services: HVAC_SERVICES,
    faqs: HVAC_FAQS,
    hours: HVAC_HOURS,
    script: {
      standardIssue: "Hi, my AC is running but it's only blowing warm air",
      standardCanWait: "It can wait until tomorrow, it's not too hot in here yet",
      bigJobPrice: "How much do you charge to replace an AC system?",
      bigJobBook: "Yeah I'd like to book someone to come look at it, it's fifteen years old and barely cooling",
      afterLicence: "Good. My furnace is making a loud rattling noise when it kicks on",
      afterHoursQuestion: "My thermostat says one thing but the upstairs stays way hotter",
      commercialIssue: "We've got a restaurant off Burnet and the air conditioner keeps cutting out in the dining room",
      install: "I bought a smart thermostat, can someone install it?",
      urgentIssue: "My electric bill doubled and the AC unit outside never stops running",
      afterServiceArea: "The airflow from the bedroom vents is really weak",
      afterWarranty: "OK. The thermostat keeps going blank and I can't figure out why",
      warrantyNoRush: "No hurry on it",
      permitQuestion: "Do you pull permits for a system replacement?",
      permitIssue: "Right, the system is 18 years old and the coil keeps icing over",
      permitToday: "Today, it's not cooling at all",
      smallJobPrice: "How much is it for an AC tune-up?",
      preSaleCheck: "I need someone to do a heating and cooling checkup before closing next month",
      complaint: "I had someone out last Tuesday and it's still blowing warm. I want to speak to a manager",
      emergency: "Our furnace is dead, there's no heat and it's freezing in here",
      afterHoursRoutine: "I figured. The upstairs unit is due for a tune-up",
    },
  },
  septic: {
    business: {
      vertical: "septic",
      name: "Fernhollow Septic Services",
      tagline: "Septic pumping, repair and inspection across greater Austin since 2004",
      phone: "(512) 555-0140",
      email: "dispatch@fernhollowseptic.example",
      addressLine: "11240 Shadewell Loop",
      city: "Austin",
      state: "TX",
      zip: "78725",
      timezone: TZ,
      greetingScript:
        "Thanks for calling {{business}}, this is Avery on the desk. How can I help?",
      afterHoursGreeting:
        "Thanks for calling {{business}}. The office is closed right now, but I can book you in or get a technician paged if it's an emergency. What's going on?",
      serviceAreaNote:
        "We cover Austin and about thirty miles out — Manor, Elgin, Bastrop, Del Valle, Pflugerville and Hutto. Anything past that we'd refer out.",
      emergencyPolicy:
        "For sewage backing up into the house or a tank overflowing we run a same-day pump-down. After hours there's a $160 call-out on top of the work.",
      humanName: "Dale Fernhollow",
      humanPhone: "(512) 555-0141",
    },
    technicians: ["Dale Fernhollow", "Marcus Oyelaran", "Tina Brackett"],
    services: SEPTIC_SERVICES,
    faqs: SEPTIC_FAQS,
    hours: SEPTIC_HOURS,
    script: {
      standardIssue: "Hi, the toilets are draining really slowly and there's a smell in the back yard",
      standardCanWait: "It can wait until tomorrow, nothing is coming up yet",
      bigJobPrice: "How much does it cost to replace a drain field?",
      bigJobBook: "Yeah I'd like someone to come look, there's standing water over the field",
      afterLicence: "Good. The tank hasn't been pumped since we bought the place four years ago",
      afterHoursQuestion: "The grass over the tank is greener than the rest of the yard",
      commercialIssue: "We run a small campground off 969 and the bathhouse tank needs pumping on a schedule",
      install: "We're putting in a second bathroom, can someone check the tank can take it?",
      urgentIssue: "There's a wet patch in the yard that keeps getting bigger and it smells",
      afterServiceArea: "The washing machine drain gurgles every time the toilet flushes",
      afterWarranty: "OK. The lid over the tank is cracked and sunken",
      warrantyNoRush: "No hurry on it",
      permitQuestion: "Do you handle the county permit for a field repair?",
      permitIssue: "Right, the field has been soggy since the spring rain",
      permitToday: "Soon as you can, the drains are slowing down fast",
      smallJobPrice: "How much is a straight tank pumping?",
      preSaleCheck: "I need a septic inspection for a closing in three weeks",
      complaint: "You pumped us in March and it's backing up again. I want to speak to a manager",
      emergency: "The septic tank is overflowing and sewage is backing up into the house",
      afterHoursRoutine: "I figured. We're just due for a pumping",
    },
  },
  electrical: {
    business: {
      vertical: "electrical",
      name: "Barrowclough Electric",
      tagline: "Licensed residential and light commercial electrical work in greater Austin since 2012",
      phone: "(512) 555-0150",
      email: "service@barrowcloughelectric.example",
      addressLine: "3908 Kestrel Bend, Suite 110",
      city: "Austin",
      state: "TX",
      zip: "78745",
      timezone: TZ,
      greetingScript:
        "Thanks for calling {{business}}, this is Avery on the desk. How can I help?",
      afterHoursGreeting:
        "Thanks for calling {{business}}. The office is closed right now, but I can book you in or get an electrician paged if it's an emergency. What's going on?",
      serviceAreaNote:
        "We cover Austin and about thirty miles out — Round Rock, Cedar Park, Pflugerville, Buda, Kyle and Georgetown. Anything past that we'd refer out.",
      emergencyPolicy:
        "For sparking, a burning smell or exposed wiring we run a same-day make-safe call. If you see smoke or flame, leave the building and call 911 first. After hours there's a $150 call-out on top of the work.",
      humanName: "Priya Barrowclough",
      humanPhone: "(512) 555-0151",
    },
    technicians: ["Priya Barrowclough", "Gus Haverford", "Ellen Mwangi"],
    services: ELECTRICAL_SERVICES,
    faqs: ELECTRICAL_FAQS,
    hours: ELECTRICAL_HOURS,
    script: {
      standardIssue: "Hi, half the outlets in my kitchen stopped working",
      standardCanWait: "It can wait until tomorrow, the rest of the house is fine",
      bigJobPrice: "How much do you charge to upgrade a panel to 200 amp?",
      bigJobBook: "Yeah I'd like someone out, we've still got the original fuse box from the seventies",
      afterLicence: "Good. The lights in the living room flicker whenever the AC kicks on",
      afterHoursQuestion: "A breaker keeps tripping but only when the dryer runs",
      commercialIssue: "We've got a small office off South Lamar and two of the circuits keep going out",
      install: "I bought a ceiling fan, can someone install it?",
      urgentIssue: "One of the outlets in the bedroom is warm to the touch",
      afterServiceArea: "The bathroom GFCI won't reset no matter what I do",
      afterWarranty: "OK. I want to add a circuit in the garage for a freezer",
      warrantyNoRush: "No hurry on it",
      permitQuestion: "Do you pull permits for a panel upgrade?",
      permitIssue: "Right, the panel is a Federal Pacific and I've been told to replace it",
      permitToday: "Today, two of the circuits are dead",
      smallJobPrice: "How much to install an EV charger in the garage?",
      preSaleCheck: "I need an electrical inspection before we list the house next month",
      complaint: "Someone came out last week and the same breaker is tripping. I want to speak to a manager",
      emergency: "There are sparks coming out of the breaker panel and I smell burning",
      afterHoursRoutine: "I figured. I just want a quote for some recessed lighting",
    },
  },
};

/** `npm_config_vertical` catches PowerShell swallowing the `--` before the flag. */
function selectProfile(): Profile {
  const { values } = parseArgs({ options: { vertical: { type: "string" } } });
  const key = values.vertical ?? process.env.npm_config_vertical ?? "plumbing";
  const profile = Object.hasOwn(PROFILES, key) ? PROFILES[key] : undefined;
  if (!profile) {
    throw new Error(`Unknown --vertical "${key}". Valid keys: ${Object.keys(PROFILES).join(", ")}`);
  }
  return profile;
}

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

const scenarios = (say: Script): Scenario[] => [
  {
    id: "clog-standard",
    kind: "book",
    lines: [
      say.standardIssue,
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      say.standardCanWait,
      "It's a house, residential",
      "The first one works",
      "No that's all, thanks",
    ],
  },
  {
    id: "water-heater-price-then-book",
    kind: "book",
    lines: [
      say.bigJobPrice,
      say.bigJobBook,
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
      say.afterLicence,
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
      say.afterHoursQuestion,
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
      say.commercialIssue,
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
      say.install,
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
      say.urgentIssue,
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
      say.afterServiceArea,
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
      say.afterWarranty,
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      say.warrantyNoRush,
      "Residential",
      "First",
      "Bye",
    ],
  },
  {
    id: "permit-question-then-book",
    kind: "book",
    lines: [
      say.permitQuestion,
      say.permitIssue,
      "%NAME%",
      "%PHONE%",
      "%ADDRESS%",
      say.permitToday,
      "Home",
      "First one works",
      "Thanks",
    ],
  },
  {
    id: "price-shopper-message",
    kind: "message",
    lines: [
      say.smallJobPrice,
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
      say.preSaleCheck,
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
      say.complaint,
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
      say.emergency,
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
      say.afterHoursRoutine,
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
  // Resolved before the reset so a bad flag leaves the existing data alone.
  const profile = selectProfile();
  const SCENARIOS = scenarios(profile.script);
  console.log(`Resetting seeded data for ${profile.business.name}…`);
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
      ...profile.business,
      id: "default",
      escalateKeywords: "manager,supervisor,owner,complaint,lawyer,attorney,refund",
      // Seeded as false: emergencies are dispatched, not paged to the owner.
      // Flip it in Settings to watch emergency calls escalate instead.
      escalateOnEmergency: false,
      slotMinutes: 120,
      bookingLeadHours: 2,
      hours: { create: profile.hours },
      services: { create: profile.services.map((s) => ({ ...s, active: true })) },
      faqs: { create: profile.faqs.map((f) => ({ ...f, active: true })) },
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
          serviceId: service?.id ?? row.services[0]?.id ?? null,
          startAt: start,
          endAt: new Date(start.getTime() + minutes * 60_000),
          status: start.getTime() < Date.now() ? "completed" : "scheduled",
          technician: profile.technicians[i % profile.technicians.length],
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
            artifact: { messages: [{ role: "assistant", message: `Thanks for calling ${profile.business.name}.` }] },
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
