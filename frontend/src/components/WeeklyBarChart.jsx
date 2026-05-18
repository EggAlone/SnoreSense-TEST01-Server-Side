import { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import api from '../api/client';

const RISK_COLORS = {
  NORMAL:    '#10b981',
  WARNING:   '#f59e0b',
  HIGH_RISK: '#ef4444',
};

const RISK_LABELS_TH = {
  NORMAL:    'ปกติ',
  WARNING:   'เตือน',
  HIGH_RISK: 'เสี่ยงสูง',
};

// Map English short weekday names (from backend) to Thai
const DAY_TH = { Mon: 'จ.', Tue: 'อ.', Wed: 'พ.', Thu: 'พฤ.', Fri: 'ศ.', Sat: 'ส.', Sun: 'อา.' };

// Append noon time to avoid UTC date-shift issues with date-only strings
const parseLocalDate = (dateStr) => new Date(`${dateStr}T12:00:00`);

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-sm min-w-[160px]">
      <p className="font-semibold text-slate-700">
        {label} <span className="text-slate-400 font-normal">({d.dateLabel})</span>
      </p>
      <p className="mt-1 font-bold" style={{ color: RISK_COLORS[d.riskLevel] }}>
        {d.duration} นาทีที่กรน
      </p>
      <p className="text-xs text-slate-400 mt-0.5">{RISK_LABELS_TH[d.riskLevel]}</p>
    </div>
  );
};

export default function WeeklyBarChart() {
  const [chartData, setChartData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/snore-logs/weekly')
      .then((res) => {
        const formatted = (res.data ?? []).map((d) => ({
          day:       DAY_TH[d.day] ?? d.day,
          dateLabel: parseLocalDate(d.date).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' }),
          duration:  d.totalSnoreMinutes,
          riskLevel: d.riskLevel,
        }));
        setChartData(formatted);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const header = (
    <div className="flex items-center justify-between flex-wrap gap-3">
      <div>
        <h3 className="font-semibold text-slate-800 text-base">สรุปการกรน 7 วัน</h3>
        <p className="text-xs text-slate-400 mt-0.5">นาทีการกรนรวมต่อคืน</p>
      </div>
      <div className="flex items-center gap-3 text-xs text-slate-500">
        {Object.entries(RISK_COLORS).map(([risk, color]) => (
          <span key={risk} className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: color }} />
            {RISK_LABELS_TH[risk]}
          </span>
        ))}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="card flex flex-col gap-5">
        {header}
        <div className="h-[220px] flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  const hasData = chartData.some((d) => d.duration > 0);

  if (!hasData) {
    return (
      <div className="card flex flex-col gap-5">
        {header}
        <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-1">
            <span className="text-2xl">📊</span>
          </div>
          <p className="text-sm font-medium">ยังไม่มีข้อมูลการกรนในระบบ</p>
          <p className="text-xs text-slate-300 text-center max-w-[200px]">
            ข้อมูลสรุปรายสัปดาห์จะปรากฏเมื่อมีการบันทึกการกรน
          </p>
        </div>
      </div>
    );
  }

  const worstDay = chartData.reduce(
    (max, d) => (d.duration > max.duration ? d : max),
    chartData[0],
  );

  return (
    <div className="card flex flex-col gap-5">
      {header}

      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={chartData}
          margin={{ top: 5, right: 4, left: -20, bottom: 0 }}
          barSize={32}
          barCategoryGap="30%"
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis
            dataKey="day"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}ม.`}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />

          <Bar dataKey="duration" radius={[6, 6, 0, 0]}>
            {chartData.map((entry, i) => (
              <Cell key={i} fill={RISK_COLORS[entry.riskLevel]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <p className="text-xs text-slate-400 border-t border-slate-100 pt-3">
        คืนที่แย่ที่สุด:{' '}
        <span className="font-semibold text-red-500">
          {worstDay.day} {worstDay.dateLabel} — {worstDay.duration} นาที ({RISK_LABELS_TH[worstDay.riskLevel]})
        </span>
        &nbsp;สีของแท่งแสดงระดับความเสี่ยงของแต่ละคืน
      </p>
    </div>
  );
}
