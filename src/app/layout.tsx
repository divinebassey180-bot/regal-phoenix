import type { Metadata } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "LEADHUNTR X — Autonomous AI Business Intelligence & Operations",
    template: "%s | LEADHUNTR X",
  },
  description:
    "Multi-tenant autonomous AI business development, research intelligence, Gmail/Sheets operations, grants & accelerator application intelligence, and personalised communication platform for MedixDeck, Dovoix Foundation, and Gen-GPT.",
  openGraph: {
    title: "LEADHUNTR X — Autonomous AI Business Intelligence & Operations",
    description:
      "Enterprise autonomous AI workspace for MedixDeck, Dovoix Foundation, and Gen-GPT.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth antialiased">
      <body className="min-h-screen bg-[#0B0B0C] text-[#F3EFE6] font-sans selection:bg-[#B08D57]/30 selection:text-[#F3EFE6]">
        {children}
      </body>
    </html>
  );
}
