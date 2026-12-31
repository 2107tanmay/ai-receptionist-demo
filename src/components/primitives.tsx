import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

/** Outcome and status vocabulary, shared by the list, detail and calendar. */
const STATUS_COLOR: Record<string, string> = {
  booked: "bg-ok",
  completed: "bg-ok",
  confirmed: "bg-ok",
  scheduled: "bg-signal",
  message: "bg-info",
  escalated: "bg-warn",
  spam: "bg-ink-3",
  abandoned: "bg-danger",
  cancelled: "bg-danger",
  in_progress: "bg-signal",
};

const STATUS_LABEL: Record<string, string> = {
  booked: "Booked",
  message: "Message taken",
  escalated: "Escalated",
  spam: "Spam",
  abandoned: "Hung up",
  in_progress: "In progress",
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Status is a 6px dot plus a text label — never colour alone. */
export function Status({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 whitespace-nowrap text-xs", className)}>
      <span className={cn("status-dot", STATUS_COLOR[value] ?? "bg-ink-3")} aria-hidden />
      {STATUS_LABEL[value] ?? value}
    </span>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl">{title}</h1>
        {description ? <p className="mt-1 max-w-[68ch] text-sm text-ink-2">{description}</p> : null}
      </div>
      {actions}
    </div>
  );
}

export function Metric({
  label,
  value,
  note,
  signal = false,
}: {
  label: string;
  value: string;
  note?: string;
  signal?: boolean;
}) {
  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <p className="metric-label">{label}</p>
      <p className={cn("metric-value mt-2", signal && "text-signal")}>{value}</p>
      {note ? <p className="mt-1 text-xs text-ink-3">{note}</p> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-line bg-surface px-6 py-14 text-center">
      <span className="text-ink-3" aria-hidden>
        {icon}
      </span>
      <h2 className="text-base font-medium">{title}</h2>
      <p className="max-w-[46ch] text-sm text-ink-2">{children}</p>
      {action}
    </div>
  );
}

export function money(cents: number): string {
  return `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export function duration(sec: number | null): string {
  if (sec === null) return "—";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
