import { useMemo, useState } from 'react';
import { AttendanceCategory, AttendanceRecord, Student } from '../../types';
import { getLocalDateStr } from '../../utils/dateUtils';
import {
  Activity,
  Send,
  Clock,
  QrCode,
  UserCheck,
  Search,
  AlertTriangle,
  CheckCircle2,
  Hourglass,
  UserMinus,
} from 'lucide-react';

interface LiveFeedProps {
  records: AttendanceRecord[];
  students: Student[];
  categories?: AttendanceCategory[];
  selectedDateStr?: string;
  selectedSessionId?: string;
  onSendWhatsApp?: (record: AttendanceRecord) => void;
  onQuickMarkAbsent?: (
    student: Student,
    status: 'izin' | 'sakit' | 'alpa',
    categoryId?: string
  ) => void;
}

type FeedFilterTab = 'semua' | 'hadir' | 'terlambat' | 'izin_sakit_alpa' | 'belum_absen';

export function LiveFeed({
  records,
  students,
  categories = [],
  selectedDateStr,
  selectedSessionId = 'all',
  onSendWhatsApp,
  onQuickMarkAbsent,
}: LiveFeedProps) {
  const targetDate = selectedDateStr || getLocalDateStr();
  const [activeTab, setActiveTab] = useState<FeedFilterTab>('semua');
  const [searchQuery, setSearchQuery] = useState('');

  const activeStudents = useMemo(
    () => students.filter((s) => s.status === 'aktif'),
    [students]
  );

  // Filter records to the monitored date and selected session (or all sessions on that day)
  const dayRecords = useMemo(() => {
    return records.filter(
      (r) =>
        r.date === targetDate &&
        (selectedSessionId === 'all' || r.categoryId === selectedSessionId)
    );
  }, [records, targetDate, selectedSessionId]);

  const counts = useMemo(() => {
    const hadir = dayRecords.filter((r) => r.status === 'hadir').length;
    const terlambat = dayRecords.filter((r) => r.status === 'terlambat').length;
    const izinSakitAlpa = dayRecords.filter(
      (r) => r.status === 'izin' || r.status === 'sakit' || r.status === 'alpa'
    ).length;
    const recordedStudentIds = new Set(dayRecords.map((r) => r.studentId));
    const belumAbsen = activeStudents.filter((s) => !recordedStudentIds.has(s.id)).length;
    return {
      semua: dayRecords.length,
      hadir,
      terlambat,
      izinSakitAlpa,
      belumAbsen,
    };
  }, [dayRecords, activeStudents]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dayRecords
      .filter((r) => {
        if (activeTab === 'hadir') return r.status === 'hadir';
        if (activeTab === 'terlambat') return r.status === 'terlambat';
        if (activeTab === 'izin_sakit_alpa')
          return r.status === 'izin' || r.status === 'sakit' || r.status === 'alpa';
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return (
          r.studentName.toLowerCase().includes(q) ||
          r.studentNis.toLowerCase().includes(q) ||
          r.classId.toLowerCase().includes(q) ||
          r.categoryName.toLowerCase().includes(q)
        );
      });
  }, [dayRecords, activeTab, searchQuery]);

  const belumAbsenStudents = useMemo(() => {
    const recordedIds = new Set(dayRecords.map((r) => r.studentId));
    const q = searchQuery.trim().toLowerCase();
    return activeStudents
      .filter((s) => !recordedIds.has(s.id))
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.nis.toLowerCase().includes(q) ||
          s.classId.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.classId.localeCompare(b.classId) || a.name.localeCompare(b.name));
  }, [dayRecords, activeStudents, searchQuery]);

  const selectedSessionLabel =
    selectedSessionId === 'all'
      ? 'Semua Sesi Hari Ini'
      : categories.find((c) => c.id === selectedSessionId)?.name || 'Sesi Terpilih';

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <Activity className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Pemantauan Siswa Masuk, Terlambat &amp; Belum Absen ({targetDate})
            </h3>
            <p className="text-xs text-slate-500">
              Cakupan: <span className="font-semibold text-emerald-800">{selectedSessionLabel}</span> · Tersinkron otomatis real-time dari hasil scan &amp; input admin
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, NIS, kelas, sesi..."
            className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl tabular-nums">
        <button
          type="button"
          onClick={() => setActiveTab('semua')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'semua'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <span>Semua Tercatat</span>
          <span className="font-mono text-[11px] text-emerald-700 font-bold">({counts.semua})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('hadir')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'hadir'
              ? 'bg-white text-emerald-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Sudah Masuk (Tepat Waktu)</span>
          <span className="font-mono text-[11px] font-bold">({counts.hadir})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('terlambat')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'terlambat'
              ? 'bg-white text-amber-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          <span>Terlambat</span>
          <span className="font-mono text-[11px] font-bold">({counts.terlambat})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('izin_sakit_alpa')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'izin_sakit_alpa'
              ? 'bg-white text-purple-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <UserMinus className="w-3.5 h-3.5 text-purple-600" />
          <span>Izin / Sakit / Alpa</span>
          <span className="font-mono text-[11px] font-bold">({counts.izinSakitAlpa})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('belum_absen')}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'belum_absen'
              ? 'bg-white text-rose-800 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Hourglass className="w-3.5 h-3.5 text-amber-600" />
          <span>Belum Absen</span>
          <span className="font-mono text-[11px] font-bold">({counts.belumAbsen})</span>
        </button>
      </div>

      {/* Content List */}
      <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
        {activeTab === 'belum_absen' ? (
          <>
            {belumAbsenStudents.map((student) => (
              <div
                key={student.id}
                className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50/80 hover:bg-slate-100 border border-slate-100 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xs shrink-0">
                    {student.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 text-sm truncate">{student.name}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Kelas {student.classId} · NIS {student.nis}
                    </p>
                  </div>
                </div>

                {onQuickMarkAbsent && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onQuickMarkAbsent(
                          student,
                          'izin',
                          selectedSessionId !== 'all' ? selectedSessionId : undefined
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white text-xs font-bold transition cursor-pointer"
                    >
                      Izin
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickMarkAbsent(
                          student,
                          'sakit',
                          selectedSessionId !== 'all' ? selectedSessionId : undefined
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-purple-50 hover:bg-purple-600 text-purple-700 hover:text-white text-xs font-bold transition cursor-pointer"
                    >
                      Sakit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickMarkAbsent(
                          student,
                          'alpa',
                          selectedSessionId !== 'all' ? selectedSessionId : undefined
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white text-xs font-bold transition cursor-pointer"
                    >
                      Alpa
                    </button>
                  </div>
                )}
              </div>
            ))}

            {belumAbsenStudents.length === 0 && (
              <div className="text-center py-10 text-slate-400">
                <CheckCircle2 className="w-8 h-8 mx-auto mb-2 text-emerald-500" />
                <p className="text-xs font-semibold text-slate-600">
                  Seluruh siswa sudah memiliki catatan presensi untuk filter ini.
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            {filteredRecords.map((record) => (
              <div
                key={record.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-50/70 hover:bg-slate-100 border border-slate-100 transition gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm border shrink-0 ${
                      record.status === 'hadir'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : record.status === 'terlambat'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : record.status === 'sakit'
                        ? 'bg-purple-100 text-purple-800 border-purple-200'
                        : record.status === 'izin'
                        ? 'bg-blue-100 text-blue-800 border-blue-200'
                        : 'bg-rose-100 text-rose-800 border-rose-200'
                    }`}
                  >
                    {record.studentName.charAt(0)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm leading-tight truncate">
                        {record.studentName}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200 text-slate-700 shrink-0">
                        {record.classId}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                      <span className="text-emerald-700 font-semibold">{record.categoryName}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1 font-mono tabular-nums text-[11px]">
                        <Clock className="w-3 h-3 text-slate-400" />
                        {record.time} WIB
                      </span>
                      <span>·</span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                        {record.method === 'qr_scan' ? (
                          <QrCode className="w-3 h-3" />
                        ) : (
                          <UserCheck className="w-3 h-3" />
                        )}
                        {record.method === 'qr_scan' ? 'QR' : 'Manual'}
                      </span>
                    </div>

                    {record.notes && (
                      <p className="text-[11px] text-amber-800 mt-0.5 font-medium">
                        Ket: {record.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <span
                    className={`text-xs font-bold capitalize px-2.5 py-1 rounded-md ${
                      record.status === 'hadir'
                        ? 'bg-emerald-100 text-emerald-800'
                        : record.status === 'terlambat'
                        ? 'bg-amber-100 text-amber-800'
                        : record.status === 'sakit'
                        ? 'bg-purple-100 text-purple-800'
                        : record.status === 'izin'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {record.status}
                  </span>

                  {record.status !== 'hadir' && onSendWhatsApp && (
                    <button
                      type="button"
                      onClick={() => onSendWhatsApp(record)}
                      title="Kirim Notifikasi WA ke Orang Tua"
                      className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition border border-emerald-200 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {filteredRecords.length === 0 && (
              <div className="text-center py-10 text-slate-400">
                <Activity className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                <p className="text-xs">
                  Belum ada catatan presensi pada tanggal {targetDate} untuk filter ini.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
