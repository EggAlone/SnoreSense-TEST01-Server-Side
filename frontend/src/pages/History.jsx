/**
 * ════════════════════════════════════════════════════════════════════
 *  pages/History.jsx — คลังเก็บไฟล์เสียงและประวัติการกรนทั้งหมด
 * ════════════════════════════════════════════════════════════════════
 *
 * จุดประสงค์:
 * ─────────────────────────────────────────────────────────────────
 * แสดงรายการเหตุการณ์การกรนทั้งหมดที่ ESP32 อัปโหลดเข้าระบบ
 * แต่ละแถวมีตัวเล่นเสียง (HTML5 audio) ให้ฟังย้อนหลัง และปุ่มลบ
 * เพื่อนำไฟล์ออกจากทั้งฐานข้อมูลและดิสก์
 *
 * Pagination ใช้ ?page + ?limit ตามที่ backend รองรับ (max 100/หน้า)
 * ════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Trash2, Volume2, Cpu, Clock, ChevronLeft, ChevronRight, RefreshCw, Headphones,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getSnoreLogs, deleteSnoreLog } from '../services/api';
import VolumeTrendChart from '../components/VolumeTrendChart';

const PAGE_SIZE = 20;

// audioFileUrl เก็บเป็น path สัมพัทธ์ (/audios/...) — production ที่ frontend
// อยู่คนละ origin กับ backend ต้องเติม VITE_BACKEND_URL ให้ <audio src> ใช้ได้
const audioBase = import.meta.env.VITE_BACKEND_URL || '';
const toAudioSrc = (url) => (url ? `${audioBase}${url}` : null);

// ── Helpers: รูปแบบวันเวลา / ระดับเสียง ───────────────────────────────────
const formatThaiDateTime = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return (
    d.toLocaleDateString('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }) +
    ' · ' +
    d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) +
    ' น.'
  );
};

const VolumeBadge = ({ db }) => {
  if (db == null) return <span className="text-slate-300 text-sm">—</span>;
  const v = Number(db);
  const tone =
    v >= 70 ? 'bg-red-50 text-red-700 border-red-200' :
    v >= 50 ? 'bg-amber-50 text-amber-700 border-amber-200' :
              'bg-emerald-50 text-emerald-700 border-emerald-200';
  const label = v >= 70 ? 'ดัง' : v >= 50 ? 'ปานกลาง' : 'เบา';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold ${tone}`}>
      <Volume2 className="w-3 h-3" />
      {v.toFixed(1)} dB · {label}
    </span>
  );
};

// ── Main page ──────────────────────────────────────────────────────────────
export default function History() {
  const [logs, setLogs]               = useState([]);
  const [total, setTotal]             = useState(0);
  const [pages, setPages]             = useState(1);
  const [page, setPage]               = useState(1);
  const [deviceId, setDeviceId]       = useState(null);
  const [loading, setLoading]         = useState(true);
  const [deletingId, setDeletingId]   = useState(null);

  // silent=true ใช้กับ polling เพื่อไม่ให้ spinner กระพริบทุก 5 วินาที
  const fetchLogs = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await getSnoreLogs({ page, limit: PAGE_SIZE, order: 'desc' });
      setLogs(data.logs ?? []);
      setTotal(data.total ?? 0);
      setPages(data.pages ?? 1);
      setDeviceId(data.espDeviceId ?? null);
    } catch {
      if (!silent) toast.error('ไม่สามารถโหลดประวัติการบันทึกได้');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page]);

  // โหลดครั้งแรก / เมื่อเปลี่ยนหน้า
  useEffect(() => { fetchLogs(); }, [fetchLogs]);

  // Auto-refresh ทุก 5 วินาที — เฉพาะตอนอยู่หน้าแรก (เพราะข้อมูลใหม่จะปรากฏที่นั่น)
  // ตอนผู้ใช้เปิดหน้าอื่น (หน้า 2, 3, ...) หยุด polling เพื่อไม่ให้กระโดดออกจากตำแหน่งเดิม
  useEffect(() => {
    if (page !== 1) return;
    const id = setInterval(() => fetchLogs({ silent: true }), 5000);
    return () => clearInterval(id);
  }, [page, fetchLogs]);

  // confirm + optimistic UI update + rollback on failure
  const handleDelete = async (id) => {
    if (!window.confirm('ยืนยันการลบไฟล์เสียงนี้? ระบบจะลบออกจากทั้งฐานข้อมูลและดิสก์อย่างถาวร')) return;
    setDeletingId(id);
    const prev = logs;
    setLogs((cur) => cur.filter((l) => l.id !== id));
    try {
      await deleteSnoreLog(id);
      toast.success('ลบไฟล์เสียงเรียบร้อยแล้ว');
      setTotal((t) => Math.max(0, t - 1));
    } catch {
      setLogs(prev); // rollback
      toast.error('ไม่สามารถลบไฟล์เสียงได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setDeletingId(null);
    }
  };

  // ── Header (re-used by all states) ──────────────────────────────────────
  const Header = () => (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-sky-50 rounded-xl">
          <Headphones className="w-5 h-5 text-sky-500" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-800">คลังเก็บเสียงและประวัติการกรน</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            บันทึกเสียงทั้งหมดจากอุปกรณ์ ESP32 · อัปเดตอัตโนมัติทุก 5 วินาที
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {deviceId && (
          <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
            <Cpu className="w-3.5 h-3.5" />
            <span className="font-mono">{deviceId}</span>
          </span>
        )}
        <button
          onClick={() => fetchLogs()}
          className="p-2 text-slate-400 hover:text-sky-500 hover:bg-white rounded-xl transition-colors border border-slate-200"
          title="รีเฟรชข้อมูล"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-6xl mx-auto px-6 py-6 space-y-5">
        <Header />

        {/* กราฟแนวโน้มระดับเสียง — แสดงเมื่อมีข้อมูล รับ logs จาก state เดียวกับตาราง */}
        {!loading && logs.length > 0 && <VolumeTrendChart logs={logs} />}

        <div className="card">
          {/* ── Loading ─────────────────────────────────────────────────── */}
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="text-center text-slate-400">
                <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                <p className="text-sm">กำลังโหลดประวัติการบันทึก...</p>
              </div>
            </div>

          /* ── Empty state ─────────────────────────────────────────────── */
          ) : logs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
              <Volume2 className="w-12 h-12 text-slate-300" />
              <p className="text-sm font-medium">ยังไม่มีไฟล์เสียงที่บันทึก</p>
              <p className="text-xs text-slate-300 text-center max-w-sm">
                ไฟล์เสียงจะปรากฏที่นี่ทันทีที่อุปกรณ์ ESP32 อัปโหลดเสียงกรนเข้าระบบ
              </p>
            </div>

          ) : (
            <>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-800 text-base">
                  ทั้งหมด <span className="text-sky-600">{total}</span> ไฟล์
                </h3>
                <span className="text-xs text-slate-400">
                  หน้า {page} จาก {pages}
                </span>
              </div>

              {/* ── Desktop table ──────────────────────────────────────── */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100">
                      {[
                        'วันเวลาที่บันทึก',
                        'ระดับเสียง',
                        'อุปกรณ์',
                        'ฟังเสียง',
                        'จัดการ',
                      ].map((h) => (
                        <th key={h} className="text-left text-xs font-semibold text-slate-400 uppercase tracking-wide pb-3 pr-4 last:pr-0">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {logs.map((log) => {
                      const audioSrc = toAudioSrc(log.audioFileUrl);
                      const isDeleting = deletingId === log.id;
                      return (
                        <tr key={log.id} className={`transition-opacity ${isDeleting ? 'opacity-40' : ''}`}>
                          <td className="py-3.5 pr-4 whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Clock className="w-3.5 h-3.5 text-slate-400" />
                              {formatThaiDateTime(log.recordedAt)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 ml-5">
                              {log.durationSeconds} วินาที
                            </div>
                          </td>
                          <td className="py-3.5 pr-4">
                            <VolumeBadge db={log.volumeLevel} />
                          </td>
                          <td className="py-3.5 pr-4">
                            <span className="font-mono text-xs text-slate-600">
                              {deviceId ?? '—'}
                            </span>
                          </td>
                          <td className="py-3.5 pr-4 min-w-[260px]">
                            {audioSrc ? (
                              <audio controls preload="none" src={audioSrc} className="h-8 w-full max-w-xs" />
                            ) : (
                              <span className="text-xs text-slate-300 italic">ไม่มีไฟล์เสียง</span>
                            )}
                          </td>
                          <td className="py-3.5">
                            <button
                              onClick={() => handleDelete(log.id)}
                              disabled={isDeleting}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600
                                         hover:bg-red-50 transition-colors text-xs font-semibold
                                         disabled:opacity-50 disabled:cursor-not-allowed"
                              title="ลบไฟล์เสียงนี้"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              ลบ
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* ── Mobile cards ───────────────────────────────────────── */}
              <div className="md:hidden space-y-3">
                {logs.map((log) => {
                  const audioSrc = toAudioSrc(log.audioFileUrl);
                  const isDeleting = deletingId === log.id;
                  return (
                    <div
                      key={log.id}
                      className={`border border-slate-100 rounded-xl p-4 space-y-3 transition-opacity ${isDeleting ? 'opacity-40' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-slate-700 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {formatThaiDateTime(log.recordedAt)}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-1 ml-5">
                            {log.durationSeconds} วินาที
                          </p>
                        </div>
                        <VolumeBadge db={log.volumeLevel} />
                      </div>

                      {deviceId && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Cpu className="w-3 h-3" />
                          <span className="font-mono">{deviceId}</span>
                        </div>
                      )}

                      {audioSrc ? (
                        <audio controls preload="none" src={audioSrc} className="h-8 w-full" />
                      ) : (
                        <p className="text-xs text-slate-300 italic">ไม่มีไฟล์เสียง</p>
                      )}

                      <button
                        onClick={() => handleDelete(log.id)}
                        disabled={isDeleting}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-red-200
                                   text-red-600 hover:bg-red-50 transition-colors text-xs font-semibold
                                   disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        ลบไฟล์เสียงนี้
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* ── Pagination ─────────────────────────────────────────── */}
              {pages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-6 pt-4 border-t border-slate-100">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600
                               hover:bg-slate-50 text-xs font-medium
                               disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    ก่อนหน้า
                  </button>
                  <span className="text-xs text-slate-500 px-2">
                    {page} / {pages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(pages, p + 1))}
                    disabled={page >= pages}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600
                               hover:bg-slate-50 text-xs font-medium
                               disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    ถัดไป
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
