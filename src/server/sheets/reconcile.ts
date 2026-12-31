import { buildLeadDedupKey, normalizeDomain } from "@/server/leads/dedup";
import { sanitizeSpreadsheetCell } from "@/server/sheets/google-sheets-adapter";
import type {
  LeadColumnMapping,
  LeadRecord,
  StagedLeadImportRow,
} from "@/types/platform";

export function reconcileSheetRowsAgainstLeads(params: {
  rows: Array<Record<string, string>>;
  mapping: LeadColumnMapping;
  existingLeads: Array<Pick<LeadRecord, "id" | "dedup_key">>;
}): {
  stagedRows: StagedLeadImportRow[];
  summary: {
    totalRows: number;
    newCount: number;
    mergeCount: number;
    duplicateInSheetCount: number;
    invalidCount: number;
  };
} {
  const existingByKey = new Map<string, string>();
  for (const lead of params.existingLeads) {
    existingByKey.set(lead.dedup_key, lead.id);
  }

  const seenInSheet = new Set<string>();
  const stagedRows: StagedLeadImportRow[] = [];

  let newCount = 0;
  let mergeCount = 0;
  let duplicateInSheetCount = 0;
  let invalidCount = 0;

  params.rows.forEach((row, index) => {
    const rowNumber = index + 2; // 1-indexed sheet row assuming row 1 is headers
    const companyName = (row[params.mapping.company_name] ?? "").trim();
    const rawWebsite = params.mapping.website
      ? (row[params.mapping.website] ?? "").trim()
      : "";
    const rawEmail = params.mapping.public_email
      ? (row[params.mapping.public_email] ?? "").trim().toLowerCase()
      : "";
    const description = params.mapping.description
      ? (row[params.mapping.description] ?? "").trim()
      : "";
    const industry = params.mapping.industry
      ? (row[params.mapping.industry] ?? "").trim()
      : "";
    const location = params.mapping.location
      ? (row[params.mapping.location] ?? "").trim()
      : "";
    const opportunity = params.mapping.opportunity
      ? (row[params.mapping.opportunity] ?? "").trim()
      : "";

    let website: string | null = null;
    if (rawWebsite) {
      const normalized = normalizeDomain(rawWebsite);
      if (!normalized) {
        invalidCount += 1;
        stagedRows.push({
          rowNumber,
          action: "invalid",
          existingLeadId: null,
          dedupKey: null,
          error: `Invalid website URL: "${rawWebsite}"`,
          mapped: {
            company_name: companyName,
            website: null,
            description,
            industry,
            location,
            public_email: rawEmail || null,
            opportunity,
          },
        });
        return;
      }
      website = /^https?:\/\//i.test(rawWebsite)
        ? rawWebsite
        : `https://${normalized}`;
    }

    if (!companyName || companyName.length < 2) {
      invalidCount += 1;
      stagedRows.push({
        rowNumber,
        action: "invalid",
        existingLeadId: null,
        dedupKey: null,
        error: "Company name is required (at least 2 characters).",
        mapped: {
          company_name: companyName,
          website,
          description,
          industry,
          location,
          public_email: rawEmail || null,
          opportunity,
        },
      });
      return;
    }

    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      invalidCount += 1;
      stagedRows.push({
        rowNumber,
        action: "invalid",
        existingLeadId: null,
        dedupKey: null,
        error: `Invalid email format: "${rawEmail}"`,
        mapped: {
          company_name: companyName,
          website,
          description,
          industry,
          location,
          public_email: rawEmail,
          opportunity,
        },
      });
      return;
    }

    const { dedupKey } = buildLeadDedupKey({
      website,
      companyName,
    });

    if (seenInSheet.has(dedupKey)) {
      duplicateInSheetCount += 1;
      stagedRows.push({
        rowNumber,
        action: "duplicate_in_sheet",
        existingLeadId: existingByKey.get(dedupKey) ?? null,
        dedupKey,
        error: `Duplicate row in worksheet for key ${dedupKey}`,
        mapped: {
          company_name: companyName,
          website,
          description,
          industry,
          location,
          public_email: rawEmail || null,
          opportunity,
        },
      });
      return;
    }

    seenInSheet.add(dedupKey);
    const existingLeadId = existingByKey.get(dedupKey) ?? null;
    if (existingLeadId) {
      mergeCount += 1;
      stagedRows.push({
        rowNumber,
        action: "merge",
        existingLeadId,
        dedupKey,
        error: null,
        mapped: {
          company_name: companyName,
          website,
          description,
          industry,
          location,
          public_email: rawEmail || null,
          opportunity,
        },
      });
    } else {
      newCount += 1;
      stagedRows.push({
        rowNumber,
        action: "new",
        existingLeadId: null,
        dedupKey,
        error: null,
        mapped: {
          company_name: companyName,
          website,
          description,
          industry,
          location,
          public_email: rawEmail || null,
          opportunity,
        },
      });
    }
  });

  return {
    stagedRows,
    summary: {
      totalRows: params.rows.length,
      newCount,
      mergeCount,
      duplicateInSheetCount,
      invalidCount,
    },
  };
}

/**
 * Merges incoming sheet fields non-destructively into an existing Supabase lead,
 * preserving existing populated Supabase values as source-of-truth.
 */
export function buildNonDestructiveLeadMergePatch(
  existing: Pick<
    LeadRecord,
    | "company_name"
    | "website"
    | "description"
    | "industry"
    | "location"
    | "public_email"
    | "opportunity"
  >,
  incoming: StagedLeadImportRow["mapped"],
  enrichMissingFields: boolean
): Partial<LeadRecord> | null {
  if (!enrichMissingFields) return null;

  const patch: Partial<LeadRecord> = {};
  if (!existing.website && incoming.website) patch.website = incoming.website;
  if (!existing.description && incoming.description) {
    patch.description = incoming.description;
  }
  if (!existing.industry && incoming.industry) patch.industry = incoming.industry;
  if (!existing.location && incoming.location) patch.location = incoming.location;
  if (!existing.public_email && incoming.public_email) {
    patch.public_email = incoming.public_email;
    patch.email_source = "google_sheets_import";
  }
  if (!existing.opportunity && incoming.opportunity) {
    patch.opportunity = incoming.opportunity;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

export function serializeRowsToCsv(matrix: string[][]): string {
  return matrix
    .map((row) =>
      row
        .map((cell) => {
          const safe = sanitizeSpreadsheetCell(cell);
          if (/[",\r\n]/.test(safe)) {
            return `"${safe.replace(/"/g, '""')}"`;
          }
          return safe;
        })
        .join(",")
    )
    .join("\r\n");
}
