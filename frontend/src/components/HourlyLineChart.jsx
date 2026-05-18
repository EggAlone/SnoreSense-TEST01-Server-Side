import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts';

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-4 py-3 text-sm">
      <p className="font-semibold text-slate-700 mb-1">{label}</p>
      <p className="text-sky-600 font-bold">{payload[0].value} นาทีที่กรน</p>
    </div>
  );
};

export default function HourlyLineChart({ data = [] }) {
  const hasData = data.length > 0 && data.some((d) => d.snoring > 0);

  const maxEntry = hasData
    ? data.reduce((max, d) => (d.snoring > max.snoring ? d : max), data[0])
    : null;

  return (
    <div className="card flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-slate-800 text-base">ความเข้มของการกรน — คืนนี้</h3>
          <p className="text-xs text-slate-400 mt-0.5">นาทีที่กรนต่อชั่วโมง</p>
        </div>
        {hasData && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="w-3 h-0.5 bg-sky-400 inline-block rounded" />
            การกรน (นาที)
          </div>
        )}
      </div>

      {!hasData ? (
        <div className="h-[220px] flex flex-col items-center justify-center text-slate-400 gap-2">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center mb-1">
            <span className="text-2xl">🌙</span>
          </div>
          <p className="text-sm font-medium">ยังไม่มีข้อมูลการกรนในระบบ</p>
          <p className="text-xs text-slate-300 text-center max-w-[200px]">
            ข้อมูลจะปรากฏเมื่ออุปกรณ์ ESP32 ส่งข้อมูลคืนนี้
          </p>
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={data} margin={{ top: 5, right: 4, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="snoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor="#0ea5e9" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}    />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="time"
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
              <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#e2e8f0', strokeWidth: 1 }} />

              <ReferenceLine
                y={20}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{ value: 'เตือน', position: 'insideTopRight', fontSize: 10, fill: '#f59e0b' }}
              />

              <Area
                type="monotone"
                dataKey="snoring"
                stroke="#0ea5e9"
                strokeWidth={2.5}
                fill="url(#snoreGrad)"
                dot={{ r: 4, fill: '#0ea5e9', stroke: '#fff', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: '#0284c7', stroke: '#fff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>

          <p className="text-xs text-slate-400 border-t border-slate-100 pt-3">
            สูงสุดเวลา{' '}
            <span className="font-semibold text-slate-600">
              {maxEntry.time} น. — {maxEntry.snoring} นาที
            </span>
            &nbsp;เส้นประแสดงเกณฑ์เตือนที่ 20 นาที
          </p>
        </>
      )}
    </div>
  );
}
