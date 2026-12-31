import { CallsPerDayChart, OutcomeChart } from "@/components/calls-chart";
import { Metric, PageHeader, money } from "@/components/primitives";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const OUTCOME_LABEL: Record<string, string> = {
  booked: "Booked",
  message: "Message",
  escalated: "Escalated",
  spam: "Spam",
  abandoned: "Hung up",
  in_progress: "In progress",
};

export default async function AnalyticsPage() {
  const calls = await prisma.call.findMany({
    select: {
      startedAt: true,
      outcome: true,
      afterHours: true,
      handleTimeSec: true,
      recoveredValueCents: true,
      urgency: true,
    },
    orderBy: { startedAt: "asc" },
  });

  const total = calls.length;
  const booked = calls.filter((c) => c.outcome === "booked").length;
  const afterHours = calls.filter((c) => c.afterHours).length;
  const handled = calls.filter((c) => c.handleTimeSec !== null);
  const avgHandle = handled.length
    ? Math.round(handled.reduce((n, c) => n + (c.handleTimeSec ?? 0), 0) / handled.length)
    : 0;
  const recovered = calls.reduce((n, c) => n + c.recoveredValueCents, 0);
  const emergencies = calls.filter((c) => c.urgency === "emergency").length;

  // One point per calendar day across the whole seeded window, zeros included,
  // so the shape of a quiet weekend is visible rather than interpolated away.
  const byDay = new Map<string, { calls: number; booked: number }>();
  if (total > 0) {
    const first = new Date(calls[0]!.startedAt);
    const last = new Date(calls[total - 1]!.startedAt);
    for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
      byDay.set(d.toISOString().slice(0, 10), { calls: 0, booked: 0 });
    }
    for (const c of calls) {
      const key = c.startedAt.toISOString().slice(0, 10);
      const entry = byDay.get(key) ?? { calls: 0, booked: 0 };
      entry.calls += 1;
      if (c.outcome === "booked") entry.booked += 1;
      byDay.set(key, entry);
    }
  }

  const perDay = [...byDay.entries()].map(([iso, v]) => ({
    day: new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    ...v,
  }));

  const outcomeCounts = Object.entries(
    calls.reduce<Record<string, number>>((acc, c) => {
      acc[c.outcome] = (acc[c.outcome] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([outcome, count]) => ({ outcome: OUTCOME_LABEL[outcome] ?? outcome, calls: count }))
    .sort((a, b) => b.calls - a.calls);

  const pct = (n: number) => (total ? `${Math.round((n / total) * 100)}%` : "—");

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Mercer Plumbing & Drain is a fictional business and every call below is invented demonstration data. The figures are computed from those records, not from any real company's results."
      />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Calls answered" value={String(total)} note="all time" />
        <Metric label="Booking rate" value={pct(booked)} note={`${booked} of ${total} calls`} signal />
        <Metric label="After-hours share" value={pct(afterHours)} note={`${afterHours} calls out of hours`} />
        <Metric
          label="Avg handle time"
          value={`${Math.floor(avgHandle / 60)}:${String(avgHandle % 60).padStart(2, "0")}`}
          note="minutes per call"
        />
        <Metric
          label="Recovered value"
          value={money(recovered)}
          note="booked at band midpoint, leads discounted"
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="text-base font-medium">Calls and bookings per day</h2>
          <p className="mb-4 mt-1 text-xs text-ink-3">
            Solid line: calls answered. Dashed: calls that ended in a booking.
          </p>
          <CallsPerDayChart data={perDay} />
        </section>

        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="text-base font-medium">How calls ended</h2>
          <p className="mb-4 mt-1 text-xs text-ink-3">
            {emergencies} call{emergencies === 1 ? "" : "s"} triaged as an emergency.
          </p>
          <OutcomeChart data={outcomeCounts} />
        </section>
      </div>

      <section className="mt-6 rounded-lg border border-line bg-surface p-5">
        <h2 className="text-base font-medium">How recovered value is calculated</h2>
        <p className="mt-2 max-w-[68ch] text-sm text-ink-2">
          A booked call is counted at the midpoint of the matched service&apos;s price band — the
          figure the business would have quoted. An escalation is counted at 60% of that midpoint
          and a message at 40%, because a live lead is not yet revenue. Spam calls and hang-ups are
          counted at zero. The arithmetic lives in{" "}
          <code className="rounded bg-line-2 px-1 py-0.5 font-mono text-xs">
            src/lib/conversation/summary.ts
          </code>{" "}
          and is covered by tests.
        </p>
      </section>
    </>
  );
}
