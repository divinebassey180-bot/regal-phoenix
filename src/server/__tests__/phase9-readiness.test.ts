import { describe, expect, it } from "@/test-utils/test-runner";
import fs from "node:fs";
import path from "node:path";
import nextConfig from "../../../next.config";
import {
  getModelFallbackChain,
  isModelFallbackEligibleError,
} from "@/server/gemini/client";

function collectApiRoutes(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectApiRoutes(full));
    } else if (entry.name === "route.ts") {
      out.push(full);
    }
  }
  return out;
}

describe("Phase 9 — Production Security, Resilience & Readiness", () => {
  it("builds a deduplicated Gemini model fallback chain starting from primary model", () => {
    const chain = getModelFallbackChain("gemini-4-carbon");
    expect(chain[0]).toBe("gemini-4-carbon");
    expect(chain).toContain("gemini-4-helium");
    expect(chain).toContain("gemini-helium");
    expect(new Set(chain).size).toBe(chain.length);

    const heliumChain = getModelFallbackChain("gemini-4-helium");
    expect(heliumChain[0]).toBe("gemini-4-helium");
    expect(new Set(heliumChain).size).toBe(heliumChain.length);
  });

  it("triggers model fallback only on quota, rate-limit, 404, 503, or 504 errors", () => {
    expect(isModelFallbackEligibleError({ status: 429 })).toBe(true);
    expect(
      isModelFallbackEligibleError(
        new Error("429 You exceeded your current quota")
      )
    ).toBe(true);
    expect(
      isModelFallbackEligibleError(
        new Error("503 model is currently experiencing high demand")
      )
    ).toBe(true);
    expect(
      isModelFallbackEligibleError(
        new Error("404 models/gemini-2.5-flash is no longer available")
      )
    ).toBe(true);
    expect(
      isModelFallbackEligibleError(
        new Error("Request timed out: TimeoutError: aborted due to timeout")
      )
    ).toBe(true);

    // Client schema/bad-request errors or aborts must NOT fallback blindly
    expect(isModelFallbackEligibleError({ status: 400 })).toBe(false);
    expect(
      isModelFallbackEligibleError(new Error("Invalid JSON schema field"))
    ).toBe(false);
  });

  it("verifies every protected workspace API route enforces server auth and no route bypasses RLS with service-role", () => {
    const apiRoot = path.resolve(process.cwd(), "src/app/api");
    const routes = collectApiRoutes(apiRoot);
    expect(routes.length).toBeGreaterThanOrEqual(35);

    for (const routeFile of routes) {
      const rel = path.relative(process.cwd(), routeFile);
      const src = fs.readFileSync(routeFile, "utf8");

      if (rel === "src/app/api/cron/orchestrator/route.ts") {
        expect(src, `${rel} must verify CRON_SECRET Bearer auth`).toMatch(
          /CRON_SECRET/
        );
        expect(src, `${rel} must compare Bearer token`).toMatch(
          /Bearer \$\{cronSecret\}/
        );
        continue;
      }

      if (rel === "src/app/api/webhooks/gmail/push/route.ts") {
        expect(src, `${rel} must verify GMAIL_PUBSUB_VERIFICATION_TOKEN`).toMatch(
          /GMAIL_PUBSUB_VERIFICATION_TOKEN/
        );
        continue;
      }

      // Service role bypass must never be used in interactive user/workspace API handlers
      expect(src, `${rel} must not use SUPABASE_SERVICE_ROLE_KEY`).not.toMatch(
        /SUPABASE_SERVICE_ROLE_KEY|createServiceRoleClient/
      );

      if (rel === "src/app/api/health/route.ts") {
        continue;
      }

      if (rel === "src/app/api/auth/google/callback/route.ts") {
        expect(src, `${rel} must verify encrypted OAuth state`).toMatch(
          /decryptSecret/
        );
        expect(src, `${rel} must require workspace membership`).toMatch(
          /requireWorkspaceContext/
        );
        continue;
      }

      expect(
        src,
        `${rel} must enforce server authentication/workspace membership`
      ).toMatch(
        /requireWorkspaceContext|requireAuthenticatedUser|requireAdminUser/
      );
    }
  });

  it("exposes mandatory HTTP security headers in next.config.ts", async () => {
    const headerRules = await nextConfig.headers?.();
    expect(headerRules).toBeDefined();
    const globalRule = headerRules?.find((r) => r.source === "/(.*)");
    expect(globalRule).toBeDefined();

    const headerMap = new Map(
      (globalRule?.headers ?? []).map((h) => [h.key, h.value])
    );
    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Referrer-Policy")).toBe(
      "strict-origin-when-cross-origin"
    );
    expect(headerMap.get("Strict-Transport-Security")).toContain("max-age=");
  });
});
