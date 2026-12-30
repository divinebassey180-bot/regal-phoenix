"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  FolderKanban,
  UserCog,
  Plus,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

const NAV_ITEMS = [
  { href: "/admin", label: "Entries", icon: LayoutGrid },
  { href: "/admin/entries/new", label: "Add New Entry", icon: Plus },
  { href: "/admin/categories", label: "Categories", icon: FolderKanban },
  { href: "/admin/profile", label: "Profile & Contact", icon: UserCog },
];

export function AdminSidebar({ userEmail }: { userEmail: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    const supabase = createBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.push("/admin/login");
    router.refresh();
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="border-b border-[#B08D57]/20 px-6 py-5">
          <Link
            href="/admin"
            className="font-display text-xs font-semibold tracking-[0.24em] text-[#F3EFE6] uppercase"
          >
            REGAL PHOENIX
          </Link>
          <p className="mt-1 text-[11px] tracking-[0.14em] text-[#B08D57] uppercase">
            Admin Console
          </p>
        </div>

        <nav className="space-y-1 p-4" aria-label="Admin navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-4 py-2.5 text-xs tracking-[0.1em] uppercase transition-colors ${
                  active
                    ? "border-l-2 border-[#B08D57] bg-[#242426] font-medium text-[#E6D5B8]"
                    : "text-[#D8D1C4] hover:bg-[#242426]/50 hover:text-[#F3EFE6]"
                }`}
              >
                <Icon className="h-4 w-4 text-[#B08D57]" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[#242426] p-4">
        <Link
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between border border-[#242426] bg-[#242426]/40 px-4 py-2.5 text-xs tracking-[0.1em] text-[#E6D5B8] uppercase transition-colors hover:border-[#B08D57]/50"
        >
          <span>View Public Site</span>
          <ExternalLink className="h-3.5 w-3.5 text-[#B08D57]" />
        </Link>

        <div className="px-1">
          <p className="truncate text-[11px] text-[#D8D1C4]/65">{userEmail}</p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center gap-2.5 border border-[#242426] px-4 py-2.5 text-xs tracking-[0.12em] text-[#D8D1C4] uppercase transition-colors hover:border-red-500/40 hover:text-red-300 disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Signing out..." : "Logout"}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="flex items-center justify-between border-b border-[#B08D57]/20 bg-[#0B0B0C] px-5 py-3.5 lg:hidden">
        <div>
          <span className="font-display text-xs font-semibold tracking-[0.22em] text-[#F3EFE6] uppercase">
            REGAL PHOENIX
          </span>
          <span className="ml-2 text-[10px] tracking-[0.16em] text-[#B08D57] uppercase">
            Admin
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((p) => !p)}
          className="border border-[#242426] p-2 text-[#D8D1C4]"
          aria-label="Toggle admin menu"
        >
          {mobileOpen ? (
            <X className="h-4 w-4" />
          ) : (
            <Menu className="h-4 w-4" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-b border-[#B08D57]/20 bg-[#0B0B0C] lg:hidden">
          {navContent}
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-[#B08D57]/20 bg-[#0B0B0C] lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>
    </>
  );
}
