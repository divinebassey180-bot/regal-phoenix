import { describe, expect, it } from "@/test-utils/test-runner";
import {
  buildLeadDedupKey,
  extractPublicEmailsFromText,
  normalizeDomain,
  verifyEmailPresentInSources,
} from "../leads/dedup";
import { computeWeightedCompatibilityScore } from "../leads/scoring";
import { assertSafeExternalUrl } from "../leads/search-adapter";

describe("Phase 4 lead deduplication & anti-fabrication", () => {
  it("normalizes domains and builds consistent dedup keys", () => {
    expect(normalizeDomain("https://www.ApexClinic.com/contact?ref=1")).toBe(
      "apexclinic.com"
    );
    expect(
      buildLeadDedupKey({
        website: "http://apexclinic.com",
        companyName: "Apex Clinic Ltd",
      }).dedupKey
    ).toBe("domain:apexclinic.com");
    expect(
      buildLeadDedupKey({
        website: null,
        companyName: "No Website Pharmacy",
      }).dedupKey
    ).toBe("name:no-website-pharmacy");
  });

  it("rejects fabricated emails not present in fetched source content", () => {
    const sources = [
      "Contact Apex Care at partnerships@apexcare.org for clinical pilots.",
    ];
    expect(verifyEmailPresentInSources("partnerships@apexcare.org", sources)).toBe(
      "partnerships@apexcare.org"
    );
    expect(verifyEmailPresentInSources("ceo@apexcare.org", sources)).toBeNull();
  });

  it("extracts valid public emails while ignoring image filenames", () => {
    const emails = extractPublicEmailsFromText(
      "Email hello@clinic.io or check logo@2x.png"
    );
    expect(emails).toEqual(["hello@clinic.io"]);
  });
});

describe("Phase 4 SSRF guard & compatibility scoring", () => {
  it("blocks internal/loopback/non-http URLs and allows public HTTPS", () => {
    expect(() => assertSafeExternalUrl("http://127.0.0.1:8080")).toThrow();
    expect(() =>
      assertSafeExternalUrl("http://169.254.169.254/latest/meta-data")
    ).toThrow();
    expect(() => assertSafeExternalUrl("http://localhost:3000")).toThrow();
    expect(() => assertSafeExternalUrl("ftp://example.com")).toThrow();
    expect(assertSafeExternalUrl("https://medixdeck.com/about").hostname).toBe(
      "medixdeck.com"
    );
  });

  it("computes deterministic weighted compatibility score with custom weights", () => {
    const res = computeWeightedCompatibilityScore(
      {
        problem_fit: { score: 90, rationale: "Strong triage need" },
        market_alignment: { score: 80, rationale: "Target segment" },
        operational_readiness: { score: 70, rationale: "Digital EHR active" },
        impact_potential: { score: 60, rationale: "15 clinics" },
        compliance_risk: { score: 100, rationale: "Low risk" },
      },
      {
        problem_fit: 40,
        market_alignment: 20,
        operational_readiness: 20,
        impact_potential: 10,
        compliance_risk: 10,
      }
    );
    // 90*0.4 + 80*0.2 + 70*0.2 + 60*0.1 + 100*0.1 = 36 + 16 + 14 + 6 + 10 = 82
    expect(res.overallScore).toBe(82);
    expect(res.breakdown).toHaveLength(5);
  });
});
