import { useState, useEffect, useCallback, useMemo } from 'react';
import { Routes, Route, Link } from 'react-router-dom';
import { Moon, Activity, AlertTriangle, Bell, RefreshCw, Cpu } from 'lucide-react';
import Sidebar              from '../components/Sidebar';
import SummaryCard          from '../components/SummaryCard';
import HourlyLineChart      from '../components/HourlyLineChart';
import WeeklyBarChart       from '../components/WeeklyBarChart';
import RiskBadge            from '../components/RiskBadge';
import RealtimeEventChart   from '../components/RealtimeEventChart';
import VolumeHistogram      from '../components/VolumeHistogram';
import SnoreHistoryTable    from '../components/SnoreHistoryTable';    // แทน HistoryTable
import Settings from './Settings';
import UserManual from './UserManual';
import Profile from './Profile';
import History from './History';
import { useAuth }                    from '../context/AuthContext';
import { getTonightLogs, getSessions } from '../services/api';

const RISK_META = {
  NORMAL:    { banner: 'bg-emerald-50 border-emerald-200 text-emerald-800', dot: 'bg-emerald-500', msg: 'สุขภาพการนอนหลับของคุณดีเยี่ยมคืนนี้ รักษาไว้ให้ดีนะครับ!' },
  WARNING:   { banner: 'bg-amber-50  border-amber-200  text-amber-800',    dot: 'bg-amber-500',   msg: 'ตรวจพบการกรนระดับปานกลาง ลองนอนตะแคงเพื่อช่วยลดการกรน' },
  HIGH_RISK: { banner: 'bg-red-50    border-red-200    text-red-800',      dot: 'bg-red-500',     msg: 'พบสัญญาณที่อาจบ่งชี้ภาวะหยุดหายใจขณะหลับ กรุณาพบแพทย์เพื่อรับการตรวจสอบ' },
};

function DashboardContent() {
  const { user } = useAuth();
  const [tonightData, setTonightData] = useState(null);
  const [latestSession, setLatestSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tonightRes, sessionsRes] = await Promise.all([
        getTonightLogs(),
        getSessions({ limit: 1 }),
      ]);
      setTonightData(tonightRes.data);
      setLatestSession(sessionsRes.data.sessions?.[0] ?? null);
    } catch {
      // 401 errors are handled globally by the API client (redirect to /login)
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const hourlyData = useMemo(() => {
    if (!tonightData?.logs?.length) return [];
    const map = {};
    tonightData.logs.forEach((log) => {
      const h = new Date(log.recordedAt).getHours();
      const key = `${String(h).padStart(2, '0')}:00`;
      map[key] = (map[key] || 0) + Math.round(log.durationSeconds / 60);
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([time, snoring]) => ({ time, snoring }));
  }, [tonightData]);

  const formatSleep = (min) => `${Math.floor(min / 60)} ชม. ${min % 60} นาที`;

  const todayThai = new Date().toLocaleDateString('th-TH', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center text-slate-400">
          <div className="w-8 h-8 border-2 border-sky-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm">กำลังโหลดข้อมูล...</p>
        </div>
      </div>
    );
  }

  const totalSnoreMinutes = tonightData?.totalSnoreMinutes ?? 0;
  const totalSleepMinutes = latestSession?.totalMinutes ?? null;
  const eventCount        = tonightData?.eventCount ?? 0;
  const riskLevel         = tonightData?.highestRisk ?? 'NORMAL';
  const meta              = RISK_META[riskLevel];

  const snorePercent = totalSleepMinutes
    ? Math.round((totalSnoreMinutes / totalSleepMinutes) * 100)
    : null;

  const sleepStart = latestSession?.startTime
    ? new Date(latestSession.startTime).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'
    : null;
  const sleepEnd = latestSession?.endTime
    ? new Date(latestSession.endTime).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'
    : null;

  const cards = [
    {
      icon:   Moon,
      label:  'เวลานอนหลับรวม',
      value:  totalSleepMinutes ? formatSleep(totalSleepMinutes) : 'ยังไม่มีข้อมูล',
      sub:    sleepStart && sleepEnd ? `${sleepStart} → ${sleepEnd}` : 'ยังไม่มีข้อมูลเซสชัน',
      accent: { bg: 'bg-sky-50', icon: 'text-sky-500', value: 'text-slate-800' },
    },
    {
      icon:   Activity,
      label:  'ระยะเวลาการกรน',
      value:  `${totalSnoreMinutes} นาที`,
      sub:    snorePercent !== null
                ? `${snorePercent}% ของเวลานอนหลับ · ${eventCount} ครั้ง`
                : `${eventCount} ครั้ง`,
      accent: { bg: 'bg-amber-50', icon: 'text-amber-500', value: 'text-slate-800' },
    },
    {
      icon:   AlertTriangle,
      label:  'ระดับความเสี่ยงโดยรวม',
      value:  riskLevel === 'HIGH_RISK' ? 'เสี่ยงสูง' : riskLevel === 'WARNING' ? 'เตือน' : 'ปกติ',
      sub:    'จากการวิเคราะห์ AI คืนนี้',
      accent: {
        bg:    riskLevel === 'HIGH_RISK' ? 'bg-red-50'    : riskLevel === 'WARNING' ? 'bg-amber-50'    : 'bg-emerald-50',
        icon:  riskLevel === 'HIGH_RISK' ? 'text-red-500' : riskLevel === 'WARNING' ? 'text-amber-500' : 'text-emerald-500',
        value: riskLevel === 'HIGH_RISK' ? 'text-red-600' : riskLevel === 'WARNING' ? 'text-amber-600' : 'text-emerald-600',
      },
    },
  ];

  return (
    <div className="flex-1 overflow-y-auto">
      <header className="sticky top-0 z-10 bg-slate-50/80 backdrop-blur border-b border-slate-100 px-6 py-4">
        <div className="flex items-center justify-between max-w-6xl mx-auto">
          <div>
            <h1 className="text-xl font-bold text-slate-800">
              สวัสดี, {user?.name?.split(' ')[0]} 👋
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">{todayThai}</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-white rounded-xl transition-colors relative"
              title="การแจ้งเตือน"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-slate-50" />
            </button>
            <button
              onClick={loadData}
              className="p-2 text-slate-400 hover:text-sky-500 hover:bg-white rounded-xl transition-colors"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
            <div className="w-8 h-8 bg-sky-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
              {user?.name?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2)}
            </div>
          </div>
        </div>
      </header>

      <main className="px-6 py-6 space-y-6 max-w-6xl mx-auto">

        {!user?.espDeviceId && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium bg-amber-50 border-amber-200 text-amber-800">
            <Cpu className="w-4 h-4 flex-shrink-0 text-amber-500" />
            <span className="flex-1">
              คุณยังไม่ได้เชื่อมต่ออุปกรณ์ ESP32 กรุณาไปที่หน้าตั้งค่าเพื่อระบุรหัสอุปกรณ์
            </span>
            <Link
              to="/settings"
              className="flex-shrink-0 text-xs font-semibold text-amber-700 hover:text-amber-900 underline underline-offset-2"
            >
              ไปที่การตั้งค่า →
            </Link>
          </div>
        )}

        {riskLevel !== 'NORMAL' && (
          <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-sm font-medium ${meta.banner}`}>
            <span className={`w-2 h-2 rounded-full flex-shrink-0 animate-pulse ${meta.dot}`} />
            <span>{meta.msg}</span>
            <RiskBadge level={riskLevel} />
          </div>
        )}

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

        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            เรียลไทม์
          </h2>
          <RealtimeEventChart />
        </section>

        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            การวิเคราะห์
          </h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <HourlyLineChart data={hourlyData} />
            <WeeklyBarChart />
          </div>
          <div className="mt-4">
            <VolumeHistogram />
          </div>
          <p className="mt-3 text-[11px] text-slate-400 flex items-start gap-1.5">
            <span className="flex-shrink-0 mt-0.5">⚠️</span>
            <span>
              <span className="font-semibold">หมายเหตุ:</span>{' '}
              ความแม่นยำของข้อมูลและแนวโน้มระดับเสียง ขึ้นอยู่กับตำแหน่งการวางอุปกรณ์เซนเซอร์ที่ไม่เปลี่ยนแปลง
            </span>
          </p>
        </section>

        <section>
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-widest mb-3">
            บันทึกการนอนหลับ
          </h2>
          <SnoreHistoryTable />
        </section>

        <div className="h-6" />
      </main>
    </div>
  );
}

export default function Dashboard() {
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <Routes>
        <Route index           element={<DashboardContent />} />
        <Route path="history"  element={<History />} />
        <Route path="reports"  element={<UserManual />} />
        <Route path="settings" element={<Settings />} />
        <Route path="profile"  element={<Profile />} />
      </Routes>
    </div>
  );
}
