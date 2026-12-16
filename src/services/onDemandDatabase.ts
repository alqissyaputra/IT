import type { DbSheetTabKey, SheetsDbInspectionResult, SheetsDbPullPreview } from './googleSheetsDatabase';
import { DB_SHEET_SPECS } from './googleSheetsDatabase';
import type { DatabaseBackupPayload } from './googleSheetsService';
import {
  inspectViaAppsScript,
  isValidAppsScriptUrl,
  pullTablesViaAppsScript,
  pullTablesViaPublicSheet,
} from './sheetsBridgeService';

export interface ServerBridgeConfig {
  spreadsheetId: string;
  appsScriptUrl: string;
  linkedAt?: string;
  linkedBy?: string;
}

export interface ServerSyncStatePatch extends Partial<DatabaseBackupPayload['data']> {
  presenceAlerts?: import('../types').AdminPresenceAlert[];
  notifications?: import('../types').NotificationLog[];
}

export interface ServerSyncBootstrapResponse {
  ok: boolean;
  bridgeConfig: ServerBridgeConfig;
  dbState: ServerSyncStatePatch | null;
  updatedAt: string | null;
  revision: number;
}

export const DEFAULT_TAB_FRESHNESS_TTL_MS = 45_000;

const CONTEXT_TAB_MAP: Record<string, DbSheetTabKey[]> = {
  startup: ['CONFIG', 'ADMIN_USERS', 'PORTAL_ACCOUNTS', 'CLASSES', 'STUDENTS', 'TEACHERS'],
  login: ['CONFIG', 'ADMIN_USERS', 'PORTAL_ACCOUNTS', 'CLASSES', 'STUDENTS', 'TEACHERS'],
  dashboard: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES', 'ANNOUNCEMENTS'],
  walas: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES', 'ANNOUNCEMENTS'],
  scanner: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES'],
  presensi: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES'],
  izin_sakit_alpa: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES'],
  rekap: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES', 'CONFIG'],
  notifikasi: ['STUDENTS', 'CATEGORIES', 'ATTENDANCE', 'CLASSES'],
  guru: ['TEACHERS', 'CLASSES', 'EXAM_SUBJECTS', 'PORTAL_ACCOUNTS'],
  dashboard_guru: ['TEACHERS', 'CLASSES', 'EXAM_SUBJECTS', 'ATTENDANCE', 'ANNOUNCEMENTS'],
  presensi_mapel: ['TEACHERS', 'CLASSES', 'EXAM_SUBJECTS', 'STUDENTS', 'ATTENDANCE'],
  rekap_mapel: ['TEACHERS', 'CLASSES', 'EXAM_SUBJECTS', 'STUDENTS', 'ATTENDANCE', 'CONFIG'],
  siswa: ['STUDENTS', 'CLASSES', 'PORTAL_ACCOUNTS', 'PERSONAL_ANNOUNCEMENTS'],
  dashboard_siswa: [
    'STUDENTS',
    'CLASSES',
    'CATEGORIES',
    'ATTENDANCE',
    'ANNOUNCEMENTS',
    'PERSONAL_ANNOUNCEMENTS',
    'PORTAL_ACCOUNTS',
  ],
  profil_siswa: ['STUDENTS', 'CLASSES', 'PORTAL_ACCOUNTS', 'CONFIG'],
  student_admin: ['STUDENTS', 'CLASSES', 'PORTAL_ACCOUNTS'],
  ujian: ['EXAM_SUBJECTS', 'EXAM_QUESTIONS', 'EXAMS', 'EXAM_ATTEMPTS', 'REMEDIAL', 'STUDENTS'],
  ujian_soal: ['EXAM_SUBJECTS', 'EXAM_QUESTIONS', 'TEACHERS', 'CLASSES'],
  ujian_pantau: ['EXAM_SUBJECTS', 'EXAMS', 'EXAM_ATTEMPTS', 'STUDENTS', 'CLASSES'],
  ujian_rekap: ['EXAM_SUBJECTS', 'EXAMS', 'EXAM_ATTEMPTS', 'STUDENTS', 'CLASSES'],
  ujian_remedial: ['EXAM_SUBJECTS', 'EXAM_QUESTIONS', 'EXAMS', 'EXAM_ATTEMPTS', 'REMEDIAL', 'STUDENTS'],
  pengaturan_ujian: ['EXAM_SUBJECTS', 'EXAM_QUESTIONS', 'EXAMS', 'EXAM_ATTEMPTS', 'REMEDIAL', 'STUDENTS', 'CLASSES'],
  remedial: ['REMEDIAL', 'STUDENTS', 'CLASSES', 'EXAM_SUBJECTS', 'CONFIG'],
  ranking_semester: ['SEMESTER_RANKS', 'STUDENTS', 'CLASSES'],
  organisasi: ['ORGANIZATIONS', 'STUDENTS', 'ATTENDANCE'],
  pengumuman: ['ANNOUNCEMENTS', 'PERSONAL_ANNOUNCEMENTS'],
  student_announcements: ['ANNOUNCEMENTS', 'PERSONAL_ANNOUNCEMENTS', 'STUDENTS', 'CLASSES'],
  kategori: ['CATEGORIES'],
  kelas: ['CLASSES', 'STUDENTS', 'TEACHERS'],
  mata_pelajaran: ['EXAM_SUBJECTS', 'CLASSES', 'TEACHERS'],
  akses: ['ADMIN_USERS', 'TEACHERS', 'PORTAL_ACCOUNTS'],
  database: ['STUDENTS', 'TEACHERS', 'CLASSES', 'CATEGORIES', 'ATTENDANCE', 'UPLOADS', 'CONFIG'],
};

/**
 * Resolve which Google Sheets DB_* tab keys are actually needed for a given screen/context.
 */
export function getRequiredTabsForContext(contextId: string): DbSheetTabKey[] {
  const keys = CONTEXT_TAB_MAP[contextId] || CONTEXT_TAB_MAP.dashboard;
  return Array.from(new Set(keys));
}

/**
 * Filter tab keys to only those that have never been loaded or whose TTL has expired.
 */
export function filterStaleTabKeys(
  keys: DbSheetTabKey[],
  lastLoadedAtMap: Partial<Record<DbSheetTabKey, number>>,
  nowMs: number = Date.now(),
  ttlMs: number = DEFAULT_TAB_FRESHNESS_TTL_MS
): DbSheetTabKey[] {
  const seen = new Set<DbSheetTabKey>();
  const stale: DbSheetTabKey[] = [];
  for (const key of keys) {
    if (seen.has(key)) continue;
    seen.add(key);
    const loadedAt = lastLoadedAtMap[key];
    if (!loadedAt || nowMs - loadedAt >= ttlMs) {
      stale.push(key);
    }
  }
  return stale;
}

/**
 * Build a minimal partial payload containing only the fields belonging to the given DB tab keys.
 */
export function buildPatchFromTabKeys(
  data: DatabaseBackupPayload['data'],
  tabKeys: DbSheetTabKey[]
): Partial<DatabaseBackupPayload['data']> {
  const patch: Partial<DatabaseBackupPayload['data']> = {};
  for (const key of tabKeys) {
    switch (key) {
      case 'STUDENTS':
        patch.students = data.students;
        break;
      case 'TEACHERS':
        patch.teachers = data.teachers;
        break;
      case 'CLASSES':
        patch.schoolClasses = data.schoolClasses;
        break;
      case 'CATEGORIES':
        patch.categories = data.categories;
        break;
      case 'ATTENDANCE':
        patch.attendanceRecords = data.attendanceRecords;
        break;
      case 'EXAM_SUBJECTS':
        patch.examSubjects = data.examSubjects;
        break;
      case 'EXAM_QUESTIONS':
        patch.examQuestions = data.examQuestions;
        break;
      case 'EXAMS':
        patch.exams = data.exams;
        break;
      case 'EXAM_ATTEMPTS':
        patch.examAttempts = data.examAttempts;
        break;
      case 'REMEDIAL':
        patch.remedialRecords = data.remedialRecords;
        break;
      case 'SEMESTER_RANKS':
        patch.semesterRanks = data.semesterRanks;
        break;
      case 'ANNOUNCEMENTS':
        patch.announcements = data.announcements;
        break;
      case 'PERSONAL_ANNOUNCEMENTS':
        patch.studentPersonalAnnouncements = data.studentPersonalAnnouncements;
        break;
      case 'ORGANIZATIONS':
        patch.organizations = data.organizations;
        break;
      case 'ADMIN_USERS':
        patch.users = data.users;
        break;
      case 'PORTAL_ACCOUNTS':
        patch.studentAccounts = data.studentAccounts;
        patch.teacherAccounts = data.teacherAccounts;
        break;
      case 'UPLOADS':
        patch.uploads = data.uploads;
        break;
      case 'CONFIG':
        patch.letterhead = data.letterhead;
        patch.remedialConfig = data.remedialConfig;
        patch.studentPortalConfig = data.studentPortalConfig;
        patch.teacherPortalConfig = data.teacherPortalConfig;
        patch.menuOrderConfig = data.menuOrderConfig;
        break;
    }
  }
  return patch;
}

export function canUseServerSyncApi(): boolean {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  return !window.location.hostname.endsWith('github.io');
}

export async function fetchServerSyncBootstrap(): Promise<ServerSyncBootstrapResponse | null> {
  if (!canUseServerSyncApi()) return null;
  try {
    const res = await fetch('/api/sync/bootstrap', { cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as ServerSyncBootstrapResponse;
    if (!json || json.ok === false) return null;
    return json;
  } catch {
    return null;
  }
}

export async function saveOneTimeBridgeLinkOnServer(payload: {
  spreadsheetId: string;
  appsScriptUrl: string;
  linkedBy?: string;
}): Promise<ServerBridgeConfig | null> {
  if (!canUseServerSyncApi()) return null;
  try {
    const res = await fetch('/api/sync/link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { ok?: boolean; bridgeConfig?: ServerBridgeConfig };
    return json.ok && json.bridgeConfig ? json.bridgeConfig : null;
  } catch {
    return null;
  }
}

export async function pushStatePatchToServer(
  patch: ServerSyncStatePatch,
  options?:
    | boolean
    | {
        keepalive?: boolean;
        clientSessionId?: string;
        changedKeys?: DbSheetTabKey[];
        actorName?: string;
      }
): Promise<boolean> {
  if (!canUseServerSyncApi()) return false;
  if (!patch || Object.keys(patch).length === 0) return true;
  const normalizedOpts =
    typeof options === 'boolean' ? { keepalive: options } : options || {};
  const payloadBody = JSON.stringify({
    patch,
    clientSessionId: normalizedOpts.clientSessionId,
    changedKeys: normalizedOpts.changedKeys,
    actorName: normalizedOpts.actorName,
  });
  const useKeepalive = Boolean(normalizedOpts.keepalive) && payloadBody.length <= 60_000;
  try {
    const res = await fetch('/api/sync/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payloadBody,
      ...(useKeepalive ? { keepalive: true } : {}),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Pull only needed DB_* tabs using Apps Script when linked once, OR direct Google Sheets public visualization
 * endpoint (`gviz/tq?tqx=out:json`) when no Apps Script URL is configured.
 */
export async function pullTabsUnified(
  spreadsheetId: string,
  appsScriptUrl: string | undefined,
  fallbackData: DatabaseBackupPayload['data'],
  options: { schoolName: string; pulledBy: string; onlyTabKeys?: DbSheetTabKey[] }
): Promise<SheetsDbPullPreview> {
  if (isValidAppsScriptUrl(appsScriptUrl)) {
    return await pullTablesViaAppsScript(appsScriptUrl!, spreadsheetId, fallbackData, options);
  }
  return await pullTablesViaPublicSheet(spreadsheetId, fallbackData, options);
}

/**
 * Inspect DB_* tables either via Apps Script (if linked once) or direct public gviz reads.
 */
export async function inspectTabsUnified(
  spreadsheetId: string,
  appsScriptUrl: string | undefined,
  fallbackData: DatabaseBackupPayload['data'],
  schoolName: string = 'SMA IT AL ITTIHAD'
): Promise<SheetsDbInspectionResult> {
  if (isValidAppsScriptUrl(appsScriptUrl)) {
    return await inspectViaAppsScript(appsScriptUrl!, spreadsheetId);
  }

  const preview = await pullTablesViaPublicSheet(spreadsheetId, fallbackData, {
    schoolName,
    pulledBy: 'Pemeriksaan Langsung',
  });

  const tabs = DB_SHEET_SPECS.map((spec) => {
    const exists = Object.prototype.hasOwnProperty.call(preview.tabCounts, spec.tabName);
    const rowCount = exists ? preview.tabCounts[spec.tabName] : 0;
    return {
      tabName: spec.tabName,
      label: spec.label,
      exists,
      rowCount,
    };
  });

  return {
    spreadsheetTitle: preview.spreadsheetTitle || 'Spreadsheet Sekolah (Baca Langsung)',
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    existingDbTabsCount: preview.pulledTabsCount,
    totalRows: preview.totalRows,
    tabs,
    checkedAt: new Date().toISOString(),
  };
}
