import {
  AdminPresenceAlert,
  AttendanceCategory,
  AttendanceRecord,
  ExamAttempt,
  ExamConfig,
  ExamQuestion,
  ExamSubject,
  LetterheadConfig,
  NotificationLog,
  RemedialConfig,
  RemedialRecord,
  SchoolClass,
  SemesterRankRecord,
  SharedAnnouncement,
  SharedUploadBatch,
  Student,
  StudentAccountRecord,
  StudentOrganization,
  StudentPersonalAnnouncement,
  StudentPortalConfig,
  Teacher,
  TeacherAccountRecord,
  TeacherPortalConfig,
  User,
} from '../types';
import { getLocalDateStr } from '../utils/dateUtils';

const STORAGE_KEYS = {
  USERS: 'alittihad_users',
  STUDENTS: 'alittihad_students_v2',
  TEACHERS: 'alittihad_teachers_v1',
  CLASSES: 'alittihad_classes_v1',
  CATEGORIES: 'alittihad_categories_v2',
  ATTENDANCE: 'alittihad_attendance_v2',
  UPLOADS: 'alittihad_uploads_v1',
  ANNOUNCEMENTS: 'alittihad_announcements_v1',
  ORGANIZATIONS: 'alittihad_organizations_v1',
  STUDENT_ACCOUNTS: 'alittihad_student_accounts_v1',
  STUDENT_PORTAL_CONFIG: 'alittihad_student_portal_cfg_v1',
  STUDENT_PERSONAL_ANNOUNCEMENTS: 'alittihad_student_personal_ann_v1',
  EXAM_SUBJECTS: 'alittihad_exam_subjects_v1',
  EXAM_QUESTIONS: 'alittihad_exam_questions_v1',
  EXAMS: 'alittihad_exams_v1',
  EXAM_ATTEMPTS: 'alittihad_exam_attempts_v1',
  SEMESTER_RANKS: 'alittihad_semester_ranks_v1',
  TEACHER_ACCOUNTS: 'alittihad_teacher_accounts_v1',
  TEACHER_PORTAL_CONFIG: 'alittihad_teacher_portal_cfg_v1',
  REMEDIAL_RECORDS: 'alittihad_remedial_records_v1',
  REMEDIAL_CONFIG: 'alittihad_remedial_cfg_v1',
  PRESENCE_ALERTS: 'alittihad_presence_alerts_v1',
  NOTIFICATIONS: 'alittihad_notifications',
  LETTERHEAD: 'alittihad_letterhead_config',
};

function safeGetItem(key: string): string | null {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(key)
      : null;
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or security restrictions
  }
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function readJsonArray<T>(key: string): T[] | null {
  const saved = safeGetItem(key);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function readJsonObject<T extends object>(key: string): T | null {
  const saved = safeGetItem(key);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as T) : null;
  } catch {
    return null;
  }
}

// Default Kop Surat & Logo Config
export const DEFAULT_LETTERHEAD: LetterheadConfig = {
  yayasanName: 'YAYASAN KESATUAN PENDIDIKAN ISLAM AL ITTIHAD',
  schoolName: 'SMA IT AL ITTIHAD',
  motto: 'Alquran Akhlak Prestasi',
  npsn: '10404435',
  nss: '304096008035',
  accreditation: 'A (Unggul)',
  address: 'Kompleks Chevron Rumbai, Lembah Damai, Rumbai Pesisir, Pekanbaru, Riau 28265',
  phone: '(0761) 51522',
  email: 'info@alittihad.sch.id',
  website: 'www.smaitalittihad.sch.id',
  headmasterName: 'Alkis Saputra, S.Pd., M.Kom.',
  headmasterNip: 'NIP. 19880530 201101 1 008',
  counselorName: 'Ustadz Ahmad Fauzi, Lc.',
  counselorNiy: 'NIY. 201208 1 042',
  customLogoUrl: '',
};

const PRIMARY_ADMIN_PASSWORD_HASH = '1485345f298cbc9e7381a18f4d08710fd30e67da5f0613d713ad97d87d2a1f46';
const DEFAULT_ADMIN_PASSWORD_HASH = 'db98f7846a09347ab0d42fa211d80c6afb925b74b25914a6473c15923b57d00d';

// Initial default user accounts (only admin-enabled accounts may sign into the portal)
export const DEFAULT_USERS: User[] = [
  {
    id: 'user-alkis',
    username: 'alkis',
    name: 'Alkis Saputra, S.Pd., M.Kom.',
    role: 'super_admin',
    isAdmin: true,
    passwordHash: PRIMARY_ADMIN_PASSWORD_HASH,
    email: 'alkis.saputra48@guru.sma.belajar.id',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    createdAt: '2024-07-15',
  },
  {
    id: 'user-guru1',
    username: 'ustadz_fauzi',
    name: 'Ustadz Ahmad Fauzi, Lc.',
    role: 'guru',
    isAdmin: false,
    passwordHash: DEFAULT_ADMIN_PASSWORD_HASH,
    email: 'ahmad.fauzi@alittihad.sch.id',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    createdAt: '2024-07-15',
  },
  {
    id: 'user-tu1',
    username: 'bu_marwah',
    name: 'Siti Marwah, S.E. (Tata Usaha)',
    role: 'staf_tu',
    isAdmin: false,
    passwordHash: DEFAULT_ADMIN_PASSWORD_HASH,
    email: 'tatausaha@alittihad.sch.id',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    createdAt: '2024-07-15',
  },
];

// Initial Attendance Categories for SMA IT AL ITTIHAD
export const DEFAULT_CATEGORIES: AttendanceCategory[] = [
  {
    id: 'cat-pagi',
    name: 'Presensi Pagi (Masuk Sekolah)',
    code: 'PAGI',
    startTime: '06:45',
    endTime: '07:30',
    lateToleranceMinutes: 0,
    activeDays: [1, 2, 3, 4, 5],
    isRequired: true,
    type: 'akademik',
    description: 'Penyambutan siswa 5S dan pembacaan Al-Ma’tsurat pagi.',
    isActive: true,
  },
  {
    id: 'cat-dzuhur',
    name: 'Sholat Dzuhur Berjamaah',
    code: 'DZUHUR',
    startTime: '11:45',
    endTime: '12:45',
    lateToleranceMinutes: 0,
    activeDays: [1, 2, 3, 4, 5],
    isRequired: true,
    type: 'ibadah',
    description: 'Sholat fardhu berjamaah di Masjid Al Ittihad dan kultum adab.',
    isActive: true,
  },
  {
    id: 'cat-ashar',
    name: 'Sholat Ashar Berjamaah',
    code: 'ASHAR',
    startTime: '15:15',
    endTime: '15:45',
    lateToleranceMinutes: 0,
    activeDays: [1, 2, 3, 4, 5],
    isRequired: true,
    type: 'ibadah',
    description: 'Sholat Ashar berjamaah sebelum kepulangan atau ekstrakurikuler.',
    isActive: true,
  },
  {
    id: 'cat-tahfidz',
    name: 'Halaqah Tahfidzul Qur’an',
    code: 'TAHFIDZ',
    startTime: '07:30',
    endTime: '08:30',
    lateToleranceMinutes: 0,
    activeDays: [1, 2, 3, 4],
    isRequired: true,
    type: 'akademik',
    description: 'Setoran hafalan ziyadah dan muraja’ah juz Al-Qur’an pilihan.',
    isActive: true,
  },
  {
    id: 'cat-pulang',
    name: 'Presensi Kepulangan Santri',
    code: 'PULANG',
    startTime: '15:45',
    endTime: '17:00',
    lateToleranceMinutes: 0,
    activeDays: [1, 2, 3, 4, 5],
    isRequired: false,
    type: 'akademik',
    description: 'Tap out siswa saat dijemput orang tua / boarding check-in.',
    isActive: true,
  },
  {
    id: 'cat-ekskul',
    name: 'Ekstrakurikuler (SIT / Robotik / Futsal / Panahan)',
    code: 'EKSKUL',
    startTime: '16:00',
    endTime: '17:30',
    lateToleranceMinutes: 0,
    activeDays: [3, 5],
    isRequired: false,
    type: 'ekstrakurikuler',
    description: 'Pramuka Sekolah Islam Terpadu, Robotik, Panahan, dan English Club.',
    isActive: true,
  },
];

export const DEFAULT_ORGANIZATIONS: StudentOrganization[] = [
  {
    id: 'org-osis',
    name: 'OSIS',
    description: 'Organisasi Siswa Intra Sekolah SMA IT AL ITTIHAD',
    memberStudentIds: [],
    createdAt: getLocalDateStr(),
  },
];

export const DEFAULT_STUDENT_PORTAL_CONFIG: StudentPortalConfig = {
  editableFields: [],
};

export const DEFAULT_TEACHER_PORTAL_CONFIG: TeacherPortalConfig = {
  editableFields: [],
};

export const DEFAULT_REMEDIAL_CONFIG: RemedialConfig = {
  defaultPassingGrade: 75,
  subjectPassingGrades: {},
};

// Exact list of 29 students for Kelas XII 1 requested by user
const RAW_XII_1_DATA = [
  { name: "ABID SYAF'IUL HIDAYAT", nis: '242510002' },
  { name: 'ABIYYU RACHMAN FACHSAN', nis: '242510003' },
  { name: 'ADIB ZADA', nis: '242510005' },
  { name: 'AHZA WIZARSYA PRIYAMA', nis: '242510008' },
  { name: 'AKHYAR RASYID WIBOWO', nis: '242510009' },
  { name: 'ALIF ZHAFRAN FARID', nis: '242510012' },
  { name: 'ASYROF ALHATIM', nis: '242510021' },
  { name: 'DAFFA ARKANA IBNI', nis: '242510029' },
  { name: "DHIYA' ABD. RAHMAN EL FAIZ", nis: '242510031' },
  { name: 'ERLAND ARYASATYA RACHMAN HARAHAP', nis: '242510035' },
  { name: 'FADHIL AL ANSORI', nis: '242510037' },
  { name: 'FARRAS AHMAD FAIZ', nis: '242510043' },
  { name: 'HANIF ABDURRAHMAN', nis: '242510051' },
  { name: 'HELMI MUSTAFA ALI', nis: '242510052' },
  { name: 'KEANDRE NAUFAL ADIWITYA', nis: '242510054' },
  { name: 'M. FATHI ALVARO', nis: '242510061' },
  { name: 'MOHAMMAD ROFIQ AL QOWIYY', nis: '242510066' },
  { name: 'MUHAMMAD ANAS FIHIFDZILLAH', nis: '242510069' },
  { name: 'MUHAMMAD RAYYAN ATHAILLAH', nis: '242510073' },
  { name: 'MUHAMMAD SETYA ADINATA', nis: '242510074' },
  { name: 'MUHAMMAD ZUHDI FAYYADH', nis: '242510075' },
  { name: 'NAWABIL ALNAZURA', nis: '242510083' },
  { name: 'RANU HANDIKA', nis: '242510091' },
  { name: 'RAZIB ARYAFITRAH', nis: '242510093' },
  { name: 'RAZIN ZHAFRAN KHAIRY', nis: '242510094' },
  { name: 'SYATHIR ATHALLAH ALVIS', nis: '242510102' },
  { name: 'THAQIF ALIY SULTHAN NANOS', nis: '242510107' },
  { name: 'M. RAFA GHAISAN PRAYOGA', nis: '242510113' },
  { name: 'FADHLI AKBAR CHANDRA', nis: '242510118' },
];

export const STUDENTS_XII_1: Student[] = RAW_XII_1_DATA.map((item, idx) => {
  const padNis = item.nis;
  const nisn = `007${padNis.slice(2)}`;
  return {
    id: `std-xii1-${padNis}`,
    nis: padNis,
    nisn,
    name: item.name,
    gender: 'L',
    classId: 'XII 1',
    parentName: `Wali dari ${item.name.split(' ')[0]}`,
    parentPhone: `0812${String(70000000 + idx * 11111).slice(0, 8)}`,
    address: 'Pekanbaru, Riau',
    qrCodeData: padNis,
    status: 'aktif',
    createdDate: '2024-07-15',
  };
});

export const StorageService = {
  getUsers(): User[] {
    const saved = safeGetItem(STORAGE_KEYS.USERS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((u: User) =>
            (u.id === 'user-alkis' ||
              u.email?.toLowerCase() === 'alkis.saputra48@guru.sma.belajar.id') &&
            u.passwordHash === DEFAULT_ADMIN_PASSWORD_HASH
              ? { ...u, passwordHash: PRIMARY_ADMIN_PASSWORD_HASH }
              : u
          );
        }
      } catch {
        // fallback
      }
    }
    safeSetItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
    return DEFAULT_USERS;
  },

  saveUsers(users: User[]) {
    safeSetItem(STORAGE_KEYS.USERS, JSON.stringify(users));
  },

  getCategories(): AttendanceCategory[] {
    const saved = safeGetItem(STORAGE_KEYS.CATEGORIES);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fallback
      }
    }
    safeSetItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
    return DEFAULT_CATEGORIES;
  },

  saveCategories(categories: AttendanceCategory[]) {
    safeSetItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(categories));
  },

  getStudents(): Student[] {
    const saved = safeGetItem(STORAGE_KEYS.STUDENTS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fallback
      }
    }
    safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(STUDENTS_XII_1));
    return STUDENTS_XII_1;
  },

  saveStudents(students: Student[]) {
    safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(students));
  },

  getTeachers(): Teacher[] {
    return readJsonArray<Teacher>(STORAGE_KEYS.TEACHERS) || [];
  },

  saveTeachers(teachers: Teacher[]) {
    safeSetItem(STORAGE_KEYS.TEACHERS, JSON.stringify(teachers));
  },

  getSchoolClasses(): SchoolClass[] {
    return readJsonArray<SchoolClass>(STORAGE_KEYS.CLASSES) || [];
  },

  saveSchoolClasses(classes: SchoolClass[]) {
    safeSetItem(STORAGE_KEYS.CLASSES, JSON.stringify(classes));
  },

  getAttendance(): AttendanceRecord[] {
    return readJsonArray<AttendanceRecord>(STORAGE_KEYS.ATTENDANCE) || [];
  },

  saveAttendance(attendance: AttendanceRecord[]) {
    safeSetItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(attendance));
  },

  getUploads(): SharedUploadBatch[] {
    return readJsonArray<SharedUploadBatch>(STORAGE_KEYS.UPLOADS) || [];
  },

  saveUploads(uploads: SharedUploadBatch[]) {
    safeSetItem(STORAGE_KEYS.UPLOADS, JSON.stringify(uploads));
  },

  getAnnouncements(): SharedAnnouncement[] {
    return readJsonArray<SharedAnnouncement>(STORAGE_KEYS.ANNOUNCEMENTS) || [];
  },

  saveAnnouncements(announcements: SharedAnnouncement[]) {
    safeSetItem(STORAGE_KEYS.ANNOUNCEMENTS, JSON.stringify(announcements));
  },

  getOrganizations(): StudentOrganization[] {
    const parsed = readJsonArray<StudentOrganization>(STORAGE_KEYS.ORGANIZATIONS);
    if (parsed && parsed.length > 0) return parsed;
    safeSetItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(DEFAULT_ORGANIZATIONS));
    return DEFAULT_ORGANIZATIONS;
  },

  saveOrganizations(orgs: StudentOrganization[]) {
    safeSetItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(orgs));
  },

  getStudentAccounts(): Record<string, StudentAccountRecord> {
    return readJsonObject<Record<string, StudentAccountRecord>>(STORAGE_KEYS.STUDENT_ACCOUNTS) || {};
  },

  saveStudentAccounts(accounts: Record<string, StudentAccountRecord>) {
    safeSetItem(STORAGE_KEYS.STUDENT_ACCOUNTS, JSON.stringify(accounts));
  },

  getStudentPortalConfig(): StudentPortalConfig {
    return (
      readJsonObject<StudentPortalConfig>(STORAGE_KEYS.STUDENT_PORTAL_CONFIG) ||
      DEFAULT_STUDENT_PORTAL_CONFIG
    );
  },

  saveStudentPortalConfig(config: StudentPortalConfig) {
    safeSetItem(STORAGE_KEYS.STUDENT_PORTAL_CONFIG, JSON.stringify(config));
  },

  getStudentPersonalAnnouncements(): Record<string, StudentPersonalAnnouncement> {
    return (
      readJsonObject<Record<string, StudentPersonalAnnouncement>>(
        STORAGE_KEYS.STUDENT_PERSONAL_ANNOUNCEMENTS
      ) || {}
    );
  },

  saveStudentPersonalAnnouncements(items: Record<string, StudentPersonalAnnouncement>) {
    safeSetItem(STORAGE_KEYS.STUDENT_PERSONAL_ANNOUNCEMENTS, JSON.stringify(items));
  },

  getExamSubjects(): ExamSubject[] {
    return readJsonArray<ExamSubject>(STORAGE_KEYS.EXAM_SUBJECTS) || [];
  },

  saveExamSubjects(subjects: ExamSubject[]) {
    safeSetItem(STORAGE_KEYS.EXAM_SUBJECTS, JSON.stringify(subjects));
  },

  getExamQuestions(): ExamQuestion[] {
    return readJsonArray<ExamQuestion>(STORAGE_KEYS.EXAM_QUESTIONS) || [];
  },

  saveExamQuestions(questions: ExamQuestion[]) {
    safeSetItem(STORAGE_KEYS.EXAM_QUESTIONS, JSON.stringify(questions));
  },

  getExams(): ExamConfig[] {
    return readJsonArray<ExamConfig>(STORAGE_KEYS.EXAMS) || [];
  },

  saveExams(exams: ExamConfig[]) {
    safeSetItem(STORAGE_KEYS.EXAMS, JSON.stringify(exams));
  },

  getExamAttempts(): ExamAttempt[] {
    return readJsonArray<ExamAttempt>(STORAGE_KEYS.EXAM_ATTEMPTS) || [];
  },

  saveExamAttempts(attempts: ExamAttempt[]) {
    safeSetItem(STORAGE_KEYS.EXAM_ATTEMPTS, JSON.stringify(attempts));
  },

  getSemesterRanks(): SemesterRankRecord[] {
    return readJsonArray<SemesterRankRecord>(STORAGE_KEYS.SEMESTER_RANKS) || [];
  },

  saveSemesterRanks(ranks: SemesterRankRecord[]) {
    safeSetItem(STORAGE_KEYS.SEMESTER_RANKS, JSON.stringify(ranks));
  },

  getTeacherAccounts(): Record<string, TeacherAccountRecord> {
    return readJsonObject<Record<string, TeacherAccountRecord>>(STORAGE_KEYS.TEACHER_ACCOUNTS) || {};
  },

  saveTeacherAccounts(accounts: Record<string, TeacherAccountRecord>) {
    safeSetItem(STORAGE_KEYS.TEACHER_ACCOUNTS, JSON.stringify(accounts));
  },

  getTeacherPortalConfig(): TeacherPortalConfig {
    return (
      readJsonObject<TeacherPortalConfig>(STORAGE_KEYS.TEACHER_PORTAL_CONFIG) ||
      DEFAULT_TEACHER_PORTAL_CONFIG
    );
  },

  saveTeacherPortalConfig(config: TeacherPortalConfig) {
    safeSetItem(STORAGE_KEYS.TEACHER_PORTAL_CONFIG, JSON.stringify(config));
  },

  getRemedialRecords(): RemedialRecord[] {
    return readJsonArray<RemedialRecord>(STORAGE_KEYS.REMEDIAL_RECORDS) || [];
  },

  saveRemedialRecords(records: RemedialRecord[]) {
    safeSetItem(STORAGE_KEYS.REMEDIAL_RECORDS, JSON.stringify(records));
  },

  getRemedialConfig(): RemedialConfig {
    return (
      readJsonObject<RemedialConfig>(STORAGE_KEYS.REMEDIAL_CONFIG) || DEFAULT_REMEDIAL_CONFIG
    );
  },

  saveRemedialConfig(config: RemedialConfig) {
    safeSetItem(STORAGE_KEYS.REMEDIAL_CONFIG, JSON.stringify(config));
  },

  getPresenceAlerts(): AdminPresenceAlert[] {
    return (readJsonArray<AdminPresenceAlert>(STORAGE_KEYS.PRESENCE_ALERTS) || []).slice(0, 80);
  },

  savePresenceAlerts(alerts: AdminPresenceAlert[]) {
    safeSetItem(STORAGE_KEYS.PRESENCE_ALERTS, JSON.stringify(alerts.slice(0, 80)));
  },

  getLetterhead(): LetterheadConfig {
    const saved = safeGetItem(STORAGE_KEYS.LETTERHEAD);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && typeof parsed.schoolName === 'string') {
          return parsed;
        }
      } catch {
        // fallback
      }
    }
    safeSetItem(STORAGE_KEYS.LETTERHEAD, JSON.stringify(DEFAULT_LETTERHEAD));
    return DEFAULT_LETTERHEAD;
  },

  saveLetterhead(letterhead: LetterheadConfig) {
    safeSetItem(STORAGE_KEYS.LETTERHEAD, JSON.stringify(letterhead));
  },

  getNotifications(): NotificationLog[] {
    return readJsonArray<NotificationLog>(STORAGE_KEYS.NOTIFICATIONS) || [];
  },

  saveNotifications(logs: NotificationLog[]) {
    safeSetItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(logs));
  },

  resetToDefault() {
    Object.values(STORAGE_KEYS).forEach((key) => safeRemoveItem(key));
    safeRemoveItem('alittihad_menu_order_v1');

    const emptyAttendance: AttendanceRecord[] = [];
    safeSetItem(STORAGE_KEYS.USERS, JSON.stringify(DEFAULT_USERS));
    safeSetItem(STORAGE_KEYS.CATEGORIES, JSON.stringify(DEFAULT_CATEGORIES));
    safeSetItem(STORAGE_KEYS.STUDENTS, JSON.stringify(STUDENTS_XII_1));
    safeSetItem(STORAGE_KEYS.ATTENDANCE, JSON.stringify(emptyAttendance));
    safeSetItem(STORAGE_KEYS.ORGANIZATIONS, JSON.stringify(DEFAULT_ORGANIZATIONS));
    safeSetItem(STORAGE_KEYS.LETTERHEAD, JSON.stringify(DEFAULT_LETTERHEAD));
    safeSetItem(STORAGE_KEYS.REMEDIAL_CONFIG, JSON.stringify(DEFAULT_REMEDIAL_CONFIG));
    return {
      users: DEFAULT_USERS,
      categories: DEFAULT_CATEGORIES,
      students: STUDENTS_XII_1,
      attendance: emptyAttendance,
      organizations: DEFAULT_ORGANIZATIONS,
      letterhead: DEFAULT_LETTERHEAD,
    };
  },
};

