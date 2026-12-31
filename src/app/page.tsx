import Link from "next/link";
import { CallerSimulator } from "@/components/caller-simulator";
import { Metric, money } from "@/components/primitives";
import { getEngineConfig } from "@/lib/config";
import { describeHours, isOpenAt } from "@/lib/conversation/hours";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function Home() {
  const config = await getEngineConfig();
  const now = new Date();
  const open = isOpenAt(config, now);

  const [total, afterHours, booked, recovered] = await Promise.all([
    prisma.call.count(),
    prisma.call.count({ where: { afterHours: true } }),
    prisma.call.count({ where: { outcome: "booked" } }),
    prisma.call.aggregate({ _sum: { recoveredValueCents: true } }),
  ]);

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <h1 className="text-2xl">Every call answered, on the first ring</h1>
            <p className="mt-2 max-w-[68ch] text-sm text-ink-2">
              {config.businessName} runs five trucks and nobody at a desk. This receptionist picks
              up instead of voicemail: it answers the questions customers actually ask, qualifies
              the job, books it into an open slot, and pages {config.humanName} when the water is
              still running. Pick up the phone below and try to catch it out.
            </p>
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-xs text-ink-2">
              <div className="flex gap-2">
                <dt className="text-ink-3">Right now</dt>
                <dd className="flex items-center gap-1.5">
                  <span className={open ? "status-dot bg-ok" : "status-dot bg-warn"} aria-hidden />
                  {open ? "Office open" : "Closed — after-hours script"}
                </dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-ink-3">Hours</dt>
                <dd>{describeHours(config)}</dd>
              </div>
            </dl>
          </div>

          <div className="grid w-full max-w-md grid-cols-2 gap-3 sm:grid-cols-2">
            <Metric
              label="Calls answered"
              value={String(total)}
              note="six weeks of seeded history"
            />
            <Metric
              label="Recovered value"
              value={money(recovered._sum.recoveredValueCents ?? 0)}
              note="work that would have hit voicemail"
              signal
            />
            <Metric
              label="Booked"
              value={total ? `${Math.round((booked / total) * 100)}%` : "—"}
              note={`${booked} appointments`}
            />
            <Metric
              label="After hours"
              value={total ? `${Math.round((afterHours / total) * 100)}%` : "—"}
              note={`${afterHours} calls out of hours`}
            />
          </div>
        </div>
      </section>

      <CallerSimulator callerNumber="(512) 555-0100" />

      <section className="grid gap-5 md:grid-cols-3">
        <Explainer title="It knows the business, not just the script">
          Hours, service area, price bands, the emergency policy and the FAQ all come from the
          business profile. Change a price band or close a day in{" "}
          <Link href="/settings" className="text-signal underline">
            Business setup
          </Link>{" "}
          and the next call answers differently.
        </Explainer>
        <Explainer title="It fills a job sheet while it talks">
          Name, callback number, service address, issue, urgency and property type are extracted
          turn by turn. Watch the panel beside the transcript fill in as you talk.
        </Explainer>
        <Explainer title="It knows when to stop">
          Marketing calls get ended. A caller who asks for a manager, or whose pipe just burst,
          gets handed to {config.humanName} on {config.humanPhone} instead of a booking.
        </Explainer>
      </section>
    </div>
  );
}

function Explainer({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <h2 className="text-base font-medium">{title}</h2>
      <p className="mt-2 text-sm text-ink-2">{children}</p>
    </div>
  );
}
