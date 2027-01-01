import Link from "next/link";
import { requireWorkspacePage } from "@/server/auth/context";
import { WorkspaceThemeProvider } from "@/components/workspace/WorkspaceThemeProvider";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { ForbiddenError } from "@/server/auth/context";

export const dynamic = "force-dynamic";

export default async function OrganisationWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;

  let ctx;
  try {
    ctx = await requireWorkspacePage(orgSlug);
  } catch (err) {
    if (err instanceof ForbiddenError) {
      return (
        <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0B0B0C] px-4 text-center text-[#F3EFE6] sm:px-6">
          <div className="w-full max-w-md border border-red-500/30 bg-[#242426]/30 p-6 sm:p-8">
            <p className="text-[11px] tracking-[0.2em] text-[#B08D57] uppercase">
              Access Denied
            </p>
            <h1 className="mt-2 font-display text-xl font-semibold">
              Workspace Membership Required
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-[#D8D1C4]">
              {err.message}
            </p>
            <Link
              href="/workspace"
              className="mt-6 inline-flex min-h-[44px] items-center justify-center border border-[#B08D57] bg-[#B08D57] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#0B0B0C] uppercase"
            >
              Go to My Workspaces
            </Link>
          </div>
        </div>
      );
    }
    throw err;
  }

  return (
    <WorkspaceThemeProvider initialTheme={ctx.theme}>
      <WorkspaceShell
        organisation={ctx.organisation}
        role={ctx.role}
        organisations={ctx.organisations}
        userEmail={ctx.user.email ?? "Operator"}
      >
        {children}
      </WorkspaceShell>
    </WorkspaceThemeProvider>
  );
}
