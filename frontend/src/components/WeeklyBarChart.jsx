import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell,
} from 'recharts';
import { weeklySnoreData } from '../data/mockData';

const RISK_COLORS = {
  NORMAL:    '#10b981',
  WARNING:   '#f59e0b',
  HIGH_RISK: '#ef4444',
};

// ป้ายกำกับภาษาไทยสำหรับระดับความเสี่ยง
const RISK_LABELS_TH = {
  NORMAL:    'ปกติ',
  WARNING:   'เตือน',
  HIGH_RISK: 'เสี่ยงสูง',
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-sm min-w-[160px]">
      <p className="font-semibold text-slate-700">
        {label} <span className="text-slate-400 font-normal">({d.date})</span>
      </p>
      <p className="mt-1 font-bold" style={{ color: RISK_COLORS[d.riskLevel] }}>
        {d.duration} นาทีที่กรน
      </p>
      <p className="text-xs text-slate-400 mt-0.5">{RISK_LABELS_TH[d.riskLevel]}</p>
    </div>
  );
};

export default function WeeklyBarChart() {
  return (
    <div className="card flex flex-col gap-5">
      {/* หัวข้อ */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h3 className="font-semibold text-slate-800 text-base">สรุปการกรน 7 วัน</h3>
          <p className="text-xs text-slate-400 mt-0.5">นาทีการกรนรวมต่อคืน</p>
        </div>
        {/* คำอธิบายสี */}
        <div className="flex items-center gap-3 text-xs text-slate-500">
          {Object.entries(RISK_COLORS).map(([risk, color]) => (
            <span key={risk} className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ backgroundColor: color }} />
              {RISK_LABELS_TH[risk]}
            </span>
          ))}
        </div>
      </div>

      {/* กราฟ */}
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={weeklySnoreData}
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
            {weeklySnoreData.map((entry, i) => (
              <Cell key={i} fill={RISK_COLORS[entry.riskLevel]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      <p className="text-xs text-slate-400 border-t border-slate-100 pt-3">
        คืนที่แย่ที่สุด:{' '}
        <span className="font-semibold text-red-500">พ. 28 เม.ย. — 75 นาที (เสี่ยงสูง)</span>
        &nbsp;สีของแท่งแสดงระดับความเสี่ยงของแต่ละคืน
      </p>
    </div>
  );
}
