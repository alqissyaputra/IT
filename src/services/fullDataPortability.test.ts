import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import type { DatabaseBackupPayload } from './googleSheetsService';
import { DB_SHEET_SPECS } from './googleSheetsDatabase';
import {
  buildFullDataExcelWorkbook,
  createFullDataJsonExportString,
  parseFullDataImportExcelBuffer,
  parseFullDataImportJson,
} from './fullDataPortability';

function makeSampleBackupData(): DatabaseBackupPayload['data'] {
  return {
    students: [
      {
        id: 'std-1',
        nis: '242510001',
        nisn: '0081234567',
        name: 'Ahmad Fauzan',
        gender: 'L',
        classId: 'XII-1',
        parentName: 'H. Budi',
        parentPhone: '081234567890',
        address: 'Jl. Imam Munandar No. 1',
        qrCodeData: '242510001',
        status: 'aktif',
        createdDate: '2025-07-10',
      },
    ],
    teachers: [
      {
        id: 'tch-1',
        badgeNumber: 'GR-001',
        nip: '198501012010011001',
        name: 'Ustadz Alkis Saputra',
        gender: 'L',
        subjects: ['Matematika'],
        position: 'Guru & Operator',
        assignedClassId: 'XII-1',
        phone: '081300001111',
        email: 'alkis@alittihad.sch.id',
        qrCodeData: 'GR-001',
        status: 'aktif',
        isAdmin: true,
        adminApprovalStatus: 'approved',
        createdDate: '2025-07-01',
      },
    ],
    schoolClasses: [
      {
        id: 'XII-1',
        name: 'XII-1',
        level: 'XII',
        academicYear: '2025/2026',
        walasUserId: 'tch-1',
        walasName: 'Ustadz Alkis Saputra',
        createdAt: '2025-07-01T00:00:00.000Z',
      },
    ],
    categories: [
      {
        id: 'cat-pagi',
        name: 'Apel & Masuk Pagi',
        code: 'PAGI',
        startTime: '06:30',
        endTime: '07:15',
        lateToleranceMinutes: 10,
        activeDays: [1, 2, 3, 4, 5],
        isRequired: true,
        type: 'akademik',
        isActive: true,
      },
    ],
    attendanceRecords: [
      {
        id: 'att-1',
        studentId: 'std-1',
        studentNis: '242510001',
        studentName: 'Ahmad Fauzan',
        classId: 'XII-1',
        categoryId: 'cat-pagi',
        categoryName: 'Apel & Masuk Pagi',
        date: '2026-03-10',
        time: '06:58:00',
        status: 'hadir',
        method: 'qr_scan',
        verifiedBy: 'alkis',
        notifiedParent: true,
      },
    ],
    examSubjects: [],
    examQuestions: [],
    exams: [
      {
        id: 'exm-1',
        title: 'PTS Matematika',
        subject: 'Matematika',
        examCategory: 'reguler',
        autoSyncSubjectQuestions: false,
        isFlexibleSchedule: false,
        isUntimedDuration: false,
        eligibleStudentIds: ['std-1'],
        targetGradeLevels: ['XII'],
        targetClassIds: ['XII-1'],
        scheduledStart: '2026-03-15T08:00',
        scheduledEnd: '2026-03-15T10:00',
        durationMinutes: 90,
        token: 'MTK01',
        requireToken: true,
        shuffleQuestions: true,
        shuffleOptions: true,
        maxViolations: 3,
        violationAutoAction: 'lock',
        requireFullscreen: true,
        enableWebcamSnapshot: false,
        showResultToStudent: true,
        questionIds: [],
        status: 'aktif',
        createdBy: 'tch-1',
        createdByName: 'Ustadz Alkis Saputra',
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    examAttempts: [],
    remedialRecords: [
      {
        id: 'rem-1',
        no: '1',
        studentId: 'std-1',
        studentNis: '242510001',
        studentName: 'Ahmad Fauzan',
        classId: 'XII-1',
        subject: 'Matematika',
        score: 70,
        violation: '-',
        notes: 'Perlu remedial',
        inputMethod: 'manual',
        createdBy: 'Ustadz Alkis Saputra',
        createdByUserId: 'tch-1',
        createdAt: '2026-03-16T00:00:00.000Z',
      },
    ],
    remedialConfig: {
      defaultPassingGrade: 75,
      subjectPassingGrades: { Matematika: 78 },
      updatedAt: '2026-03-01T00:00:00.000Z',
      updatedBy: 'alkis',
    },
    announcements: [],
    organizations: [],
    letterhead: {
      yayasanName: 'YAYASAN AL ITTIHAD',
      schoolName: 'SMA IT AL ITTIHAD',
      motto: 'Alquran Akhlak Prestasi',
      npsn: '10404435',
      nss: '304096008035',
      accreditation: 'A',
      address: 'Pekanbaru',
      phone: '0761',
      email: 'info@alittihad.sch.id',
      website: 'https://alittihad.sch.id',
      headmasterName: 'Kepala Sekolah',
      headmasterNip: '1988',
      counselorName: 'BK',
      counselorNiy: '2012',
    },
    semesterRanks: [],
    studentAccounts: {},
    teacherAccounts: {},
    studentPortalConfig: {
      editableFields: ['parentPhone'],
      allowedStudentMenus: ['dashboard'],
    },
    teacherPortalConfig: {
      editableFields: ['phone'],
      allowedTeacherMenus: ['dashboard'],
    },
    users: [
      {
        id: 'usr-1',
        username: 'alkis',
        name: 'Alkis Saputra',
        role: 'super_admin',
        isAdmin: true,
        approvalStatus: 'approved',
      },
    ],
    uploads: [],
    studentPersonalAnnouncements: {},
  };
}

function makeEmptyFallbackData(): DatabaseBackupPayload['data'] {
  const sample = makeSampleBackupData();
  return {
    ...sample,
    students: [],
    teachers: [],
    schoolClasses: [],
    attendanceRecords: [],
    exams: [],
    remedialRecords: [],
    users: [],
  };
}

test('createFullDataJsonExportString & parseFullDataImportJson round-trip wrapped and raw payloads', () => {
  const sample = makeSampleBackupData();
  const { jsonString, payload, fileName } = createFullDataJsonExportString(sample, {
    schoolName: 'SMA IT AL ITTIHAD',
    exportedBy: 'Admin Uji',
  });

  assert.match(fileName, /^Semua_Data_SMA_IT_AL_ITTIHAD_\d{4}-\d{2}-\d{2}\.json$/);
  assert.equal(payload.counts.students, 1);

  const fallback = makeEmptyFallbackData();
  const parsedWrapped = parseFullDataImportJson(jsonString, fallback);
  assert.equal(parsedWrapped.summary.format, 'json');
  assert.equal(parsedWrapped.summary.studentsCount, 1);
  assert.equal(parsedWrapped.summary.teachersCount, 1);
  assert.equal(parsedWrapped.summary.attendanceCount, 1);
  assert.equal(parsedWrapped.summary.examsCount, 1);
  assert.equal(parsedWrapped.summary.remedialCount, 1);
  assert.equal(parsedWrapped.payload.data.students[0].name, 'Ahmad Fauzan');

  // Raw object without outer { data: ... } wrapper should also import cleanly
  const parsedRaw = parseFullDataImportJson(JSON.stringify(sample), fallback);
  assert.equal(parsedRaw.payload.data.teachers[0].name, 'Ustadz Alkis Saputra');
});

test('parseFullDataImportJson rejects malformed or unrecognized JSON', () => {
  const fallback = makeEmptyFallbackData();
  assert.throws(() => parseFullDataImportJson('{not-valid-json', fallback), /JSON tidak dapat dibaca/);
  assert.throws(() => parseFullDataImportJson(JSON.stringify({ hello: 'world' }), fallback), /struktur database/);
});

test('buildFullDataExcelWorkbook & parseFullDataImportExcelBuffer round-trip 18 DB_* sheets cleanly', () => {
  const sample = makeSampleBackupData();
  const { workbook, fileName, sheetsCount } = buildFullDataExcelWorkbook(sample, {
    schoolName: 'SMA IT AL ITTIHAD',
    syncedBy: 'Admin Uji',
  });

  assert.match(fileName, /^Semua_Data_SMA_IT_AL_ITTIHAD_\d{4}-\d{2}-\d{2}\.xlsx$/);
  assert.equal(sheetsCount, DB_SHEET_SPECS.length);
  assert.equal(workbook.SheetNames.length, DB_SHEET_SPECS.length);
  assert.ok(workbook.SheetNames.includes('DB_Siswa'));
  assert.ok(workbook.SheetNames.includes('DB_Presensi'));

  const written = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const imported = parseFullDataImportExcelBuffer(written, makeEmptyFallbackData(), {
    schoolName: 'SMA IT AL ITTIHAD',
    importedBy: 'Admin Import',
  });

  assert.equal(imported.summary.format, 'xlsx');
  assert.equal(imported.summary.studentsCount, 1);
  assert.equal(imported.summary.teachersCount, 1);
  assert.equal(imported.summary.attendanceCount, 1);
  assert.equal(imported.summary.examsCount, 1);
  assert.equal(imported.summary.remedialCount, 1);
  assert.equal(imported.payload.data.students[0].nis, '242510001');
  assert.equal(imported.payload.data.remedialRecords[0].score, 70);
});

test('parseFullDataImportExcelBuffer rejects Excel workbooks without DB_* sheets', () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([['Nama', 'Nilai'], ['Budi', 90]]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  assert.throws(
    () =>
      parseFullDataImportExcelBuffer(buf, makeEmptyFallbackData(), {
        schoolName: 'SMA IT AL ITTIHAD',
        importedBy: 'Tester',
      }),
    /tidak memiliki sheet DB_\*/
  );
});
