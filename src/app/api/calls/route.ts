import { getEngineConfig, loadConfigRow } from "@/lib/config";
import { summarize } from "@/lib/conversation/summary";
import { polishSummary } from "@/lib/llm";
import { verticalProfile } from "@/lib/conversation/verticals";
import { prisma } from "@/lib/prisma";
import { badRequest, saveCallSchema } from "@/lib/validation";
import type { ConversationState } from "@/lib/conversation/types";

export const dynamic = "force-dynamic";

/** Persists a finished browser-simulated call exactly as the webhook would. */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const parsed = saveCallSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);

  const { callerNumber, startedAtIso, endedAtIso } = parsed.data;
  const state = parsed.data.state as ConversationState;

  try {
    const row = await loadConfigRow();
    if (!row) return Response.json({ error: "Database not seeded" }, { status: 503 });
    const config = await getEngineConfig();

    const startedAt = new Date(startedAtIso);
    const endedAt = new Date(endedAtIso);
    const summary = summarize(state, config, startedAt, endedAt);
    const polished = await polishSummary(
      summary.summary,
      state.turns,
      verticalProfile(config.vertical).dispatcherNoun,
    );

    const service = state.slots.serviceId
      ? row.services.find((s) => s.id === state.slots.serviceId)
      : undefined;

    const call = await prisma.call.create({
      data: {
        startedAt,
        endedAt,
        fromNumber: callerNumber,
        source: "browser",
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
        summary: polished.text,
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
      const startAt = new Date(state.slots.chosenSlotIso);
      const minutes = service?.durationMinutes ?? row.slotMinutes;
      // A second caller may have taken the slot while this one was talking.
      const clash = await prisma.appointment.findFirst({
        where: { startAt, status: { in: ["scheduled", "confirmed"] } },
      });
      if (!clash) {
        await prisma.appointment.create({
          data: {
            callId: call.id,
            serviceId: service?.id ?? null,
            startAt,
            endAt: new Date(startAt.getTime() + minutes * 60_000),
            status: "scheduled",
            technician: "Unassigned",
            notes: state.slots.issueType ?? null,
          },
        });
      }
    }

    return Response.json({ id: call.id, outcome: summary.outcome, summarySource: polished.source });
  } catch (err) {
    console.error("[api/calls]", err);
    return Response.json({ error: "Could not save the call" }, { status: 500 });
  }
}
