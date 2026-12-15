import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { AttendanceCategory, AttendanceRecord, AttendanceStatus, Student } from '../../types';
import {
  UploadCloud,
  FileSpreadsheet,
  Download,
  AlertCircle,
  CheckCircle,
  X,
  FileText,
  Sparkles,
} from 'lucide-react';

interface BulkAttendanceImportModalProps {
  students: Student[];
  categories: AttendanceCategory[];
  currentUserId: string;
  onImport: (records: Omit<AttendanceRecord, 'id'>[], fileName: string) => void;
  onClose: () => void;
}

const VALID_STATUSES: AttendanceStatus[] = ['hadir', 'terlambat', 'izin', 'sakit', 'alpa'];

export function BulkAttendanceImportModal({
  students,
  categories,
  currentUserId,
  onImport,
  onClose,
}: BulkAttendanceImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<Omit<AttendanceRecord, 'id'>[]>([]);
  const [isParsing, setIsParsing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const downloadTemplate = () => {
    const today = new Date().toISOString().split('T')[0];
    const sampleStudent = students[0];
    const sampleCat = categories[0];
    const templateRows = [
      {
        NIS: sampleStudent?.nis || '242510002',
        'Nama Siswa': sampleStudent?.name || "ABID SYAF'IUL HIDAYAT",
        'Kode Sesi': sampleCat?.code || 'PAGI',
        Tanggal: today,
        Waktu: '06:55:00',
        Status: 'hadir',
        Keterangan: 'Tepat waktu',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(templateRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Presensi');
    XLSX.writeFile(wb, 'Template_Upload_Presensi_Al_Ittihad.xlsx');
  };

  const processExcel = async (f: File) => {
    setFile(f);
    setIsParsing(true);
    setErrorMsg(null);

    try {
      const data = await f.arrayBuffer();
      const workbook = XLSX.read(data, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet);

      if (json.length === 0) {
        setErrorMsg('File Excel tidak memiliki baris data.');
        setIsParsing(false);
        return;
      }

      const defaultCat = categories[0];
      const todayStr = new Date().toISOString().split('T')[0];
      const imported: Omit<AttendanceRecord, 'id'>[] = [];

      for (const row of json) {
        const nis = String(row['NIS'] || row['nis'] || row['Nis'] || '').trim();
        const rawName = String(row['Nama Siswa'] || row['Nama'] || row['nama'] || '').trim();
        const catCode = String(row['Kode Sesi'] || row['Kategori'] || row['Sesi'] || defaultCat?.code || 'PAGI')
          .trim()
          .toUpperCase();
        const dateVal = String(row['Tanggal'] || row['tanggal'] || todayStr).trim().slice(0, 10);
        const timeVal = String(row['Waktu'] || row['Jam'] || '07:00:00').trim();
        const rawStatus = String(row['Status'] || row['status'] || 'hadir').trim().toLowerCase() as AttendanceStatus;
        const notes = String(row['Keterangan'] || row['Catatan'] || '').trim();

        const student =
          students.find((s) => s.nis === nis) ||
          (rawName ? students.find((s) => s.name.toLowerCase() === rawName.toLowerCase()) : undefined);

        if (!student) continue;

        const category =
          categories.find((c) => c.code.toUpperCase() === catCode || c.name.toLowerCase() === catCode.toLowerCase()) ||
          defaultCat;
        if (!category) continue;

        const status: AttendanceStatus = VALID_STATUSES.includes(rawStatus) ? rawStatus : 'hadir';

        imported.push({
          studentId: student.id,
          studentNis: student.nis,
          studentName: student.name,
          classId: student.classId,
          categoryId: category.id,
          categoryName: category.name,
          date: /^\d{4}-\d{2}-\d{2}$/.test(dateVal) ? dateVal : todayStr,
          time: timeVal || '07:00:00',
          status,
          notes: notes || undefined,
          method: 'manual',
          verifiedBy: currentUserId,
          notifiedParent: status !== 'hadir',
        });
      }

      if (imported.length === 0) {
        setErrorMsg('Tidak ada baris yang cocok dengan NIS/Nama siswa yang terdaftar di database.');
      } else {
        setParsedRows(imported);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('Gagal membaca file Excel. Pastikan format .xlsx, .xls, atau .csv valid.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirm = () => {
    if (parsedRows.length === 0) return;
    onImport(parsedRows, file?.name || 'upload_presensi.xlsx');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
            <h3 className="font-bold text-slate-800 text-lg">
              Upload Presensi Massal (Excel)
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-600 text-white rounded-lg">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm">Format Excel Upload Presensi</h4>
                <p className="text-xs text-emerald-800">
                  Kolom: NIS, Nama Siswa, Kode Sesi (PAGI/DZUHUR/ASHAR), Tanggal (YYYY-MM-DD), Waktu, Status.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={downloadTemplate}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-emerald-100 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 shadow-sm transition active:scale-95 flex-shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile) processExcel(droppedFile);
            }}
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-300 hover:border-emerald-500 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/50 hover:bg-emerald-50/20 group"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={(e) => {
                const selectedFile = e.target.files?.[0];
                if (selectedFile) processExcel(selectedFile);
              }}
              className="hidden"
            />
            <div className="w-14 h-14 mx-auto mb-3 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition">
              <UploadCloud className="w-7 h-7" />
            </div>
            <p className="font-bold text-slate-800 text-sm">
              {file ? file.name : 'Pilih file Excel presensi atau drag & drop di sini'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Data langsung tersimpan ke Cloud Database dan sinkron ke semua Admin
            </p>
          </div>

          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  Pratinjau Data Valid ({parsedRows.length} Catatan Presensi):
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 font-semibold sticky top-0">
                    <tr>
                      <th className="p-2">NIS</th>
                      <th className="p-2">Nama Siswa</th>
                      <th className="p-2">Sesi</th>
                      <th className="p-2">Tanggal</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parsedRows.slice(0, 15).map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-2 font-mono font-bold text-slate-800">{row.studentNis}</td>
                        <td className="p-2 font-medium text-slate-900">{row.studentName}</td>
                        <td className="p-2">{row.categoryName}</td>
                        <td className="p-2 font-mono">{row.date}</td>
                        <td className="p-2 uppercase font-bold text-emerald-700">{row.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-xl text-sm font-medium transition"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={parsedRows.length === 0 || isParsing}
            onClick={handleConfirm}
            className={`flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-semibold transition shadow-sm ${
              parsedRows.length > 0 && !isParsing
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer active:scale-95'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Simpan {parsedRows.length} Presensi ke Database</span>
          </button>
        </div>
      </div>
    </div>
  );
}
