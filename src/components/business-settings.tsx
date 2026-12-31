"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { businessConfigSchema, type BusinessConfigInput } from "@/lib/validation";
import { normalize } from "@/lib/config-form";
import { formatMinute } from "@/lib/conversation/hours";
import { cn } from "@/lib/utils";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "08:30" ⇄ minutes from midnight, for <input type="time">. */
function toTime(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}
function fromTime(value: string): number {
  const [h, m] = value.split(":");
  return Number(h ?? 0) * 60 + Number(m ?? 0);
}

type Errors = Record<string, string>;

export function BusinessSettings({ initial }: { initial: BusinessConfigInput }) {
  const router = useRouter();
  const [form, setForm] = useState<BusinessConfigInput>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  function set<K extends keyof BusinessConfigInput>(key: K, value: BusinessConfigInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    const parsed = businessConfigSchema.safeParse(form);
    if (!parsed.success) {
      const next: Errors = {};
      for (const issue of parsed.error.issues) next[issue.path.join(".")] = issue.message;
      setErrors(next);
      toast.error("Fix the highlighted fields before saving.");
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const res = await fetch("/api/config", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(data.error ?? "The server rejected the profile.");
        return;
      }
      // Re-read rather than trusting local state: new services and FAQs come
      // back with ids, so the next save updates them instead of duplicating.
      setForm(normalize(await res.json()));
      router.refresh();
      toast.success("Saved. The next call answers with these settings.");
    } catch (err) {
      console.error(err);
      toast.error("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  }

  const err = (path: string) =>
    errors[path] ? (
      <p id={`${path}-error`} className="mt-1 text-xs text-danger">
        {errors[path]}
      </p>
    ) : null;

  const field = (path: string) => ({
    "aria-invalid": Boolean(errors[path]),
    "aria-describedby": errors[path] ? `${path}-error` : undefined,
    className: cn(errors[path] && "border-danger"),
  });

  return (
    <div className="space-y-5">
      <Tabs defaultValue="voice">
        <TabsList>
          <TabsTrigger value="voice">What it says</TabsTrigger>
          <TabsTrigger value="hours">Hours</TabsTrigger>
          <TabsTrigger value="services">Services &amp; prices</TabsTrigger>
          <TabsTrigger value="faqs">FAQ</TabsTrigger>
          <TabsTrigger value="profile">Business details</TabsTrigger>
        </TabsList>

        {/* ------------------------------ scripts ----------------------- */}
        <TabsContent value="voice" className="mt-5 space-y-5">
          <Panel
            title="Greeting"
            note="Spoken as the first thing on every call. {{business}}, {{city}}, {{human}} and {{phone}} are substituted."
          >
            <div>
              <Label htmlFor="greeting">In hours</Label>
              <Textarea
                id="greeting"
                rows={2}
                value={form.greetingScript}
                onChange={(e) => set("greetingScript", e.target.value)}
                {...field("greetingScript")}
              />
              {err("greetingScript")}
            </div>
            <div>
              <Label htmlFor="afterHours">After hours</Label>
              <Textarea
                id="afterHours"
                rows={2}
                value={form.afterHoursGreeting}
                onChange={(e) => set("afterHoursGreeting", e.target.value)}
                {...field("afterHoursGreeting")}
              />
              {err("afterHoursGreeting")}
            </div>
          </Panel>

          <Panel title="Stock answers" note="Read out verbatim when a caller asks.">
            <div>
              <Label htmlFor="area">Service area</Label>
              <Textarea
                id="area"
                rows={2}
                value={form.serviceAreaNote}
                onChange={(e) => set("serviceAreaNote", e.target.value)}
                {...field("serviceAreaNote")}
              />
              {err("serviceAreaNote")}
            </div>
            <div>
              <Label htmlFor="emergency">Emergency policy</Label>
              <Textarea
                id="emergency"
                rows={2}
                value={form.emergencyPolicy}
                onChange={(e) => set("emergencyPolicy", e.target.value)}
                {...field("emergencyPolicy")}
              />
              {err("emergencyPolicy")}
            </div>
          </Panel>

          <Panel title="Escalation" note="When the receptionist stops selling and hands over.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="humanName">Hands over to</Label>
                <Input
                  id="humanName"
                  value={form.humanName}
                  onChange={(e) => set("humanName", e.target.value)}
                  {...field("humanName")}
                />
                {err("humanName")}
              </div>
              <div>
                <Label htmlFor="humanPhone">On this number</Label>
                <Input
                  id="humanPhone"
                  value={form.humanPhone}
                  onChange={(e) => set("humanPhone", e.target.value)}
                  {...field("humanPhone")}
                />
                {err("humanPhone")}
              </div>
            </div>
            <div>
              <Label htmlFor="keywords">Escalate on these words (comma separated)</Label>
              <Input
                id="keywords"
                value={form.escalateKeywords}
                onChange={(e) => set("escalateKeywords", e.target.value)}
                {...field("escalateKeywords")}
              />
              {err("escalateKeywords")}
            </div>
            <label className="flex items-center justify-between gap-4 rounded-md border border-line p-3">
              <span>
                <span className="text-sm font-medium">Page a human on emergencies</span>
                <span className="mt-0.5 block text-xs text-ink-2">
                  On: a burst pipe or sewage backup is handed straight to {form.humanName} after the
                  address is taken. Off: it is dispatched as a same-day booking.
                </span>
              </span>
              <Switch
                checked={form.escalateOnEmergency}
                onCheckedChange={(v) => set("escalateOnEmergency", v)}
                aria-label="Page a human on emergencies"
              />
            </label>
          </Panel>

          <Panel title="Booking rules" note="How slots are offered.">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="slotMinutes">Slot length (minutes)</Label>
                <Input
                  id="slotMinutes"
                  type="number"
                  min={30}
                  max={480}
                  value={form.slotMinutes}
                  onChange={(e) => set("slotMinutes", Number(e.target.value))}
                  {...field("slotMinutes")}
                />
                {err("slotMinutes")}
              </div>
              <div>
                <Label htmlFor="lead">Earliest slot (hours from now)</Label>
                <Input
                  id="lead"
                  type="number"
                  min={0}
                  max={72}
                  value={form.bookingLeadHours}
                  onChange={(e) => set("bookingLeadHours", Number(e.target.value))}
                  {...field("bookingLeadHours")}
                />
                {err("bookingLeadHours")}
              </div>
            </div>
          </Panel>
        </TabsContent>

        {/* ------------------------------ hours ------------------------- */}
        <TabsContent value="hours" className="mt-5">
          <Panel title="Opening hours" note="Calls outside these hours get the after-hours greeting, and no slot is ever offered when the shop is shut.">
            <ul className="divide-y divide-line">
              {form.hours.map((h, i) => (
                <li key={h.dayOfWeek} className="flex flex-wrap items-center gap-4 py-3">
                  <span className="w-24 text-sm font-medium">{DAYS[h.dayOfWeek]}</span>
                  <label className="flex items-center gap-2 text-xs text-ink-2">
                    <Switch
                      checked={!h.closed}
                      onCheckedChange={(open) => {
                        const next = [...form.hours];
                        next[i] = { ...h, closed: !open };
                        set("hours", next);
                      }}
                      aria-label={`${DAYS[h.dayOfWeek]} open`}
                    />
                    {h.closed ? "Closed" : "Open"}
                  </label>
                  {!h.closed ? (
                    <div className="flex items-center gap-2">
                      <Input
                        type="time"
                        className="w-32"
                        value={toTime(h.openMinute)}
                        aria-label={`${DAYS[h.dayOfWeek]} opening time`}
                        onChange={(e) => {
                          const next = [...form.hours];
                          next[i] = { ...h, openMinute: fromTime(e.target.value) };
                          set("hours", next);
                        }}
                      />
                      <span className="text-xs text-ink-3">to</span>
                      <Input
                        type="time"
                        className="w-32"
                        value={toTime(h.closeMinute)}
                        aria-label={`${DAYS[h.dayOfWeek]} closing time`}
                        onChange={(e) => {
                          const next = [...form.hours];
                          next[i] = { ...h, closeMinute: fromTime(e.target.value) };
                          set("hours", next);
                        }}
                      />
                      <span className="text-xs text-ink-3">
                        {formatMinute(h.openMinute)}–{formatMinute(h.closeMinute)}
                      </span>
                    </div>
                  ) : null}
                  {errors[`hours.${i}.closeMinute`] ? (
                    <p className="text-xs text-danger">{errors[`hours.${i}.closeMinute`]}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        </TabsContent>

        {/* ------------------------------ services ---------------------- */}
        <TabsContent value="services" className="mt-5 space-y-4">
          {form.services.map((s, i) => (
            <Panel
              key={s.id ?? `new-${i}`}
              title={s.name || "New service"}
              note={`Quoted as ${currency(s.priceLowCents)}–${currency(s.priceHighCents)} · ${s.durationMinutes} min slot`}
              action={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${s.name}`}
                  onClick={() => set("services", form.services.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor={`svc-name-${i}`}>Name</Label>
                  <Input
                    id={`svc-name-${i}`}
                    value={s.name}
                    onChange={(e) => patch("services", i, { name: e.target.value })}
                    {...field(`services.${i}.name`)}
                  />
                  {err(`services.${i}.name`)}
                </div>
                <div>
                  <Label htmlFor={`svc-kw-${i}`}>Caller words that match it</Label>
                  <Input
                    id={`svc-kw-${i}`}
                    value={s.keywords}
                    onChange={(e) => patch("services", i, { keywords: e.target.value })}
                  />
                </div>
                <div>
                  <Label htmlFor={`svc-low-${i}`}>Price from ($)</Label>
                  <Input
                    id={`svc-low-${i}`}
                    type="number"
                    min={0}
                    value={Math.round(s.priceLowCents / 100)}
                    onChange={(e) => patch("services", i, { priceLowCents: Number(e.target.value) * 100 })}
                  />
                </div>
                <div>
                  <Label htmlFor={`svc-high-${i}`}>Price to ($)</Label>
                  <Input
                    id={`svc-high-${i}`}
                    type="number"
                    min={0}
                    value={Math.round(s.priceHighCents / 100)}
                    onChange={(e) => patch("services", i, { priceHighCents: Number(e.target.value) * 100 })}
                    {...field(`services.${i}.priceHighCents`)}
                  />
                  {err(`services.${i}.priceHighCents`)}
                </div>
                <div>
                  <Label htmlFor={`svc-dur-${i}`}>Slot length (minutes)</Label>
                  <Input
                    id={`svc-dur-${i}`}
                    type="number"
                    min={15}
                    max={600}
                    value={s.durationMinutes}
                    onChange={(e) => patch("services", i, { durationMinutes: Number(e.target.value) })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor={`svc-desc-${i}`}>What the receptionist says about it</Label>
                  <Textarea
                    id={`svc-desc-${i}`}
                    rows={2}
                    value={s.description}
                    onChange={(e) => patch("services", i, { description: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-xs text-ink-2">
                  <Switch
                    checked={s.active}
                    onCheckedChange={(v) => patch("services", i, { active: v })}
                    aria-label={`${s.name} offered on calls`}
                  />
                  Offered on calls
                </label>
                <label className="flex items-center gap-2 text-xs text-ink-2">
                  <Switch
                    checked={s.isEmergency}
                    onCheckedChange={(v) => patch("services", i, { isEmergency: v })}
                    aria-label={`${s.name} is an emergency service`}
                  />
                  Emergency service
                </label>
              </div>
            </Panel>
          ))}
          <Button
            variant="outline"
            onClick={() =>
              set("services", [
                ...form.services,
                {
                  name: "New service",
                  keywords: "",
                  description: "",
                  priceLowCents: 10_000,
                  priceHighCents: 25_000,
                  durationMinutes: 120,
                  isEmergency: false,
                  active: true,
                  sortOrder: form.services.length,
                },
              ])
            }
          >
            <Plus className="size-4" />
            Add a service
          </Button>
        </TabsContent>

        {/* ------------------------------ faqs -------------------------- */}
        <TabsContent value="faqs" className="mt-5 space-y-4">
          {form.faqs.map((f, i) => (
            <Panel
              key={f.id ?? `new-${i}`}
              title={f.question || "New question"}
              action={
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove "${f.question}"`}
                  onClick={() => set("faqs", form.faqs.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
                </Button>
              }
            >
              <div>
                <Label htmlFor={`faq-q-${i}`}>Question</Label>
                <Input
                  id={`faq-q-${i}`}
                  value={f.question}
                  onChange={(e) => patch("faqs", i, { question: e.target.value })}
                  {...field(`faqs.${i}.question`)}
                />
                {err(`faqs.${i}.question`)}
              </div>
              <div>
                <Label htmlFor={`faq-a-${i}`}>Answer, word for word</Label>
                <Textarea
                  id={`faq-a-${i}`}
                  rows={2}
                  value={f.answer}
                  onChange={(e) => patch("faqs", i, { answer: e.target.value })}
                  {...field(`faqs.${i}.answer`)}
                />
                {err(`faqs.${i}.answer`)}
              </div>
              <div>
                <Label htmlFor={`faq-kw-${i}`}>Trigger words (comma separated)</Label>
                <Input
                  id={`faq-kw-${i}`}
                  value={f.keywords}
                  onChange={(e) => patch("faqs", i, { keywords: e.target.value })}
                />
              </div>
            </Panel>
          ))}
          <Button
            variant="outline"
            onClick={() =>
              set("faqs", [
                ...form.faqs,
                { question: "", answer: "", keywords: "", active: true, sortOrder: form.faqs.length },
              ])
            }
          >
            <Plus className="size-4" />
            Add a question
          </Button>
        </TabsContent>

        {/* ------------------------------ profile ----------------------- */}
        <TabsContent value="profile" className="mt-5">
          <Panel title="Business details" note="Used in the greeting, the confirmation and the dashboard header.">
            <div className="grid gap-4 sm:grid-cols-2">
              {(
                [
                  ["name", "Business name"],
                  ["tagline", "Tagline"],
                  ["phone", "Main line"],
                  ["email", "Dispatch email"],
                  ["addressLine", "Street"],
                  ["city", "City"],
                  ["state", "State"],
                  ["zip", "ZIP"],
                  ["timezone", "Timezone (IANA)"],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <Label htmlFor={key}>{label}</Label>
                  <Input
                    id={key}
                    value={form[key]}
                    onChange={(e) => set(key, e.target.value)}
                    {...field(key)}
                  />
                  {err(key)}
                </div>
              ))}
            </div>
          </Panel>
        </TabsContent>
      </Tabs>

      <div className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-line bg-canvas py-3">
        <p className="text-xs text-ink-2">
          Changes take effect on the next call — try one straight afterwards on the live demo.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => { setForm(initial); setErrors({}); }} disabled={saving}>
            Discard changes
          </Button>
          <Button onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
  );

  function patch<K extends "services" | "faqs">(
    key: K,
    index: number,
    values: Partial<BusinessConfigInput[K][number]>,
  ) {
    const list = [...form[key]];
    const current = list[index];
    if (!current) return;
    list[index] = { ...current, ...values } as BusinessConfigInput[K][number];
    set(key, list as BusinessConfigInput[K]);
  }
}

function currency(cents: number): string {
  return `$${Math.round(cents / 100)}`;
}

function Panel({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border border-line bg-surface p-5">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-medium">{title}</h2>
          {note ? <p className="mt-1 max-w-[68ch] text-xs text-ink-2">{note}</p> : null}
        </div>
        {action}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}
