import { notFound } from "next/navigation";
import { BusinessSettings } from "@/components/business-settings";
import { normalize } from "@/lib/config-form";
import { PageHeader } from "@/components/primitives";
import { loadConfigRow } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const row = await loadConfigRow();
  if (!row) notFound();

  return (
    <>
      <PageHeader
        title="Business setup"
        description="Everything the receptionist knows. Edit a price band, close a day, rewrite the greeting or add a question, then take a call on the live demo and hear the difference."
      />
      <BusinessSettings initial={normalize(row)} />
    </>
  );
}
