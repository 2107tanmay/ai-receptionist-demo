import { CallsTable, type CallRow } from "@/components/calls-table";
import { PageHeader } from "@/components/primitives";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function CallsPage() {
  const calls = await prisma.call.findMany({ orderBy: { startedAt: "desc" } });

  const rows: CallRow[] = calls.map((c) => ({
    id: c.id,
    startedAt: c.startedAt.toISOString(),
    fromNumber: c.fromNumber,
    callerName: c.callerName,
    issueType: c.issueType,
    urgency: c.urgency,
    outcome: c.outcome,
    afterHours: c.afterHours,
    handleTimeSec: c.handleTimeSec,
    recoveredValueCents: c.recoveredValueCents,
  }));

  return (
    <>
      <PageHeader
        title="Calls"
        description="Every call the receptionist has taken, newest first. Click a row for the full transcript, the summary and the fields it extracted."
      />
      <CallsTable rows={rows} />
    </>
  );
}
