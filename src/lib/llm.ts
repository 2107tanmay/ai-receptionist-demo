/**
 * Optional LLM layer. The state machine in src/lib/conversation/engine.ts
 * decides everything; this only rewrites the words. With LLM_PROVIDER unset
 * or "mock" nothing leaves the process, which is what makes the zero-key
 * demo work (DECISIONS.md D3).
 *
 * Every call here is wrapped: a provider outage, a bad key or a slow
 * response falls back to the deterministic text rather than failing a call.
 */

export type LlmProvider = "anthropic" | "openai" | "mock";

export function llmProvider(): LlmProvider {
  const raw = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  if (raw === "anthropic" || raw === "openai") return raw;
  return "mock";
}

/** True when nothing in this process talks to a paid API. */
export function isDemoMode(): boolean {
  const provider = llmProvider();
  if (provider === "anthropic" && process.env.ANTHROPIC_API_KEY) return false;
  if (provider === "openai" && process.env.OPENAI_API_KEY) return false;
  return true;
}

export function telephonyEnabled(): boolean {
  return process.env.ENABLE_TELEPHONY === "true" && Boolean(process.env.VAPI_API_KEY);
}

const TIMEOUT_MS = 8000;

async function callAnthropic(system: string, user: string): Promise<string | null> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-6",
      max_tokens: 400,
      system,
      messages: [{ role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  return data.content?.find((c) => c.type === "text")?.text?.trim() ?? null;
}

async function callOpenAi(system: string, user: string): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
      max_tokens: 400,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content?.trim() ?? null;
}

async function complete(system: string, user: string): Promise<string | null> {
  const provider = llmProvider();
  if (provider === "mock") return null;
  try {
    return provider === "anthropic" ? await callAnthropic(system, user) : await callOpenAi(system, user);
  } catch (err) {
    console.error(`[llm] ${provider} call failed, using deterministic text:`, err);
    return null;
  }
}

/** The trade is named so the dispatcher's summary reads like their own shop. */
function summarySystem(dispatcherNoun: string): string {
  return (
    `You write one-paragraph internal summaries of inbound calls for a ${dispatcherNoun} company's dispatcher. ` +
    "Plain American English, under 60 words, no greeting, no bullet points, no invented facts."
  );
}

/**
 * Rewrites the deterministic summary in better prose. Returns the fallback
 * unchanged in mock mode or on any failure.
 */
export async function polishSummary(
  deterministic: string,
  transcript: { role: string; text: string }[],
  dispatcherNoun = "home services",
): Promise<{ text: string; source: "mock" | LlmProvider }> {
  const body =
    `Facts extracted by the receptionist:\n${deterministic}\n\n` +
    `Transcript:\n${transcript.map((t) => `${t.role}: ${t.text}`).join("\n")}`;

  const out = await complete(summarySystem(dispatcherNoun), body);
  return out ? { text: out, source: llmProvider() } : { text: deterministic, source: "mock" };
}
