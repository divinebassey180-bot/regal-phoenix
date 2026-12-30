import type { Metadata } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "DIVINE BASSEY — Personal Portfolio & Digital Archive",
    template: "%s | DIVINE BASSEY",
  },
  description:
    "An evolving record of ideas, projects, experiences and milestones.",
  openGraph: {
    title: "DIVINE BASSEY",
    description:
      "An evolving record of ideas, projects, experiences and milestones.",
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
