import { useState, useMemo } from 'react';
import { AttendanceRecord, AttendanceCategory, Student, AttendanceStatus } from '../../types';
import { ExportService } from '../../services/exportService';
import { getLocalDateStr } from '../../utils/dateUtils';
import { ManualAttendanceModal } from './ManualAttendanceModal';
import { BulkAttendanceImportModal } from './BulkAttendanceImportModal';
import {
  Calendar,
  Search,
  Download,
  Plus,
  Send,
  Trash2,
  Clock,
  FileSpreadsheet,
  UserMinus,
} from 'lucide-react';

interface AttendanceTableProps {
  records: AttendanceRecord[];
  students: Student[];
  categories: AttendanceCategory[];
  currentUserId: string;
  userRole: string;
  initialClassFilter?: string;
  onAddRecord: (record: Omit<AttendanceRecord, 'id'>) => void;
  onBulkImportRecords?: (records: Omit<AttendanceRecord, 'id'>[], fileName?: string) => void;
  onUpdateStatus: (recordId: string, newStatus: AttendanceStatus, notes?: string) => void;
  onDeleteRecord: (recordId: string) => void;
  onDeleteRecordsBulk?: (recordIds: string[]) => void;
  onSendWhatsApp: (record: AttendanceRecord) => void;
  onClearAttendance?: () => void;
  onOpenAbsentInput?: () => void;
}

export function AttendanceTable({
  records,
  students,
  categories,
  currentUserId,
  userRole,
  initialClassFilter = 'all',
  onAddRecord,
  onBulkImportRecords,
  onUpdateStatus,
  onDeleteRecord,
  onDeleteRecordsBulk,
  onSendWhatsApp,
  onClearAttendance,
  onOpenAbsentInput,
}: AttendanceTableProps) {
  const isSuperAdmin = userRole === 'super_admin';
  const todayStr = getLocalDateStr();

  const [dateFilter, setDateFilter] = useState<string>(todayStr);
  const [classFilter, setClassFilter] = useState<string>(initialClassFilter);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isBulkImportOpen, setIsBulkImportOpen] = useState(false);

  // Extract unique classes
  const classes = useMemo(() => {
    const clsSet = new Set(students.map(s => s.classId));
    return Array.from(clsSet).sort();
  }, [students]);

  // Filtered records
  const filteredRecords = useMemo(() => {
    return records.filter(r => {
      const matchDate = !dateFilter || r.date === dateFilter;
      const matchClass = classFilter === 'all' || r.classId === classFilter;
      const matchCat = categoryFilter === 'all' || r.categoryId === categoryFilter;
      const matchStatus = statusFilter === 'all' || r.status === statusFilter;
      const matchSearch =
        !searchQuery.trim() ||
        r.studentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.studentNis.includes(searchQuery);

      return matchDate && matchClass && matchCat && matchStatus && matchSearch;
    });
  }, [records, dateFilter, classFilter, categoryFilter, statusFilter, searchQuery]);

  // Per-class Hadir & Belum Absen summary for selected date & category
  const perClassMonitoring = useMemo(() => {
    const targetDate = dateFilter || todayStr;
    const targetCatId =
      categoryFilter !== 'all'
        ? categoryFilter
        : (categories.find((c) => c.code === 'PAGI') || categories[0])?.id;

    return classes
      .filter((cls) => classFilter === 'all' || cls === classFilter)
      .map((cls) => {
        const clsStudents = students.filter((s) => s.classId === cls && s.status === 'aktif');
        const clsIds = new Set(clsStudents.map((s) => s.id));
        const clsRecs = records.filter(
          (r) =>
            clsIds.has(r.studentId) &&
            r.date === targetDate &&
            (!targetCatId || r.categoryId === targetCatId)
        );
        const recByStudent = new Map<string, AttendanceRecord>();
        clsRecs.forEach((r) => {
          if (!recByStudent.has(r.studentId)) recByStudent.set(r.studentId, r);
        });

        let hadir = 0;
        let belumAbsen = 0;
        let izinSakitAlpa = 0;
        clsStudents.forEach((s) => {
          const rec = recByStudent.get(s.id);
          if (!rec) belumAbsen++;
          else if (rec.status === 'hadir' || rec.status === 'terlambat') hadir++;
          else izinSakitAlpa++;
        });

        return {
          classId: cls,
          total: clsStudents.length,
          hadir,
          belumAbsen,
          izinSakitAlpa,
        };
      });
  }, [classes, classFilter, students, records, dateFilter, todayStr, categoryFilter, categories]);

  const allFilteredSelected =
    filteredRecords.length > 0 && filteredRecords.every((r) => selectedIds.has(r.id));

  const toggleSelectAllFiltered = () => {
    const next = new Set(selectedIds);
    if (allFilteredSelected) {
      filteredRecords.forEach((r) => next.delete(r.id));
    } else {
      filteredRecords.forEach((r) => next.add(r.id));
    }
    setSelectedIds(next);
  };

  const toggleSelectOne = (id: string) => {
    const next = new Set(selectedIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedIds(next);
  };

  const handleBulkDelete = () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    if (window.confirm(`Hapus ${ids.length} catatan presensi terpilih dari database bersama?`)) {
      if (onDeleteRecordsBulk) {
        onDeleteRecordsBulk(ids);
      } else {
        ids.forEach((id) => onDeleteRecord(id));
      }
      setSelectedIds(new Set());
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs uppercase font-extrabold tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
            Log Presensi Real-Time
          </span>
          <h2 className="text-xl font-bold text-slate-900 mt-1">Riwayat & Daftar Kehadiran</h2>
          <p className="text-slate-500 text-xs mt-0.5">
            Menampilkan data kehadiran per sesi, sholat berjamaah, dan kegiatan ekstrakurikuler (tersinkron Cloud).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && selectedIds.size > 0 && (
            <button
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Terpilih ({selectedIds.size})</span>
            </button>
          )}

          {isSuperAdmin && onClearAttendance && records.length > 0 && (
            <button
              onClick={() => {
                if (window.confirm('Kosongkan semua riwayat presensi? Tindakan ini akan menghapus seluruh data presensi di cloud sehingga data kembali kosong.')) {
                  onClearAttendance();
                  setSelectedIds(new Set());
                }
              }}
              title="Bersihkan semua log presensi"
              className="flex items-center gap-1.5 px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold text-xs rounded-xl border border-rose-200 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
              <span>Kosongkan Presensi</span>
            </button>
          )}

          <button
            onClick={() => ExportService.exportAttendanceToExcel(filteredRecords, `Presensi_${dateFilter || 'Semua'}`)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition cursor-pointer"
          >
            <Download className="w-4 h-4 text-emerald-700" />
            <span>Export Excel</span>
          </button>

          {isSuperAdmin && onBulkImportRecords && (
            <button
              onClick={() => setIsBulkImportOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs rounded-xl border border-emerald-200 transition cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Upload Excel</span>
            </button>
          )}

          {isSuperAdmin && onOpenAbsentInput && (
            <button
              type="button"
              onClick={onOpenAbsentInput}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs rounded-xl border border-amber-200 transition cursor-pointer"
            >
              <UserMinus className="w-4 h-4 text-amber-700" />
              <span>Input Izin / Sakit / Alpa</span>
            </button>
          )}

          {isSuperAdmin && (
            <button
              onClick={() => setIsManualModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Presensi Manual</span>
            </button>
          )}
        </div>
      </div>

      {/* Per-Class Hadir & Belum Absen Monitoring Summary */}
      {perClassMonitoring.length > 0 && (
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Ringkasan Per Kelas ({dateFilter || todayStr})
            </h3>
            <span className="text-[11px] text-slate-500">
              {categoryFilter === 'all'
                ? 'Sesi Utama (Presensi Pagi)'
                : categories.find((c) => c.id === categoryFilter)?.name}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {perClassMonitoring.map((clsRow) => (
              <div
                key={clsRow.classId}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs tabular-nums"
              >
                <div>
                  <p className="font-bold text-slate-900">Kelas {clsRow.classId}</p>
                  <p className="text-[11px] text-slate-500">{clsRow.total} Siswa aktif</p>
                </div>
                <div className="text-right font-mono">
                  <p className="font-bold text-emerald-700">{clsRow.hadir} Hadir</p>
                  <p className="font-bold text-amber-700">{clsRow.belumAbsen} Belum Absen</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Advanced Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Date Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Tanggal Presensi
            </label>
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Class Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Filter Kelas
            </label>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Semua Rombel Kelas</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Kelas {c}
                </option>
              ))}
            </select>
          </div>

          {/* Category Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Sesi / Kategori
            </label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Semua Kategori Sesi</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Status Kehadiran
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="all">Semua Status</option>
              <option value="hadir">Hadir</option>
              <option value="terlambat">Terlambat</option>
              <option value="izin">Izin</option>
              <option value="sakit">Sakit</option>
              <option value="alpa">Alpa</option>
            </select>
          </div>

          {/* Student Search */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cari Nama / NIS
            </label>
            <div className="relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama / NIS..."
                className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </div>
        </div>

        {/* Quick filter resets */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-3">
            <span className="text-slate-500 font-medium">
              Ditemukan: <b className="text-emerald-700">{filteredRecords.length}</b> data catatan presensi
            </span>
            {dateFilter && (
              <button
                onClick={() => setDateFilter('')}
                className="text-blue-700 hover:underline font-semibold"
              >
                Tampilkan Semua Tanggal
              </button>
            )}
          </div>

          {(classFilter !== 'all' || categoryFilter !== 'all' || statusFilter !== 'all' || searchQuery) && (
            <button
              onClick={() => {
                setClassFilter('all');
                setCategoryFilter('all');
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="text-emerald-700 hover:underline font-semibold"
            >
              Reset Semua Filter
            </button>
          )}
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 text-slate-700 text-xs font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                {isSuperAdmin && (
                  <th className="py-3.5 px-3 text-center w-10">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllFiltered}
                      className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                      title="Pilih semua baris tampil"
                    />
                  </th>
                )}
                <th className="py-3.5 px-3 text-center">No</th>
                <th className="py-3.5 px-4">Nama Siswa & NIS</th>
                <th className="py-3.5 px-4">Kelas</th>
                <th className="py-3.5 px-4">Kategori Sesi</th>
                <th className="py-3.5 px-4">Waktu</th>
                <th className="py-3.5 px-4 text-center">Status Kehadiran</th>
                <th className="py-3.5 px-4">Keterangan</th>
                {isSuperAdmin && (
                  <th className="py-3.5 px-4 text-center">Aksi & Notifikasi</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filteredRecords.map((record, idx) => (
                <tr key={record.id} className={`hover:bg-slate-50/70 transition ${selectedIds.has(record.id) ? 'bg-rose-50/40' : ''}`}>
                  {isSuperAdmin && (
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(record.id)}
                        onChange={() => toggleSelectOne(record.id)}
                        className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                      />
                    </td>
                  )}
                  <td className="py-3 px-3 text-center text-xs font-mono text-slate-400">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs flex-shrink-0">
                        {record.studentName.charAt(0)}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 leading-tight">{record.studentName}</p>
                        <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                          NIS: {record.studentNis} • {record.date}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                      {record.classId}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-emerald-900">
                    {record.categoryName}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5 text-xs font-mono text-slate-600">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{record.time} WIB</span>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {record.method === 'qr_scan' ? 'Scan QR' : 'Manual Admin'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {isSuperAdmin ? (
                      <select
                        value={record.status}
                        onChange={(e) => onUpdateStatus(record.id, e.target.value as AttendanceStatus)}
                        className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize border cursor-pointer focus:outline-none ${
                          record.status === 'hadir'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : record.status === 'terlambat'
                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                            : record.status === 'izin'
                            ? 'bg-blue-100 text-blue-800 border-blue-200'
                            : record.status === 'sakit'
                            ? 'bg-purple-100 text-purple-800 border-purple-200'
                            : 'bg-rose-100 text-rose-800 border-rose-200'
                        }`}
                      >
                        <option value="hadir">Hadir</option>
                        <option value="terlambat">Terlambat</option>
                        <option value="izin">Izin</option>
                        <option value="sakit">Sakit</option>
                        <option value="alpa">Alpa</option>
                      </select>
                    ) : (
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold capitalize border ${
                          record.status === 'hadir'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : record.status === 'terlambat'
                            ? 'bg-amber-100 text-amber-800 border-amber-200'
                            : record.status === 'izin'
                            ? 'bg-blue-100 text-blue-800 border-blue-200'
                            : record.status === 'sakit'
                            ? 'bg-purple-100 text-purple-800 border-purple-200'
                            : 'bg-rose-100 text-rose-800 border-rose-200'
                        }`}
                      >
                        {record.status}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                    {record.notes ? (
                      <span className="text-amber-800 font-medium">{record.notes}</span>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  {isSuperAdmin && (
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        {record.status !== 'hadir' && (
                          <button
                            onClick={() => onSendWhatsApp(record)}
                            title="Kirim Notifikasi WA ke Orang Tua"
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          onClick={() => {
                            if (window.confirm('Hapus catatan presensi ini dari database?')) {
                              onDeleteRecord(record.id);
                            }
                          }}
                          title="Hapus Catatan"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}

              {filteredRecords.length === 0 && (
                <tr>
                  <td colSpan={isSuperAdmin ? 9 : 7} className="py-12 text-center text-slate-400">
                    <Calendar className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                    <p className="font-medium text-sm">Tidak ada catatan presensi yang sesuai dengan filter.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Attendance Modal */}
      {isManualModalOpen && (
        <ManualAttendanceModal
          students={students}
          categories={categories}
          currentUserId={currentUserId}
          onSaveRecord={onAddRecord}
          onClose={() => setIsManualModalOpen(false)}
        />
      )}

      {/* Bulk Excel Attendance Upload Modal */}
      {isBulkImportOpen && onBulkImportRecords && (
        <BulkAttendanceImportModal
          students={students}
          categories={categories}
          currentUserId={currentUserId}
          onImport={(rows, fileName) => {
            onBulkImportRecords(rows, fileName);
            setIsBulkImportOpen(false);
          }}
          onClose={() => setIsBulkImportOpen(false)}
        />
      )}
    </div>
  );
}

