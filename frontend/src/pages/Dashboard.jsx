import { Routes, Route } from 'react-router-dom';
import { Moon, Activity, AlertTriangle, Bell, RefreshCw } from 'lucide-react';
import Sidebar from '../components/Sidebar';
import SummaryCard from '../components/SummaryCard';
import HourlyLineChart from '../components/HourlyLineChart';
import WeeklyBarChart from '../components/WeeklyBarChart';
import HistoryTable from '../components/HistoryTable';
import RiskBadge from '../components/RiskBadge';
import RealtimeEventChart from '../components/RealtimeEventChart';
import { useAuth } from '../context/AuthContext';
import { tonightSummary } from '../data/mockData';

// ─── ข้อความแจ้งเตือนตามระดับความเสี่ยง ──────────────────────────────────────
const RISK_META = {
  NORMAL:    { banner: 'bg-emerald-50 border-emerald-200 text-emerald-800', dot: 'bg-emerald-500', msg: 'สุขภาพการนอนหลับของคุณดีเยี่ยมคืนนี้ รักษาไว้ให้ดีนะครับ!' },
  WARNING:   { banner: 'bg-amber-50  border-amber-200  text-amber-800',    dot: 'bg-amber-500',   msg: 'ตรวจพบการกรนระดับปานกลาง ลองนอนตะแคงเพื่อช่วยลดการกรน' },
  HIGH_RISK: { banner: 'bg-red-50    border-red-200    text-red-800',      dot: 'bg-red-500',     msg: 'พบสัญญาณที่อาจบ่งชี้ภาวะหยุดหายใจขณะหลับ กรุณาพบแพทย์เพื่อรับการตรวจสอบ' },
};

// ─── หน้าพัก (placeholder) ───────────────────────────────────────────────��──
const Placeholder = ({ title }) => (
  <div className="flex-1 p-8 flex items-center justify-center text-slate-400">
    <div className="text-center">
      <p className="text-5xl mb-3">🚧</p>
      <p className="text-lg font-semibold text-slate-600">{title}</p>
      <p className="text-sm mt-1">หน้านี้อยู่ระหว่างการพัฒนา</p>
    </div>
  </div>
);

// ─── เนื้อหาหลักของแดชบอร์ด ─────────────────────────────────────────────────
function DashboardContent() {
  const { user } = useAuth();
  const s = tonightSummary;
  const meta = RISK_META[s.riskLevel];

  const formatSleep = (min) => `${Math.floor(min / 60)} ชม. ${min % 60} นาที`;

  const cards = [
    {
      icon: Moon,
      label: 'เวลานอนหลับรวม',
      value: formatSleep(s.totalSleepMinutes),
      sub: `${s.sleepStart} → ${s.sleepEnd}`,
      accent: { bg: 'bg-sky-50', icon: 'text-sky-500', value: 'text-slate-800' },
      trend: { dir: 'up', value: '+15 นาที จากคืนก่อน' },
    },
    {
      icon: Activity,
      label: 'ระยะเวลาการกรน',
      value: `${s.totalSnoreMinutes} นาที`,
      sub: `${s.snorePercent}% ของเวลานอนหลับ · ${s.eventCount} ครั้ง`,
      accent: { bg: 'bg-amber-50', icon: 'text-amber-500', value: 'text-slate-800' },
      trend: { dir: 'up', value: '+5 นาที จากคืนก่อน' },
    },
    {
      icon: AlertTriangle,
      label: 'ระดับความเสี่ยงโดยรวม',
      value: s.riskLevel === 'HIGH_RISK' ? 'เสี่ยงสูง' : s.riskLevel === 'WARNING' ? 'เตือน' : 'ปกติ',
      sub: 'จากการวิเคราะห์ AI คืนนี้',
      accent: {
        bg:    s.riskLevel === 'HIGH_RISK' ? 'bg-red-50'     : s.riskLevel === 'WARNING' ? 'bg-amber-50'   : 'bg-emerald-50',
        icon:  s.riskLevel === 'HIGH_RISK' ? 'text-red-500'  : s.riskLevel === 'WARNING' ? 'text-amber-500'  : 'text-emerald-500',
        value: s.riskLevel === 'HIGH_RISK' ? 'text-red-600'  : s.riskLevel === 'WARNING' ? 'text-amber-600'  : 'text-emerald-600',
      },
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto">
      {/* ── แถบส่วนหัว ───────────────────────────────���────────────────────── */}
      <header className="sticky top-0 z-10 bg-slate-50/80 backdrop-blur border-b border-slate-100 px-6 py-4">
        <div className="flex items-center justify-between max-w-6xl mx-auto">
          <div>
            <h1 className="text-xl font-bold text-slate-800">
              สวัสดี, {user?.name?.split(' ')[0]} 👋
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">{s.date}</p>
          </div>
          <div className="flex items-center gap-3">
            <button className="p-2 text-slate-400 hover:text-slate-600 hover:bg-white rounded-xl transition-colors relative" title="การแจ้งเตือน">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-slate-50" />
            </button>
            <button className="p-2 text-slate-400 hover:text-sky-500 hover:bg-white rounded-xl transition-colors" title="รีเฟรชข้อมูล">
              <RefreshCw className="w-5 h-5" />
            </button>
            <div className="w-8 h-8 bg-sky-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
              {user?.name?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
            </div>
          </div>
        </div>
      </header>

      {/* ── เนื้อหาหลัก ───────────────────────────────────────────────────── */}
      <main className="px-6 py-6 space-y-6 max-w-6xl mx-auto">

        {/* แบนเนอร์แจ้งเตือนความเสี่ยง */}
        {s.riskLevel !== 'NORMAL' && (
          <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${meta.banner}`}>
            <span className={`w-2 h-2 rounded-full flex-shrink-0 animate-pulse ${meta.dot}`} />
            <span>{meta.msg}</span>
            <RiskBadge level={s.riskLevel} />
          </div>
        )}

        {/* ── การ์ดสรุป ────────────────────────────────��─────────────────── */}
        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            สรุปคืนนี้
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {cards.map((card) => (
              <SummaryCard key={card.label} {...card} />
            ))}
          </div>
        </section>

        {/* ── กราฟเรียลไทม์ (Socket.io) ─────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            เรียลไทม์
          </h2>
          <RealtimeEventChart />
        </section>

        {/* ── กราฟวิเคราะห์ ─────────────────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            การวิเคราะห์
          </h2>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <HourlyLineChart />
            <WeeklyBarChart />
          </div>
        </section>

        {/* ── ตารางประวัติ ───────────────────────────────────────────────── */}
        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            บันทึกการนอนหลับ
          </h2>
          <HistoryTable />
        </section>

        <div className="h-6" />
      </main>
    </div>
  );
}

// ─── เลย์เอาต์หลักพร้อม Sidebar ─────────────────────────────────────────────
export default function Dashboard() {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <Routes>
        <Route index           element={<DashboardContent />} />
        <Route path="history"  element={<Placeholder title="ประวัติทั้งหมด" />} />
        <Route path="reports"  element={<Placeholder title="รายงาน" />} />
        <Route path="settings" element={<Placeholder title="การตั้งค่า" />} />
        <Route path="profile"  element={<Placeholder title="โปรไฟล์" />} />
      </Routes>
    </div>
  );
}
