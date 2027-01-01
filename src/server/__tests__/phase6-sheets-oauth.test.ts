import { describe, expect, it } from "@/test-utils/test-runner";
import {
  GMAIL_REQUIRED_SCOPES,
  hasGoogleScopes,
  maskClientId,
  resolveGoogleRedirectUri,
  resolveRequestOrigin,
  SHEETS_REQUIRED_SCOPES,
} from "@/server/email/google-oauth";
import {
  formatSheetA1Range,
  normalizeWorksheetMatrix,
  parseGoogleSpreadsheetId,
  sanitizeSpreadsheetCell,
} from "@/server/sheets/google-sheets-adapter";
import {
  buildNonDestructiveLeadMergePatch,
  reconcileSheetRowsAgainstLeads,
  serializeRowsToCsv,
} from "@/server/sheets/reconcile";

describe("Phase 6: Google OAuth Fixes (Proxy Origin, Redirect URI & Scopes)", () => {
  it("resolves proxy-forwarded HTTPS origin cleanly", () => {
    const hdrs = new Headers({
      "x-forwarded-proto": "https",
      "x-forwarded-host": "ops.medixdeck.io",
      host: "127.0.0.1:3000",
    });
    expect(resolveRequestOrigin(hdrs, "http://localhost:3000")).toBe(
      "https://ops.medixdeck.io"
    );
    expect(
      resolveGoogleRedirectUri(resolveRequestOrigin(hdrs), null)
    ).toBe("https://ops.medixdeck.io/api/auth/google/callback");
  });

  it("uses per-org redirect URI override when provided and masks Client IDs", () => {
    expect(
      resolveGoogleRedirectUri(
        "https://ops.medixdeck.io",
        "https://custom.medixdeck.io/api/auth/google/callback"
      )
    ).toBe("https://custom.medixdeck.io/api/auth/google/callback");

    const masked = maskClientId("123456789012-abcdefghijklmnop.apps.googleusercontent.com");
    expect(masked).toContain("1234567890");
    expect(masked).toContain("...");
    expect(masked.length).toBeLessThan(40);
  });

  it("detects missing Sheets/Drive scopes on Gmail-only connections", () => {
    expect(hasGoogleScopes(GMAIL_REQUIRED_SCOPES, GMAIL_REQUIRED_SCOPES)).toBe(true);
    expect(hasGoogleScopes(GMAIL_REQUIRED_SCOPES, SHEETS_REQUIRED_SCOPES)).toBe(false);
    expect(
      hasGoogleScopes(
        [...GMAIL_REQUIRED_SCOPES, ...SHEETS_REQUIRED_SCOPES],
        SHEETS_REQUIRED_SCOPES
      )
    ).toBe(true);
  });
});

describe("Phase 6: Google Sheets Adapter Helpers", () => {
  it("parses Google Spreadsheet IDs from URLs and rejects invalid values", () => {
    expect(
      parseGoogleSpreadsheetId(
        "https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0"
      )
    ).toBe("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms");
    expect(
      parseGoogleSpreadsheetId("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms")
    ).toBe("1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms");
    expect(() => parseGoogleSpreadsheetId("bad")).toThrow();
  });

  it("quotes sheet titles with spaces and apostrophes safely in A1 notation", () => {
    expect(formatSheetA1Range("MedixDeck Leads 2026", "A1:Z100")).toBe(
      "'MedixDeck Leads 2026'!A1:Z100"
    );
    expect(formatSheetA1Range("Partner's List")).toBe(
      "'Partner''s List'!A1:ZZ1000"
    );
  });

  it("normalizes duplicate headers and pads ragged worksheet rows", () => {
    const table = normalizeWorksheetMatrix([
      ["Company", "Email", "Company", ""],
      ["St. Jude Clinic", "contact@stjude.org"],
      ["Apex Health"],
    ]);

    expect(table.headers).toEqual(["Company", "Email", "Company_2", "Column_4"]);
    expect(table.totalRows).toBe(2);
    expect(table.rows[0]).toEqual({
      Company: "St. Jude Clinic",
      Email: "contact@stjude.org",
      Company_2: "",
      Column_4: "",
    });
    expect(table.rows[1].Email).toBe("");
  });

  it("neutralizes spreadsheet formula injection prefixes", () => {
    expect(sanitizeSpreadsheetCell("=CMD('calc')")).toBe("'=CMD('calc')");
    expect(sanitizeSpreadsheetCell("+1234")).toBe("'+1234");
    expect(sanitizeSpreadsheetCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(sanitizeSpreadsheetCell("MedixDeck")).toBe("MedixDeck");
  });
});

describe("Phase 6: Sheets Reconciliation, Safe Merge & CSV Export", () => {
  it("classifies new, existing merge, duplicate-in-sheet, and invalid rows", () => {
    const res = reconcileSheetRowsAgainstLeads({
      rows: [
        {
          Company: "Existing Hospital",
          Website: "https://existinghospital.org",
          Email: "info@existinghospital.org",
        },
        {
          Company: "New Biotech",
          Website: "newbiotech.com",
          Email: "hello@newbiotech.com",
        },
        {
          Company: "New Biotech Duplicate",
          Website: "https://www.newbiotech.com/about",
          Email: "other@newbiotech.com",
        },
        {
          Company: "Broken Email Co",
          Website: "broken.org",
          Email: "not-an-email",
        },
      ],
      mapping: {
        company_name: "Company",
        website: "Website",
        public_email: "Email",
      },
      existingLeads: [
        {
          id: "lead-existing-1",
          dedup_key: "domain:existinghospital.org",
        },
      ],
    });

    expect(res.summary).toEqual({
      totalRows: 4,
      newCount: 1,
      mergeCount: 1,
      duplicateInSheetCount: 1,
      invalidCount: 1,
    });
    expect(res.stagedRows[0].action).toBe("merge");
    expect(res.stagedRows[1].action).toBe("new");
    expect(res.stagedRows[2].action).toBe("duplicate_in_sheet");
    expect(res.stagedRows[3].action).toBe("invalid");
  });

  it("merges sheet fields non-destructively without overwriting existing Supabase data", () => {
    const patch = buildNonDestructiveLeadMergePatch(
      {
        company_name: "Existing Hospital",
        website: "https://existinghospital.org",
        description: "Verified Supabase description",
        industry: "",
        location: "Lagos",
        public_email: "verified@existinghospital.org",
        opportunity: "",
      },
      {
        company_name: "Changed Name From Sheet",
        website: "https://other.org",
        description: "Overwrite attempt",
        industry: "Healthcare",
        location: "Abuja",
        public_email: "sheet@existinghospital.org",
        opportunity: "Triage AI Pilot",
      },
      true
    );

    expect(patch).toEqual({
      industry: "Healthcare",
      opportunity: "Triage AI Pilot",
    });
    expect(patch).not.toHaveProperty("description");
    expect(patch).not.toHaveProperty("public_email");
  });

  it("serializes CSV cleanly with escaping and formula neutralization", () => {
    const csv = serializeRowsToCsv([
      ["Company", "Notes"],
      ["MedixDeck, Inc.", "=1+1"],
    ]);
    expect(csv).toBe('Company,Notes\r\n"MedixDeck, Inc.",\'=1+1');
  });
});
