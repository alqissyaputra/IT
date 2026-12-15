import React, { useState, useMemo } from 'react';
import {
  AnnouncementCategory,
  AnnouncementPriority,
  SharedAnnouncement,
  User,
} from '../../types';
import { sanitizeDocId } from '../../services/crypto';
import {
  Megaphone,
  Plus,
  Pin,
  Trash2,
  Edit3,
  Search,
  Copy,
  CheckCircle,
  AlertTriangle,
  Clock,
  Layers,
  X,
} from 'lucide-react';

interface AnnouncementsViewProps {
  announcements: SharedAnnouncement[];
  currentUser: User;
  availableClasses: string[];
  onSaveAnnouncement: (item: SharedAnnouncement) => Promise<void> | void;
  onDeleteAnnouncement: (id: string) => Promise<void> | void;
}

const CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  pengumuman: 'Pengumuman Resmi',
  catatan_piket: 'Catatan Piket Harian',
  evaluasi: 'Evaluasi & Pembinaan',
  jadwal: 'Agenda & Jadwal',
};

const PRIORITY_STYLES: Record<
  AnnouncementPriority,
  { label: string; badgeClass: string; cardBorder: string }
> = {
  normal: {
    label: 'Normal',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    cardBorder: 'border-slate-200/90',
  },
  penting: {
    label: 'Penting',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardBorder: 'border-amber-300',
  },
  mendesak: {
    label: 'Mendesak',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
    cardBorder: 'border-rose-300',
  },
};

export function AnnouncementsView({
  announcements,
  currentUser,
  availableClasses,
  onSaveAnnouncement,
  onDeleteAnnouncement,
}: AnnouncementsViewProps) {
  const isSuperAdmin = currentUser.role === 'super_admin';
  const walasClassId =
    currentUser.role === 'walas' ? currentUser.assignedClassId : undefined;

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('pengumuman');
  const [priority, setPriority] = useState<AnnouncementPriority>('normal');
  const [targetClassId, setTargetClassId] = useState<string>(walasClassId || 'all');
  const [isPinned, setIsPinned] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterPinnedOnly, setFilterPinnedOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const showNotice = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setContent('');
    setCategory('pengumuman');
    setPriority('normal');
    setTargetClassId(walasClassId || 'all');
    setIsPinned(false);
    setIsFormOpen(false);
  };

  const startCreate = () => {
    resetForm();
    setIsFormOpen(true);
  };

  const startEdit = (item: SharedAnnouncement) => {
    setEditingId(item.id);
    setTitle(item.title);
    setContent(item.content);
    setCategory(item.category);
    setPriority(item.priority);
    setTargetClassId(item.targetClassId || 'all');
    setIsPinned(item.isPinned);
    setIsFormOpen(true);
  };

  const visibleAnnouncements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return announcements.filter((item) => {
      if (
        walasClassId &&
        item.targetClassId &&
        item.targetClassId !== 'all' &&
        item.targetClassId !== walasClassId &&
        item.authorUsername !== currentUser.username
      ) {
        return false;
      }
      if (filterCategory !== 'all' && item.category !== filterCategory) return false;
      if (filterPinnedOnly && !item.isPinned) return false;
      if (q) {
        const hay = `${item.title} ${item.content} ${item.authorName} ${item.targetClassId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    announcements,
    walasClassId,
    currentUser.username,
    filterCategory,
    filterPinnedOnly,
    searchQuery,
  ]);

  const pinnedCount = useMemo(
    () => announcements.filter((a) => a.isPinned).length,
    [announcements]
  );
  const urgentCount = useMemo(
    () => announcements.filter((a) => a.priority === 'penting' || a.priority === 'mendesak').length,
    [announcements]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setIsSaving(true);
    try {
      const existing = editingId ? announcements.find((a) => a.id === editingId) : undefined;
      const nowIso = new Date().toISOString();
      const payload: SharedAnnouncement = {
        id: existing
          ? existing.id
          : sanitizeDocId(`${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'ann'),
        title: title.trim(),
        content: content.trim(),
        category,
        priority,
        targetClassId: targetClassId || 'all',
        isPinned,
        authorUsername: existing?.authorUsername || currentUser.username,
        authorName: existing?.authorName || currentUser.name,
        authorRole: existing?.authorRole || currentUser.role,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: existing ? nowIso : undefined,
      };

      await onSaveAnnouncement(payload);
      showNotice(
        existing
          ? 'Pengumuman / catatan bersama berhasil diperbarui.'
          : 'Pengumuman / catatan bersama berhasil dipublikasikan ke semua perangkat.'
      );
      resetForm();
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePin = async (item: SharedAnnouncement) => {
    await onSaveAnnouncement({
      ...item,
      isPinned: !item.isPinned,
      updatedAt: new Date().toISOString(),
    });
    showNotice(
      !item.isPinned
        ? `"${item.title}" disematkan di urutan teratas.`
        : `"${item.title}" dilepas dari sematan.`
    );
  };

  const handleCopyText = async (item: SharedAnnouncement) => {
    const targetLabel =
      item.targetClassId && item.targetClassId !== 'all'
        ? `Kelas ${item.targetClassId}`
        : 'Seluruh Sekolah';
    const text = `[${CATEGORY_LABELS[item.category].toUpperCase()} - ${targetLabel}]\n${item.title}\n\n${item.content}\n\n— ${item.authorName}`;
    try {
      await navigator.clipboard.writeText(text);
      showNotice('Isi pengumuman disalin ke clipboard.');
    } catch {
      showNotice('Gagal menyalin otomatis. Silakan salin teks secara manual.');
    }
  };

  const canManageItem = (item: SharedAnnouncement) =>
    isSuperAdmin || item.authorUsername === currentUser.username;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase font-extrabold tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
              Komunikasi Internal Sekolah
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
              <Pin className="w-3 h-3" />
              <span>{pinnedCount} Disematkan</span>
            </span>
            {urgentCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                <AlertTriangle className="w-3 h-3" />
                <span>{urgentCount} Penting / Mendesak</span>
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1.5">
            Pengumuman &amp; Catatan Bersama
          </h2>
          <p className="text-slate-500 text-xs mt-0.5">
            Papan informasi, catatan piket harian, dan instruksi bersama yang tersinkron real-time untuk Admin dan Wali Kelas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => (isFormOpen ? resetForm() : startCreate())}
          className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95 cursor-pointer shrink-0"
        >
          {isFormOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{isFormOpen ? 'Tutup Form' : 'Buat Pengumuman / Catatan'}</span>
        </button>
      </div>

      {feedbackMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Create / Edit Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="bg-emerald-50/50 p-5 rounded-2xl border border-emerald-200 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-emerald-950 text-sm flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-emerald-700" />
              <span>
                {editingId
                  ? 'Edit Pengumuman / Catatan Bersama'
                  : 'Tulis Pengumuman atau Catatan Bersama Baru'}
              </span>
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Judul Pengumuman / Catatan *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Jadwal Pembinaan Siswa & Apel Pagi Besok"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="pengumuman">Pengumuman Resmi</option>
                <option value="catatan_piket">Catatan Piket Harian</option>
                <option value="evaluasi">Evaluasi &amp; Pembinaan</option>
                <option value="jadwal">Agenda &amp; Jadwal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Prioritas
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="normal">Normal</option>
                <option value="penting">Penting</option>
                <option value="mendesak">Mendesak</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Sasaran Kelas / Penerima
              </label>
              <select
                value={targetClassId}
                onChange={(e) => setTargetClassId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="all">Semua Kelas / Umum Sekolah</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Khusus Kelas {cls}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-4">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 rounded"
                />
                <span>Sematkan (Pin) di posisi paling atas &amp; Dashboard</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Isi Pengumuman / Catatan Bersama *
            </label>
            <textarea
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Tuliskan detail informasi, catatan kejadian piket, atau instruksi untuk guru piket dan wali kelas..."
              className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-semibold cursor-pointer hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              {isSaving
                ? 'Menyimpan...'
                : editingId
                ? 'Simpan Perubahan'
                : 'Publikasikan Sekarang'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
          >
            <option value="all">Semua Kategori ({announcements.length})</option>
            <option value="pengumuman">Pengumuman Resmi</option>
            <option value="catatan_piket">Catatan Piket Harian</option>
            <option value="evaluasi">Evaluasi &amp; Pembinaan</option>
            <option value="jadwal">Agenda &amp; Jadwal</option>
          </select>

          <button
            type="button"
            onClick={() => setFilterPinnedOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
              filterPinnedOnly
                ? 'bg-amber-100 border-amber-300 text-amber-900'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
            <span>Disematkan Saja</span>
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul, isi, atau penulis..."
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
          />
        </div>
      </div>

      {/* Announcements List */}
      {visibleAnnouncements.length === 0 ? (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-2">
          <Megaphone className="w-10 h-10 mx-auto text-slate-300" />
          <h3 className="text-sm font-bold text-slate-800">
            Belum ada pengumuman atau catatan bersama
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Klik tombol <b>Buat Pengumuman / Catatan</b> di kanan atas untuk menulis informasi yang langsung tampil di semua perangkat admin dan wali kelas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {visibleAnnouncements.map((item) => {
            const pStyle = PRIORITY_STYLES[item.priority] || PRIORITY_STYLES.normal;
            const editable = canManageItem(item);
            const dateDisplay = new Date(item.updatedAt || item.createdAt).toLocaleString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={item.id}
                className={`bg-white p-5 rounded-2xl border-2 shadow-2xs space-y-3 transition ${
                  item.isPinned ? 'border-emerald-400 bg-emerald-50/15' : pStyle.cardBorder
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-700 text-white uppercase">
                          <Pin className="w-3 h-3" />
                          <span>Disematkan</span>
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${pStyle.badgeClass}`}
                      >
                        {pStyle.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                        <Layers className="w-3 h-3 text-slate-500" />
                        <span>
                          {item.targetClassId && item.targetClassId !== 'all'
                            ? `Kelas ${item.targetClassId}`
                            : 'Umum / Semua Kelas'}
                        </span>
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyText(item)}
                      title="Salin Teks Pengumuman"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin</span>
                    </button>

                    {editable && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleTogglePin(item)}
                          title={item.isPinned ? 'Lepas Sematan' : 'Sematkan di Atas'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                            item.isPinned
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : 'bg-white hover:bg-emerald-50 text-emerald-800 border-emerald-200'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                          <span>{item.isPinned ? 'Tersemat' : 'Sematkan'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => startEdit(item)}
                          title="Edit Catatan"
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-800 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteAnnouncement(item.id);
                                setConfirmDeleteId(null);
                                showNotice(`"${item.title}" dihapus dari pengumuman bersama.`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                            >
                              Yakin Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-semibold cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Hapus Pengumuman"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-800 leading-relaxed whitespace-pre-line">
                  {item.content}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-1">
                  <div>
                    Ditulis oleh <b className="text-slate-800">{item.authorName}</b> (
                    <span className="uppercase font-semibold">
                      {item.authorRole === 'walas' ? 'Walas' : item.authorRole.replace('_', ' ')}
                    </span>
                    )
                  </div>
                  <div className="inline-flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span>
                      {item.updatedAt ? 'Diperbarui ' : ''}
                      {dateDisplay} WIB
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
