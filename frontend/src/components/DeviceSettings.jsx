/**
 * ════════════════════════════════════════════════════════════════════
 *  components/DeviceSettings.jsx — ฟอร์มเชื่อมต่ออุปกรณ์ ESP32
 * ════════════════════════════════════════════════════════════════════
 *
 * Component นี้ถูกแยกออกจาก Settings.jsx เพื่อ:
 * ─────────────────────────────────────────────────────────────────
 * 1. ใช้ซ้ำได้ — ถ้าต้องการใส่ฟอร์มนี้ในหน้าอื่นก็ทำได้ทันที
 * 2. ทดสอบได้อิสระ — test logic การ link device โดยไม่ต้อง render ทั้งหน้า
 * 3. หน้า Settings.jsx สะอาดขึ้น — เป็นแค่ "container" ที่ใช้ component นี้
 *
 * Props:
 *   ไม่มี — Component ดึงข้อมูล user จาก AuthContext เอง
 * ════════════════════════════════════════════════════════════════════
 */

import { useState }    from 'react';
import { Cpu, Wifi, Info } from 'lucide-react';
import toast           from 'react-hot-toast';
import { useAuth }     from '../context/AuthContext';
import { linkDevice }  from '../services/api';

// ── Sub-components ────────────────────────────────────────────────────────────
const InputLabel = ({ children }) => (
  <label className="block text-sm font-medium text-slate-700 mb-1.5">{children}</label>
);

const inputCls = [
  'w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5',
  'text-sm text-slate-800 placeholder-slate-300 font-mono tracking-wider uppercase',
  'focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent focus:bg-white transition',
].join(' ');

// ════════════════════════════════════════════════════════════════════
//  Main Component
// ════════════════════════════════════════════════════════════════════
export default function DeviceSettings() {
  const { user, patchUser } = useAuth();

  const [deviceId,  setDeviceId]  = useState(user?.espDeviceId ?? '');
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState('');

  const isPaired = !!user?.espDeviceId;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!deviceId.trim()) {
      setError('กรุณากรอกรหัสอุปกรณ์ ESP32');
      return;
    }

    setLoading(true);
    try {
      // เรียก API ผ่าน named function จาก services/api.js
      const { data } = await linkDevice(deviceId.trim());
      patchUser(data); // อัปเดต user state ใน AuthContext
      toast.success('เชื่อมต่ออุปกรณ์ ESP32 เรียบร้อยแล้ว ✓');
    } catch (err) {
      toast.error(err.response?.data?.error || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">

      {/* ── Section Header ─────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-100 bg-violet-50/60">
        <div className="p-2 bg-white/60 rounded-xl">
          <Cpu className="w-5 h-5 text-violet-600" />
        </div>
        <div>
          <h2 className="font-semibold text-slate-800 text-base">เชื่อมต่ออุปกรณ์ ESP32</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ระบุรหัสอุปกรณ์เพื่อรับการแจ้งเตือนการนอนหลับแบบเรียลไทม์
          </p>
        </div>
      </div>

      <div className="px-6 py-6 space-y-5">

        {/* ── Info Box ─────────────────────────────────────────────────────── */}
        <div className="flex gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
          <Info className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-slate-500 leading-relaxed">
            รหัสอุปกรณ์คือ <span className="font-semibold text-slate-700">MAC Address</span> ของบอร์ด ESP32
            (รูปแบบ: <code className="bg-slate-200 px-1 rounded text-[11px]">AA:BB:CC:DD:EE:FF</code>)
            ดูได้จาก Serial Monitor ใน Arduino IDE
          </p>
        </div>

        {/* ── แสดง badge เมื่อผูกอุปกรณ์แล้ว ────────────────────────────────── */}
        {isPaired && (
          <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
            <Wifi className="w-4 h-4 text-emerald-500 flex-shrink-0" />
            <div>
              <p className="text-xs font-semibold text-emerald-700">เชื่อมต่ออยู่แล้ว</p>
              <p className="text-[11px] text-emerald-600 font-mono mt-0.5">{user.espDeviceId}</p>
            </div>
          </div>
        )}

        {/* ── Form ──────────────────────────────────────────────────────────── */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <InputLabel>
              {isPaired ? 'เปลี่ยนรหัสอุปกรณ์ ESP32' : 'รหัสอุปกรณ์ (MAC Address)'}
            </InputLabel>
            <input
              type="text"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              placeholder="AA:BB:CC:DD:EE:FF"
              className={inputCls}
              maxLength={64}
            />
            {error && <p className="text-red-500 text-xs mt-1">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 bg-violet-500 hover:bg-violet-600 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors"
          >
            <Cpu className="w-4 h-4" />
            {loading ? 'กำลังเชื่อมต่อ...' : isPaired ? 'อัปเดตอุปกรณ์' : 'เชื่อมต่ออุปกรณ์'}
          </button>
        </form>
      </div>
    </div>
  );
}
