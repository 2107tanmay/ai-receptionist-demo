import type { BusinessConfigInput } from "./validation";

/** Shapes a GET /api/config row into the form's own type. */
export function normalize(row: {
  [k: string]: unknown;
  hours: { dayOfWeek: number; openMinute: number; closeMinute: number; closed: boolean }[];
  services: Record<string, unknown>[];
  faqs: Record<string, unknown>[];
}): BusinessConfigInput {
  return {
    name: String(row.name ?? ""),
    tagline: String(row.tagline ?? ""),
    phone: String(row.phone ?? ""),
    email: String(row.email ?? ""),
    addressLine: String(row.addressLine ?? ""),
    city: String(row.city ?? ""),
    state: String(row.state ?? ""),
    zip: String(row.zip ?? ""),
    timezone: String(row.timezone ?? "America/Chicago"),
    greetingScript: String(row.greetingScript ?? ""),
    afterHoursGreeting: String(row.afterHoursGreeting ?? ""),
    serviceAreaNote: String(row.serviceAreaNote ?? ""),
    emergencyPolicy: String(row.emergencyPolicy ?? ""),
    humanName: String(row.humanName ?? ""),
    humanPhone: String(row.humanPhone ?? ""),
    escalateKeywords: String(row.escalateKeywords ?? ""),
    escalateOnEmergency: Boolean(row.escalateOnEmergency),
    slotMinutes: Number(row.slotMinutes ?? 120),
    bookingLeadHours: Number(row.bookingLeadHours ?? 2),
    hours: row.hours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      openMinute: h.openMinute,
      closeMinute: h.closeMinute,
      closed: h.closed,
    })),
    services: row.services.map((s, i) => ({
      id: String(s.id),
      name: String(s.name ?? ""),
      keywords: String(s.keywords ?? ""),
      description: String(s.description ?? ""),
      priceLowCents: Number(s.priceLowCents ?? 0),
      priceHighCents: Number(s.priceHighCents ?? 0),
      durationMinutes: Number(s.durationMinutes ?? 120),
      isEmergency: Boolean(s.isEmergency),
      active: Boolean(s.active),
      sortOrder: i,
    })),
    faqs: row.faqs.map((f, i) => ({
      id: String(f.id),
      question: String(f.question ?? ""),
      answer: String(f.answer ?? ""),
      keywords: String(f.keywords ?? ""),
      active: Boolean(f.active),
      sortOrder: i,
    })),
  };
}
