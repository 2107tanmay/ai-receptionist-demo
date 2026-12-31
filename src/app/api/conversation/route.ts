import { busySlotIsos, getEngineConfig } from "@/lib/config";
import { respond, startConversation } from "@/lib/conversation/engine";
import type { ConversationState } from "@/lib/conversation/types";
import { isDemoMode, llmProvider } from "@/lib/llm";
import { badRequest, conversationTurnSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * One turn of the simulated call. Stateless: the browser holds the
 * conversation state and sends it back, so a refresh loses the call and
 * nothing else. The engine is pure, so this handler only loads config,
 * reads the calendar, and returns what the machine decided.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Body must be JSON" }, { status: 400 });
  }

  const parsed = conversationTurnSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error);

  const { state, utterance, nowIso } = parsed.data;
  const now = nowIso ? new Date(nowIso) : new Date();

  try {
    const config = await getEngineConfig();

    if (!state) {
      const result = startConversation(config, now);
      return Response.json({
        state: result.state,
        replies: result.replies,
        intent: result.classification.intent,
        demoMode: isDemoMode(),
        provider: llmProvider(),
      });
    }

    if (!utterance) {
      return Response.json({ error: "utterance is required after the first turn" }, { status: 400 });
    }

    const busySlots = await busySlotIsos(now);
    const result = respond({
      state: state as ConversationState,
      utterance,
      config,
      now,
      busySlots,
    });

    return Response.json({
      state: result.state,
      replies: result.replies,
      intent: result.classification.intent,
      demoMode: isDemoMode(),
      provider: llmProvider(),
    });
  } catch (err) {
    console.error("[api/conversation]", err);
    return Response.json(
      { error: err instanceof Error ? err.message : "Conversation failed" },
      { status: 500 },
    );
  }
}
