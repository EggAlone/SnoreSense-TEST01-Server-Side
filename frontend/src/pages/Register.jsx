import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Moon, Eye, EyeOff, UserPlus, CheckCircle2 } from 'lucide-react';
import api from '../api/client';

export default function Register() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name:            '',
    email:           '',
    password:        '',
    confirmPassword: '',
    deviceId:        '',
  });
  const [showPw,      setShowPw]      = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const [success,     setSuccess]     = useState(false);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.password !== form.confirmPassword) {
      setError('รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    if (form.password.length < 6) {
      setError('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }

    setLoading(true);
    try {
      await api.post('/auth/register', {
        name:     form.name,
        email:    form.email,
        password: form.password,
        deviceId: form.deviceId.trim() || undefined,
      });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError(err.response?.data?.error || 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  // ── Success screen ──────────────────────────────────────────────────────────
  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="card max-w-sm w-full text-center py-10">
          <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800">สมัครสมาชิกสำเร็จ!</h2>
          <p className="text-slate-500 text-sm mt-2">กำลังพาคุณไปยังหน้าเข้าสู่ระบบ...</p>
          <div className="mt-6 h-1 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-sky-500 rounded-full animate-[grow_2.5s_linear_forwards]" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* ── แผงซ้าย — แบรนด์ ─────────────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-5/12 flex-col justify-between bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-500 rounded-xl">
            <Moon className="w-6 h-6 text-white" fill="white" />
          </div>
          <span className="text-2xl font-bold tracking-tight">SnoreSense</span>
        </div>

        <div className="space-y-6">
          <div>
            <h1 className="text-3xl font-bold leading-snug">
              เริ่มต้นติดตาม<br />สุขภาพการนอนหลับ<br />ของคุณวันนี้
            </h1>
            <p className="mt-4 text-slate-400 text-base leading-relaxed">
              สร้างบัญชีและเชื่อมต่ออุปกรณ์ ESP32 ของคุณเพื่อเริ่มวิเคราะห์การกรนทุกคืนด้วย AI
            </p>
          </div>

          <div className="space-y-3">
            {[
              'สมัครได้ฟรี ไม่มีค่าใช้จ่าย',
              'กราฟอัปเดตแบบเรียลไทม์ผ่าน WebSocket',
              'AI วิเคราะห์ความเสี่ยงทุกคืน',
              'ประวัติข้อมูลย้อนหลังครบถ้วน',
            ].map((item) => (
              <div key={item} className="flex items-center gap-3 text-sm text-slate-300">
                <div className="w-1.5 h-1.5 rounded-full bg-sky-400 flex-shrink-0" />
                {item}
              </div>
            ))}
          </div>
        </div>

        <p className="text-slate-600 text-xs">© 2026 SnoreSense · เทคโนโลยีสุขภาพ</p>
      </div>

      {/* ── แผงขวา — ฟอร์มสมัครสมาชิก ───────────────────────────────────── */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-12 bg-white overflow-y-auto">
        <div className="w-full max-w-md">
          {/* โลโก้มือถือ */}
          <div className="flex lg:hidden items-center gap-3 mb-8">
            <div className="p-2 bg-sky-500 rounded-xl">
              <Moon className="w-5 h-5 text-white" fill="white" />
            </div>
            <span className="text-xl font-bold text-slate-800">SnoreSense</span>
          </div>

          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-sky-50 rounded-xl">
              <UserPlus className="w-5 h-5 text-sky-500" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">สมัครสมาชิก</h2>
          </div>
          <p className="text-slate-500 text-sm mb-6">
            กรอกข้อมูลด้านล่างเพื่อสร้างบัญชีใหม่
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* ชื่อ-นามสกุล */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                ชื่อ-นามสกุล
              </label>
              <input
                type="text"
                value={form.name}
                onChange={set('name')}
                placeholder="Ahmed Rasyid"
                required
                className="input-field"
              />
            </div>

            {/* อีเมล */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">อีเมล</label>
              <input
                type="email"
                value={form.email}
                onChange={set('email')}
                placeholder="your@email.com"
                required
                className="input-field"
              />
            </div>

            {/* รหัสผ่าน */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">รหัสผ่าน</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  required
                  className="input-field pr-11"
                />
                <button type="button" onClick={() => setShowPw((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* ยืนยันรหัสผ่าน */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                ยืนยันรหัสผ่าน
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={form.confirmPassword}
                  onChange={set('confirmPassword')}
                  placeholder="กรอกรหัสผ่านอีกครั้ง"
                  required
                  className="input-field pr-11"
                />
                <button type="button" onClick={() => setShowConfirm((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Device ID — optional */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Device ID <span className="text-slate-400 font-normal">(ไม่บังคับ)</span>
              </label>
              <input
                type="text"
                value={form.deviceId}
                onChange={set('deviceId')}
                placeholder="ESP32-DEVICE-001"
                className="input-field"
              />
              <p className="text-xs text-slate-400 mt-1">
                รหัสอุปกรณ์ ESP32 ของคุณ — สามารถเพิ่มภายหลังได้
              </p>
            </div>

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full text-base !mt-6">
              {loading ? 'กำลังสร้างบัญชี...' : 'สร้างบัญชี'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            มีบัญชีอยู่แล้ว?{' '}
            <Link to="/login" className="text-sky-600 font-semibold hover:underline">
              เข้าสู่ระบบ
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
