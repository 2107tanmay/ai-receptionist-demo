"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, PhoneIncoming } from "lucide-react";
import { EmptyState, Status, duration, money } from "@/components/primitives";
import { cn } from "@/lib/utils";

export interface CallRow {
  id: string;
  startedAt: string;
  fromNumber: string;
  callerName: string | null;
  issueType: string | null;
  urgency: string | null;
  outcome: string;
  afterHours: boolean;
  handleTimeSec: number | null;
  recoveredValueCents: number;
}

type SortKey = "startedAt" | "callerName" | "outcome" | "handleTimeSec" | "recoveredValueCents";

const OUTCOMES = ["all", "booked", "message", "escalated", "spam", "abandoned"] as const;

export function CallsTable({ rows }: { rows: CallRow[] }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "startedAt",
    dir: "desc",
  });
  const [filter, setFilter] = useState<(typeof OUTCOMES)[number]>("all");

  const visible = useMemo(() => {
    const filtered = filter === "all" ? rows : rows.filter((r) => r.outcome === filter);
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const av = a[sort.key] ?? "";
      const bv = b[sort.key] ?? "";
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [rows, sort, filter]);

  function toggle(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
  }

  function Th({ label, sortKey, numeric }: { label: string; sortKey?: SortKey; numeric?: boolean }) {
    const active = sortKey && sort.key === sortKey;
    return (
      <th
        scope="col"
        className={cn(
          "sticky top-14 z-10 border-b border-line bg-surface px-4 py-2 text-2xs font-medium uppercase tracking-[0.04em] text-ink-3",
          numeric ? "text-right" : "text-left",
        )}
        aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
      >
        {sortKey ? (
          <button
            type="button"
            onClick={() => toggle(sortKey)}
            className={cn("inline-flex items-center gap-1 hover:text-ink", active && "text-ink")}
          >
            {label}
            {active ? (
              sort.dir === "asc" ? (
                <ArrowUp className="size-3" aria-hidden />
              ) : (
                <ArrowDown className="size-3" aria-hidden />
              )
            ) : null}
          </button>
        ) : (
          label
        )}
      </th>
    );
  }

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Filter by outcome" className="flex flex-wrap gap-1.5">
        {OUTCOMES.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => setFilter(o)}
            aria-pressed={filter === o}
            className={cn(
              "rounded-full border px-3 py-1 text-xs capitalize transition-colors duration-150",
              filter === o
                ? "border-signal bg-signal text-signal-ink"
                : "border-line text-ink-2 hover:bg-line-2",
            )}
          >
            {o === "all" ? `All ${rows.length}` : o}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<PhoneIncoming className="size-6" />}
          title="No calls with that outcome"
          action={
            <button type="button" onClick={() => setFilter("all")} className="text-sm text-signal underline">
              Show every call
            </button>
          }
        >
          Switch the filter, or take a call yourself on the live demo page — it lands here as soon
          as you hang up.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th label="When" sortKey="startedAt" />
                <Th label="Caller" sortKey="callerName" />
                <Th label="Issue" />
                <Th label="Outcome" sortKey="outcome" />
                <Th label="Handle" sortKey="handleTimeSec" numeric />
                <Th label="Value" sortKey="recoveredValueCents" numeric />
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-line-2">
                  <td className="h-11 px-4">
                    <Link href={`/calls/${r.id}`} className="block whitespace-nowrap hover:text-signal">
                      {new Date(r.startedAt).toLocaleString("en-US", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                      {r.afterHours ? <span className="ml-2 text-2xs text-warn">after hours</span> : null}
                    </Link>
                  </td>
                  <td className="px-4">
                    <Link href={`/calls/${r.id}`} className="block hover:text-signal">
                      <span className="font-medium">{r.callerName ?? "Unidentified"}</span>
                      <span className="ml-2 text-xs tabular-nums text-ink-3">{r.fromNumber}</span>
                    </Link>
                  </td>
                  <td className="max-w-[28ch] truncate px-4 text-ink-2">
                    {r.issueType ?? "—"}
                    {r.urgency === "emergency" ? (
                      <span className="ml-2 text-2xs uppercase tracking-[0.04em] text-danger">emergency</span>
                    ) : null}
                  </td>
                  <td className="px-4">
                    <Status value={r.outcome} />
                  </td>
                  <td className="px-4 text-right tabular-nums text-ink-2">{duration(r.handleTimeSec)}</td>
                  <td className="px-4 text-right tabular-nums">
                    {r.recoveredValueCents > 0 ? money(r.recoveredValueCents) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
