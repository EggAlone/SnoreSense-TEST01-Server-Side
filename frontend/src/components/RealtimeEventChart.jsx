import { useState, useEffect, useCallback } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import { Wifi, WifiOff, Zap, FlaskConical } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import RiskBadge from './RiskBadge';

// ── Constants ─────────────────────────────────────────────────────────────────
const RISK_COLORS    = { NORMAL: '#10b981', WARNING: '#f59e0b', HIGH_RISK: '#ef4444' };
const RISK_LABELS_TH = { NORMAL: 'ปกติ',   WARNING: 'เตือน',  HIGH_RISK: 'เสี่ยงสูง' };
const MAX_EVENTS     = 15; // rolling window size

// Sample AI analysis for simulated test events
const DEMO_ANALYSIS = {
  NORMAL:    'พบการกรนน้อยมาก รูปแบบการหายใจอยู่ในเกณฑ์ปกติ',
  WARNING:   'ตรวจพบการกรนระดับปานกลาง ความถี่สูงขึ้นในช่วงหลับลึก',
  HIGH_RISK: 'การกรนรุนแรง ตรวจพบการหยุดหายใจสั้นๆ ควรปรึกษาแพทย์',
};

// ── Tooltip ───────────────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-sm max-w-[220px]">
      <p className="font-semibold text-slate-700 mb-1">{d.time}</p>
      <p className="font-bold" style={{ color: RISK_COLORS[d.riskLevel] }}>
        {d.durationSeconds} วินาที · {RISK_LABELS_TH[d.riskLevel]}
      </p>
      {d.confidenceScore && (
        <p className="text-xs text-slate-400 mt-0.5">
          ความมั่นใจ AI: {Math.round(d.confidenceScore * 100)}%
        </p>
      )}
      {d.aiAnalysis && (
        <p className="text-xs text-slate-500 mt-1 border-t border-slate-100 pt-1 leading-relaxed">
          {d.aiAnalysis}
        </p>
      )}
    </div>
  );
};

// ── Live indicator pill ───────────────────────────────────────────────────────
const LiveIndicator = ({ isConnected }) => (
  <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
    isConnected
      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
      : 'bg-slate-100  text-slate-500  border border-slate-200'
  }`}>
    {isConnected
      ? <><Wifi     className="w-3.5 h-3.5" /><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse inline-block" /> เชื่อมต่อแล้ว (Live)</>
      : <><WifiOff  className="w-3.5 h-3.5" /> ยังไม่ได้เชื่อมต่อ</>
    }
  </div>
);

// ── Empty state ───────────────────────────────────────────────────────────────
const EmptyState = ({ isConnected }) => (
  <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 gap-3">
    {isConnected ? (
      <>
        <div className="flex gap-1.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="w-1.5 rounded-full bg-sky-300 animate-bounce"
              style={{ height: `${12 + i * 6}px`, animationDelay: `${i * 0.1}s` }}
            />
          ))}
        </div>
        <p className="text-sm">กำลังรอรับข้อมูลจากอุปกรณ์ ESP32...</p>
      </>
    ) : (
      <>
        <WifiOff className="w-8 h-8 text-slate-300" />
        <p className="text-sm">ไม่ได้เชื่อมต่อกับเซิร์ฟเวอร์</p>
        <p className="text-xs text-slate-300">กรุณาตรวจสอบว่าเซิร์ฟเวอร์กำลังทำงานอยู่</p>
      </>
    )}
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────
export default function RealtimeEventChart() {
  const { isConnected, lastEvent } = useSocket();
  const [events,      setEvents]      = useState([]);
  const [flash,       setFlash]       = useState(false);
  const [latestMeta,  setLatestMeta]  = useState(null); // banner data

  // ── Append event to rolling window ─────────────────────────────────────────
  const appendEvent = useCallback((payload) => {
    const entry = {
      id:              payload.id ?? Date.now(),
      time:            new Date(payload.recordedAt).toLocaleTimeString('th-TH', {
                         hour: '2-digit', minute: '2-digit', hour12: false,
                       }),
      durationSeconds: payload.durationSeconds,
      riskLevel:       payload.riskLevel,
      confidenceScore: payload.confidenceScore ?? null,
      aiAnalysis:      payload.aiAnalysis ?? null,
    };

    setEvents((prev) => [...prev, entry].slice(-MAX_EVENTS));
    setLatestMeta(entry);
    setFlash(true);
    setTimeout(() => setFlash(false), 2000);
  }, []);

  // ── Listen for real-time events from Socket.io ──────────────────────────────
  useEffect(() => {
    if (!lastEvent) return;
    appendEvent(lastEvent);
  }, [lastEvent, appendEvent]);

  // ── Demo / test button — injects a random event without a real device ───────
  const simulateEvent = () => {
    const risks       = ['NORMAL', 'WARNING', 'HIGH_RISK'];
    const riskLevel   = risks[Math.floor(Math.random() * risks.length)];
    const duration    = Math.floor(Math.random() * 90) + 15;
    appendEvent({
      id:              Date.now(),
      recordedAt:      new Date().toISOString(),
      durationSeconds: duration,
      riskLevel,
      confidenceScore: 0.85 + Math.random() * 0.14,
      aiAnalysis:      DEMO_ANALYSIS[riskLevel],
    });
  };

  return (
    <div className="card flex flex-col gap-5">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-800 text-base">
              กราฟการกรนแบบเรียลไทม์
            </h3>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            อัปเดตทันทีเมื่อ AI วิเคราะห์ไฟล์เสียงจาก ESP32 เสร็จสิ้น
          </p>
        </div>
        <div className="flex items-center gap-2">
          <LiveIndicator isConnected={isConnected} />
          {/* Demo button — useful during NSC presentation */}
          <button
            onClick={simulateEvent}
            title="จำลองเหตุการณ์ (สำหรับสาธิต)"
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border border-slate-200
                       text-slate-500 hover:border-sky-400 hover:text-sky-600 transition-colors"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            จำลอง
          </button>
        </div>
      </div>

      {/* ── Latest event banner ─────────────────────────────────────────────── */}
      {latestMeta && (
        <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm transition-all duration-500 ${
          flash
            ? 'bg-sky-50 border-sky-200 scale-[1.01] shadow-sm'
            : 'bg-slate-50 border-slate-100'
        }`}>
          <div className={`w-2 h-2 rounded-full flex-shrink-0 transition-colors ${
            flash ? 'bg-sky-500 animate-ping' : 'bg-slate-300'
          }`} />
          <div className="flex-1 min-w-0">
            <span className="font-semibold text-slate-700">เหตุการณ์ล่าสุด</span>
            <span className="text-slate-500 ml-2">{latestMeta.time} น.</span>
            <span className="text-slate-700 ml-2 font-semibold">{latestMeta.durationSeconds} วินาที</span>
          </div>
          <RiskBadge level={latestMeta.riskLevel} />
        </div>
      )}

      {/* ── Chart or empty state ────────────────────────────────────────────── */}
      {events.length === 0 ? (
        <EmptyState isConnected={isConnected} />
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart
              data={events}
              margin={{ top: 5, right: 4, left: -20, bottom: 0 }}
              barSize={28}
              barCategoryGap="25%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="time"
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}ว.`}
                label={{ value: 'วินาที', angle: -90, position: 'insideLeft', offset: 20, fontSize: 10, fill: '#cbd5e1' }}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
              <Bar dataKey="durationSeconds" radius={[6, 6, 0, 0]} isAnimationActive>
                {events.map((entry, i) => (
                  <Cell
                    key={entry.id ?? i}
                    fill={RISK_COLORS[entry.riskLevel]}
                    opacity={i === events.length - 1 ? 1 : 0.7}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          {/* Legend + event count */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="flex items-center gap-3 text-xs text-slate-500">
              {Object.entries(RISK_COLORS).map(([risk, color]) => (
                <span key={risk} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: color }} />
                  {RISK_LABELS_TH[risk]}
                </span>
              ))}
            </div>
            <span className="text-xs text-slate-400">
              {events.length} เหตุการณ์ล่าสุด (สูงสุด {MAX_EVENTS})
            </span>
          </div>
        </>
      )}
    </div>
  );
}
