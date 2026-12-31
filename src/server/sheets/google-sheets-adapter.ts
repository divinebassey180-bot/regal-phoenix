import { GoogleProviderError } from "@/server/email/google-oauth";

export class GoogleSheetsApiError extends GoogleProviderError {
  constructor(message: string, status = 502) {
    super(message, status);
    this.name = "GoogleSheetsApiError";
  }
}

export function parseGoogleSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }
  if (/^[a-zA-Z0-9-_]{10,120}$/.test(trimmed)) {
    return trimmed;
  }
  throw new GoogleSheetsApiError(
    "Invalid Google Spreadsheet ID or URL. Provide a valid docs.google.com/spreadsheets/d/... URL or spreadsheet ID.",
    400
  );
}

/**
 * Always quotes sheet titles in A1 notation so spaces, punctuation, or numeric
 * names never cause Google Sheets API 400 parse errors.
 */
export function formatSheetA1Range(sheetTitle: string, cellRange = "A1:ZZ1000"): string {
  const cleanTitle = sheetTitle.replace(/\r?\n/g, " ").trim() || "Sheet1";
  const escaped = cleanTitle.replace(/'/g, "''");
  return `'${escaped}'!${cellRange}`;
}

export function sanitizeSpreadsheetCell(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export interface DriveSpreadsheetFile {
  id: string;
  name: string;
  webViewLink: string;
  modifiedTime: string | null;
}

export async function listGoogleSpreadsheets(params: {
  accessToken: string;
  query?: string;
  pageSize?: number;
}): Promise<DriveSpreadsheetFile[]> {
  const qParts = [
    "mimeType='application/vnd.google-apps.spreadsheet'",
    "trashed=false",
  ];
  if (params.query && params.query.trim()) {
    const safeQuery = params.query.trim().replace(/'/g, "\\'");
    qParts.push(`name contains '${safeQuery}'`);
  }

  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", qParts.join(" and "));
  url.searchParams.set(
    "fields",
    "files(id,name,webViewLink,modifiedTime)"
  );
  url.searchParams.set("orderBy", "modifiedTime desc");
  url.searchParams.set("pageSize", String(params.pageSize ?? 25));

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  const data = (await res.json()) as {
    files?: DriveSpreadsheetFile[];
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    throw new GoogleSheetsApiError(
      data.error?.message || "Failed to list Google Spreadsheets via Drive API.",
      res.status
    );
  }
  return data.files ?? [];
}

export interface GoogleSpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: Array<{
    sheetId: number;
    title: string;
    index: number;
    rowCount: number;
    columnCount: number;
  }>;
}

export async function getSpreadsheetMetadata(params: {
  accessToken: string;
  spreadsheetId: string;
}): Promise<GoogleSpreadsheetMetadata> {
  const url = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}`
  );
  url.searchParams.set(
    "fields",
    "spreadsheetId,properties.title,spreadsheetUrl,sheets(properties(sheetId,title,index,gridProperties(rowCount,columnCount)))"
  );

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  const data = (await res.json()) as {
    spreadsheetId?: string;
    properties?: { title?: string };
    spreadsheetUrl?: string;
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        index?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
    error?: { message?: string };
  };

  if (!res.ok || !data.spreadsheetId) {
    throw new GoogleSheetsApiError(
      data.error?.message || "Failed to read Google Spreadsheet metadata.",
      res.status
    );
  }

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || "Untitled Spreadsheet",
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
    sheets: (data.sheets ?? []).map((s, idx) => ({
      sheetId: s.properties?.sheetId ?? idx,
      title: s.properties?.title || `Sheet${idx + 1}`,
      index: s.properties?.index ?? idx,
      rowCount: s.properties?.gridProperties?.rowCount ?? 0,
      columnCount: s.properties?.gridProperties?.columnCount ?? 0,
    })),
  };
}

export interface NormalizedWorksheetTable {
  headers: string[];
  rows: Array<Record<string, string>>;
  totalRows: number;
}

export function normalizeWorksheetMatrix(
  values: unknown[][] | undefined
): NormalizedWorksheetTable {
  if (!values || values.length === 0) {
    return { headers: [], rows: [], totalRows: 0 };
  }

  const rawHeaderRow = values[0] ?? [];
  const seenCounts = new Map<string, number>();
  const headers: string[] = rawHeaderRow.map((cell, idx) => {
    const base = String(cell ?? "").trim() || `Column_${idx + 1}`;
    const count = (seenCounts.get(base) ?? 0) + 1;
    seenCounts.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });

  const rows: Array<Record<string, string>> = [];
  for (let r = 1; r < values.length; r++) {
    const rawRow = values[r] ?? [];
    const obj: Record<string, string> = {};
    let hasAnyValue = false;
    for (let c = 0; c < headers.length; c++) {
      const val = String(rawRow[c] ?? "").trim();
      if (val) hasAnyValue = true;
      obj[headers[c]] = val;
    }
    if (hasAnyValue) {
      rows.push(obj);
    }
  }

  return {
    headers,
    rows,
    totalRows: rows.length,
  };
}

export async function readWorksheetValues(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetTitle: string;
  cellRange?: string;
}): Promise<NormalizedWorksheetTable> {
  const range = formatSheetA1Range(
    params.sheetTitle,
    params.cellRange ?? "A1:ZZ1000"
  );
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}/values/${encodeURIComponent(range)}?majorDimension=ROWS`,
    {
      headers: { Authorization: `Bearer ${params.accessToken}` },
    }
  );
  const data = (await res.json()) as {
    values?: unknown[][];
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new GoogleSheetsApiError(
      data.error?.message || "Failed to read Google Worksheet values.",
      res.status
    );
  }
  return normalizeWorksheetMatrix(data.values);
}

export async function createGoogleSpreadsheet(params: {
  accessToken: string;
  title: string;
  sheetTitle?: string;
  values?: string[][];
}): Promise<{
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetNames: string[];
}> {
  const sheetTitle = params.sheetTitle?.trim() || "Export";
  const res = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: { title: params.title },
      sheets: [{ properties: { title: sheetTitle } }],
    }),
  });

  const data = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
    error?: { message?: string };
  };

  if (!res.ok || !data.spreadsheetId) {
    throw new GoogleSheetsApiError(
      data.error?.message || "Failed to create Google Spreadsheet.",
      res.status
    );
  }

  if (params.values && params.values.length > 0) {
    await updateGoogleWorksheetValues({
      accessToken: params.accessToken,
      spreadsheetId: data.spreadsheetId,
      sheetTitle,
      values: params.values,
      mode: "overwrite",
    });
  }

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || params.title,
    spreadsheetUrl:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
    sheetNames: (data.sheets ?? []).map(
      (s) => s.properties?.title || sheetTitle
    ),
  };
}

export async function ensureWorksheetExists(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetTitle: string;
}): Promise<void> {
  const meta = await getSpreadsheetMetadata({
    accessToken: params.accessToken,
    spreadsheetId: params.spreadsheetId,
  });
  if (meta.sheets.some((s) => s.title === params.sheetTitle)) {
    return;
  }

  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}:batchUpdate`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: { title: params.sheetTitle },
            },
          },
        ],
      }),
    }
  );
  if (!res.ok) {
    const data = (await res.json()) as { error?: { message?: string } };
    throw new GoogleSheetsApiError(
      data.error?.message || `Failed to create worksheet "${params.sheetTitle}".`,
      res.status
    );
  }
}

export async function updateGoogleWorksheetValues(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetTitle: string;
  values: string[][];
  mode: "overwrite" | "append";
}): Promise<{ updatedRows: number }> {
  await ensureWorksheetExists({
    accessToken: params.accessToken,
    spreadsheetId: params.spreadsheetId,
    sheetTitle: params.sheetTitle,
  });

  const safeValues = params.values.map((row) =>
    row.map((cell) => sanitizeSpreadsheetCell(cell))
  );

  if (params.mode === "overwrite") {
    // Clear existing grid before writing fresh rows so stale trailing rows never remain
    const clearRange = formatSheetA1Range(params.sheetTitle, "A1:ZZ5000");
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}/values/${encodeURIComponent(clearRange)}:clear`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    const writeRange = formatSheetA1Range(params.sheetTitle, "A1");
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}/values/${encodeURIComponent(writeRange)}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          range: writeRange,
          majorDimension: "ROWS",
          values: safeValues,
        }),
      }
    );
    const data = (await res.json()) as {
      updatedRows?: number;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new GoogleSheetsApiError(
        data.error?.message || "Failed to update Google Worksheet values.",
        res.status
      );
    }
    return { updatedRows: data.updatedRows ?? safeValues.length };
  }

  const appendRange = formatSheetA1Range(params.sheetTitle, "A1");
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(params.spreadsheetId)}/values/${encodeURIComponent(appendRange)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        range: appendRange,
        majorDimension: "ROWS",
        values: safeValues,
      }),
    }
  );
  const data = (await res.json()) as {
    updates?: { updatedRows?: number };
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new GoogleSheetsApiError(
      data.error?.message || "Failed to append rows to Google Worksheet.",
      res.status
    );
  }
  return { updatedRows: data.updates?.updatedRows ?? safeValues.length };
}
