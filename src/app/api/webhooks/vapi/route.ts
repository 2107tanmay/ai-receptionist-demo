import { getEngineConfig } from "@/lib/config";
import { summarize } from "@/lib/conversation/summary";
import type { ConversationState } from "@/lib/conversation/types";
import { prisma } from "@/lib/prisma";
import { badRequest, vapiWebhookSchema } from "@/lib/validation";
import { webhookAuthorized } from "@/lib/webhook-auth";

export const dynamic = "force-dynamic";

/**
 * Vapi server-message receiver. NOT VERIFIED: no credentials are configured
 * in this demo and no real call has ever been placed through it. The mapping
 * below is the whole integration — Vapi events land in the same Call / Turn /
 * Appointment tables the browser simulator writes to, so the dashboard does
 * not know or care which path produced a call.
 *
 * Every delivery is stored raw in WebhookEvent before it is interpreted, so a
 * mapping bug can be replayed rather than losing the call.
 */
export async function POST(request: Request) {
  const raw = await request.text();

  if (!webhookAuthorized(process.env.VAPI_WEBHOOK_SECRET, request.headers.get("x-vapi-secret"))) {
    return Response.json({ error: "Not authorized" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const parsed = vapiWebhookSchema.safeParse(json);
  if (!parsed.success) return badRequest(parsed.error);
  const msg = parsed.data.message;
  const externalId = msg.call?.id ?? null;

  const event = await prisma.webhookEvent.create({
    data: { provider: "vapi", eventType: msg.type, externalId, payload: raw },
  });

  try {
    if (msg.type === "end-of-call-report" && externalId) {
      const fromNumber = msg.call?.customer?.number ?? "unknown";
      const messages = msg.artifact?.messages ?? [];
      const startedAt = new Date(
        typeof msg.timestamp === "number" ? msg.timestamp : Date.parse(String(msg.timestamp ?? Date.now())),
      );
      const endedAt = new Date();

      // Vapi gives us the transcript; the extracted fields come from its
      // structured-data analysis when configured, and are left null if not.
      const data = (msg.analysis?.structuredData ?? {}) as Record<string, string | undefined>;
      const config = await getEngineConfig();
      const state: ConversationState = {
        step: "closed",
        slots: {
          name: data.callerName,
          phone: data.callerPhone ?? fromNumber,
          addressLine: data.addressLine,
          city: data.city,
          issueType: data.issueType,
        },
        outcome: (data.outcome as ConversationState["outcome"]) ?? "message",
        asked: {},
        offeredSlots: [],
        faqsAnswered: [],
        afterHours: false,
        turns: messages.map((m) => ({
          role: m.role === "assistant" || m.role === "bot" ? "agent" : m.role === "user" ? "caller" : "system",
          text: m.message ?? "",
          at: endedAt.toISOString(),
        })),
      };
      const summary = summarize(state, config, startedAt, endedAt);

      await prisma.call.upsert({
        where: { externalId },
        create: {
          externalId,
          startedAt,
          endedAt,
          fromNumber,
          source: "vapi",
          callerName: state.slots.name ?? null,
          callerPhone: state.slots.phone ?? null,
          addressLine: state.slots.addressLine ?? null,
          issueType: state.slots.issueType ?? null,
          outcome: summary.outcome,
          summary: msg.analysis?.summary ?? summary.summary,
          keyPoints: JSON.stringify(summary.keyPoints),
          handleTimeSec: summary.handleTimeSec,
          recoveredValueCents: summary.recoveredValueCents,
          turns: {
            create: state.turns.map((t, idx) => ({
              idx,
              role: t.role,
              text: t.text,
              at: new Date(t.at),
            })),
          },
        },
        update: {
          endedAt,
          outcome: summary.outcome,
          summary: msg.analysis?.summary ?? summary.summary,
        },
      });
    }

    await prisma.webhookEvent.update({ where: { id: event.id }, data: { processed: true } });
    return Response.json({ received: true, eventId: event.id });
  } catch (err) {
    console.error("[webhooks/vapi]", err);
    await prisma.webhookEvent.update({
      where: { id: event.id },
      data: { error: err instanceof Error ? err.message : "Unknown mapping error" },
    });
    // 200 on purpose: the delivery is stored, so Vapi should not retry it.
    return Response.json({ received: true, eventId: event.id, mapped: false }, { status: 200 });
  }
}
