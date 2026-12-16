import test from 'node:test';
import assert from 'node:assert/strict';
import type { DatabaseBackupPayload } from './googleSheetsService';
import { DB_SHEET_SPECS } from './googleSheetsDatabase';
import {
  inspectViaAppsScript,
  parseGvizResponseTextToRows,
  pullTablesViaAppsScript,
  pushTablesViaAppsScript,
  validateAppsScriptUrl,
} from './sheetsBridgeService';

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

test('validateAppsScriptUrl rejects empty, http://, non-Google domains, and /dev preview URLs', () => {
  assert.equal(validateAppsScriptUrl('').valid, false);
  assert.match(validateAppsScriptUrl('http://script.google.com/macros/s/abc/exec').reason || '', /HTTPS/);
  assert.match(validateAppsScriptUrl('https://evil.example.com/exec').reason || '', /tidak valid/);
  assert.match(
    validateAppsScriptUrl('https://script.google.com/macros/s/AKfycb123/dev').reason || '',
    /\/dev/
  );
  const ok = validateAppsScriptUrl('  https://script.google.com/macros/s/AKfycbValid123/exec  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedUrl, 'https://script.google.com/macros/s/AKfycbValid123/exec');
});

test('pushTablesViaAppsScript sends text/plain POST with requested or all 18 DB_* tabs', async () => {
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; contentType: string; body: Record<string, unknown> }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = (init?.headers || {}) as Record<string, string>;
    captured.push({
      url: String(input),
      contentType: headers['Content-Type'] || headers['content-type'] || '',
      body: JSON.parse(String(init?.body || '{}')) as Record<string, unknown>,
    });
    return new Response(JSON.stringify({ ok: true, updatedAt: '2026-03-20T00:00:00.000Z' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const url = 'https://script.google.com/macros/s/AKfycbMock/exec';
    const data = createMinimalData();

    const fullRes = await pushTablesViaAppsScript(url, 'SHEET_123', data, {
      schoolName: 'SMA IT AL ITTIHAD',
      syncedBy: 'Admin',
    });
    assert.equal(fullRes.syncedTabs, DB_SHEET_SPECS.length);
    assert.equal(fullRes.tabCounts.DB_Siswa, 1);
    assert.equal(captured[0].contentType, 'text/plain;charset=utf-8');
    assert.equal(captured[0].body.action, 'pushTables');
    assert.equal(captured[0].body.spreadsheetId, 'SHEET_123');
    assert.equal((captured[0].body.tabs as unknown[]).length, DB_SHEET_SPECS.length);

    const partialRes = await pushTablesViaAppsScript(url, 'SHEET_123', data, {
      schoolName: 'SMA IT AL ITTIHAD',
      syncedBy: 'Admin',
      onlyTabKeys: ['STUDENTS'],
    });
    assert.equal(partialRes.syncedTabs, 1);
    assert.deepEqual(partialRes.syncedTabNames, ['DB_Siswa']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseAppsScriptJsonResponse warns clearly when Google returns HTML sign-in page', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response('<!DOCTYPE html><html><title>Sign in - accounts.google.com/ServiceLogin</title></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    })) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        inspectViaAppsScript(
          'https://script.google.com/macros/s/AKfycbPrivate/exec',
          'SHEET_123'
        ),
      /Who has access: Anyone/
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('inspectViaAppsScript and pullTablesViaAppsScript parse server counts and rows', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    const req = JSON.parse(String(init?.body || '{}')) as { action?: string };
    if (req.action === 'inspect') {
      return new Response(
        JSON.stringify({
          ok: true,
          spreadsheetTitle: 'Database Sekolah Mock',
          counts: { DB_Siswa: 1, DB_Guru: 0 },
        }),
        { status: 200 }
      );
    }
    if (req.action === 'pullTables') {
      return new Response(
        JSON.stringify({
          ok: true,
          spreadsheetTitle: 'Database Sekolah Mock',
          tabs: {
            DB_Siswa: [
              [
                'ID', 'NIS', 'NISN', 'Nama_Lengkap', 'JK', 'Kelas', 'Nama_Orang_Tua', 'No_HP_Ortu',
                'Alamat', 'URL_Foto_Eksternal', 'QR_Code', 'Status', 'Tahun_Lulus', 'Catatan_Lulus',
                'Tanggal_Dibuat', 'Batch_Upload_ID',
              ],
              [
                'std-9', '242510009', '008999', 'Zaid Abdullah', 'L', 'XII-2', 'Pak Abdullah', '081111222',
                '', '', '242510009', 'aktif', '', '', '2026-01-01', '',
              ],
            ],
          },
        }),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify({ ok: false, error: 'Unknown' }), { status: 400 });
  }) as typeof fetch;

  try {
    const url = 'https://script.google.com/macros/s/AKfycbOk/exec';
    const inspection = await inspectViaAppsScript(url, 'SHEET_123');
    assert.equal(inspection.existingDbTabsCount, 2);
    assert.equal(inspection.totalRows, 1);

    const pulled = await pullTablesViaAppsScript(url, 'SHEET_123', createMinimalData(), {
      schoolName: 'SMA IT AL ITTIHAD',
      pulledBy: 'Tester',
    });
    assert.equal(pulled.pulledTabsCount, 1);
    assert.equal(pulled.payload.data.students[0].name, 'Zaid Abdullah');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('parseGvizResponseTextToRows converts Google Visualization JSONP response and rejects HTML', () => {
  assert.equal(parseGvizResponseTextToRows('<!DOCTYPE html><html>Sign in</html>'), null);
  assert.equal(
    parseGvizResponseTextToRows('/*O_o*/\ngoogle.visualization.Query.setResponse({"status":"error"});'),
    null
  );

  const validGviz = `/*O_o*/\ngoogle.visualization.Query.setResponse(${JSON.stringify({
    version: '0.6',
    status: 'ok',
    table: {
      cols: [
        { id: 'A', label: 'ID' },
        { id: 'B', label: 'Nama_Lengkap' },
      ],
      rows: [
        { c: [{ v: 'std-10' }, { v: 'Hasan Al-Banna' }] },
        { c: [{ v: 'std-11' }, null] },
      ],
    },
  })});`;

  const rows = parseGvizResponseTextToRows(validGviz);
  assert.ok(rows);
  assert.deepEqual(rows, [
    ['ID', 'Nama_Lengkap'],
    ['std-10', 'Hasan Al-Banna'],
    ['std-11', ''],
  ]);
});

