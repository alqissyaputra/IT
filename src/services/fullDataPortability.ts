import * as XLSX from 'xlsx';
import {
  buildBackupPayload,
  type DatabaseBackupPayload,
} from './googleSheetsService';
import {
  buildAllTabPayloads,
  DB_SHEET_SPECS,
  mapSheetRowsByHeader,
  parseAllTabRowsToBackupPayload,
} from './googleSheetsDatabase';

export interface FullImportSummary {
  format: 'json' | 'xlsx';
  exportedAt: string;
  exportedBy: string;
  studentsCount: number;
  teachersCount: number;
  classesCount: number;
  attendanceCount: number;
  examsCount: number;
  remedialCount: number;
  usersCount: number;
}

const EXCEL_MAX_CELL_CHARS = 32_000;

function trimExcelCell(val: string | number): string | number {
  if (typeof val !== 'string') return val;
  return val.length > EXCEL_MAX_CELL_CHARS
    ? val.slice(0, EXCEL_MAX_CELL_CHARS)
    : val;
}

export function createFullDataJsonExportString(
  backupData: DatabaseBackupPayload['data'],
  options: { schoolName: string; exportedBy: string }
): { jsonString: string; payload: DatabaseBackupPayload; fileName: string } {
  const payload = buildBackupPayload(backupData, {
    exportedBy: options.exportedBy,
    schoolName: options.schoolName,
    compactNoImages: false,
  });
  const slug = (options.schoolName || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const dateStr = new Date().toISOString().split('T')[0];
  return {
    jsonString: JSON.stringify(payload, null, 2),
    payload,
    fileName: `Semua_Data_${slug || 'Sekolah'}_${dateStr}.json`,
  };
}

export function buildFullDataExcelWorkbook(
  backupData: DatabaseBackupPayload['data'],
  options: { schoolName: string; syncedBy: string }
): { workbook: XLSX.WorkBook; fileName: string; totalRows: number; sheetsCount: number } {
  const tabPayloads = buildAllTabPayloads(backupData, options);
  const workbook = XLSX.utils.book_new();
  let totalRows = 0;

  for (const tab of tabPayloads) {
    const safeRows = tab.rows.map((row) => row.map(trimExcelCell));
    const ws = XLSX.utils.aoa_to_sheet(safeRows);
    const sheetName = tab.tabName.slice(0, 31);
    XLSX.utils.book_append_sheet(workbook, ws, sheetName);
    totalRows += tab.recordCount;
  }

  const slug = (options.schoolName || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  const dateStr = new Date().toISOString().split('T')[0];

  return {
    workbook,
    fileName: `Semua_Data_${slug || 'Sekolah'}_${dateStr}.xlsx`,
    totalRows,
    sheetsCount: tabPayloads.length,
  };
}

export function parseFullDataImportJson(
  rawJsonText: string,
  fallbackData: DatabaseBackupPayload['data']
): { payload: DatabaseBackupPayload; summary: FullImportSummary } {
  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawJsonText);
  } catch {
    throw new Error('File JSON tidak dapat dibaca. Pastikan format JSON valid dan tidak rusak.');
  }

  if (!parsedUnknown || typeof parsedUnknown !== 'object') {
    throw new Error('Struktur file JSON kosong atau tidak valid.');
  }

  const root = parsedUnknown as Record<string, unknown>;
  const hasWrappedData = Boolean(
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
  );
  const rawData = (hasWrappedData ? root.data : root) as Partial<DatabaseBackupPayload['data']>;

  const hasRecognizedCollection =
    Array.isArray(rawData.students) ||
    Array.isArray(rawData.attendanceRecords) ||
    Array.isArray(rawData.teachers) ||
    Array.isArray(rawData.exams) ||
    Array.isArray(rawData.users);

  if (!hasRecognizedCollection) {
    throw new Error(
      'File JSON tidak berisi struktur database aplikasi presensi yang valid (students / attendanceRecords / teachers).'
    );
  }

  const normalizedData: DatabaseBackupPayload['data'] = {
    students: Array.isArray(rawData.students) ? rawData.students : fallbackData.students,
    attendanceRecords: Array.isArray(rawData.attendanceRecords)
      ? rawData.attendanceRecords
      : fallbackData.attendanceRecords,
    categories:
      Array.isArray(rawData.categories) && rawData.categories.length > 0
        ? rawData.categories
        : fallbackData.categories,
    teachers: Array.isArray(rawData.teachers) ? rawData.teachers : fallbackData.teachers,
    schoolClasses: Array.isArray(rawData.schoolClasses)
      ? rawData.schoolClasses
      : fallbackData.schoolClasses,
    examSubjects: Array.isArray(rawData.examSubjects)
      ? rawData.examSubjects
      : fallbackData.examSubjects,
    examQuestions: Array.isArray(rawData.examQuestions)
      ? rawData.examQuestions
      : fallbackData.examQuestions,
    exams: Array.isArray(rawData.exams) ? rawData.exams : fallbackData.exams,
    examAttempts: Array.isArray(rawData.examAttempts)
      ? rawData.examAttempts
      : fallbackData.examAttempts,
    remedialRecords: Array.isArray(rawData.remedialRecords)
      ? rawData.remedialRecords
      : fallbackData.remedialRecords,
    remedialConfig: rawData.remedialConfig || fallbackData.remedialConfig,
    announcements: Array.isArray(rawData.announcements)
      ? rawData.announcements
      : fallbackData.announcements,
    organizations:
      Array.isArray(rawData.organizations) && rawData.organizations.length > 0
        ? rawData.organizations
        : fallbackData.organizations,
    letterhead: rawData.letterhead || fallbackData.letterhead,
    semesterRanks: Array.isArray(rawData.semesterRanks)
      ? rawData.semesterRanks
      : fallbackData.semesterRanks,
    studentAccounts: rawData.studentAccounts || fallbackData.studentAccounts,
    teacherAccounts: rawData.teacherAccounts || fallbackData.teacherAccounts,
    studentPortalConfig: rawData.studentPortalConfig || fallbackData.studentPortalConfig,
    teacherPortalConfig: rawData.teacherPortalConfig || fallbackData.teacherPortalConfig,
    users:
      Array.isArray(rawData.users) && rawData.users.length > 0
        ? rawData.users
        : fallbackData.users,
    uploads: Array.isArray(rawData.uploads) ? rawData.uploads : fallbackData.uploads,
    studentPersonalAnnouncements:
      rawData.studentPersonalAnnouncements || fallbackData.studentPersonalAnnouncements,
    menuOrderConfig: rawData.menuOrderConfig || fallbackData.menuOrderConfig,
  };

  const exportedAt =
    typeof root.exportedAt === 'string' && root.exportedAt
      ? root.exportedAt
      : new Date().toISOString();
  const exportedBy =
    typeof root.exportedBy === 'string' && root.exportedBy
      ? root.exportedBy
      : 'Import File JSON';

  const payload: DatabaseBackupPayload = {
    schemaVersion: typeof root.schemaVersion === 'string' ? root.schemaVersion : '3.0-gsheets',
    backupId:
      typeof root.backupId === 'string'
        ? root.backupId
        : `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    schoolName:
      typeof root.schoolName === 'string' && root.schoolName
        ? root.schoolName
        : normalizedData.letterhead.schoolName || 'SMA IT AL ITTIHAD',
    exportedAt,
    exportedBy,
    mode: root.mode === 'compact_no_images' ? 'compact_no_images' : 'full',
    counts: {
      students: normalizedData.students.length,
      attendanceRecords: normalizedData.attendanceRecords.length,
      teachers: normalizedData.teachers.length,
      examQuestions: normalizedData.examQuestions.length,
      exams: normalizedData.exams.length,
      examAttempts: normalizedData.examAttempts.length,
      remedialRecords: normalizedData.remedialRecords.length,
    },
    data: normalizedData,
  };

  return {
    payload,
    summary: {
      format: 'json',
      exportedAt,
      exportedBy,
      studentsCount: normalizedData.students.length,
      teachersCount: normalizedData.teachers.length,
      classesCount: normalizedData.schoolClasses.length,
      attendanceCount: normalizedData.attendanceRecords.length,
      examsCount: normalizedData.exams.length,
      remedialCount: normalizedData.remedialRecords.length,
      usersCount: normalizedData.users?.length || 0,
    },
  };
}

export function parseFullDataImportExcelBuffer(
  buffer: ArrayBuffer,
  fallbackData: DatabaseBackupPayload['data'],
  options: { schoolName: string; importedBy: string }
): { payload: DatabaseBackupPayload; summary: FullImportSummary } {
  const wb = XLSX.read(buffer, { type: 'array' });
  const tabRowsMap = new Map<string, Array<Record<string, string>>>();
  const existingTabs = new Set<string>();
  const validTabNames = new Set(DB_SHEET_SPECS.map((s) => s.tabName));

  for (const sheetName of wb.SheetNames) {
    if (!validTabNames.has(sheetName)) continue;
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    if (Array.isArray(aoa) && aoa.length > 0) {
      existingTabs.add(sheetName);
      tabRowsMap.set(sheetName, mapSheetRowsByHeader(aoa));
    }
  }

  if (existingTabs.size === 0) {
    throw new Error(
      'File Excel tidak memiliki sheet DB_* (seperti DB_Siswa, DB_Guru, DB_Presensi). Gunakan file .xlsx hasil "Download Semua Data (.xlsx)" atau unggah file .json.'
    );
  }

  const parsed = parseAllTabRowsToBackupPayload(tabRowsMap, existingTabs, fallbackData, {
    schoolName: options.schoolName,
    pulledBy: options.importedBy,
  });

  const d = parsed.payload.data;
  return {
    payload: parsed.payload,
    summary: {
      format: 'xlsx',
      exportedAt: parsed.payload.exportedAt,
      exportedBy: options.importedBy,
      studentsCount: d.students.length,
      teachersCount: d.teachers.length,
      classesCount: d.schoolClasses.length,
      attendanceCount: d.attendanceRecords.length,
      examsCount: d.exams.length,
      remedialCount: d.remedialRecords.length,
      usersCount: d.users?.length || 0,
    },
  };
}
