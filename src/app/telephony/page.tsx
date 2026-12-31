import { PageHeader, Status } from "@/components/primitives";
import { prisma } from "@/lib/prisma";
import { telephonyEnabled } from "@/lib/llm";

export const dynamic = "force-dynamic";

const ENV_VARS = [
  ["VAPI_API_KEY", "Server key from the Vapi dashboard. Without it this page stays unverified."],
  ["VAPI_PHONE_NUMBER_ID", "The number the assistant answers on."],
  ["VAPI_WEBHOOK_SECRET", "Checked against the x-vapi-secret header on every delivery."],
  ["ENABLE_TELEPHONY", "Must be exactly 'true'. Defaults to false so no call can be placed."],
] as const;

const EVENT_MAP = [
  ["assistant-request", "Returns the greeting and the system prompt built from Business setup."],
  ["transcript", "Appended to the call's Turn rows as the caller and agent speak."],
  ["end-of-call-report", "Creates or updates the Call row, writes the summary, and books the Appointment."],
  ["hang", "Marks the call abandoned when the caller drops before giving details."],
] as const;

export default async function TelephonyPage() {
  const enabled = telephonyEnabled();
  const events = await prisma.webhookEvent.findMany({
    orderBy: { receivedAt: "desc" },
    take: 10,
  });

  return (
    <>
      <PageHeader
        title="Phone number"
        description="The browser demo and a real phone line run the same conversation engine. This page is the telephony half of that, and it has never been exercised against a live number."
      />

      <div
        className="mb-6 rounded-lg border border-warn/40 bg-surface p-5"
        role="note"
      >
        <div className="flex items-center gap-2">
          <span className="status-dot bg-warn" aria-hidden />
          <h2 className="text-base font-medium">Not verified — requires credentials</h2>
        </div>
        <p className="mt-2 max-w-[68ch] text-sm text-ink-2">
          {enabled
            ? "Telephony is switched on, but nothing in this repository has placed or received a real call. Treat the mapping below as untested until you have run one."
            : "ENABLE_TELEPHONY is false and no Vapi key is set, so no outbound call can be placed from this demo. The webhook route is implemented and validated, but it has only ever been exercised with the sample payload below."}
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="text-base font-medium">What switching it on needs</h2>
          <dl className="mt-4 space-y-3">
            {ENV_VARS.map(([name, note]) => (
              <div key={name}>
                <dt className="font-mono text-xs">{name}</dt>
                <dd className="mt-0.5 text-xs text-ink-2">{note}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 border-t border-line pt-3 text-xs text-ink-3">
            Point the Vapi assistant&apos;s server URL at{" "}
            <code className="rounded bg-line-2 px-1 py-0.5 font-mono">/api/webhooks/vapi</code>.
          </p>
        </section>

        <section className="rounded-lg border border-line bg-surface p-5">
          <h2 className="text-base font-medium">Event mapping</h2>
          <p className="mt-1 text-xs text-ink-2">
            Vapi events land in the same tables the browser simulator writes to, so the dashboard
            cannot tell the two apart.
          </p>
          <dl className="mt-4 space-y-3">
            {EVENT_MAP.map(([event, note]) => (
              <div key={event}>
                <dt className="font-mono text-xs">{event}</dt>
                <dd className="mt-0.5 text-xs text-ink-2">{note}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="mt-5 rounded-lg border border-line bg-surface">
        <h2 className="border-b border-line px-5 py-3 text-sm font-medium">Webhook deliveries</h2>
        {events.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-2">
            Nothing delivered yet. Run{" "}
            <code className="rounded bg-line-2 px-1 py-0.5 font-mono text-xs">npm run setup</code> to
            load the sample payload.
          </p>
        ) : (
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th scope="col" className="border-b border-line px-5 py-2 text-left text-2xs font-medium uppercase tracking-[0.04em] text-ink-3">
                  Received
                </th>
                <th scope="col" className="border-b border-line px-5 py-2 text-left text-2xs font-medium uppercase tracking-[0.04em] text-ink-3">
                  Event
                </th>
                <th scope="col" className="border-b border-line px-5 py-2 text-left text-2xs font-medium uppercase tracking-[0.04em] text-ink-3">
                  Mapped
                </th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id} className="border-b border-line last:border-0 hover:bg-line-2">
                  <td className="h-11 px-5 tabular-nums text-ink-2">
                    {e.receivedAt.toLocaleString("en-US", {
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-5 font-mono text-xs">{e.eventType}</td>
                  <td className="px-5">
                    {e.processed ? (
                      <Status value="completed" />
                    ) : (
                      <span className="text-xs text-ink-2">{e.error ?? "Pending"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
