import test from 'node:test';
import assert from 'node:assert/strict';
import type { DatabaseBackupPayload } from './googleSheetsService';
import type { AdminPresenceAlert, AttendanceRecord, Student, User } from '../types';
import {
  clearDeltaForTabKeys,
  createEmptyLocalDelta,
  mergeBackupDataWithRemote,
  mergePresenceAlerts,
  recordDeltaBetweenBundles,
} from './syncMerge';

function makeStudent(id: string, name: string, classId = 'XII-1', photoUrl?: string): Student {
  return {
    id,
    nis: id.replace('std-', '2425'),
    nisn: `008${id}`,
    name,
    gender: 'L',
    classId,
    parentName: 'Wali Siswa',
    parentPhone: '081234567890',
    qrCodeData: id.replace('std-', '2425'),
    status: 'aktif',
    createdDate: '2026-01-01',
    photoUrl,
  };
}

function makeAttendance(
  id: string,
  studentId: string,
  status: AttendanceRecord['status'] = 'hadir',
  verifiedBy = 'Guru'
): AttendanceRecord {
  return {
    id,
    studentId,
    studentNis: '242501',
    studentName: `Siswa ${studentId}`,
    classId: 'XII-1',
    categoryId: 'cat-pagi',
    categoryName: 'Presensi Pagi',
    date: '2026-12-16',
    time: '07:05:00',
    status,
    method: 'manual',
    verifiedBy,
    notifiedParent: false,
  };
}

function makeBaseData(): DatabaseBackupPayload['data'] {
  return {
    students: [makeStudent('std-1', 'Ahmad Fauzan'), makeStudent('std-2', 'Budi Santoso')],
    teachers: [],
    schoolClasses: [],
    categories: [],
    attendanceRecords: [makeAttendance('att-1', 'std-1', 'hadir', 'Guru A')],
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
    studentPortalConfig: { editableFields: [], allowedStudentMenus: [] },
    teacherPortalConfig: { editableFields: [], allowedTeacherMenus: [] },
    users: [],
    uploads: [],
    studentPersonalAnnouncements: {},
  };
}

test('concurrent edits from two devices on the same tab merge without losing either record', () => {
  const t0 = makeBaseData();
  const deltaA = createEmptyLocalDelta();

  // Device A records attendance for std-2
  const localA: DatabaseBackupPayload['data'] = {
    ...t0,
    attendanceRecords: [makeAttendance('att-2', 'std-2', 'terlambat', 'Guru A'), ...t0.attendanceRecords],
  };
  recordDeltaBetweenBundles(deltaA, t0, localA);

  // Concurrently, Device B recorded attendance for std-3 and pushed to Google Sheets
  const remoteFromSheets: Partial<DatabaseBackupPayload['data']> = {
    attendanceRecords: [
      makeAttendance('att-3', 'std-3', 'izin', 'Guru B'),
      makeAttendance('att-1', 'std-1', 'hadir', 'Guru A'),
    ],
  };

  // Before Device A pushes, it pulls remoteFromSheets & merges with localA
  const merged = mergeBackupDataWithRemote({
    local: localA,
    remote: remoteFromSheets,
    tabKeys: ['ATTENDANCE'],
    dirtyTabKeys: new Set(['ATTENDANCE']),
    delta: deltaA,
  });

  const ids = merged.attendanceRecords.map((r) => r.id).sort();
  assert.deepEqual(ids, ['att-1', 'att-2', 'att-3']);
  assert.equal(merged.attendanceRecords.find((r) => r.id === 'att-2')?.verifiedBy, 'Guru A');
  assert.equal(merged.attendanceRecords.find((r) => r.id === 'att-3')?.verifiedBy, 'Guru B');
});

test('explicit local deletion stays deleted while preserving concurrent remote additions', () => {
  const t0 = makeBaseData();
  const deltaA = createEmptyLocalDelta();

  // Device A explicitly deletes std-2
  const localA: DatabaseBackupPayload['data'] = {
    ...t0,
    students: t0.students.filter((s) => s.id !== 'std-2'),
  };
  recordDeltaBetweenBundles(deltaA, t0, localA);

  // Concurrently, Device B added std-3 and pushed to Sheets (remote still has std-2)
  const remote: Partial<DatabaseBackupPayload['data']> = {
    students: [
      makeStudent('std-1', 'Ahmad Fauzan'),
      makeStudent('std-2', 'Budi Santoso'),
      makeStudent('std-3', 'Citra Dewi'),
    ],
  };

  const merged = mergeBackupDataWithRemote({
    local: localA,
    remote,
    tabKeys: ['STUDENTS'],
    dirtyTabKeys: new Set(['STUDENTS']),
    delta: deltaA,
  });

  assert.deepEqual(
    merged.students.map((s) => s.id),
    ['std-1', 'std-3']
  );

  // Clearing delta after push removes pending tombstones
  clearDeltaForTabKeys(deltaA, ['STUDENTS']);
  assert.equal(deltaA.deletedIds.students, undefined);
});

test('clean local tab accepts remote deletion and preserves local heavy data:image photo', () => {
  const basePhoto = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const local = makeBaseData();
  local.students = [
    makeStudent('std-1', 'Ahmad Fauzan', 'XII-1', basePhoto),
    makeStudent('std-2', 'Budi Santoso', 'XII-1'),
  ];

  // Remote Google Sheets stripped base64 photoUrl and admin deleted std-2
  const remote: Partial<DatabaseBackupPayload['data']> = {
    students: [makeStudent('std-1', 'Ahmad Fauzan Updated', 'XII-2', '')],
  };

  const merged = mergeBackupDataWithRemote({
    local,
    remote,
    tabKeys: ['STUDENTS'],
    dirtyTabKeys: new Set(),
    preserveLocalHeavyMedia: true,
  });

  assert.equal(merged.students.length, 1);
  assert.equal(merged.students[0].name, 'Ahmad Fauzan Updated');
  assert.equal(merged.students[0].classId, 'XII-2');
  assert.equal(merged.students[0].photoUrl, basePhoto);
});

test('merges multi-device activeSessions on admin and portal accounts cleanly', () => {
  const local = makeBaseData();
  const userLocal: User = {
    id: 'usr-1',
    username: 'guru1',
    name: 'Guru Satu',
    role: 'guru',
    activeSessions: {
      sess_A: {
        sessionId: 'sess_A',
        deviceLabel: 'Laptop Chrome',
        isActive: true,
        isSplitScreen: false,
        lastSeenAt: '2026-12-16T02:05:00.000Z',
      },
    },
  };
  const userRemote: User = {
    id: 'usr-1',
    username: 'guru1',
    name: 'Guru Satu',
    role: 'guru',
    activeSessions: {
      sess_B: {
        sessionId: 'sess_B',
        deviceLabel: 'HP Android',
        isActive: true,
        isSplitScreen: false,
        lastSeenAt: '2026-12-16T02:06:00.000Z',
      },
    },
  };
  local.users = [userLocal];

  const merged = mergeBackupDataWithRemote({
    local,
    remote: { users: [userRemote] },
    tabKeys: ['ADMIN_USERS'],
    dirtyTabKeys: new Set(),
  });

  const sessionIds = Object.keys(merged.users?.[0]?.activeSessions || {}).sort();
  assert.deepEqual(sessionIds, ['sess_A', 'sess_B']);
});

test('mergePresenceAlerts unions alerts by ID and keeps local read state', () => {
  const localAlerts: AdminPresenceAlert[] = [
    {
      id: 'alt-1',
      userId: 'u1',
      userName: 'Guru A',
      userRole: 'guru',
      type: 'pindah_tab',
      message: 'Pindah tab',
      createdAt: '2026-12-16T01:00:00.000Z',
      isRead: true,
    },
  ];
  const remoteAlerts: AdminPresenceAlert[] = [
    {
      id: 'alt-1',
      userId: 'u1',
      userName: 'Guru A',
      userRole: 'guru',
      type: 'pindah_tab',
      message: 'Pindah tab',
      createdAt: '2026-12-16T01:00:00.000Z',
      isRead: false,
    },
    {
      id: 'alt-2',
      userId: 'u2',
      userName: 'Guru B',
      userRole: 'walas',
      type: 'keluar_browser',
      message: 'Keluar browser',
      createdAt: '2026-12-16T02:00:00.000Z',
      isRead: false,
    },
  ];

  const merged = mergePresenceAlerts(localAlerts, remoteAlerts);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'alt-2');
  assert.equal(merged[1].isRead, true);
});
