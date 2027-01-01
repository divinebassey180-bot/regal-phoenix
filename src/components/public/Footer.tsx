import Link from "next/link";

export function Footer({ brandName }: { brandName: string }) {
  return (
    <footer className="border-t border-[#B08D57]/15 bg-[#0B0B0C] py-8">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-[#D8D1C4]/60 sm:flex-row">
        <p className="font-display tracking-[0.2em] uppercase">
          &copy; {new Date().getFullYear()} {brandName}
        </p>
        <Link
          href="/admin"
          className="inline-flex min-h-[44px] items-center px-2 tracking-[0.14em] uppercase transition-colors hover:text-[#B08D57]"
        >
          Archive Admin
        </Link>
      </div>
    </footer>
  );
}
