import { useState, useMemo } from 'react';
import { AttendanceCategory, AttendanceRecord, AttendanceStatus, Student } from '../../types';
import { getLocalDateStr } from '../../utils/dateUtils';
import {
  UserMinus,
  Search,
  HeartPulse,
  HelpCircle,
  UserX,
  CheckCircle2,
  Send,
  Trash2,
  Layers,
  Clock,
  CheckSquare,
} from 'lucide-react';

interface AbsentInputViewProps {
  students: Student[];
  categories: AttendanceCategory[];
  attendanceRecords: AttendanceRecord[];
  currentUserId: string;
  initialClassFilter?: string;
  onAddRecord: (record: Omit<AttendanceRecord, 'id'>) => void;
  onBatchAddRecords?: (records: Omit<AttendanceRecord, 'id'>[]) => Promise<void> | void;
  onUpdateStatus: (recordId: string, newStatus: AttendanceStatus, notes?: string) => void;
  onDeleteRecord: (recordId: string) => void;
  onSendWhatsApp: (record: AttendanceRecord) => void;
}

export function AbsentInputView({
  students,
  categories,
  attendanceRecords,
  currentUserId,
  initialClassFilter = 'all',
  onAddRecord,
  onBatchAddRecords,
  onUpdateStatus,
  onDeleteRecord,
  onSendWhatsApp,
}: AbsentInputViewProps) {
  const todayStr = getLocalDateStr();

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    activeCategories[0]?.id || categories[0]?.id || ''
  );
  const [selectedClass, setSelectedClass] = useState<string>(initialClassFilter || 'all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [notesByStudent, setNotesByStudent] = useState<Record<string, string>>({});
  const [bulkNote, setBulkNote] = useState<string>('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const activeCategory =
    categories.find((c) => c.id === selectedCategoryId) || activeCategories[0] || categories[0];

  const classes = useMemo(
    () => Array.from(new Set(students.filter((s) => s.status === 'aktif').map((s) => s.classId))).sort(),
    [students]
  );

  // Records matching selectedDate + activeCategory
  const sessionRecords = useMemo(() => {
    if (!activeCategory) return [];
    return attendanceRecords.filter(
      (r) => r.date === selectedDate && r.categoryId === activeCategory.id
    );
  }, [attendanceRecords, selectedDate, activeCategory]);

  // Map studentId -> record for selectedDate & session
  const recordByStudentId = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    sessionRecords.forEach((r) => {
      if (!map.has(r.studentId)) {
        map.set(r.studentId, r);
      }
    });
    return map;
  }, [sessionRecords]);

  // Per-class totals summary: Total, Hadir (hadir + terlambat), Belum Absen, Izin, Sakit, Alpa
  const classSummaries = useMemo(() => {
    return classes.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls && s.status === 'aktif');
      let hadir = 0;
      let belumAbsen = 0;
      let izin = 0;
      let sakit = 0;
      let alpa = 0;

      clsStudents.forEach((s) => {
        const rec = recordByStudentId.get(s.id);
        if (!rec) {
          belumAbsen++;
        } else if (rec.status === 'hadir' || rec.status === 'terlambat') {
          hadir++;
        } else if (rec.status === 'izin') {
          izin++;
        } else if (rec.status === 'sakit') {
          sakit++;
        } else if (rec.status === 'alpa') {
          alpa++;
        }
      });

      return {
        classId: cls,
        total: clsStudents.length,
        hadir,
        belumAbsen,
        izin,
        sakit,
        alpa,
      };
    });
  }, [classes, students, recordByStudentId]);

  // Students who haven't checked in yet for selectedDate + session
  const unrecordedStudents = useMemo(() => {
    return students
      .filter((s) => s.status === 'aktif' && !recordByStudentId.has(s.id))
      .filter((s) => selectedClass === 'all' || s.classId === selectedClass)
      .filter((s) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return s.name.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
      })
      .sort((a, b) => a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name));
  }, [students, recordByStudentId, selectedClass, searchQuery]);

  // Students already marked Izin / Sakit / Alpa on selectedDate + session
  const absentRecords = useMemo(() => {
    return sessionRecords
      .filter((r) => r.status === 'izin' || r.status === 'sakit' || r.status === 'alpa')
      .filter((r) => selectedClass === 'all' || r.classId === selectedClass)
      .filter((r) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return r.studentName.toLowerCase().includes(q) || r.studentNis.toLowerCase().includes(q);
      });
  }, [sessionRecords, selectedClass, searchQuery]);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const buildRecord = (student: Student, status: 'izin' | 'sakit' | 'alpa', customNote?: string): Omit<AttendanceRecord, 'id'> => {
    const nowTime = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const noteText =
      (customNote !== undefined ? customNote : notesByStudent[student.id])?.trim() ||
      (status === 'sakit'
        ? 'Sakit (konfirmasi orang tua / surat)'
        : status === 'izin'
        ? 'Izin keperluan keluarga / sekolah'
        : 'Tanpa keterangan');

    return {
      studentId: student.id,
      studentNis: student.nis,
      studentName: student.name,
      classId: student.classId,
      categoryId: activeCategory?.id || 'cat-pagi',
      categoryName: activeCategory?.name || 'Presensi Pagi',
      date: selectedDate,
      time: nowTime,
      status,
      notes: noteText,
      method: 'manual',
      verifiedBy: currentUserId,
      notifiedParent: false,
    };
  };

  const handleMarkSingle = (student: Student, status: 'izin' | 'sakit' | 'alpa') => {
    if (!activeCategory) return;
    onAddRecord(buildRecord(student, status));
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      next.delete(student.id);
      return next;
    });
    const label = status === 'izin' ? 'Izin' : status === 'sakit' ? 'Sakit' : 'Alpa';
    showToast(`${student.name} (${student.classId}) berhasil dicatat sebagai ${label}.`);
  };

  const handleMarkSelectedBulk = async (status: 'izin' | 'sakit' | 'alpa') => {
    if (!activeCategory || selectedStudentIds.size === 0) return;
    const targets = unrecordedStudents.filter((s) => selectedStudentIds.has(s.id));
    if (targets.length === 0) return;

    const newRecords = targets.map((s) =>
      buildRecord(s, status, notesByStudent[s.id] || bulkNote || undefined)
    );

    if (onBatchAddRecords) {
      await onBatchAddRecords(newRecords);
    } else {
      newRecords.forEach((rec) => onAddRecord(rec));
    }

    setSelectedStudentIds(new Set());
    setBulkNote('');
    const label = status === 'izin' ? 'Izin' : status === 'sakit' ? 'Sakit' : 'Alpa';
    showToast(`${targets.length} siswa berhasil dicatat sebagai ${label} ke database bersama.`);
  };

  const allUnrecordedSelected =
    unrecordedStudents.length > 0 && unrecordedStudents.every((s) => selectedStudentIds.has(s.id));

  const toggleSelectAll = () => {
    const next = new Set(selectedStudentIds);
    if (allUnrecordedSelected) {
      unrecordedStudents.forEach((s) => next.delete(s.id));
    } else {
      unrecordedStudents.forEach((s) => next.add(s.id));
    }
    setSelectedStudentIds(next);
  };

  const toggleOne = (id: string) => {
    const next = new Set(selectedStudentIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedStudentIds(next);
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-md border border-amber-200/70">
            Menu Khusus Ketidakhadiran
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-1.5">
            Input Siswa Izin, Sakit &amp; Alpa
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            Pantau jumlah siswa Hadir dan Belum Absen per kelas, lalu input siswa yang Izin, Sakit, atau Alpa dengan satu klik.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Tanggal
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
              Sesi / Jadwal
            </label>
            <select
              value={activeCategory?.id || ''}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="px-3 py-2 bg-emerald-50/70 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.startTime})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Per-Class Monitoring Matrix: Hadir vs Belum Absen vs Izin/Sakit/Alpa */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-700" />
            <h3 className="font-bold text-slate-800 text-sm">
              Monitoring Total Per Kelas ({activeCategory?.name || '-'} · {selectedDate})
            </h3>
          </div>
          {selectedClass !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedClass('all')}
              className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              Tampilkan Semua Kelas
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4">Kelas</th>
                <th className="py-2.5 px-3 text-right">Total Siswa</th>
                <th className="py-2.5 px-3 text-right text-emerald-700">Total Hadir</th>
                <th className="py-2.5 px-3 text-right text-slate-700">Belum Absen</th>
                <th className="py-2.5 px-3 text-right text-blue-700">Izin</th>
                <th className="py-2.5 px-3 text-right text-purple-700">Sakit</th>
                <th className="py-2.5 px-3 text-right text-rose-700">Alpa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {classSummaries.map((row) => {
                const isSelected = selectedClass === row.classId;
                return (
                  <tr
                    key={row.classId}
                    onClick={() => setSelectedClass(isSelected ? 'all' : row.classId)}
                    className={`cursor-pointer transition ${
                      isSelected ? 'bg-emerald-50/80 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-bold text-slate-900">Kelas {row.classId}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-700">{row.total}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                      {row.hadir}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-700">
                      {row.belumAbsen}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-blue-700">{row.izin}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-purple-700">{row.sakit}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-rose-700">{row.alpa}</td>
                  </tr>
                );
              })}

              {classSummaries.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    Belum ada data kelas aktif.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter & Bulk Input Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
              Filter Kelas
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Semua Kelas ({students.filter((s) => s.status === 'aktif').length} Siswa)</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-slate-500 uppercase mb-1">
              Cari Nama atau NIS Siswa
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama siswa atau NIS..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Bulk selection bar */}
        {selectedStudentIds.size > 0 && (
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <span className="text-xs font-bold text-slate-800 whitespace-nowrap">
                {selectedStudentIds.size} siswa dipilih:
              </span>
              <input
                type="text"
                value={bulkNote}
                onChange={(e) => setBulkNote(e.target.value)}
                placeholder="Keterangan bersama (opsional, misal: Surat dokter / Acara keluarga)..."
                className="flex-1 min-w-[200px] px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleMarkSelectedBulk('izin')}
                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer whitespace-nowrap"
              >
                Tandai Izin
              </button>
              <button
                type="button"
                onClick={() => handleMarkSelectedBulk('sakit')}
                className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs transition cursor-pointer whitespace-nowrap"
              >
                Tandai Sakit
              </button>
              <button
                type="button"
                onClick={() => handleMarkSelectedBulk('alpa')}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition cursor-pointer whitespace-nowrap"
              >
                Tandai Alpa
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Split: Belum Absen (Quick Input) + Sudah Tercatat Izin/Sakit/Alpa */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Belum Absen Students for Fast Izin/Sakit/Alpa Input (7 cols) */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Siswa Belum Absen ({unrecordedStudents.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Klik langsung tombol Izin, Sakit, atau Alpa untuk mencatat ketidakhadiran siswa.
                </p>
              </div>
            </div>

            {unrecordedStudents.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap"
              >
                <CheckSquare className="w-3.5 h-3.5 text-emerald-700" />
                <span>{allUnrecordedSelected ? 'Batal Pilih' : 'Pilih Semua'}</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {unrecordedStudents.map((student) => {
              const isChecked = selectedStudentIds.has(student.id);
              return (
                <div
                  key={student.id}
                  className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                    isChecked ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleOne(student.id)}
                      className="mt-1 w-4 h-4 accent-emerald-700 rounded cursor-pointer shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-slate-900 text-xs truncate">{student.name}</p>
                        <span className="text-[11px] font-mono text-slate-500">
                          Kelas {student.classId} · {student.nis}
                        </span>
                      </div>
                      <input
                        type="text"
                        value={notesByStudent[student.id] || ''}
                        onChange={(e) =>
                          setNotesByStudent((prev) => ({ ...prev, [student.id]: e.target.value }))
                        }
                        placeholder="Catatan keterangan (opsional)..."
                        className="mt-1.5 w-full px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                    <button
                      type="button"
                      onClick={() => handleMarkSingle(student, 'izin')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      <span>Izin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkSingle(student, 'sakit')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white border border-purple-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <HeartPulse className="w-3.5 h-3.5" />
                      <span>Sakit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkSingle(student, 'alpa')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Alpa</span>
                    </button>
                  </div>
                </div>
              );
            })}

            {unrecordedStudents.length === 0 && (
              <div className="py-12 px-4 text-center text-slate-400">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                <p className="text-xs font-semibold text-slate-600">
                  Seluruh siswa pada filter ini sudah memiliki catatan presensi.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Already Inputted Izin / Sakit / Alpa (5 cols) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserMinus className="w-4 h-4 text-rose-600" />
              <div>
                <h3 className="font-bold text-slate-900 text-sm">
                  Tercatat Izin, Sakit &amp; Alpa ({absentRecords.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Ubah status, kirim WA ke orang tua, atau batalkan catatan.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {absentRecords.map((rec) => (
              <div key={rec.id} className="p-3.5 hover:bg-slate-50 transition space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-xs truncate">{rec.studentName}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      Kelas {rec.classId} · {rec.studentNis} · {rec.time} WIB
                    </p>
                    {rec.notes && (
                      <p className="text-[11px] text-slate-600 mt-1">{rec.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <select
                      value={rec.status}
                      onChange={(e) =>
                        onUpdateStatus(rec.id, e.target.value as AttendanceStatus, rec.notes)
                      }
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border cursor-pointer focus:outline-none ${
                        rec.status === 'izin'
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : rec.status === 'sakit'
                          ? 'bg-purple-50 text-purple-800 border-purple-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      <option value="izin">Izin</option>
                      <option value="sakit">Sakit</option>
                      <option value="alpa">Alpa</option>
                      <option value="hadir">Ubah ke Hadir</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onSendWhatsApp(rec)}
                      title="Kirim Notifikasi WA ke Orang Tua"
                      className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteRecord(rec.id)}
                      title="Hapus catatan (kembalikan ke Belum Absen)"
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {absentRecords.length === 0 && (
              <div className="py-12 px-4 text-center text-slate-400">
                <UserMinus className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-xs">
                  Belum ada siswa yang tercatat Izin, Sakit, atau Alpa pada sesi ini.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
