import test from 'node:test';
import assert from 'node:assert/strict';
import type { DatabaseBackupPayload } from './googleSheetsService';
import {
  buildPatchFromTabKeys,
  filterStaleTabKeys,
  getRequiredTabsForContext,
  pullTabsUnified,
} from './onDemandDatabase';

function createMinimalData(): DatabaseBackupPayload['data'] {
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
        qrCodeData: '242510001',
        status: 'aktif',
        createdDate: '2025-07-10',
      },
    ],
    teachers: [],
    schoolClasses: [],
    categories: [],
    attendanceRecords: [],
    examSubjects: [],
    examQuestions: [],
    exams: [],
    examAttempts: [],
    remedialRecords: [],
    remedialConfig: {
      defaultPassingGrade: 75,
      subjectPassingGrades: {},
      updatedAt: '2026-01-01T00:00:00.000Z',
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
      editableFields: [],
      allowedStudentMenus: [],
    },
    teacherPortalConfig: {
      editableFields: [],
      allowedTeacherMenus: [],
    },
    users: [],
    uploads: [],
    studentPersonalAnnouncements: {},
  };
}

test('getRequiredTabsForContext returns minimal tabs for startup vs specific modules', () => {
  const startupTabs = getRequiredTabsForContext('startup');
  assert.equal(startupTabs.includes('CONFIG'), true);
  assert.equal(startupTabs.includes('ADMIN_USERS'), true);
  assert.equal(startupTabs.includes('ATTENDANCE'), false);
  assert.equal(startupTabs.includes('EXAM_QUESTIONS'), false);

  const examTabs = getRequiredTabsForContext('ujian_soal');
  assert.equal(examTabs.includes('EXAM_QUESTIONS'), true);
  assert.equal(examTabs.includes('EXAM_SUBJECTS'), true);
  assert.equal(examTabs.includes('ATTENDANCE'), false);

  const dashboardTabs = getRequiredTabsForContext('dashboard');
  assert.equal(dashboardTabs.includes('ATTENDANCE'), true);
  assert.equal(dashboardTabs.includes('STUDENTS'), true);
});

test('filterStaleTabKeys filters out recently loaded tabs within TTL', () => {
  const now = 1_000_000;
  const loadedAt = {
    CONFIG: now - 10_000,
    ADMIN_USERS: now - 60_000,
  };
  const stale = filterStaleTabKeys(['CONFIG', 'ADMIN_USERS', 'STUDENTS', 'CONFIG'], loadedAt, now, 45_000);
  assert.deepEqual(stale, ['ADMIN_USERS', 'STUDENTS']);
});

test('buildPatchFromTabKeys builds minimal partial payload for only changed keys', () => {
  const data = createMinimalData();
  const patch = buildPatchFromTabKeys(data, ['STUDENTS']);
  assert.equal(Array.isArray(patch.students), true);
  assert.equal(patch.students?.length, 1);
  assert.equal('attendanceRecords' in patch, false);
  assert.equal('exams' in patch, false);
});

test('pullTabsUnified falls back to public Google Sheet gviz read and auto-discovers one-time Apps Script URL when unlinked', async () => {
  const originalFetch = globalThis.fetch;
  const requestedUrls: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    requestedUrls.push(url);

    if (url.includes('DB_Konfigurasi')) {
      return new Response(
        `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({
          status: 'ok',
          table: {
            cols: [{ label: 'Kunci_Konfigurasi' }, { label: 'Nilai_JSON' }, { label: 'Diperbarui_Pada' }],
            rows: [
              {
                c: [
                  { v: 'appsScriptBridge' },
                  { v: JSON.stringify({ appsScriptUrl: 'https://script.google.com/macros/s/AKfycbAutoDiscovered/exec' }) },
                  { v: '2026-04-01T00:00:00.000Z' },
                ],
              },
            ],
          },
        })});`,
        { status: 200 }
      );
    }

    return new Response(
      `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({
        status: 'ok',
        table: {
          cols: [{ label: 'ID' }, { label: 'NIS' }, { label: 'Nama_Lengkap' }],
          rows: [{ c: [{ v: 'std-2' }, { v: '242510002' }, { v: 'Bilal Bin Rabah' }] }],
        },
      })});`,
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const res = await pullTabsUnified('1Z3Nc21LTm3H90e8kpmnTcG2uGnzGbfXORMxdlwuGwPs', '', createMinimalData(), {
      schoolName: 'SMA IT AL ITTIHAD',
      pulledBy: 'Tester',
      onlyTabKeys: ['CONFIG', 'STUDENTS'],
    });

    assert.equal(requestedUrls.length, 2);
    assert.equal(
      res.discoveredAppsScriptUrl,
      'https://script.google.com/macros/s/AKfycbAutoDiscovered/exec'
    );
    assert.equal(res.payload.data.students[0].name, 'Bilal Bin Rabah');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('pullTabsUnified uses Apps Script directly when URL is already linked', async () => {
  const originalFetch = globalThis.fetch;
  const bodies: Array<{ tabNames?: string[] }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    assert.match(url, /^https:\/\/script\.google\.com\/macros\/s\/AKfycbLinked\/exec/);
    const parsed = JSON.parse(String(init?.body || '{}')) as { tabNames?: string[] };
    bodies.push(parsed);
    return new Response(
      JSON.stringify({
        ok: true,
        spreadsheetTitle: 'Sheet Linked',
        tabs: {
          DB_Kategori_Presensi: [
            ['ID', 'Nama_Kategori', 'Kode', 'Jam_Mulai', 'Jam_Selesai', 'Maks_Menit_Terlambat', 'Wajib', 'Urutan'],
            ['cat-1', 'Masuk Pagi', 'PAGI', '06:30', '07:15', '15', 'Ya', '1'],
          ],
        },
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    const res = await pullTabsUnified(
      'SHEET_ID',
      'https://script.google.com/macros/s/AKfycbLinked/exec',
      createMinimalData(),
      {
        schoolName: 'SMA IT AL ITTIHAD',
        pulledBy: 'Tester',
        onlyTabKeys: ['CATEGORIES'],
      }
    );

    assert.deepEqual(bodies[0].tabNames, ['DB_Kategori_Presensi']);
    assert.equal(res.payload.data.categories[0].name, 'Masuk Pagi');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
