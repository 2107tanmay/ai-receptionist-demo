import { prisma } from "./prisma";
import type { EngineConfig } from "./conversation/types";
import { isVerticalKey } from "./conversation/verticals";

/** Comma-separated DB column → trimmed list, dropping blanks. */
function list(csv: string): string[] {
  return csv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const CONFIG_ID = "default";

export type ConfigWithRelations = NonNullable<Awaited<ReturnType<typeof loadConfigRow>>>;

/**
 * Returns null when the database cannot be reached, rather than throwing.
 *
 * The root layout already falls back to a placeholder name and phone when the
 * row is missing, but a connection or datasource error threw before those
 * fallbacks could run, so `next build` died on the not-found page whenever
 * DATABASE_URL was unset or wrong. That broke `git clone && npm run build`
 * for anyone without a database, and the demo should still render its shell.
 * Data routes use getEngineConfig below, which deliberately still throws.
 */
export async function loadConfigRow() {
  try {
    return await loadConfigRowOrThrow();
  } catch (err) {
    console.error("[config] database unreachable, rendering without it:", err);
    return null;
  }
}

function loadConfigRowOrThrow() {
  return prisma.businessConfig.findUnique({
    where: { id: CONFIG_ID },
    include: {
      hours: { orderBy: { dayOfWeek: "asc" } },
      services: { orderBy: { sortOrder: "asc" } },
      faqs: { orderBy: { sortOrder: "asc" } },
    },
  });
}

/** The only translation between the database and the pure engine. */
export function toEngineConfig(row: ConfigWithRelations): EngineConfig {
  return {
    businessName: row.name,
    vertical: isVerticalKey(row.vertical) ? row.vertical : "plumbing",
    phone: row.phone,
    city: row.city,
    state: row.state,
    timezone: row.timezone,
    greetingScript: row.greetingScript,
    afterHoursGreeting: row.afterHoursGreeting,
    serviceAreaNote: row.serviceAreaNote,
    emergencyPolicy: row.emergencyPolicy,
    humanName: row.humanName,
    humanPhone: row.humanPhone,
    escalateKeywords: list(row.escalateKeywords),
    escalateOnEmergency: row.escalateOnEmergency,
    slotMinutes: row.slotMinutes,
    bookingLeadHours: row.bookingLeadHours,
    hours: row.hours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      openMinute: h.openMinute,
      closeMinute: h.closeMinute,
      closed: h.closed,
    })),
    services: row.services
      .filter((s) => s.active)
      .map((s) => ({
        id: s.id,
        name: s.name,
        keywords: list(s.keywords),
        description: s.description,
        priceLowCents: s.priceLowCents,
        priceHighCents: s.priceHighCents,
        durationMinutes: s.durationMinutes,
        isEmergency: s.isEmergency,
      })),
    faqs: row.faqs
      .filter((f) => f.active)
      .map((f) => ({ id: f.id, question: f.question, answer: f.answer, keywords: list(f.keywords) })),
  };
}

/** Throws if the database has never been seeded — the setup step is required. */
export async function getEngineConfig(): Promise<EngineConfig> {
  const row = await loadConfigRow();
  if (!row) throw new Error("Business config missing. Run `npm run setup` to seed the database.");
  return toEngineConfig(row);
}

/** Appointment starts already taken, so the engine never double-books. */
export async function busySlotIsos(from: Date): Promise<string[]> {
  const appts = await prisma.appointment.findMany({
    where: { startAt: { gte: from }, status: { in: ["scheduled", "confirmed"] } },
    select: { startAt: true },
  });
  return appts.map((a) => a.startAt.toISOString());
}
