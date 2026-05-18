import { useState, useEffect } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts';
import api from '../api/client';

const PERIODS = [
  { key: 'weekly',  label: 'รายสัปดาห์' },
  { key: 'monthly', label: 'รายเดือน'   },
  { key: 'yearly',  label: 'รายปี'      },
];

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const entry = payload[0]?.payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-sm min-w-[180px]">
      <p className="font-semibold text-slate-700 mb-0.5">{label}</p>
      <p className="text-[11px] text-slate-400 mb-2">{entry?.range}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="mt-1 font-medium" style={{ color: p.color }}>
          {p.dataKey === 'count'
            ? `${p.value} ครั้ง (จำนวนครั้งที่กรน)`
            : `${p.value} นาที (นาทีรวม)`}
        </p>
      ))}
    </div>
  );
};

export default function VolumeHistogram() {
  const [period, setPeriod] = useState('weekly');
  const [data, setData]     = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api.get(`/snore-logs/volume-histogram?period=${period}`)
      .then((res) => setData(res.data.data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [period]);

  const hasData = data.some((d) => d.count > 0);

  const header = (
    <div className="flex items-start justify-between flex-wrap gap-3">
      <div>
        <h3 className="font-semibold text-slate-800 text-base">การกรนตามระดับเสียง</h3>
        <p className="text-xs text-slate-400 mt-0.5">จำนวนครั้งและนาทีรวมแยกตามระดับเสียง</p>
      </div>
      <div className="flex flex-wrap rounded-lg border border-slate-200 overflow-hidden text-xs font-medium">
        {PERIODS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setPeriod(key)}
            className={`px-3 py-1.5 transition-colors ${
              period === key
                ? 'bg-sky-500 text-white'
                : 'bg-white text-slate-500 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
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

  if (!hasData) {
    return (
      <div className="card flex flex-col gap-5">
        {header}
        <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-1">
            <span className="text-2xl">🔊</span>
          </div>
          <p className="text-sm font-medium">ยังไม่มีข้อมูลระดับเสียง</p>
          <p className="text-xs text-slate-300 text-center max-w-[240px]">
            ข้อมูลจะปรากฏเมื่ออุปกรณ์ ESP32 ส่งค่าระดับเสียงมาพร้อมกับข้อมูลการกรน
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="card flex flex-col gap-5">
      {header}

      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={data}
          margin={{ top: 5, right: 30, left: -10, bottom: 0 }}
          barSize={26}
          barCategoryGap="35%"
          barGap={4}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            yAxisId="left"
            tick={{ fontSize: 11, fill: '#6366f1' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}ครั้ง`}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            tick={{ fontSize: 11, fill: '#0ea5e9' }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v}ม.`}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148,163,184,0.08)' }} />
          <Legend
            formatter={(value) =>
              value === 'count' ? 'จำนวนครั้งที่กรน' : 'นาทีรวม'
            }
            iconType="square"
            iconSize={10}
            wrapperStyle={{ fontSize: '11px', paddingTop: '4px' }}
          />
          <Bar yAxisId="left"  dataKey="count"        fill="#6366f1" radius={[4, 4, 0, 0]} name="count"        />
          <Bar yAxisId="right" dataKey="totalMinutes" fill="#0ea5e9" radius={[4, 4, 0, 0]} name="totalMinutes" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
