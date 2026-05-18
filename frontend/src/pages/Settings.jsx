/**
 * ════════════════════════════════════════════════════════════════════
 *  pages/Settings.jsx — หน้าการตั้งค่า
 * ════════════════════════════════════════════════════════════════════
 *
 * Page Component คืออะไร?
 * ─────────────────────────────────────────────────────────────────
 * Page = Component ที่ผูกกับ URL หนึ่งๆ (ผ่าน React Router)
 * หน้าที่ของ Page: "ประกอบ" component ย่อยๆ เข้าด้วยกัน
 * Page ไม่ควรมี business logic เอง → ให้ component ย่อยรับผิดชอบ
 *
 * ไฟล์นี้เป็นแค่ container ที่:
 *   - จัดหัวหน้า (header)
 *   - ใส่ DeviceSettings component เข้ามา
 * ════════════════════════════════════════════════════════════════════
 */

import DeviceSettings from '../components/DeviceSettings';

export default function Settings() {
  return (
    <div className="flex-1 overflow-y-auto">

      {/* ── Page Header ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-10 bg-slate-50/80 backdrop-blur border-b border-slate-100 px-6 py-4">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-xl font-bold text-slate-800">การตั้งค่า</h1>
          <p className="text-xs text-slate-400 mt-0.5">จัดการการเชื่อมต่ออุปกรณ์ ESP32 ของคุณ</p>
        </div>
      </header>

      {/* ── Page Content ────────────────────────────────────────────────────── */}
      <main className="px-6 py-6 max-w-2xl mx-auto">
        {/* DeviceSettings รับผิดชอบ logic การผูกอุปกรณ์ทั้งหมด */}
        <DeviceSettings />
      </main>
    </div>
  );
}
