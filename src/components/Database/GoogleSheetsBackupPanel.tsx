import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  auditPayloadFootprint,
  type DatabaseBackupPayload,
  extractSpreadsheetId,
  type GoogleSheetsSyncConfig,
  PRIMARY_GOOGLE_SHEET_ID,
  PRIMARY_GOOGLE_SHEET_URL,
  saveGoogleSheetsConfig,
} from '../../services/googleSheetsService';
import {
  DB_SHEET_SPECS,
  type SheetsDbInspectionResult,
} from '../../services/googleSheetsDatabase';
import {
  generateAppsScriptBridgeCode,
  isValidAppsScriptUrl,
  pushTablesViaAppsScript,
  validateAppsScriptUrl,
} from '../../services/sheetsBridgeService';
import {
  inspectTabsUnified,
  pullTabsUnified,
  saveOneTimeBridgeLinkOnServer,
} from '../../services/onDemandDatabase';
import {
  buildFullDataExcelWorkbook,
  createFullDataJsonExportString,
  parseFullDataImportExcelBuffer,
  parseFullDataImportJson,
} from '../../services/fullDataPortability';

interface GoogleSheetsBackupPanelProps {
  schoolName: string;
  currentUserName: string;
  isSuperAdmin: boolean;
  backupData: DatabaseBackupPayload['data'];
  gsheetsConfig: GoogleSheetsSyncConfig;
  isSheetsSyncing?: boolean;
  sheetsSyncError?: string | null;
  onUpdateConfig: (next: GoogleSheetsSyncConfig) => void;
  onClearSyncError?: () => void;
  onRestoreBackup: (payload: DatabaseBackupPayload, options?: { skipRemotePush?: boolean }) => Promise<void>;
  onPruneWebcamSnapshots: () => Promise<number>;
}

interface PendingConfirmState {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'emerald' | 'amber' | 'rose';
  onConfirm: () => Promise<void>;
}

export function GoogleSheetsBackupPanel({
  schoolName,
  currentUserName,
  isSuperAdmin,
  backupData,
  gsheetsConfig,
  isSheetsSyncing = false,
  sheetsSyncError = null,
  onUpdateConfig,
  onClearSyncError,
  onRestoreBackup,
  onPruneWebcamSnapshots,
}: GoogleSheetsBackupPanelProps) {
  const [sheetInput, setSheetInput] = useState(
    gsheetsConfig.spreadsheetId || PRIMARY_GOOGLE_SHEET_ID
  );
  const [appsScriptInput, setAppsScriptInput] = useState(gsheetsConfig.appsScriptUrl || '');
  const [dbInspection, setDbInspection] = useState<SheetsDbInspectionResult | null>(null);
  const [isInspectingDb, setIsInspectingDb] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmState | null>(null);
  const [isEditingAppsScriptLink, setIsEditingAppsScriptLink] = useState(false);
  const [showAppsScriptGuide, setShowAppsScriptGuide] = useState(false);
  const [showAppsScriptCode, setShowAppsScriptCode] = useState(false);
  const [appsScriptCopied, setAppsScriptCopied] = useState(false);

  useEffect(() => {
    setSheetInput(gsheetsConfig.spreadsheetId || PRIMARY_GOOGLE_SHEET_ID);
  }, [gsheetsConfig.spreadsheetId]);

  useEffect(() => {
    setAppsScriptInput(gsheetsConfig.appsScriptUrl || '');
  }, [gsheetsConfig.appsScriptUrl]);

  const footprint = useMemo(() => auditPayloadFootprint(backupData), [backupData]);
  const hasAppsScriptBridge = isValidAppsScriptUrl(gsheetsConfig.appsScriptUrl);
  const targetSheetId = extractSpreadsheetId(gsheetsConfig.spreadsheetId) || PRIMARY_GOOGLE_SHEET_ID;
  const targetSheetUrl =
    gsheetsConfig.spreadsheetUrl ||
    `https://docs.google.com/spreadsheets/d/${targetSheetId}/edit`;

  const totalTextRecordsCount = useMemo(() => {
    return (
      backupData.students.length +
      backupData.teachers.length +
      backupData.schoolClasses.length +
      backupData.categories.length +
      backupData.attendanceRecords.length +
      backupData.examSubjects.length +
      backupData.examQuestions.length +
      backupData.exams.length +
      backupData.examAttempts.length +
      backupData.remedialRecords.length +
      backupData.semesterRanks.length +
      backupData.announcements.length +
      Object.keys(backupData.studentPersonalAnnouncements || {}).length +
      backupData.organizations.length +
      (backupData.users?.length || 0) +
      Object.keys(backupData.studentAccounts || {}).length +
      Object.keys(backupData.teacherAccounts || {}).length +
      (backupData.uploads?.length || 0) +
      6
    );
  }, [backupData]);

  const showSuccess = (message: string) => {
    setStatusBanner({ type: 'success', message });
  };

  const showInfo = (message: string) => {
    setStatusBanner({ type: 'info', message });
  };

  const showError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    setStatusBanner({ type: 'error', message: msg });
  };

  const handleSaveTargetSheet = () => {
    const cleanId = extractSpreadsheetId(sheetInput);
    if (!cleanId) {
      showError('Masukkan URL atau ID Google Spreadsheet yang valid.');
      return;
    }
    const nextCfg: GoogleSheetsSyncConfig = {
      ...gsheetsConfig,
      spreadsheetId: cleanId,
      spreadsheetTitle:
        cleanId === PRIMARY_GOOGLE_SHEET_ID
          ? 'Database Utama SMA IT AL ITTIHAD'
          : `Spreadsheet Sekolah (${cleanId.slice(0, 8)}…)`,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${cleanId}/edit`,
    };
    saveGoogleSheetsConfig(nextCfg);
    onUpdateConfig(nextCfg);
    void saveOneTimeBridgeLinkOnServer({
      spreadsheetId: cleanId,
      appsScriptUrl: nextCfg.appsScriptUrl || '',
      linkedBy: currentUserName,
    });
    setSheetInput(cleanId);
    showSuccess(`Target Google Sheets disimpan (ID: ${cleanId}).`);
  };

  const handleResetPrimarySheet = () => {
    setSheetInput(PRIMARY_GOOGLE_SHEET_ID);
    const nextCfg: GoogleSheetsSyncConfig = {
      ...gsheetsConfig,
      spreadsheetId: PRIMARY_GOOGLE_SHEET_ID,
      spreadsheetTitle: 'Database Utama SMA IT AL ITTIHAD',
      spreadsheetUrl: PRIMARY_GOOGLE_SHEET_URL,
    };
    saveGoogleSheetsConfig(nextCfg);
    onUpdateConfig(nextCfg);
    void saveOneTimeBridgeLinkOnServer({
      spreadsheetId: PRIMARY_GOOGLE_SHEET_ID,
      appsScriptUrl: nextCfg.appsScriptUrl || '',
      linkedBy: currentUserName,
    });
    showSuccess('Target spreadsheet dikembalikan ke Sheet Utama sekolah.');
  };

  const runInspectBridge = async (urlToUse: string | undefined, sheetIdToUse: string) => {
    setIsInspectingDb(true);
    try {
      const inspection = await inspectTabsUnified(sheetIdToUse, urlToUse, backupData, schoolName);
      setDbInspection(inspection);
      return inspection;
    } finally {
      setIsInspectingDb(false);
    }
  };

  const handleSaveAndSyncAppsScript = async () => {
    const trimmed = appsScriptInput.trim();
    if (!trimmed) {
      const clearedCfg: GoogleSheetsSyncConfig = {
        ...gsheetsConfig,
        appsScriptUrl: '',
      };
      saveGoogleSheetsConfig(clearedCfg);
      onUpdateConfig(clearedCfg);
      void saveOneTimeBridgeLinkOnServer({
        spreadsheetId: targetSheetId,
        appsScriptUrl: '',
        linkedBy: currentUserName,
      });
      onClearSyncError?.();
      setIsEditingAppsScriptLink(false);
      showInfo('Tautan Google Apps Script dihapus.');
      return;
    }

    const validation = validateAppsScriptUrl(trimmed);
    if (!validation.valid) {
      showError(validation.reason || 'URL Web App Google Apps Script tidak valid.');
      return;
    }

    const cleanSheetId = extractSpreadsheetId(sheetInput) || targetSheetId;
    const savedCfg: GoogleSheetsSyncConfig = {
      ...gsheetsConfig,
      spreadsheetId: cleanSheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${cleanSheetId}/edit`,
      appsScriptUrl: validation.normalizedUrl,
      autoSheetsDbSyncEnabled: true,
      autoSheetsDbRealtimeOnChange: true,
    };
    saveGoogleSheetsConfig(savedCfg);
    onUpdateConfig(savedCfg);
    void saveOneTimeBridgeLinkOnServer({
      spreadsheetId: cleanSheetId,
      appsScriptUrl: validation.normalizedUrl,
      linkedBy: currentUserName,
    });
    onClearSyncError?.();

    setIsBusy(true);
    setStatusBanner(null);
    try {
      const pushRes = await pushTablesViaAppsScript(
        validation.normalizedUrl,
        cleanSheetId,
        backupData,
        {
          schoolName,
          syncedBy: `${currentUserName} (Penautan 1x)`,
        }
      );
      const summary = `${pushRes.totalRows.toLocaleString('id-ID')} baris di ${pushRes.syncedTabs} tab • Otomatis`;
      const syncedCfg: GoogleSheetsSyncConfig = {
        ...savedCfg,
        lastSheetsDbPushAt: pushRes.syncedAt,
        lastSheetsDbPushSummary: summary,
      };
      saveGoogleSheetsConfig(syncedCfg);
      onUpdateConfig(syncedCfg);
      const inspection = await runInspectBridge(validation.normalizedUrl, cleanSheetId);
      setIsEditingAppsScriptLink(false);
      setShowAppsScriptGuide(false);
      showSuccess(
        `Tautan 1x berhasil disimpan & seluruh data (${summary}) tersinkron ke "${inspection.spreadsheetTitle}"!`
      );
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleTestAppsScriptBridge = async () => {
    const candidateUrl = (appsScriptInput.trim() || gsheetsConfig.appsScriptUrl || '').trim();
    if (candidateUrl && !isValidAppsScriptUrl(candidateUrl)) {
      const validation = validateAppsScriptUrl(candidateUrl);
      showError(validation.reason || 'URL Apps Script Web App (/exec) tidak valid.');
      return;
    }
    setStatusBanner(null);
    try {
      const inspection = await runInspectBridge(candidateUrl || undefined, targetSheetId);
      onClearSyncError?.();
      showSuccess(
        `Pemeriksaan berhasil! Ditemukan ${inspection.existingDbTabsCount}/${DB_SHEET_SPECS.length} tabel DB_* (${inspection.totalRows.toLocaleString('id-ID')} baris) pada "${inspection.spreadsheetTitle}".`
      );
    } catch (err) {
      showError(err);
    }
  };

  const requestPushAllViaAppsScript = () => {
    const targetUrl = (gsheetsConfig.appsScriptUrl || appsScriptInput).trim();
    const validation = validateAppsScriptUrl(targetUrl);
    if (!validation.valid) {
      showError(
        validation.reason ||
          'Untuk mengirim perubahan ke Google Sheets, tautkan URL Apps Script Web App (/exec) sekali saja.'
      );
      return;
    }

    setPendingConfirm({
      title: 'Kirim Semua Data ke Google Sheets?',
      description: `Sebanyak ${DB_SHEET_SPECS.length} tab database (DB_Siswa, DB_Guru, DB_Kelas, DB_Presensi, DB_Bank_Soal, DB_Jadwal_Ujian, DB_Nilai_Ujian, DB_Remedial, DB_Peringkat_Semester, DB_Pengumuman, DB_Konfigurasi, dll — total ~${totalTextRecordsCount.toLocaleString('id-ID')} baris) akan ditulis ke spreadsheet "${gsheetsConfig.spreadsheetTitle || targetSheetId}".`,
      confirmLabel: 'Kirim Semua ke Google Sheets',
      tone: 'emerald',
      onConfirm: async () => {
        const res = await pushTablesViaAppsScript(
          validation.normalizedUrl,
          targetSheetId,
          backupData,
          {
            schoolName,
            syncedBy: currentUserName,
          }
        );
        const summary = `${res.totalRows.toLocaleString('id-ID')} baris di ${res.syncedTabs} tab`;
        const nextCfg: GoogleSheetsSyncConfig = {
          ...gsheetsConfig,
          appsScriptUrl: validation.normalizedUrl,
          lastSheetsDbPushAt: res.syncedAt,
          lastSheetsDbPushSummary: summary,
        };
        saveGoogleSheetsConfig(nextCfg);
        onUpdateConfig(nextCfg);
        void saveOneTimeBridgeLinkOnServer({
          spreadsheetId: targetSheetId,
          appsScriptUrl: validation.normalizedUrl,
          linkedBy: currentUserName,
        });
        onClearSyncError?.();
        await runInspectBridge(validation.normalizedUrl, targetSheetId);
        showSuccess(`Berhasil mengirim semua data (${summary}) ke Google Sheets.`);
      },
    });
  };

  const requestPullFromSheets = async () => {
    const activeUrl = (gsheetsConfig.appsScriptUrl || appsScriptInput).trim();
    setIsBusy(true);
    setStatusBanner(null);
    try {
      const preview = await pullTabsUnified(targetSheetId, activeUrl || undefined, backupData, {
        schoolName,
        pulledBy: currentUserName,
      });
      setIsBusy(false);
      setPendingConfirm({
        title: 'Muat & Terapkan Data dari Google Sheets?',
        description: `Berhasil membaca ${preview.totalRows.toLocaleString('id-ID')} baris dari ${preview.pulledTabsCount} tab pada "${preview.spreadsheetTitle}" (${preview.payload.counts.students} siswa, ${preview.payload.counts.teachers} guru, ${preview.payload.counts.attendanceRecords} presensi, ${preview.payload.counts.exams} ujian, ${preview.payload.counts.remedialRecords} remedial). Data aplikasi akan diperbarui sesuai isi Google Sheets.`,
        confirmLabel: 'Terapkan Data Google Sheets',
        tone: 'amber',
        onConfirm: async () => {
          await onRestoreBackup(preview.payload, { skipRemotePush: true });
          const discoveredUrl =
            preview.discoveredAppsScriptUrl && isValidAppsScriptUrl(preview.discoveredAppsScriptUrl)
              ? preview.discoveredAppsScriptUrl
              : isValidAppsScriptUrl(activeUrl)
              ? activeUrl
              : gsheetsConfig.appsScriptUrl;
          const nextCfg: GoogleSheetsSyncConfig = {
            ...gsheetsConfig,
            appsScriptUrl: discoveredUrl,
            lastSheetsDbPullAt: new Date().toISOString(),
          };
          saveGoogleSheetsConfig(nextCfg);
          onUpdateConfig(nextCfg);
          if (discoveredUrl && isValidAppsScriptUrl(discoveredUrl)) {
            void saveOneTimeBridgeLinkOnServer({
              spreadsheetId: targetSheetId,
              appsScriptUrl: discoveredUrl,
              linkedBy: currentUserName,
            });
          }
          onClearSyncError?.();
          showSuccess(
            `Berhasil menarik ${preview.totalRows.toLocaleString('id-ID')} baris data dari Google Sheets ke aplikasi.`
          );
        },
      });
    } catch (err) {
      setIsBusy(false);
      showError(err);
    }
  };

  const handleCopyAppsScriptCode = async () => {
    const code = generateAppsScriptBridgeCode(targetSheetId);
    try {
      await navigator.clipboard.writeText(code);
      setAppsScriptCopied(true);
      setTimeout(() => setAppsScriptCopied(false), 2500);
    } catch {
      showError('Gagal menyalin otomatis. Silakan salin manual dari kotak kode di bawah.');
    }
  };

  // Download & Import Semua Data
  const handleDownloadAllJson = () => {
    const { jsonString, fileName, payload } = createFullDataJsonExportString(backupData, {
      schoolName,
      exportedBy: currentUserName,
    });
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showSuccess(
      `Semua data berhasil diunduh ke "${fileName}" (${payload.counts.students} siswa, ${payload.counts.teachers} guru, ${payload.counts.attendanceRecords} presensi).`
    );
  };

  const handleDownloadAllExcel = () => {
    try {
      const { workbook, fileName, totalRows, sheetsCount } = buildFullDataExcelWorkbook(
        backupData,
        {
          schoolName,
          syncedBy: currentUserName,
        }
      );
      XLSX.writeFile(workbook, fileName);
      showSuccess(
        `Semua data berhasil diunduh ke Excel "${fileName}" (${sheetsCount} sheet DB_*, ${totalRows.toLocaleString('id-ID')} baris).`
      );
    } catch (err) {
      showError(err);
    }
  };

  const handleImportAllFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');
    const reader = new FileReader();

    reader.onload = () => {
      try {
        const result = isExcel
          ? parseFullDataImportExcelBuffer(reader.result as ArrayBuffer, backupData, {
              schoolName,
              importedBy: currentUserName,
            })
          : parseFullDataImportJson(String(reader.result || ''), backupData);

        const s = result.summary;
        setPendingConfirm({
          title: `Import Semua Data dari "${file.name}"?`,
          description: `Berkas berisi ${s.studentsCount} siswa, ${s.teachersCount} guru, ${s.classesCount} kelas, ${s.attendanceCount} presensi, ${s.examsCount} ujian, ${s.remedialCount} remedial, & ${s.usersCount} akun admin. Seluruh data di aplikasi${
            hasAppsScriptBridge ? ' dan Google Sheets (via Apps Script)' : ''
          } akan diperbarui sesuai berkas ini.`,
          confirmLabel: 'Import & Terapkan Semua Data',
          tone: 'amber',
          onConfirm: async () => {
            await onRestoreBackup(result.payload);
            showSuccess(
              `Semua data dari "${file.name}" berhasil diimpor (${s.studentsCount} siswa, ${s.attendanceCount} presensi, ${s.examsCount} ujian)${
                hasAppsScriptBridge ? ' & dikirim ke Google Sheets.' : '.'
              }`
            );
          },
        });
      } catch (err) {
        showError(err);
      }
    };

    if (isExcel) {
      reader.readAsArrayBuffer(file);
    } else {
      reader.readAsText(file);
    }
  };

  const requestPruneSnapshots = () => {
    const snapItem = footprint.items.find((i) => i.key === 'examAttempts');
    const count = snapItem?.heavyImagesCount || 0;
    if (count === 0) {
      showSuccess('Tidak ada snapshot webcam ujian lama yang tersimpan.');
      return;
    }
    setPendingConfirm({
      title: 'Bersihkan Snapshot Webcam Ujian Selesai?',
      description: `Akan menghapus ${count} gambar snapshot kamera (~${snapItem?.heavyImagesKb || 0} KB) dari riwayat ujian yang statusnya sudah "selesai". Nilai dan jawaban siswa tetap aman tersimpan.`,
      confirmLabel: 'Bersihkan Snapshot',
      tone: 'rose',
      onConfirm: async () => {
        const cleaned = await onPruneWebcamSnapshots();
        showSuccess(`${cleaned} snapshot kamera ujian selesai berhasil dibersihkan.`);
      },
    });
  };

  if (!isSuperAdmin) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* 1. Primary Google Sheets Apps Script Auto-Sync Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase font-extrabold tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
                Database &amp; Sinkronisasi Otomatis
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isSheetsSyncing ? 'bg-amber-500 animate-ping' : 'bg-emerald-600'
                  }`}
                />
                {isSheetsSyncing
                  ? 'Menyinkronkan...'
                  : hasAppsScriptBridge
                  ? 'Sinkronisasi 2-Arah Aktif (1x Tautan)'
                  : 'Sinkron Otomatis Aktif (Baca Langsung)'}
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 mt-1.5 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              <span>Database Google Sheets &amp; Sinkronisasi Semua Akun/Perangkat</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Setiap perubahan dari akun mana pun (Super Admin, Admin, Wali Kelas, Guru, maupun Siswa) dan perangkat mana pun langsung digabung &amp; disinkronkan secara otomatis melalui database Google Sheets. Tautan Apps Script cukup dilakukan 1x dan otomatis diwariskan ke semua akun &amp; perangkat.
            </p>
          </div>

          <a
            href={targetSheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs rounded-xl transition shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Buka Google Sheets</span>
          </a>
        </div>

        {statusBanner && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              statusBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : statusBanner.type === 'info'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                statusBanner.type === 'success'
                  ? 'text-emerald-600'
                  : statusBanner.type === 'info'
                  ? 'text-amber-600'
                  : 'text-rose-600'
              }`}
            />
            <span>{statusBanner.message}</span>
          </div>
        )}

        {sheetsSyncError && (
          <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Kegagalan Auto-Sync Terakhir:</p>
              <p className="mt-0.5">{sheetsSyncError}</p>
            </div>
          </div>
        )}

        {/* Spreadsheet Target + One-Time Apps Script Link */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5">
            <label
              htmlFor="target-sheet-input"
              className="text-xs font-bold text-slate-800 flex items-center gap-1.5"
            >
              <Link2 className="w-4 h-4 text-blue-600" />
              <span>1. ID / URL Google Spreadsheet Target</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="target-sheet-input"
                type="text"
                value={sheetInput}
                onChange={(e) => setSheetInput(e.target.value)}
                placeholder="Tempel URL atau Spreadsheet ID..."
                className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={handleSaveTargetSheet}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
              >
                Simpan Target
              </button>
              {extractSpreadsheetId(sheetInput) !== PRIMARY_GOOGLE_SHEET_ID && (
                <button
                  type="button"
                  onClick={handleResetPrimarySheet}
                  className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold rounded-xl transition cursor-pointer shrink-0"
                >
                  Pakai Sheet Utama
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500 font-mono truncate">
              Aktif: {gsheetsConfig.spreadsheetTitle || 'Spreadsheet Sekolah'} ({targetSheetId})
            </p>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="apps-script-url-input"
                className="text-xs font-bold text-emerald-950 flex items-center gap-1.5"
              >
                <CloudUpload className="w-4 h-4 text-emerald-700" />
                <span>2. Tautan Penulis Google Apps Script (Cukup 1x)</span>
              </label>
              {hasAppsScriptBridge && !isEditingAppsScriptLink && (
                <button
                  type="button"
                  onClick={() => setIsEditingAppsScriptLink(true)}
                  className="px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold transition cursor-pointer"
                >
                  Ubah Tautan
                </button>
              )}
            </div>

            {hasAppsScriptBridge && !isEditingAppsScriptLink ? (
              <div className="p-3 rounded-xl bg-white border border-emerald-200 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-xs font-bold text-emerald-900">
                    Tautan Aktif &amp; Tersimpan Permanen (Tidak Perlu Menautkan Ulang)
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono truncate">
                    {gsheetsConfig.appsScriptUrl}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="apps-script-url-input"
                    type="url"
                    value={appsScriptInput}
                    onChange={(e) => setAppsScriptInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec (opsional)"
                    className="flex-1 px-3 py-2 bg-white border border-emerald-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={handleSaveAndSyncAppsScript}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer shrink-0"
                  >
                    {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Tautkan 1x &amp; Sinkronkan</span>
                  </button>
                  {hasAppsScriptBridge && (
                    <button
                      type="button"
                      onClick={() => {
                        setAppsScriptInput(gsheetsConfig.appsScriptUrl || '');
                        setIsEditingAppsScriptLink(false);
                      }}
                      className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer shrink-0"
                    >
                      Batal
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-emerald-900">
                  Cukup tempel sekali saja untuk mengaktifkan kirim otomatis ke Google Sheets di semua perangkat. Tanpa tautan ini pun aplikasi tetap bisa membaca Google Sheets &amp; menyinkronkan perubahan.
                </p>
              </>
            )}
          </div>
        </div>

        {/* Manual Sync Controls & Auto-Sync Toggle */}
        <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/30 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                Kontrol Tabel Database Sheets ({DB_SHEET_SPECS.length} Tab • ~
                {totalTextRecordsCount.toLocaleString('id-ID')} Baris)
              </h4>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {gsheetsConfig.lastSheetsDbPushAt
                  ? `Terakhir terkirim: ${new Date(
                      gsheetsConfig.lastSheetsDbPushAt
                    ).toLocaleString('id-ID')}${
                      gsheetsConfig.lastSheetsDbPushSummary
                        ? ` (${gsheetsConfig.lastSheetsDbPushSummary})`
                        : ''
                    }`
                  : 'Sinkronisasi otomatis berjalan di latar belakang & tabel dimuat saat dibuka.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isBusy}
                onClick={requestPullFromSheets}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Tarik Data dari Sheets</span>
              </button>

              {hasAppsScriptBridge && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={requestPushAllViaAppsScript}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  <CloudUpload className="w-4 h-4" />
                  <span>Kirim Semua ke Sheets</span>
                </button>
              )}

              <button
                type="button"
                disabled={isInspectingDb}
                onClick={handleTestAppsScriptBridge}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 border border-slate-300 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isInspectingDb ? 'animate-spin' : ''}`}
                />
                <span>Uji &amp; Cek Isi Tabel</span>
              </button>
            </div>
          </div>

          {/* Auto-Sync Config Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3 rounded-xl bg-white border border-emerald-200/80 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={gsheetsConfig.autoSheetsDbSyncEnabled !== false}
                  onChange={(e) => {
                    const next: GoogleSheetsSyncConfig = {
                      ...gsheetsConfig,
                      autoSheetsDbSyncEnabled: e.target.checked,
                    };
                    saveGoogleSheetsConfig(next);
                    onUpdateConfig(next);
                  }}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>Aktifkan Auto-Sync ke Google Sheets</span>
              </label>

              {gsheetsConfig.autoSheetsDbSyncEnabled !== false && (
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-emerald-900">
                  <input
                    type="checkbox"
                    checked={gsheetsConfig.autoSheetsDbRealtimeOnChange !== false}
                    onChange={(e) => {
                      const next: GoogleSheetsSyncConfig = {
                        ...gsheetsConfig,
                        autoSheetsDbRealtimeOnChange: e.target.checked,
                      };
                      saveGoogleSheetsConfig(next);
                      onUpdateConfig(next);
                    }}
                    className="w-3.5 h-3.5 accent-emerald-600"
                  />
                  <span>Kirim otomatis (~2 detik) setiap data berubah</span>
                </label>
              )}
            </div>

            {gsheetsConfig.autoSheetsDbSyncEnabled !== false && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-slate-500">Sync berkala:</span>
                <select
                  value={gsheetsConfig.autoSheetsDbSyncIntervalMinutes ?? 30}
                  onChange={(e) => {
                    const next: GoogleSheetsSyncConfig = {
                      ...gsheetsConfig,
                      autoSheetsDbSyncIntervalMinutes: Number(e.target.value),
                    };
                    saveGoogleSheetsConfig(next);
                    onUpdateConfig(next);
                  }}
                  className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                >
                  <option value={0}>Hanya saat ada perubahan</option>
                  <option value={15}>Setiap 15 menit</option>
                  <option value={30}>Setiap 30 menit</option>
                  <option value={60}>Setiap 1 jam</option>
                </select>
              </div>
            )}
          </div>

          {/* 18-Tab Status Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {DB_SHEET_SPECS.map((spec) => {
              const inspected = dbInspection?.tabs.find((t) => t.tabName === spec.tabName);
              const localCount =
                spec.key === 'STUDENTS'
                  ? backupData.students.length
                  : spec.key === 'TEACHERS'
                  ? backupData.teachers.length
                  : spec.key === 'CLASSES'
                  ? backupData.schoolClasses.length
                  : spec.key === 'CATEGORIES'
                  ? backupData.categories.length
                  : spec.key === 'ATTENDANCE'
                  ? backupData.attendanceRecords.length
                  : spec.key === 'EXAM_SUBJECTS'
                  ? backupData.examSubjects.length
                  : spec.key === 'EXAM_QUESTIONS'
                  ? backupData.examQuestions.length
                  : spec.key === 'EXAMS'
                  ? backupData.exams.length
                  : spec.key === 'EXAM_ATTEMPTS'
                  ? backupData.examAttempts.length
                  : spec.key === 'REMEDIAL'
                  ? backupData.remedialRecords.length
                  : spec.key === 'SEMESTER_RANKS'
                  ? backupData.semesterRanks.length
                  : spec.key === 'ANNOUNCEMENTS'
                  ? backupData.announcements.length
                  : spec.key === 'PERSONAL_ANNOUNCEMENTS'
                  ? Object.keys(backupData.studentPersonalAnnouncements || {}).length
                  : spec.key === 'ORGANIZATIONS'
                  ? backupData.organizations.length
                  : spec.key === 'ADMIN_USERS'
                  ? backupData.users?.length || 0
                  : spec.key === 'PORTAL_ACCOUNTS'
                  ? Object.keys(backupData.studentAccounts || {}).length +
                    Object.keys(backupData.teacherAccounts || {}).length
                  : spec.key === 'UPLOADS'
                  ? backupData.uploads?.length || 0
                  : 6;

              return (
                <div
                  key={spec.tabName}
                  title={spec.description}
                  className="bg-white px-2.5 py-2 rounded-xl border border-slate-200/90 text-[11px] space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono font-bold text-emerald-800 truncate">
                      {spec.tabName}
                    </span>
                    <span className="font-mono font-extrabold text-slate-900 shrink-0">
                      {inspected ? (inspected.exists ? inspected.rowCount : '-') : localCount}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">{spec.label}</p>
                  {inspected && (
                    <p className="text-[9px] text-slate-400">
                      {inspected.exists
                        ? `Sheets: ${inspected.rowCount} • Lokal: ${localCount}`
                        : `Belum dibuat • Lokal: ${localCount}`}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Collapsible Apps Script Setup & Code.gs Generator */}
          <div className="rounded-xl bg-white border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowAppsScriptGuide((prev) => !prev)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 transition cursor-pointer"
            >
              <span className="text-xs font-bold text-slate-800">
                Panduan Pasang &amp; Salin Kode Apps Script (Code.gs)
              </span>
              {showAppsScriptGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
              )}
            </button>

            {showAppsScriptGuide && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-100 space-y-3 text-xs">
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-600">
                  <li>
                    Buka Google Sheets Anda lalu klik <b>Ekstensi → Apps Script</b>.
                  </li>
                  <li>
                    Hapus kode lama di <span className="font-mono">Code.gs</span>, klik tombol{' '}
                    <b>Salin Kode Apps Script</b> di bawah lalu tempelkan ke editor dan simpan.
                  </li>
                  <li>
                    Klik <b>Deploy → New deployment → Select type: Web app</b>.
                  </li>
                  <li>
                    Pastikan <b>Execute as: Me</b> dan <b>Who has access: Anyone</b> (wajib Anyone agar aplikasi bisa mengirim data otomatis).
                  </li>
                  <li>
                    Salin <b>Web app URL</b> berakhiran <span className="font-mono">/exec</span> ke kolom di atas, lalu klik <b>Simpan &amp; Kirim Data</b>.
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyAppsScriptCode}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-semibold rounded-lg text-[11px] cursor-pointer"
                  >
                    {appsScriptCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Kode Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Salin Kode Apps Script</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAppsScriptCode((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] cursor-pointer"
                  >
                    <span>
                      {showAppsScriptCode ? 'Tutup Pratinjau Kode' : 'Lihat Kode Code.gs'}
                    </span>
                  </button>
                </div>

                {showAppsScriptCode && (
                  <pre className="p-3 rounded-xl bg-slate-900 text-emerald-200 text-[10px] font-mono overflow-x-auto max-h-60 leading-relaxed">
                    {generateAppsScriptBridgeCode(targetSheetId)}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Download Semua Data & Import Semua Data Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <span className="text-[11px] uppercase font-extrabold tracking-wider text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-md">
              Portabilitas Data Lengkap
            </span>
            <h3 className="text-base font-bold text-slate-900 mt-1 flex items-center gap-2">
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Download Semua Data &amp; Import Semua Data</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh seluruh data sekolah ({DB_SHEET_SPECS.length} tabel lengkap: siswa, guru, kelas, presensi, ujian, remedial, ranking, pengumuman, akun &amp; pengaturan) dalam satu berkas JSON atau Excel, lalu impor kembali kapan saja.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={handleDownloadAllJson}
            className="flex items-center gap-3 p-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-left shadow-xs transition active:scale-[0.99] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold">Download Semua Data (.json)</p>
              <p className="text-[11px] text-emerald-100 mt-0.5">
                Cadangan 100% utuh siap import ulang
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={handleDownloadAllExcel}
            className="flex items-center gap-3 p-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-left shadow-xs transition active:scale-[0.99] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold">Download Semua Data (.xlsx)</p>
              <p className="text-[11px] text-blue-100 mt-0.5">
                18 sheet Excel DB_* siap buka &amp; arsip
              </p>
            </div>
          </button>

          <label className="flex items-center gap-3 p-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border-2 border-dashed border-amber-300 text-left transition cursor-pointer">
            <div className="w-10 h-10 rounded-xl bg-amber-200/70 flex items-center justify-center shrink-0 text-amber-800">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-extrabold">Import Semua Data (.json / .xlsx)</p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                Pulihkan seluruh tabel &amp; sync ke Sheets
              </p>
            </div>
            <input
              type="file"
              accept=".json,.xlsx,.xls,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleImportAllFile}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* 3. Payload Size & Media Maintenance Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-emerald-600" />
              <span>Ringkasan Ukuran Data &amp; Pemeliharaan Media</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau ukuran cache lokal dan hapus snapshot kamera ujian lama yang sudah selesai.
            </p>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold shrink-0">
            Total Data: {footprint.totalKb} KB ({footprint.totalHeavyImagesKb} KB Gambar)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {footprint.items.map((item) => (
            <div
              key={item.key}
              className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1"
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                <span>{item.label}</span>
                <span className="font-mono text-emerald-700">{item.totalKb} KB</span>
              </div>
              <p className="text-[11px] text-slate-500">
                {item.count} item
                {item.heavyImagesCount > 0
                  ? ` • ${item.heavyImagesCount} gambar (${item.heavyImagesKb} KB)`
                  : ''}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Tips: Bersihkan snapshot webcam ujian selesai agar ukuran download JSON dan cache lokal tetap ringan.
            </span>
          </p>
          <button
            type="button"
            disabled={isBusy}
            onClick={requestPruneSnapshots}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold rounded-xl transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Bersihkan Snapshot Webcam Ujian Selesai</span>
          </button>
        </div>
      </div>

      {/* Confirmation Modal */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  pendingConfirm.tone === 'rose'
                    ? 'bg-rose-100 text-rose-700'
                    : pendingConfirm.tone === 'amber'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900">{pendingConfirm.title}</h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setPendingConfirm(null)}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={async () => {
                  setIsBusy(true);
                  setStatusBanner(null);
                  try {
                    await pendingConfirm.onConfirm();
                  } catch (err) {
                    showError(err);
                  } finally {
                    setIsBusy(false);
                    setPendingConfirm(null);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${
                  pendingConfirm.tone === 'rose'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : pendingConfirm.tone === 'amber'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-700 hover:bg-emerald-800'
                }`}
              >
                {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{pendingConfirm.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
