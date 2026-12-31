"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  PhoneCall,
  PhoneIncoming,
  Settings2,
  Radio,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Live demo", icon: PhoneCall },
  { href: "/calls", label: "Calls", icon: PhoneIncoming },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Business setup", icon: Settings2 },
  { href: "/telephony", label: "Phone number", icon: Radio },
] as const;

export function AppShell({
  children,
  businessName,
  businessPhone,
  demoMode,
}: {
  children: React.ReactNode;
  businessName: string;
  businessPhone: string;
  demoMode: boolean;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-full">
      <nav
        aria-label="Sections"
        className="fixed inset-y-0 left-0 hidden w-[240px] flex-col border-r border-line bg-surface lg:flex"
      >
        <div className="flex h-14 items-center gap-2 border-b border-line px-5">
          <span className="status-dot bg-signal" aria-hidden />
          <span className="text-sm font-semibold tracking-[-0.02em]">{businessName}</span>
        </div>

        <ul className="flex flex-1 flex-col gap-0.5 p-3">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors duration-150",
                    active
                      ? "bg-line-2 font-medium text-signal"
                      : "text-ink-2 hover:bg-line-2 hover:text-ink",
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.75} aria-hidden />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="border-t border-line px-5 py-4">
          <p className="metric-label">Main line</p>
          <p className="mt-1 text-sm tabular-nums text-ink-2">{businessPhone}</p>
        </div>
      </nav>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[240px]">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-line bg-surface/100 px-5">
          <div className="flex items-center gap-3 overflow-x-auto lg:hidden">
            {NAV.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "whitespace-nowrap text-xs",
                  pathname === href ? "text-signal" : "text-ink-2",
                )}
              >
                {label}
              </Link>
            ))}
          </div>
          <p className="hidden text-xs text-ink-3 lg:block">
            AI voice receptionist · Austin, TX
          </p>
          {demoMode ? <DemoModeBadge /> : <LiveBadge />}
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-6">{children}</main>
      </div>
    </div>
  );
}

export function DemoModeBadge() {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full border border-line bg-line-2 px-3 py-1 text-2xs font-medium text-ink-2"
      title="A fictional business with invented calls. No API keys are configured; the conversation engine, summaries and data are all local."
    >
      <span className="status-dot bg-warn" aria-hidden />
      Demonstration — fictional business, invented data
    </span>
  );
}

function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-2xs font-medium text-ink-2">
      <span className="status-dot bg-ok" aria-hidden />
      Live model connected
    </span>
  );
}
