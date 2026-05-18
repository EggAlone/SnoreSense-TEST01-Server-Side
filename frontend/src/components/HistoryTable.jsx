import { Fragment, useState, useEffect } from 'react';
import { ChevronDown, ChevronRight, Clock, Activity, Volume2, VolumeX } from 'lucide-react';
import RiskBadge from './RiskBadge';
import api from '../api/client';

const formatDuration = (minutes) => {
  if (minutes == null) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} ชม. ${m} นาที` : `${m} นาที`;
};

const formatThaiDate = (isoString) => {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString('th-TH', {
    day: 'numeric', month: 'long', year: 'numeric',
  });
};

const formatThaiTime = (isoString) => {
  if (!isoString) return null;
  return (
    new Date(isoString).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'
  );
};

const TableHeader = () => (
  <div className="flex items-center justify-between mb-5">
    <div>
      <h3 className="font-semibold text-slate-800 text-base">ประวัติการนอนหลับ</h3>
      <p className="text-xs text-slate-400 mt-0.5">คลิกแถวเพื่อดูผลการวิเคราะห์ AI</p>
    </div>
  </div>
);

export default function HistoryTable() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [detailCache, setDetailCache] = useState({});
  const [detailLoading, setDetailLoading] = useState(null);

  useEffect(() => {
    api.get('/sessions?limit=10')
      .then((res) => setSessions(res.data.sessions ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggle = async (id) => {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    if (!detailCache[id]) {
      setDetailLoading(id);
      try {
        const res = await api.get(`/sessions/${id}`);
        setDetailCache((prev) => ({ ...prev, [id]: res.data }));
      } catch {
        setDetailCache((prev) => ({ ...prev, [id]: { snoreLogs: [] } }));
      } finally {
        setDetailLoading(null);
      }
    }
  };

  if (loading) {
    return (
      <div className="card">
        <TableHeader />
        <div className="flex items-center justify-center py-16">
          <div className="text-center text-slate-400">
            <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm">กำลังโหลดข้อมูล...</p>
          </div>
        </div>
      </div>
    );
  }

  if (sessions.length === 0) {
    return (
      <div className="card">
        <TableHeader />
        <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
          <Clock className="w-10 h-10 text-slate-300" />
          <p className="text-sm font-medium">ยังไม่มีข้อมูลการกรนในระบบ</p>
          <p className="text-xs text-slate-300 text-center max-w-xs">
            ข้อมูลประวัติการนอนหลับจะปรากฏที่นี่เมื่ออุปกรณ์ ESP32 เริ่มส่งข้อมูล
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h3 className="font-semibold text-slate-800 text-base">ประวัติการนอนหลับ</h3>
          <p className="text-xs text-slate-400 mt-0.5">คลิกแถวเพื่อดูผลการวิเคราะห์ AI</p>
        </div>
        <span className="text-xs text-slate-400 bg-slate-100 px-3 py-1 rounded-full">
          {sessions.length} คืนล่าสุด
        </span>
      </div>

      {/* Desktop table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              {['วันที่', 'เวลานอนหลับ', 'ระยะเวลา', 'การกรน', 'เหตุการณ์', 'ระดับความเสี่ยง', ''].map((h) => (
                <th
                  key={h}
                  className="text-left text-xs font-semibold text-slate-400 uppercase tracking-wide pb-3 pr-4 last:pr-0"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-50">
            {sessions.map((session) => {
              const startThai   = formatThaiTime(session.startTime);
              const endThai     = formatThaiTime(session.endTime);
              const eventCount  = session._count?.snoreLogs ?? '—';
              const detail      = detailCache[session.id];
              const aiAnalysis  = detail?.snoreLogs?.find((l) => l.aiAnalysis)?.aiAnalysis;

              return (
                <Fragment key={session.id}>
                  <tr
                    onClick={() => toggle(session.id)}
                    className="cursor-pointer hover:bg-slate-50 transition-colors group"
                  >
                    <td className="py-3.5 pr-4 font-medium text-slate-700 whitespace-nowrap">
                      {formatThaiDate(session.startTime)}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-500 whitespace-nowrap">
                      {startThai ?? '—'}{endThai ? ` – ${endThai}` : ''}
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {formatDuration(session.totalMinutes)}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="flex items-center gap-1.5 text-slate-600">
                        <Activity className="w-3.5 h-3.5 text-slate-400" />
                        {session.totalSnoreMin != null ? `${session.totalSnoreMin} นาที` : '—'}
                      </div>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-500">{eventCount} ครั้ง</td>
                    <td className="py-3.5 pr-4">
                      <RiskBadge level={session.overallRisk ?? 'NORMAL'} />
                    </td>
                    <td className="py-3.5 text-slate-400 group-hover:text-sky-500 transition-colors">
                      {expanded === session.id
                        ? <ChevronDown className="w-4 h-4" />
                        : <ChevronRight className="w-4 h-4" />}
                    </td>
                  </tr>

                  {expanded === session.id && (
                    <tr className="bg-sky-50/40">
                      <td colSpan={7} className="px-4 py-4">
                        {detailLoading === session.id ? (
                          <div className="flex items-center gap-2 text-slate-400 text-sm">
                            <div className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                            กำลังโหลดผลการวิเคราะห์...
                          </div>
                        ) : (
                          <div className="space-y-4">
                            {/* AI Analysis */}
                            <div className="flex items-start gap-3">
                              <div className="p-1.5 bg-sky-100 rounded-lg mt-0.5 flex-shrink-0">
                                <Activity className="w-3.5 h-3.5 text-sky-600" />
                              </div>
                              <div>
                                <p className="text-xs font-semibold text-sky-700 mb-0.5">ผลการวิเคราะห์ AI</p>
                                <p className="text-sm text-slate-700">
                                  {aiAnalysis ?? 'ไม่มีผลการวิเคราะห์ AI สำหรับคืนนี้'}
                                </p>
                              </div>
                            </div>

                            {/* Audio Library */}
                            {detail?.snoreLogs?.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-slate-500 mb-2 flex items-center gap-1.5">
                                  <Volume2 className="w-3.5 h-3.5" />
                                  คลังเก็บเสียง ({detail.snoreLogs.length} เหตุการณ์)
                                </p>
                                <div className="space-y-2">
                                  {detail.snoreLogs.map((log) => (
                                    <div key={log.id} className="flex flex-wrap items-center gap-3 bg-white rounded-xl border border-slate-100 px-4 py-2.5">
                                      <div className="flex items-center gap-2 flex-shrink-0">
                                        <span className="text-xs text-slate-500 font-mono">
                                          {formatThaiTime(log.recordedAt)}
                                        </span>
                                        <span className="text-xs text-slate-300">·</span>
                                        <span className="text-xs text-slate-500">{log.durationSeconds} วินาที</span>
                                        <RiskBadge level={log.riskLevel} />
                                      </div>
                                      <div className="flex-1 min-w-[180px]">
                                        {log.audioFileUrl ? (
                                          <audio
                                            controls
                                            src={log.audioFileUrl}
                                            className="h-8 w-full max-w-xs"
                                          />
                                        ) : (
                                          <span className="flex items-center gap-1 text-xs text-slate-300 italic">
                                            <VolumeX className="w-3.5 h-3.5" /> ไม่มีไฟล์เสียง
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-3">
        {sessions.map((session) => {
          const startThai  = formatThaiTime(session.startTime);
          const endThai    = formatThaiTime(session.endTime);
          const detail     = detailCache[session.id];
          const aiAnalysis = detail?.snoreLogs?.find((l) => l.aiAnalysis)?.aiAnalysis;

          return (
            <div
              key={session.id}
              onClick={() => toggle(session.id)}
              className="border border-slate-100 rounded-xl p-4 cursor-pointer hover:border-sky-200 transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-700 text-sm">
                    {formatThaiDate(session.startTime)}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {startThai ?? '—'}{endThai ? ` – ${endThai}` : ''}
                  </p>
                </div>
                <RiskBadge level={session.overallRisk ?? 'NORMAL'} />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-xs text-slate-500">
                <span>นอนหลับ: <b className="text-slate-700">{formatDuration(session.totalMinutes)}</b></span>
                <span>การกรน: <b className="text-slate-700">{session.totalSnoreMin != null ? `${session.totalSnoreMin} นาที` : '—'}</b></span>
                <span>เหตุการณ์: <b className="text-slate-700">{session._count?.snoreLogs ?? '—'} ครั้ง</b></span>
              </div>

              {expanded === session.id && (
                detailLoading === session.id ? (
                  <div className="mt-3 flex items-center gap-2 text-slate-400 text-xs">
                    <div className="w-3 h-3 border border-sky-400 border-t-transparent rounded-full animate-spin" />
                    กำลังโหลด...
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    {/* AI Analysis */}
                    <p className="text-xs text-slate-600 bg-sky-50 rounded-lg p-3 border border-sky-100">
                      {aiAnalysis ?? 'ไม่มีผลการวิเคราะห์ AI สำหรับคืนนี้'}
                    </p>

                    {/* Audio Library */}
                    {detail?.snoreLogs?.length > 0 && (
                      <div>
                        <p className="text-[11px] font-semibold text-slate-400 mb-1.5 flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          คลังเก็บเสียง ({detail.snoreLogs.length} เหตุการณ์)
                        </p>
                        <div className="space-y-2">
                          {detail.snoreLogs.map((log) => (
                            <div key={log.id} className="bg-slate-50 rounded-lg border border-slate-100 px-3 py-2">
                              <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                                <span className="text-[11px] text-slate-500 font-mono">
                                  {formatThaiTime(log.recordedAt)}
                                </span>
                                <span className="text-[10px] text-slate-300">·</span>
                                <span className="text-[11px] text-slate-500">{log.durationSeconds} วินาที</span>
                                <RiskBadge level={log.riskLevel} />
                              </div>
                              {log.audioFileUrl ? (
                                <audio controls src={log.audioFileUrl} className="h-8 w-full" />
                              ) : (
                                <span className="flex items-center gap-1 text-[11px] text-slate-300 italic">
                                  <VolumeX className="w-3 h-3" /> ไม่มีไฟล์เสียง
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
