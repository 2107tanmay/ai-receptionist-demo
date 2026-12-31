import { z } from "zod";

/**
 * Single source of truth for every value crossing a trust boundary:
 * route handler bodies, form submissions, and the webhook payload.
 * SQLite has no enums, so these unions are what keeps the columns honest.
 */

export const urgencySchema = z.enum(["emergency", "urgent", "routine", "quote"]);
export const propertyTypeSchema = z.enum(["residential", "commercial"]);
export const outcomeSchema = z.enum([
  "in_progress",
  "booked",
  "message",
  "escalated",
  "spam",
  "abandoned",
]);
export const roleSchema = z.enum(["caller", "agent", "system"]);

export const stepSchema = z.enum([
  "greeting",
  "triage",
  "capture_name",
  "capture_phone",
  "capture_address",
  "qualify_issue",
  "qualify_urgency",
  "qualify_property",
  "offer_slot",
  "confirm_booking",
  "take_message",
  "escalated",
  "spam",
  "closed",
]);

export const slotsSchema = z.object({
  name: z.string().max(120).optional(),
  phone: z.string().max(40).optional(),
  addressLine: z.string().max(200).optional(),
  city: z.string().max(80).optional(),
  state: z.string().max(40).optional(),
  zip: z.string().max(12).optional(),
  issueType: z.string().max(120).optional(),
  serviceId: z.string().max(60).optional(),
  urgency: urgencySchema.optional(),
  propertyType: propertyTypeSchema.optional(),
  chosenSlotIso: z.string().datetime().optional(),
});

export const transcriptTurnSchema = z.object({
  role: roleSchema,
  text: z.string().max(4000),
  at: z.string(),
  intent: z.string().max(40).optional(),
});

export const conversationStateSchema = z.object({
  step: stepSchema,
  slots: slotsSchema,
  outcome: outcomeSchema,
  asked: z.record(z.string(), z.number().int().min(0).max(20)),
  offeredSlots: z.array(z.string()).max(10),
  escalationReason: z.string().max(200).optional(),
  faqsAnswered: z.array(z.string()).max(40),
  afterHours: z.boolean(),
  turns: z.array(transcriptTurnSchema).max(200),
});

/** POST /api/conversation — one caller turn. */
export const conversationTurnSchema = z.object({
  /** Omitted on the opening request, which only returns the greeting. */
  state: conversationStateSchema.optional(),
  utterance: z.string().trim().min(1).max(1000).optional(),
  callerNumber: z
    .string()
    .trim()
    .regex(/^\(\d{3}\) \d{3}-\d{4}$/, "Use US format, e.g. (512) 555-0147")
    .optional(),
  /** Pins "now" so a demo recorded at 2am still shows the after-hours path. */
  nowIso: z.string().datetime().optional(),
});

/** POST /api/calls — persist a finished simulated call. */
export const saveCallSchema = z.object({
  state: conversationStateSchema,
  callerNumber: z.string().trim().max(40).default("(512) 555-0100"),
  startedAtIso: z.string().datetime(),
  endedAtIso: z.string().datetime(),
});

const minuteOfDay = z.number().int().min(0).max(1440);

export const businessHourSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    openMinute: minuteOfDay,
    closeMinute: minuteOfDay,
    closed: z.boolean(),
  })
  .refine((h) => h.closed || h.closeMinute > h.openMinute, {
    message: "Closing time must be after opening time",
    path: ["closeMinute"],
  });

export const serviceSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().trim().min(2).max(80),
    keywords: z.string().trim().max(400),
    description: z.string().trim().max(400),
    priceLowCents: z.number().int().min(0).max(10_000_00),
    priceHighCents: z.number().int().min(0).max(10_000_00),
    durationMinutes: z.number().int().min(15).max(600),
    isEmergency: z.boolean(),
    active: z.boolean(),
    sortOrder: z.number().int().min(0).max(100).default(0),
  })
  .refine((s) => s.priceHighCents >= s.priceLowCents, {
    message: "Top of the band must be at least the bottom",
    path: ["priceHighCents"],
  });

export const faqSchema = z.object({
  id: z.string().optional(),
  question: z.string().trim().min(4).max(200),
  answer: z.string().trim().min(4).max(1000),
  keywords: z.string().trim().max(400),
  sortOrder: z.number().int().min(0).max(100).default(0),
  active: z.boolean(),
});

/** PUT /api/config — the whole editable business profile. */
export const businessConfigSchema = z.object({
  name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(160),
  phone: z.string().trim().min(7).max(40),
  email: z.email().max(120),
  addressLine: z.string().trim().min(3).max(200),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(40),
  zip: z.string().trim().min(3).max(12),
  timezone: z.string().trim().min(3).max(60),
  greetingScript: z.string().trim().min(10).max(600),
  afterHoursGreeting: z.string().trim().min(10).max(600),
  serviceAreaNote: z.string().trim().min(5).max(600),
  emergencyPolicy: z.string().trim().min(5).max(600),
  humanName: z.string().trim().min(2).max(80),
  humanPhone: z.string().trim().min(7).max(40),
  escalateKeywords: z.string().trim().max(600),
  escalateOnEmergency: z.boolean(),
  slotMinutes: z.number().int().min(30).max(480),
  bookingLeadHours: z.number().int().min(0).max(72),
  hours: z.array(businessHourSchema).length(7),
  services: z.array(serviceSchema).max(20),
  faqs: z.array(faqSchema).max(30),
});

export type BusinessConfigInput = z.infer<typeof businessConfigSchema>;

/**
 * Vapi server-message envelope. Deliberately loose on the parts we do not
 * read — an upstream field rename must not drop the event on the floor,
 * because the raw payload is what we store for replay.
 */
export const vapiWebhookSchema = z.object({
  message: z.object({
    type: z.string().min(1),
    timestamp: z.union([z.number(), z.string()]).optional(),
    call: z
      .object({
        id: z.string().optional(),
        customer: z.object({ number: z.string().optional() }).partial().optional(),
      })
      .partial()
      .optional(),
    transcript: z.string().optional(),
    role: z.string().optional(),
    endedReason: z.string().optional(),
    artifact: z
      .object({
        messages: z
          .array(
            z.object({
              role: z.string().optional(),
              message: z.string().optional(),
              time: z.union([z.number(), z.string()]).optional(),
            }),
          )
          .optional(),
      })
      .partial()
      .optional(),
    analysis: z
      .object({
        summary: z.string().optional(),
        structuredData: z.record(z.string(), z.unknown()).optional(),
      })
      .partial()
      .optional(),
  }),
});

/** Uniform 400 body for every route handler. */
export function badRequest(error: z.ZodError) {
  return Response.json(
    { error: "Invalid request", issues: z.treeifyError(error) },
    { status: 400 },
  );
}
