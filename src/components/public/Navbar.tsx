"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Menu, X } from "lucide-react";

const NAV_LINKS = [
  { href: "/portfolio#about", label: "About" },
  { href: "/portfolio#projects", label: "Projects" },
  { href: "/portfolio#achievements", label: "Achievements" },
  { href: "/portfolio#experience", label: "Experience" },
  { href: "/portfolio#gallery", label: "Gallery" },
];

export function Navbar({
  brandName,
  profilePhotoUrl,
}: {
  brandName: string;
  profilePhotoUrl: string | null;
}) {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#B08D57]/15 bg-[#0B0B0C]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/portfolio"
          className="group flex min-h-[44px] shrink-0 items-center gap-3 transition-colors"
        >
          {profilePhotoUrl && (
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#B08D57]/40 bg-[#242426]">
              <Image
                src={profilePhotoUrl}
                alt={brandName}
                fill
                priority
                sizes="36px"
                className="object-cover object-top"
              />
            </div>
          )}
          <span className="font-display text-xs font-semibold tracking-[0.22em] text-[#F3EFE6] uppercase transition-colors group-hover:text-[#E6D5B8]">
            {brandName}
          </span>
        </Link>

        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-[44px] items-center px-1 text-xs tracking-[0.12em] text-[#D8D1C4] transition-colors hover:text-[#E6D5B8]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:block">
          <Link
            href="/portfolio#contact"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B08D57] px-4 py-2 text-xs font-medium tracking-[0.06em] text-[#0B0B0C] transition-colors hover:bg-[#92713D]"
          >
            <span>Connect</span>
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0B0B0C]/15">
              <ArrowRight className="h-3 w-3" />
            </span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#B08D57]/30 text-[#D8D1C4] transition-colors hover:border-[#B08D57] hover:text-[#F3EFE6] md:hidden"
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={open}
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <nav
          className="border-t border-[#B08D57]/15 bg-[#0B0B0C] px-4 py-3 md:hidden"
          aria-label="Mobile"
        >
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="flex min-h-[44px] items-center px-2 text-xs tracking-[0.14em] text-[#D8D1C4] uppercase transition-colors hover:text-[#B08D57]"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="pt-2">
              <Link
                href="/portfolio#contact"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#B08D57] px-5 py-2.5 text-xs font-medium text-[#0B0B0C]"
              >
                <span>Connect</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
