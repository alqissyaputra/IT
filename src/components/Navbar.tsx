import { useState, useEffect } from 'react';
import { User } from '../types';
import { SchoolLogo } from './common/SchoolLogo';
import { hasUploadedPhoto } from '../utils/imageUtils';
import {
  Clock,
  QrCode,
  LogOut,
  ChevronDown,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Database,
} from 'lucide-react';

interface NavbarProps {
  currentUser: User;
  isDesktopSidebarOpen: boolean;
  onToggleDesktopSidebar: () => void;
  onToggleSidebarMobile: () => void;
  onOpenScanner: () => void;
  onOpenExamSettings?: () => void;
  onOpenDatabase?: () => void;
  appsScriptConfigured?: boolean;
  isSheetsSyncing?: boolean;
  sheetsSyncError?: string | null;
  onLogout: () => void;
  canScan?: boolean;
  profilePhotoUrl?: string;
}

export function Navbar({
  currentUser,
  isDesktopSidebarOpen,
  onToggleDesktopSidebar,
  onToggleSidebarMobile,
  onOpenScanner,
  onOpenExamSettings,
  onOpenDatabase,
  appsScriptConfigured = false,
  isSheetsSyncing = false,
  sheetsSyncError = null,
  onLogout,
  canScan = true,
  profilePhotoUrl,
}: NavbarProps) {
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isSuperAdmin = currentUser.role === 'super_admin';

  useEffect(() => {
    const docAny = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement || docAny.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      const docAny = document as Document & {
        webkitFullscreenElement?: Element | null;
        webkitExitFullscreen?: () => Promise<void> | void;
      };
      if (!document.fullscreenElement && !docAny.webkitFullscreenElement) {
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await Promise.resolve(docEl.webkitRequestFullscreen());
        }
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (docAny.webkitExitFullscreen) {
          await Promise.resolve(docAny.webkitExitFullscreen());
        }
      }
    } catch {
      // Ignore if fullscreen is blocked by iframe/browser policy
    }
  };

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' WIB'
      );
      setDateStr(now.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' }));
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 md:px-6 py-3 transition-all ${
        isDesktopSidebarOpen ? 'lg:pl-[276px]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
        {/* Left: Sidebar Toggle (Mobile + Desktop) & Brand */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Mobile drawer toggle */}
          <button
            type="button"
            onClick={onToggleSidebarMobile}
            title="Buka / Tutup Menu"
            className="p-2 rounded-xl text-slate-600 hover:bg-slate-100 lg:hidden transition cursor-pointer shrink-0"
            aria-label="Buka / Tutup Menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          {/* Desktop sidebar open/close toggle */}
          <button
            type="button"
            onClick={onToggleDesktopSidebar}
            title={isDesktopSidebarOpen ? 'Tutup Menu Samping' : 'Buka Menu Samping'}
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition cursor-pointer whitespace-nowrap shrink-0 text-xs font-semibold"
            aria-label={isDesktopSidebarOpen ? 'Tutup Menu' : 'Buka Menu'}
          >
            {isDesktopSidebarOpen ? (
              <PanelLeftClose className="w-4 h-4 text-emerald-700" />
            ) : (
              <PanelLeftOpen className="w-4 h-4 text-emerald-700" />
            )}
            <span>{isDesktopSidebarOpen ? 'Tutup Menu' : 'Buka Menu'}</span>
          </button>

          <div className="flex items-center gap-2.5 min-w-0">
            <div className="shrink-0">
              <SchoolLogo size="md" />
            </div>
            <div className="hidden sm:block min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-extrabold text-slate-900 text-sm xl:text-base leading-tight tracking-tight truncate">
                  SMA IT AL ITTIHAD
                </h1>
              </div>
              <p
                className={`text-[11px] text-emerald-800 font-medium truncate ${
                  isDesktopSidebarOpen ? 'hidden 2xl:block' : 'hidden xl:block'
                }`}
              >
                Sistem Presensi Siswa &amp; Sholat Berjamaah Real-Time
              </p>
            </div>
          </div>
        </div>

        {/* Center: Live Clock & Date */}
        <div
          className={`items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 shrink-0 ${
            isDesktopSidebarOpen ? 'hidden 2xl:flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-center gap-1.5 font-mono tabular-nums font-bold text-slate-900">
            <Clock className="w-3.5 h-3.5 text-emerald-600" />
            <span>{timeStr}</span>
          </div>
          <span className="text-slate-300">|</span>
          <span className="font-medium text-slate-700 whitespace-nowrap">{dateStr}</span>
        </div>

        {/* Right: Quick Scan, Fullscreen, API Status & User Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Fullscreen Toggle Button */}
          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Keluar Layar Penuh' : 'Mode Layar Penuh'}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 text-emerald-700" />
            ) : (
              <Maximize2 className="w-4 h-4 text-emerald-700" />
            )}
            <span className="hidden 2xl:inline">{isFullscreen ? 'Keluar Fullscreen' : 'Fullscreen'}</span>
          </button>

          {/* Dedicated Super Admin Exam Hub Button */}
          {isSuperAdmin && onOpenExamSettings && (
            <button
              type="button"
              onClick={onOpenExamSettings}
              title="Pusat Pengaturan Ujian, Mapel Per Angkatan/Kelas & Pemantauan"
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700" />
              <span>Pengaturan Ujian</span>
            </button>
          )}

          {/* Google Sheets Apps Script Database Quick Status (Super Admin only) */}
          {isSuperAdmin && onOpenDatabase && (
            <button
              type="button"
              onClick={onOpenDatabase}
              title={
                sheetsSyncError
                  ? `Sinkronisasi Apps Script gagal: ${sheetsSyncError}`
                  : appsScriptConfigured
                  ? 'Sinkronisasi otomatis Google Sheets via Apps Script aktif — klik untuk kelola Database & Download Semua Data'
                  : 'Apps Script Google Sheets belum dipasang — klik untuk pasang URL Web App'
              }
              className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                sheetsSyncError
                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200'
                  : appsScriptConfigured
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  sheetsSyncError
                    ? 'bg-rose-500'
                    : isSheetsSyncing
                    ? 'bg-amber-500 animate-ping'
                    : appsScriptConfigured
                    ? 'bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              <Database className="w-3.5 h-3.5" />
              <span>
                {sheetsSyncError
                  ? 'Sheets Error'
                  : isSheetsSyncing
                  ? 'Sync Sheets...'
                  : appsScriptConfigured
                  ? 'Sheets Aktif'
                  : 'Setup Apps Script'}
              </span>
            </button>
          )}

          {/* Direct Scan QR Button */}
          {canScan && (
            <button
              type="button"
              onClick={onOpenScanner}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm transition active:scale-95 cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">Pindai QR</span>
            </button>
          )}

          {/* User Profile Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition cursor-pointer"
            >
              {currentUser.role === 'siswa' || Boolean(currentUser.teacherId) ? (
                <div
                  className={`w-7 h-7 rounded-lg overflow-hidden flex items-center justify-center shrink-0 ${
                    hasUploadedPhoto(profilePhotoUrl)
                      ? 'border border-slate-200 bg-white'
                      : 'border border-dashed border-slate-300 bg-slate-100'
                  }`}
                >
                  {hasUploadedPhoto(profilePhotoUrl) ? (
                    <img
                      src={profilePhotoUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : null}
                </div>
              ) : (
                <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                  {hasUploadedPhoto(profilePhotoUrl) ? (
                    <img
                      src={profilePhotoUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    currentUser.name.charAt(0)
                  )}
                </div>
              )}
              <div className="text-left hidden sm:block">
                <p className="text-xs font-bold text-slate-800 leading-tight max-w-[120px] truncate">
                  {currentUser.name.split(',')[0]}
                </p>
                <p className="text-[10px] text-slate-400 font-semibold capitalize">
                  {currentUser.role === 'walas'
                    ? `Walas${currentUser.assignedClassId ? ` (${currentUser.assignedClassId})` : ''}`
                    : currentUser.role === 'siswa'
                    ? `Siswa${currentUser.assignedClassId ? ` (${currentUser.assignedClassId})` : ''}`
                    : currentUser.role.replace('_', ' ')}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {isDropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white shadow-2xl border border-slate-200 p-2 z-50 animate-fade-in text-xs">
                <div className="px-3 py-2 border-b border-slate-100">
                  <p className="font-bold text-slate-900">{currentUser.name}</p>
                  <p className="text-slate-400 font-mono text-[10px]">@{currentUser.username}</p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase">
                    {currentUser.role === 'walas'
                      ? `WALAS${currentUser.assignedClassId ? ` · KELAS ${currentUser.assignedClassId}` : ''}`
                      : currentUser.role === 'siswa'
                      ? `SISWA${currentUser.assignedClassId ? ` · ${currentUser.assignedClassId}` : ''}`
                      : currentUser.role.replace('_', ' ')}
                  </span>
                </div>

                <div className="pt-1.5">
                  {isSuperAdmin && onOpenDatabase && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDropdownOpen(false);
                        onOpenDatabase();
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-100 flex items-center gap-2 transition cursor-pointer"
                    >
                      <Database className="w-4 h-4 text-emerald-600" />
                      <span>Database &amp; Download Data</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition font-medium cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{currentUser.role === 'siswa' ? 'Keluar Portal Siswa' : 'Keluar Portal Admin'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
