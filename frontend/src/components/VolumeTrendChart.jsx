/**
 * ════════════════════════════════════════════════════════════════════
 *  components/VolumeTrendChart.jsx — กราฟแนวโน้มระดับเสียงจาก ESP32
 * ════════════════════════════════════════════════════════════════════
 *
 *  ใช้สำหรับช่วงทดสอบ (bypass AI analysis):
 *  ────────────────────────────────────────────────────────────────────
 *  รับ logs prop มาตรง ๆ จากหน้า History.jsx (ซึ่ง poll ทุก 5 วินาที)
 *  แปลง createdAt + volumeLevel เป็น data points ของ Recharts LineChart
 *  ทุกครั้งที่ History fetch ข้อมูลใหม่ → state เปลี่ยน → chart re-render อัตโนมัติ
 *
 *  ทำไมต้อง .reverse()?
 *  ────────────────────────────────────────────────────────────────────
 *  Backend ส่ง logs แบบ order=desc (ใหม่ → เก่า) เพื่อให้ตารางขึ้นรายการใหม่ก่อน
 *  แต่กราฟอ่านจากซ้าย → ขวาในมิติเวลา จึง reverse ให้เก่า → ใหม่
 * ════════════════════════════════════════════════════════════════════
 */

import { useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { Activity } from 'lucide-react';

// ── Tooltip แบบกำหนดเอง — แสดงวันที่เต็มและค่า dB ──────────────────────────
const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-slate-700">{d.fullDate}</p>
      <p className="text-sky-600 font-bold mt-1">
        ระดับเสียง: {d.volume.toFixed(1)} / 100
      </p>
    </div>
  );
};

export default function VolumeTrendChart({ logs = [] }) {
  // แปลง logs (newest-first) → data point สำหรับกราฟ (oldest-first)
  // ใช้ useMemo เพื่อไม่ให้คำนวณซ้ำทุก render — recompute เฉพาะตอน logs เปลี่ยน
  const data = useMemo(
    () =>
      [...logs].reverse().map((log) => {
        const d = new Date(log.createdAt);
        return {
          // X-axis label สั้น: HH:mm:ss
          time: d.toLocaleTimeString('th-TH', {
            hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
          }),
          // Y-axis value (0-100)
          volume: Number(log.volumeLevel ?? 0),
          // วันที่เต็มสำหรับแสดงใน tooltip
          fullDate: d.toLocaleString('th-TH', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', second: '2-digit',
          }) + ' น.',
        };
      }),
    [logs]
  );

  // ถ้ายังไม่มีข้อมูล ไม่ต้อง render การ์ดกราฟ (parent handle empty state อยู่แล้ว)
  if (data.length === 0) return null;

  // ค่าสูงสุดในชุดข้อมูล — ใช้แสดงใน sub-header
  const peakVolume = Math.max(...data.map((d) => d.volume));

  return (
    <div className="card flex flex-col gap-4">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-800 text-base">
              กราฟแนวโน้มระดับเสียงจาก ESP32
            </h3>
            <Activity className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            แสดง {data.length} รายการล่าสุด · อัปเดตอัตโนมัติทุก 5 วินาที
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-xs font-semibold">
          ค่าสูงสุด: {peakVolume.toFixed(1)} / 100
        </span>
      </div>

      {/* ── Chart ──────────────────────────────────────────────────────────── */}
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={data} margin={{ top: 10, right: 30, left: -10, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />

          <XAxis
            dataKey="time"
            tick={{ fontSize: 10, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
            label={{ value: 'เวลา', position: 'insideBottom', offset: -2, fontSize: 10, fill: '#cbd5e1' }}
          />

          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tick={{ fontSize: 11, fill: '#94a3b8' }}
            axisLine={false}
            tickLine={false}
            label={{
              value: 'ระดับเสียง (0-100)',
              angle: -90,
              position: 'insideLeft',
              offset: 15,
              fontSize: 10,
              fill: '#cbd5e1',
            }}
          />

          <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#e2e8f0', strokeWidth: 1 }} />

          {/* เส้นอ้างอิงเกณฑ์ของ backend (ตรงกับ riskFromVolume ใน audioController.js) */}
          <ReferenceLine
            y={50}
            stroke="#f59e0b"
            strokeDasharray="4 4"
            strokeWidth={1.2}
            label={{ value: 'เตือน (50)', position: 'right', fontSize: 9, fill: '#f59e0b' }}
          />
          <ReferenceLine
            y={70}
            stroke="#ef4444"
            strokeDasharray="4 4"
            strokeWidth={1.2}
            label={{ value: 'เสี่ยงสูง (70)', position: 'right', fontSize: 9, fill: '#ef4444' }}
          />

          {/* isAnimationActive={false} เพื่อไม่ให้กราฟกระตุกเมื่อ poll และข้อมูลเปลี่ยนทุก 5 วินาที */}
          <Line
            type="monotone"
            dataKey="volume"
            stroke="#0ea5e9"
            strokeWidth={2.5}
            dot={{ r: 4, fill: '#0ea5e9', stroke: '#fff', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: '#0284c7', stroke: '#fff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>

      {/* ── Footer: คำอธิบายเส้นอ้างอิง ─────────────────────────────────── */}
      <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] text-slate-400 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-sky-500 rounded inline-block" />
            ระดับเสียง
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-500 rounded inline-block" style={{ borderTop: '1px dashed' }} />
            เกณฑ์เตือน
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-red-500 rounded inline-block" style={{ borderTop: '1px dashed' }} />
            เกณฑ์เสี่ยงสูง
          </span>
        </div>
        <span>แกน X = เวลา, แกน Y = ระดับเสียง 0-100</span>
      </div>
    </div>
  );
}
