import { CONFIG_ID, loadConfigRow } from "@/lib/config";
import { prisma } from "@/lib/prisma";
import { badRequest, businessConfigSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  const row = await loadConfigRow();
  if (!row) return Response.json({ error: "Database not seeded" }, { status: 503 });
  return Response.json(row);
}

/**
 * Replaces the whole business profile. Services and FAQs are matched by id;
 * anything missing from the payload is deleted, which is what the editor's
 * "remove row" button relies on.
 */
export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const parsed = businessConfigSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);
  const data = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.businessConfig.update({
        where: { id: CONFIG_ID },
        data: {
          name: data.name,
          tagline: data.tagline,
          phone: data.phone,
          email: data.email,
          addressLine: data.addressLine,
          city: data.city,
          state: data.state,
          zip: data.zip,
          timezone: data.timezone,
          greetingScript: data.greetingScript,
          afterHoursGreeting: data.afterHoursGreeting,
          serviceAreaNote: data.serviceAreaNote,
          emergencyPolicy: data.emergencyPolicy,
          humanName: data.humanName,
          humanPhone: data.humanPhone,
          escalateKeywords: data.escalateKeywords,
          escalateOnEmergency: data.escalateOnEmergency,
          slotMinutes: data.slotMinutes,
          bookingLeadHours: data.bookingLeadHours,
        },
      });

      for (const h of data.hours) {
        await tx.businessHour.update({
          where: { configId_dayOfWeek: { configId: CONFIG_ID, dayOfWeek: h.dayOfWeek } },
          data: { openMinute: h.openMinute, closeMinute: h.closeMinute, closed: h.closed },
        });
      }

      const keptServices = data.services.map((s) => s.id).filter(Boolean) as string[];
      await tx.service.deleteMany({
        where: { configId: CONFIG_ID, id: { notIn: keptServices.length ? keptServices : ["none"] } },
      });
      for (const [i, s] of data.services.entries()) {
        const payload = {
          name: s.name,
          keywords: s.keywords,
          description: s.description,
          priceLowCents: s.priceLowCents,
          priceHighCents: s.priceHighCents,
          durationMinutes: s.durationMinutes,
          isEmergency: s.isEmergency,
          active: s.active,
          sortOrder: i,
        };
        if (s.id) await tx.service.update({ where: { id: s.id }, data: payload });
        else await tx.service.create({ data: { ...payload, configId: CONFIG_ID } });
      }

      const keptFaqs = data.faqs.map((f) => f.id).filter(Boolean) as string[];
      await tx.faqEntry.deleteMany({
        where: { configId: CONFIG_ID, id: { notIn: keptFaqs.length ? keptFaqs : ["none"] } },
      });
      for (const [i, f] of data.faqs.entries()) {
        const payload = {
          question: f.question,
          answer: f.answer,
          keywords: f.keywords,
          active: f.active,
          sortOrder: i,
        };
        if (f.id) await tx.faqEntry.update({ where: { id: f.id }, data: payload });
        else await tx.faqEntry.create({ data: { ...payload, configId: CONFIG_ID } });
      }
    });

    const row = await loadConfigRow();
    return Response.json(row);
  } catch (err) {
    console.error("[api/config]", err);
    return Response.json({ error: "Could not save the business profile" }, { status: 500 });
  }
}
