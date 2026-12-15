import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSpreadsheetId,
  PRIMARY_GOOGLE_SHEET_ID,
  type DatabaseBackupPayload,
} from './googleSheetsService';
import {
  buildAllTabPayloads,
  computeSheetsTabSignatures,
  DB_SHEET_SPECS,
  DB_SHEET_TABS,
  mapSheetRowsByHeader,
  parseAllTabRowsToBackupPayload,
} from './googleSheetsDatabase';
import {
  generateAppsScriptBridgeCode,
  isValidAppsScriptUrl,
} from './sheetsBridgeService';

function createSampleData(): DatabaseBackupPayload['data'] {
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
        photoUrl: 'data:image/jpeg;base64,FAKESAMPLEBASE64PHOTO',
        qrCodeData: '242510001',
        status: 'aktif',
        createdDate: '2025-07-10',
      },
      {
        id: 'std-2',
        nis: '242510002',
        nisn: '0081234568',
        name: 'Siti Aisyah',
        gender: 'P',
        classId: 'XII-1',
        parentName: 'Ibu Aminah',
        parentPhone: '081298765432',
        photoUrl: 'https://cdn.example.org/aisyah.jpg',
        qrCodeData: '242510002',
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
        subjects: ['Matematika', 'Informatika'],
        position: 'Guru & Operator',
        assignedClassId: 'XII-1',
        phone: '081300001111',
        email: 'alkis@alittihad.sch.id',
        photoUrl: 'data:image/png;base64,FAKETEACHERIMG',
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
        notes: 'Kelas Unggulan',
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
        description: 'Presensi kedatangan siswa',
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
        parentNotifiedAt: '2026-03-10T06:58:05.000Z',
      },
    ],
    examSubjects: [
      {
        id: 'sub-mat',
        code: 'MAT',
        name: 'Matematika',
        description: 'Matematika Wajib XII',
        teacherUserIds: ['tch-1'],
        targetScope: 'kelas',
        gradeLevels: ['XII'],
        classIds: ['XII-1'],
        allowStudentSeeScore: true,
        createdAt: '2026-01-10T00:00:00.000Z',
      },
    ],
    examQuestions: [
      {
        id: 'exq-1',
        subject: 'Matematika',
        questionCategory: 'reguler',
        targetClassIds: ['XII-1'],
        topic: 'Turunan',
        difficulty: 'sedang',
        type: 'pg',
        prompt: 'Turunan pertama dari x^2 adalah ...',
        formulaNote: 'f(x) = x^2',
        imageUrl: 'data:image/jpeg;base64,FAKEQUESTIONIMG',
        options: ['x', '2x', 'x^2', '2'],
        correctAnswer: '2x',
        points: 10,
        explanation: 'pangkat turun dikali koefisien',
        createdBy: 'tch-1',
        createdAt: '2026-02-01T00:00:00.000Z',
      },
    ],
    exams: [
      {
        id: 'exm-1',
        title: 'PTS Matematika XII',
        subject: 'Matematika',
        examCategory: 'reguler',
        autoSyncSubjectQuestions: true,
        isFlexibleSchedule: false,
        isUntimedDuration: false,
        eligibleStudentIds: ['std-1', 'std-2'],
        remedialPassingGrade: 75,
        targetGradeLevels: ['XII'],
        targetClassIds: ['XII-1'],
        scheduledStart: '2026-03-15T08:00',
        scheduledEnd: '2026-03-15T10:00',
        durationMinutes: 90,
        token: 'MTK99',
        requireToken: true,
        shuffleQuestions: true,
        shuffleOptions: true,
        maxViolations: 3,
        violationAutoAction: 'lock',
        requireFullscreen: true,
        enableWebcamSnapshot: false,
        showResultToStudent: true,
        questionIds: ['exq-1'],
        status: 'aktif',
        createdBy: 'tch-1',
        createdByName: 'Ustadz Alkis Saputra',
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    examAttempts: [
      {
        id: 'exa-exm-1__std-1',
        examId: 'exm-1',
        studentId: 'std-1',
        studentNis: '242510001',
        studentName: 'Ahmad Fauzan',
        classId: 'XII-1',
        status: 'selesai',
        startedAt: '2026-03-15T08:01:00.000Z',
        submittedAt: '2026-03-15T08:45:00.000Z',
        extraTimeMinutes: 0,
        answers: { 'exq-1': '2x' },
        flaggedQuestionIds: [],
        manualScores: {},
        teacherNotes: {},
        autoScore: 10,
        manualScore: 0,
        totalScore: 10,
        maxPossibleScore: 10,
        finalGradePercent: 100,
        violationsCount: 0,
        totalAwaySeconds: 0,
        suspicionScore: 0,
        violations: [],
        activityLogs: [
          {
            id: 'act-1',
            timestamp: '2026-03-15T08:45:00.000Z',
            actor: 'siswa',
            action: 'submit',
            detail: 'Selesai',
          },
        ],
        lastWebcamSnapshotDataUrl: 'data:image/jpeg;base64,FAKEWEBCAMSNAP',
        updatedAt: '2026-03-15T08:45:00.000Z',
      },
    ],
    remedialRecords: [
      {
        id: 'rem-1',
        no: '1',
        studentId: 'std-2',
        studentNis: '242510002',
        studentName: 'Siti Aisyah',
        classId: 'XII-1',
        subject: 'Matematika',
        score: 72,
        violation: '-',
        notes: 'Kurang 3 poin KKM',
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
    announcements: [
      {
        id: 'ann-1',
        title: 'Pengumuman PTS',
        content: 'Ujian dimulai pukul 07.30 WIB.',
        category: 'pengumuman',
        priority: 'penting',
        isPinned: true,
        authorUsername: 'alkis',
        authorName: 'Alkis Saputra',
        authorRole: 'super_admin',
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ],
    organizations: [
      {
        id: 'org-osis',
        name: 'OSIS SMA IT AL ITTIHAD',
        description: 'Pengurus OSIS',
        memberStudentIds: ['std-1'],
        meetings: [],
        createdAt: '2025-07-15',
      },
    ],
    letterhead: {
      yayasanName: 'YAYASAN AL ITTIHAD PEKANBARU',
      schoolName: 'SMA IT AL ITTIHAD',
      motto: 'Berakhlak Mulia dan Berprestasi',
      npsn: '10400001',
      nss: '302096001001',
      accreditation: 'Terakreditasi A',
      address: 'Jl. Rumbai',
      phone: '0761-000000',
      email: 'info@alittihad.sch.id',
      website: 'https://alittihad.sch.id',
      headmasterName: 'Kepala Sekolah',
      headmasterNip: '19700101',
      counselorName: 'Guru BK',
      counselorNiy: '19800101',
      customLogoUrl: 'data:image/png;base64,FAKELOCALLOGO',
    },
    semesterRanks: [
      {
        id: '2025/2026__Ganjil__std-1',
        periodKey: '2025/2026__Ganjil',
        academicYear: '2025/2026',
        semester: 'Ganjil',
        studentId: 'std-1',
        studentNis: '242510001',
        studentName: 'Ahmad Fauzan',
        classId: 'XII-1',
        gradeLevel: 'XII',
        rankKelas: 1,
        rankAngkatan: 3,
        notes: 'Pertahankan',
        updatedAt: '2026-01-05T00:00:00.000Z',
        updatedBy: 'Alkis',
        updatedByRole: 'super_admin',
      },
    ],
    studentAccounts: {
      'std-1': {
        id: 'std-1',
        studentId: 'std-1',
        passwordHash: 'hash-stu-1',
        isCustomPassword: true,
        allowedMenus: ['dashboard', 'profile'],
        lastLoginAt: '2026-03-10T07:00:00.000Z',
        lastSeenAt: '2026-03-10T07:05:00.000Z',
        isOnline: true,
        updatedAt: '2026-03-10T07:00:00.000Z',
      },
    },
    teacherAccounts: {
      'tch-1': {
        id: 'tch-1',
        teacherId: 'tch-1',
        passwordHash: 'hash-tch-1',
        isCustomPassword: false,
        allowedMenus: ['dashboard', 'exam'],
        lastLoginAt: '2026-03-10T06:50:00.000Z',
        lastSeenAt: '2026-03-10T07:05:00.000Z',
        isOnline: true,
        updatedAt: '2026-03-10T06:50:00.000Z',
      },
    },
    studentPortalConfig: {
      editableFields: ['parentPhone', 'address'],
      allowedStudentMenus: ['dashboard', 'profile', 'exam'],
      globalAnnouncementContent: 'Jaga kedisiplinan sholat.',
      globalAnnouncementUpdatedAt: '2026-03-01T00:00:00.000Z',
    },
    teacherPortalConfig: {
      editableFields: ['phone', 'email'],
      allowedTeacherMenus: ['dashboard', 'exam', 'remedial'],
    },
    users: [
      {
        id: 'usr-1',
        username: 'alkis',
        name: 'Alkis Saputra',
        role: 'super_admin',
        isAdmin: true,
        approvalStatus: 'approved',
        allowedMenus: ['dashboard', 'database'],
        passwordHash: 'admin-hash-xyz',
        email: 'alkis.saputra48@guru.sma.belajar.id',
        createdAt: '2025-07-01',
        isOnline: true,
        lastSeenAt: '2026-03-10T07:05:00.000Z',
      },
    ],
    uploads: [
      {
        id: 'upl-1',
        title: 'Impor Siswa XII-1',
        fileName: 'siswa_xii_1.xlsx',
        dataType: 'students',
        recordCount: 2,
        targetIds: ['std-1', 'std-2'],
        uploadedBy: 'alkis',
        uploadedByName: 'Alkis Saputra',
        uploadedAt: '2025-07-10T00:00:00.000Z',
      },
    ],
    studentPersonalAnnouncements: {
      'std-1': {
        id: 'std-1',
        studentId: 'std-1',
        studentNis: '242510001',
        studentName: 'Ahmad Fauzan',
        classId: 'XII-1',
        title: 'Pesan Wali Kelas',
        content: 'Tingkatkan hafalan juz 30.',
        updatedAt: '2026-03-05T00:00:00.000Z',
        updatedBy: 'Alkis Saputra',
      },
    },
    menuOrderConfig: {
      menuOrder: ['dashboard', 'scanner', 'students'],
      updatedAt: '2026-03-01T00:00:00.000Z',
      updatedBy: 'alkis',
    },
  };
}

test('extractSpreadsheetId parses full Google Sheets URL and raw IDs cleanly', () => {
  assert.equal(
    extractSpreadsheetId(
      'https://docs.google.com/spreadsheets/d/1Z3Nc21LTm3H90e8kpmnTcG2uGnzGbfXORMxdlwuGwPs/edit?gid=0#gid=0'
    ),
    PRIMARY_GOOGLE_SHEET_ID
  );
  assert.equal(
    extractSpreadsheetId(`  ${PRIMARY_GOOGLE_SHEET_ID}  `),
    PRIMARY_GOOGLE_SHEET_ID
  );
  assert.equal(extractSpreadsheetId(''), '');
});

test('isValidAppsScriptUrl validates script.google.com Web App endpoints and generates Code.gs', () => {
  assert.equal(
    isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycbxTest123/exec'),
    true
  );
  assert.equal(
    isValidAppsScriptUrl('https://script.googleusercontent.com/macros/echo?user=123'),
    true
  );
  assert.equal(isValidAppsScriptUrl('http://script.google.com/macros/s/abc/exec'), false);
  assert.equal(isValidAppsScriptUrl('https://example.com/webhook'), false);
  assert.equal(isValidAppsScriptUrl(''), false);

  const code = generateAppsScriptBridgeCode(PRIMARY_GOOGLE_SHEET_ID);
  assert.match(code, new RegExp(`DEFAULT_SHEET_ID = '${PRIMARY_GOOGLE_SHEET_ID}'`));
  assert.match(code, /function doPost\(e\)/);
  assert.match(code, /action === 'pushTables'/);
  assert.match(code, /action === 'pullTables'/);
});

test('buildAllTabPayloads -> parseAllTabRowsToBackupPayload round-trips all 18 DB_* tables and preserves local media', () => {
  const sample = createSampleData();
  const payloads = buildAllTabPayloads(sample, {
    schoolName: 'SMA IT AL ITTIHAD',
    syncedBy: 'alkis',
  });

  assert.equal(payloads.length, DB_SHEET_SPECS.length);
  assert.equal(payloads.length, 18);

  // Base64 images must be excluded from Google Sheets cells while external https:// photo URLs remain
  const studentPayload = payloads.find((p) => p.key === 'STUDENTS')!;
  assert.equal(studentPayload.rows[1][9], ''); // std-1 data:image stripped
  assert.equal(studentPayload.rows[2][9], 'https://cdn.example.org/aisyah.jpg'); // std-2 external URL kept

  const tabRowsMap = new Map<string, Array<Record<string, string>>>();
  const existingSet = new Set<string>();
  for (const tab of payloads) {
    existingSet.add(tab.tabName);
    tabRowsMap.set(tab.tabName, mapSheetRowsByHeader(tab.rows));
  }

  const parsed = parseAllTabRowsToBackupPayload(tabRowsMap, existingSet, sample, {
    schoolName: 'SMA IT AL ITTIHAD',
    pulledBy: 'alkis',
  });

  assert.equal(parsed.pulledTabsCount, 18);
  assert.equal(parsed.tabCounts[DB_SHEET_TABS.STUDENTS], 2);
  assert.equal(parsed.payload.data.students[0].name, 'Ahmad Fauzan');
  // Preserves local base64 media fallback automatically on pull
  assert.equal(parsed.payload.data.students[0].photoUrl, 'data:image/jpeg;base64,FAKESAMPLEBASE64PHOTO');
  assert.equal(parsed.payload.data.students[1].photoUrl, 'https://cdn.example.org/aisyah.jpg');
  assert.equal(parsed.payload.data.teachers[0].photoUrl, 'data:image/png;base64,FAKETEACHERIMG');
  assert.equal(parsed.payload.data.examQuestions[0].imageUrl, 'data:image/jpeg;base64,FAKEQUESTIONIMG');
  assert.equal(parsed.payload.data.examAttempts[0].lastWebcamSnapshotDataUrl, 'data:image/jpeg;base64,FAKEWEBCAMSNAP');
  assert.equal(parsed.payload.data.letterhead.customLogoUrl, 'data:image/png;base64,FAKELOCALLOGO');

  // Relational/numeric/boolean fields round-trip cleanly
  assert.equal(parsed.payload.data.attendanceRecords[0].notifiedParent, true);
  assert.equal(parsed.payload.data.exams[0].remedialPassingGrade, 75);
  assert.equal(parsed.payload.data.examAttempts[0].finalGradePercent, 100);
  assert.equal(parsed.payload.data.remedialConfig.subjectPassingGrades?.Matematika, 78);
  assert.equal(parsed.payload.data.semesterRanks[0].rankKelas, 1);
  assert.equal(parsed.payload.data.semesterRanks[0].rankAngkatan, 3);
  assert.equal(parsed.payload.data.studentAccounts['std-1'].isCustomPassword, true);
  assert.equal(parsed.payload.data.teacherAccounts['tch-1'].passwordHash, 'hash-tch-1');
  assert.equal(parsed.payload.data.studentPersonalAnnouncements?.['std-1'].title, 'Pesan Wali Kelas');
  assert.deepEqual(parsed.payload.data.menuOrderConfig?.menuOrder, ['dashboard', 'scanner', 'students']);
});

test('computeSheetsTabSignatures ignores transient presence/media fields and detects real text mutations per tab', () => {
  const base = createSampleData();
  const baseSig = computeSheetsTabSignatures(base);

  // Ephemeral heartbeat/webcam changes must produce identical signatures
  const ephemeralUpdate: DatabaseBackupPayload['data'] = {
    ...base,
    students: base.students.map((s, idx) =>
      idx === 0 ? { ...s, photoUrl: 'data:image/png;base64,NEWLOCALPHOTO' } : s
    ),
    examAttempts: base.examAttempts.map((a) => ({
      ...a,
      lastWebcamSnapshotDataUrl: 'data:image/jpeg;base64,NEWWEBCAMFRAME',
    })),
    users: (base.users || []).map((u) => ({
      ...u,
      isOnline: false,
      lastSeenAt: '2026-12-15T00:00:00.000Z',
    })),
    studentAccounts: {
      'std-1': {
        ...base.studentAccounts['std-1'],
        isOnline: false,
        lastSeenAt: '2026-12-15T00:00:00.000Z',
      },
    },
  };

  const ephemeralSig = computeSheetsTabSignatures(ephemeralUpdate);
  assert.deepEqual(ephemeralSig, baseSig);

  // Changing student name must change ONLY STUDENTS signature
  const editedStudent: DatabaseBackupPayload['data'] = {
    ...base,
    students: base.students.map((s, idx) =>
      idx === 0 ? { ...s, name: 'Ahmad Fauzan Al-Hafidz' } : s
    ),
  };
  const editedSig = computeSheetsTabSignatures(editedStudent);
  assert.notEqual(editedSig.STUDENTS, baseSig.STUDENTS);
  assert.equal(editedSig.ATTENDANCE, baseSig.ATTENDANCE);
  assert.equal(editedSig.TEACHERS, baseSig.TEACHERS);
});
