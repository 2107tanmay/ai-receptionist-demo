import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AppShell } from "@/components/app-shell";
import { loadConfigRow } from "@/lib/config";
import { isDemoMode } from "@/lib/llm";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Mercer Plumbing & Drain — AI voice receptionist",
  description:
    "A voice receptionist that answers the phone for a home-services business: books jobs, answers questions, and escalates emergencies.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const config = await loadConfigRow();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <AppShell
          businessName={config?.name ?? "Mercer Plumbing & Drain"}
          businessPhone={config?.phone ?? "(512) 555-0170"}
          demoMode={isDemoMode()}
        >
          {children}
        </AppShell>
        <Toaster position="bottom-right" />
      </body>
    </html>
  );
}
