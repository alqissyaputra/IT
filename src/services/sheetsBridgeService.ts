import type { DatabaseBackupPayload } from './googleSheetsService';
import {
  buildAllTabPayloads,
  DB_SHEET_SPECS,
  mapSheetRowsByHeader,
  parseAllTabRowsToBackupPayload,
  type DbSheetTabKey,
  type SheetsDbInspectionResult,
  type SheetsDbPullPreview,
  type SheetsDbPushResult,
} from './googleSheetsDatabase';

export interface AppsScriptValidationResult {
  valid: boolean;
  normalizedUrl: string;
  reason?: string;
}

export function validateAppsScriptUrl(url?: string): AppsScriptValidationResult {
  const trimmed = (url || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      normalizedUrl: '',
      reason: 'URL Web App Google Apps Script masih kosong.',
    };
  }

  if (/^http:\/\//i.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      reason: 'URL Google Apps Script harus menggunakan HTTPS.',
    };
  }

  if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/i.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      reason:
        'URL Google Apps Script tidak valid. Gunakan URL Web App resmi berawalan https://script.google.com/macros/s/.../exec',
    };
  }

  if (/\/dev(?:$|[?#])/i.test(trimmed)) {
    return {
      valid: false,
      normalizedUrl: trimmed,
      reason:
        'URL berakhiran /dev adalah tautan uji coba editor Apps Script yang diblokir browser. Lakukan Deploy → New deployment → Web App lalu salin URL berakhiran /exec.',
    };
  }

  return {
    valid: true,
    normalizedUrl: trimmed,
  };
}

export function isValidAppsScriptUrl(url?: string): boolean {
  return validateAppsScriptUrl(url).valid;
}

async function parseAppsScriptJsonResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<HTML') ||
    trimmed.includes('accounts.google.com/ServiceLogin')
  ) {
    throw new Error(
      'Apps Script mengembalikan halaman login HTML (bukan JSON). Buka Apps Script → Deploy → Manage deployments, pastikan "Execute as: Me" dan "Who has access: Anyone", lalu salin ulang URL /exec terbaru.'
    );
  }

  if (!res.ok) {
    throw new Error(`Apps Script gagal merespons (HTTP ${res.status}).`);
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      'Respons dari Apps Script bukan JSON yang valid. Pastikan Code.gs sudah di-deploy ulang sebagai Web App (Who has access: Anyone).'
    );
  }
}

/**
 * Push changed (or all) DB_* tabs via Google Apps Script Web App bridge.
 * Uses text/plain POST so browser requests avoid CORS preflight failures on script.google.com.
 */
export async function pushTablesViaAppsScript(
  appsScriptUrl: string,
  spreadsheetId: string,
  data: DatabaseBackupPayload['data'],
  options: { schoolName: string; syncedBy: string; onlyTabKeys?: DbSheetTabKey[]; keepalive?: boolean }
): Promise<SheetsDbPushResult> {
  const validation = validateAppsScriptUrl(appsScriptUrl);
  if (!validation.valid) {
    throw new Error(validation.reason || 'URL Web App Google Apps Script tidak valid.');
  }

  const allPayloads = buildAllTabPayloads(data, {
    ...options,
    appsScriptUrl: validation.normalizedUrl,
  });
  const filterSet =
    options.onlyTabKeys && options.onlyTabKeys.length > 0
      ? new Set(options.onlyTabKeys)
      : null;
  const tabPayloads = filterSet
    ? allPayloads.filter((t) => filterSet.has(t.key))
    : allPayloads;

  if (tabPayloads.length === 0) {
    return {
      syncedTabs: 0,
      syncedTabKeys: [],
      syncedTabNames: [],
      totalRows: 0,
      tabCounts: {},
      syncedAt: new Date().toISOString(),
    };
  }

  const payloadJson = JSON.stringify({
    action: 'pushTables',
    spreadsheetId,
    tabs: tabPayloads.map((t) => ({
      tabName: t.tabName,
      rows: t.rows,
    })),
  });
  // Browser fetch keepalive enforces ~64KB body cap
  const useKeepalive = Boolean(options.keepalive) && payloadJson.length <= 60_000;

  const res = await fetch(validation.normalizedUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: payloadJson,
    ...(useKeepalive ? { keepalive: true } : {}),
  });

  const body = await parseAppsScriptJsonResponse<{ ok?: boolean; error?: string }>(res);
  if (!body || body.ok === false) {
    throw new Error(body?.error || 'Apps Script menolak penyimpanan tabel.');
  }

  const tabCounts: Record<string, number> = {};
  let totalRows = 0;
  for (const tab of tabPayloads) {
    tabCounts[tab.tabName] = tab.recordCount;
    totalRows += tab.recordCount;
  }

  return {
    syncedTabs: tabPayloads.length,
    syncedTabKeys: tabPayloads.map((t) => t.key),
    syncedTabNames: tabPayloads.map((t) => t.tabName),
    totalRows,
    tabCounts,
    syncedAt: new Date().toISOString(),
  };
}

/**
 * Pull requested (or all) existing DB_* tabs via Google Apps Script Web App bridge.
 */
export async function pullTablesViaAppsScript(
  appsScriptUrl: string,
  spreadsheetId: string,
  fallbackData: DatabaseBackupPayload['data'],
  options: { schoolName: string; pulledBy: string; onlyTabKeys?: DbSheetTabKey[] }
): Promise<SheetsDbPullPreview> {
  const validation = validateAppsScriptUrl(appsScriptUrl);
  if (!validation.valid) {
    throw new Error(validation.reason || 'URL Web App Google Apps Script tidak valid.');
  }

  const targetSpecs =
    options.onlyTabKeys && options.onlyTabKeys.length > 0
      ? DB_SHEET_SPECS.filter((s) => options.onlyTabKeys!.includes(s.key))
      : DB_SHEET_SPECS;

  const res = await fetch(validation.normalizedUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'pullTables',
      spreadsheetId,
      tabNames: targetSpecs.map((s) => s.tabName),
    }),
  });

  const body = await parseAppsScriptJsonResponse<{
    ok?: boolean;
    error?: string;
    spreadsheetTitle?: string;
    tabs?: Record<string, unknown[][]>;
  }>(res);
  if (!body || body.ok === false) {
    throw new Error(body?.error || 'Gagal membaca data dari Apps Script.');
  }

  const tabsObj = body.tabs || {};
  const existingSet = new Set<string>();
  const tabRowsMap = new Map<string, Array<Record<string, string>>>();
  Object.entries(tabsObj).forEach(([tabName, rawRows]) => {
    if (Array.isArray(rawRows)) {
      existingSet.add(tabName);
      tabRowsMap.set(tabName, mapSheetRowsByHeader(rawRows));
    }
  });

  if (existingSet.size === 0) {
    throw new Error(
      'Spreadsheet belum memiliki tabel DB_* (DB_Siswa, DB_Presensi, dll). Silakan kirim data ke Google Sheets terlebih dahulu.'
    );
  }

  const parsed = parseAllTabRowsToBackupPayload(
    tabRowsMap,
    existingSet,
    fallbackData,
    options
  );

  return {
    ...parsed,
    spreadsheetTitle: body.spreadsheetTitle || 'Spreadsheet Sekolah (Apps Script)',
  };
}

/**
 * Parse Google Sheets Visualization API (`tqx=out:json`) response text into raw 2D table rows
 * [headersRow, ...dataRows] compatible with `mapSheetRowsByHeader`.
 */
export function parseGvizResponseTextToRows(rawText: string): unknown[][] | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed || trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')) {
    return null;
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end <= start) return null;

  try {
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as {
      status?: string;
      table?: {
        cols?: Array<{ label?: string; id?: string }>;
        rows?: Array<{ c?: Array<{ v?: unknown; f?: string } | null> }>;
      };
    };
    if (parsed.status === 'error' || !parsed.table) return null;
    const cols = parsed.table.cols || [];
    const headerRow = cols.map((c) => (c.label || c.id || '').trim());
    const dataRows = (parsed.table.rows || []).map((r) =>
      (r.c || []).map((cell) => {
        if (!cell) return '';
        if (typeof cell.v === 'string' && cell.v.startsWith('Date(') && cell.f) {
          return cell.f;
        }
        if (cell.v !== undefined && cell.v !== null) return cell.v;
        return cell.f ?? '';
      })
    );
    // Sometimes gviz includes headers in row 0 when headers=0 or cols labels are empty
    const hasNamedHeaders = headerRow.some(Boolean);
    if (!hasNamedHeaders && dataRows.length > 0) {
      return dataRows;
    }
    return [headerRow, ...dataRows];
  } catch {
    return null;
  }
}

async function fetchPublicGvizTabText(spreadsheetId: string, tabName: string): Promise<string | null> {
  // Prefer local server proxy first (avoids browser CORS issues), fall back to direct gviz URL on static hosts
  if (typeof window !== 'undefined' && !window.location.hostname.endsWith('github.io')) {
    try {
      const apiRes = await fetch(
        `/api/sheets/gviz-read?spreadsheetId=${encodeURIComponent(
          spreadsheetId
        )}&tabName=${encodeURIComponent(tabName)}`
      );
      if (apiRes.ok) {
        const json = (await apiRes.json()) as { ok?: boolean; rawText?: string };
        if (json.ok && json.rawText) return json.rawText;
      }
    } catch {
      // Fallback to direct fetch below
    }
  }

  try {
    const directRes = await fetch(
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
        spreadsheetId
      )}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(tabName)}`
    );
    if (!directRes.ok) return null;
    return await directRes.text();
  } catch {
    return null;
  }
}

/**
 * Pull requested DB_* tabs directly from Google Sheets without requiring an Apps Script link
 * (works whenever the target Google Sheet has viewer link sharing enabled).
 */
export async function pullTablesViaPublicSheet(
  spreadsheetId: string,
  fallbackData: DatabaseBackupPayload['data'],
  options: { schoolName: string; pulledBy: string; onlyTabKeys?: DbSheetTabKey[] }
): Promise<SheetsDbPullPreview> {
  const targetSpecs =
    options.onlyTabKeys && options.onlyTabKeys.length > 0
      ? DB_SHEET_SPECS.filter((s) => options.onlyTabKeys!.includes(s.key))
      : DB_SHEET_SPECS;

  const existingSet = new Set<string>();
  const tabRowsMap = new Map<string, Array<Record<string, string>>>();

  await Promise.all(
    targetSpecs.map(async (spec) => {
      const rawText = await fetchPublicGvizTabText(spreadsheetId, spec.tabName);
      if (!rawText) return;
      const rows = parseGvizResponseTextToRows(rawText);
      if (rows && rows.length > 0) {
        existingSet.add(spec.tabName);
        tabRowsMap.set(spec.tabName, mapSheetRowsByHeader(rows));
      }
    })
  );

  if (existingSet.size === 0) {
    throw new Error(
      'Spreadsheet belum memiliki tabel DB_* yang dapat dibaca langsung, atau akses berbagi Google Sheet masih privat.'
    );
  }

  const parsed = parseAllTabRowsToBackupPayload(tabRowsMap, existingSet, fallbackData, options);
  return {
    ...parsed,
    spreadsheetTitle: 'Spreadsheet Sekolah (Baca Langsung)',
  };
}

/**
 * Inspect DB_* tabs via Apps Script Web App bridge.
 */
export async function inspectViaAppsScript(
  appsScriptUrl: string,
  spreadsheetId: string
): Promise<SheetsDbInspectionResult> {
  const validation = validateAppsScriptUrl(appsScriptUrl);
  if (!validation.valid) {
    throw new Error(validation.reason || 'URL Web App Google Apps Script tidak valid.');
  }

  const res = await fetch(validation.normalizedUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'inspect',
      spreadsheetId,
      tabNames: DB_SHEET_SPECS.map((s) => s.tabName),
    }),
  });

  const body = await parseAppsScriptJsonResponse<{
    ok?: boolean;
    error?: string;
    spreadsheetTitle?: string;
    spreadsheetUrl?: string;
    counts?: Record<string, number | null>;
  }>(res);
  if (!body || body.ok === false) {
    throw new Error(body?.error || 'Gagal memeriksa tabel melalui Apps Script.');
  }

  const counts = body.counts || {};
  let existingDbTabsCount = 0;
  let totalRows = 0;
  const tabs = DB_SHEET_SPECS.map((spec) => {
    const raw = counts[spec.tabName];
    const exists = typeof raw === 'number' && raw >= 0;
    const rowCount = exists ? raw : 0;
    if (exists) {
      existingDbTabsCount += 1;
      totalRows += rowCount;
    }
    return {
      tabName: spec.tabName,
      label: spec.label,
      exists,
      rowCount,
    };
  });

  return {
    spreadsheetTitle: body.spreadsheetTitle || 'Spreadsheet Sekolah',
    spreadsheetUrl:
      body.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    existingDbTabsCount,
    totalRows,
    tabs,
    checkedAt: new Date().toISOString(),
  };
}

export function generateAppsScriptBridgeCode(spreadsheetId: string): string {
  const safeId = spreadsheetId.replace(/[^a-zA-Z0-9_-]/g, '') || 'SPREADSHEET_ID_ANDA';
  return `// Tempel kode ini di Google Sheets -> Ekstensi -> Apps Script (Code.gs)
// Lalu Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)
var DEFAULT_SHEET_ID = '${safeId}';

function doGet() {
  return jsonOut({
    ok: true,
    service: 'SMA_IT_AL_ITTIHAD_SHEETS_DB',
    sheetId: DEFAULT_SHEET_ID
  });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rawContents = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(rawContents);
    var ssId = req.spreadsheetId || DEFAULT_SHEET_ID;
    var ss = SpreadsheetApp.openById(ssId);
    var action = req.action || 'inspect';

    if (action === 'inspect') {
      var counts = {};
      (req.tabNames || []).forEach(function (name) {
        var sh = ss.getSheetByName(name);
        counts[name] = sh ? Math.max(0, sh.getLastRow() - 1) : null;
      });
      return jsonOut({
        ok: true,
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        counts: counts,
      });
    }

    if (action === 'pullTables') {
      var tabs = {};
      (req.tabNames || []).forEach(function (name) {
        var sh = ss.getSheetByName(name);
        if (sh) {
          var lastRow = sh.getLastRow();
          var lastCol = sh.getLastColumn();
          tabs[name] = lastRow > 0 && lastCol > 0 ? sh.getRange(1, 1, lastRow, lastCol).getValues() : [];
        }
      });
      return jsonOut({
        ok: true,
        spreadsheetTitle: ss.getName(),
        tabs: tabs,
      });
    }

    if (action === 'pushTables') {
      var writtenTabs = {};
      (req.tabs || []).forEach(function (item) {
        if (!item || !item.tabName) return;
        var sh = ss.getSheetByName(item.tabName);
        if (!sh) sh = ss.insertSheet(item.tabName);
        sh.clearContents();
        var rows = item.rows || [];
        if (rows.length > 0 && rows[0] && rows[0].length > 0) {
          var cols = rows[0].length;
          var normalized = rows.map(function (r) {
            var rowArr = Array.isArray(r) ? r.slice(0, cols) : [];
            while (rowArr.length < cols) rowArr.push('');
            return rowArr;
          });
          sh.getRange(1, 1, normalized.length, cols).setValues(normalized);
        }
        writtenTabs[item.tabName] = Math.max(0, rows.length - 1);
      });
      SpreadsheetApp.flush();
      return jsonOut({
        ok: true,
        updatedAt: new Date().toISOString(),
        writtenTabs: writtenTabs,
      });
    }

    return jsonOut({ ok: false, error: 'Action tidak dikenal: ' + action });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
`;
}
