import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { EmptyState, PageHeader, Status } from "@/components/primitives";
import { prisma } from "@/lib/prisma";
import { getEngineConfig } from "@/lib/config";
import { formatMinute } from "@/lib/conversation/hours";

export const dynamic = "force-dynamic";

const DAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Monday of the week containing `date`, at 00:00 local to the server. */
function weekStart(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const shift = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - shift);
  return d;
}

export default async function CalendarPage({ searchParams }: PageProps<"/calendar">) {
  const params = await searchParams;
  const raw = Array.isArray(params.week) ? params.week[0] : params.week;
  const offset = Number.isFinite(Number(raw)) ? Math.max(-12, Math.min(12, Number(raw))) : 0;

  const config = await getEngineConfig();
  const start = weekStart(new Date());
  start.setDate(start.getDate() + offset * 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);

  const appointments = await prisma.appointment.findMany({
    where: { startAt: { gte: start, lt: end } },
    include: { call: true, service: true },
    orderBy: { startAt: "asc" },
  });

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return d;
  });

  const today = new Date().toDateString();

  return (
    <>
      <PageHeader
        title="Appointment calendar"
        description="Slots the receptionist has filled. It only offers times inside opening hours and never offers a slot that is already taken."
        actions={
          <div className="flex items-center gap-1">
            <WeekLink offset={offset - 1} label="Previous" />
            <span className="px-2 text-xs tabular-nums text-ink-2">
              {start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} –{" "}
              {days[6]?.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
            <WeekLink offset={offset + 1} label="Next" />
            {offset !== 0 ? <WeekLink offset={0} label="This week" /> : null}
          </div>
        }
      />

      {appointments.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="size-6" />}
          title="Nothing booked this week"
          action={
            <Link href="/" className="text-sm text-signal underline">
              Take a call and book one
            </Link>
          }
        >
          Appointments appear here the moment the receptionist confirms a slot on a call.
        </EmptyState>
      ) : (
        <div className="grid gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-7">
          {days.map((day, i) => {
            const items = appointments.filter((a) => a.startAt.toDateString() === day.toDateString());
            const hours = config.hours.find((h) => h.dayOfWeek === day.getDay());
            return (
              <div key={day.toISOString()} className="min-h-[180px] bg-surface p-3">
                <div className="flex items-baseline justify-between">
                  <p className="text-2xs font-medium uppercase tracking-[0.04em] text-ink-3">
                    {DAY_LABEL[i]} {day.getDate()}
                  </p>
                  {day.toDateString() === today ? (
                    <span className="status-dot bg-signal" aria-label="Today" />
                  ) : null}
                </div>
                <p className="mt-0.5 text-2xs text-ink-3">
                  {!hours || hours.closed
                    ? "Closed"
                    : `${formatMinute(hours.openMinute)}–${formatMinute(hours.closeMinute)}`}
                </p>

                <ul className="mt-3 space-y-2">
                  {items.map((a) => (
                    <li key={a.id}>
                      <Link
                        href={`/calls/${a.callId}`}
                        className="block rounded-md border border-line p-2 transition-colors duration-150 hover:bg-line-2"
                      >
                        <p className="text-xs font-medium tabular-nums">
                          {a.startAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-ink-2">
                          {a.call.callerName ?? a.call.fromNumber}
                        </p>
                        <p className="mt-0.5 truncate text-2xs text-ink-3">
                          {a.service?.name ?? "Unassigned"}
                        </p>
                        <Status value={a.status} className="mt-1.5 text-2xs" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function WeekLink({ offset, label }: { offset: number; label: string }) {
  return (
    <Link
      href={`/calendar?week=${offset}`}
      className="rounded-md border border-line px-2.5 py-1.5 text-xs text-ink-2 transition-colors duration-150 hover:bg-line-2 hover:text-ink"
    >
      {label}
    </Link>
  );
}
