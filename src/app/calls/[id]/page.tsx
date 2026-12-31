import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Status, duration, money } from "@/components/primitives";
import { prisma } from "@/lib/prisma";
import { llmProvider } from "@/lib/llm";

export const dynamic = "force-dynamic";

export default async function CallDetail({ params }: PageProps<"/calls/[id]">) {
  const { id } = await params;

  const call = await prisma.call.findUnique({
    where: { id },
    include: {
      turns: { orderBy: { idx: "asc" } },
      appointment: { include: { service: true } },
    },
  });
  if (!call) notFound();

  let keyPoints: string[] = [];
  if (call.keyPoints) {
    try {
      const parsed: unknown = JSON.parse(call.keyPoints);
      if (Array.isArray(parsed)) keyPoints = parsed.filter((x): x is string => typeof x === "string");
    } catch {
      keyPoints = [];
    }
  }

  const fields: { label: string; value: string | null }[] = [
    { label: "Name", value: call.callerName },
    { label: "Callback", value: call.callerPhone },
    { label: "Address", value: call.addressLine },
    { label: "City", value: call.city },
    { label: "ZIP", value: call.zip },
    { label: "Issue", value: call.issueType },
    { label: "Urgency", value: call.urgency },
    { label: "Property", value: call.propertyType },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/calls" className="inline-flex items-center gap-1.5 text-xs text-ink-2 hover:text-ink">
          <ArrowLeft className="size-3.5" aria-hidden />
          All calls
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl">{call.callerName ?? "Unidentified caller"}</h1>
            <p className="mt-1 text-sm text-ink-2">
              <span className="tabular-nums">{call.fromNumber}</span> ·{" "}
              {call.startedAt.toLocaleString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
              {call.afterHours ? " · after hours" : ""} · {call.source === "vapi" ? "phone" : call.source === "seed" ? "seeded" : "browser"}
            </p>
          </div>
          <div className="flex items-center gap-6">
            <div>
              <p className="metric-label">Outcome</p>
              <Status value={call.outcome} className="mt-1.5 text-sm" />
            </div>
            <div>
              <p className="metric-label">Handle time</p>
              <p className="mt-1 text-sm tabular-nums">{duration(call.handleTimeSec)}</p>
            </div>
            <div>
              <p className="metric-label">Recovered</p>
              <p className="mt-1 text-sm tabular-nums text-signal">
                {call.recoveredValueCents > 0 ? money(call.recoveredValueCents) : "—"}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className="rounded-lg border border-line bg-surface">
          <h2 className="border-b border-line px-5 py-3 text-sm font-medium">Transcript</h2>
          <ol className="divide-y divide-line">
            {call.turns.map((t) => (
              <li key={t.id} className="grid grid-cols-[88px_minmax(0,1fr)] gap-3 px-5 py-3">
                <span className="text-2xs uppercase tracking-[0.04em] text-ink-3">
                  {t.role === "caller" ? "Caller" : t.role === "agent" ? "Agent" : "System"}
                </span>
                <div>
                  <p className="text-sm">{t.text}</p>
                  {t.intent ? (
                    <p className="mt-1 font-mono text-2xs text-ink-3">intent: {t.intent}</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <aside className="space-y-5">
          <div className="rounded-lg border border-line bg-surface p-5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="metric-label">AI summary</p>
              <span className="text-2xs text-ink-3">
                {llmProvider() === "mock" ? "rule-based" : llmProvider()}
              </span>
            </div>
            <p className="mt-2 text-sm text-ink-2">{call.summary ?? "No summary recorded."}</p>
            {keyPoints.length > 0 ? (
              <ul className="mt-4 space-y-1.5 border-t border-line pt-3">
                {keyPoints.map((k) => (
                  <li key={k} className="flex gap-2 text-xs text-ink-2">
                    <span className="status-dot mt-1.5 bg-ink-3" aria-hidden />
                    {k}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="rounded-lg border border-line bg-surface p-5">
            <p className="metric-label">Extracted fields</p>
            <dl className="mt-3 space-y-2.5">
              {fields.map((f) => (
                <div key={f.label} className="flex items-baseline justify-between gap-3 text-sm">
                  <dt className="text-ink-3">{f.label}</dt>
                  <dd className={f.value ? "text-right font-medium" : "text-ink-3"}>
                    {f.value ?? "not captured"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {call.appointment ? (
            <div className="rounded-lg border border-line bg-surface p-5">
              <p className="metric-label">Appointment</p>
              <p className="mt-2 text-sm font-medium">
                {call.appointment.startAt.toLocaleString("en-US", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-3">Service</dt>
                  <dd className="text-right">{call.appointment.service?.name ?? "Unassigned"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-3">Technician</dt>
                  <dd>{call.appointment.technician ?? "Unassigned"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-3">Status</dt>
                  <dd>
                    <Status value={call.appointment.status} />
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
