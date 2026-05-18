import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Moon, Activity, Shield, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';

const inputCls = (err) =>
  `w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-300
   focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent transition
   ${err ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white'}`;

export default function Login() {
  const { login }  = useAuth();
  const navigate   = useNavigate();

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [showPw,   setShowPw]   = useState(false);
  const [loading,  setLoading]  = useState(false);
  const [errors,   setErrors]   = useState({});   // field-level inline errors
  const [authErr,  setAuthErr]  = useState('');   // server-level error banner

  // Clear a specific field error when the user starts typing
  const clearErr = (field) => setErrors((p) => { const n = { ...p }; delete n[field]; return n; });

  const validate = () => {
    const e = {};
    if (!email.trim())   e.email    = 'กรุณากรอกอีเมล';
    if (!password)       e.password = 'กรุณากรอกรหัสผ่าน';
    return e;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    setAuthErr('');

    const fieldErrs = validate();
    if (Object.keys(fieldErrs).length) { setErrors(fieldErrs); return; }
    setErrors({});

    setLoading(true);
    try {
      await login(email.trim(), password);
      toast.success('เข้าสู่ระบบสำเร็จ ยินดีต้อนรับกลับ! 👋');
      navigate('/', { replace: true });
    } catch (err) {
      setAuthErr(err.response?.data?.error || 'เข้าสู่ระบบไม่สำเร็จ กรุณาตรวจสอบข้อมูลอีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* ── แผงซ้าย — แบรนด์ ─────────────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-sky-500 rounded-xl">
            <Moon className="w-6 h-6 text-white" fill="white" />
          </div>
          <span className="text-2xl font-bold tracking-tight">SnoreSense</span>
        </div>

        <div className="space-y-8">
          <div>
            <h1 className="text-4xl font-bold leading-snug">
              ติดตามการนอนหลับของคุณ<br />ปกป้องสุขภาพของคุณ
            </h1>
            <p className="mt-4 text-slate-400 text-lg leading-relaxed max-w-sm">
              วิเคราะห์การกรนด้วย AI โดยตรงจากอุปกรณ์ ESP32 ของคุณ — ติดตามรูปแบบ ตรวจจับความเสี่ยง และดูแลสุขภาพการนอนหลับได้อย่างมั่นใจ
            </p>
          </div>

          <div className="space-y-5">
            {[
              { icon: Activity, label: 'ตรวจจับการกรนแบบเรียลไทม์',                    desc: 'วิเคราะห์เสียงด้วย AI ทุกคืน'              },
              { icon: Shield,   label: 'แจ้งเตือนการนอนที่อาจนำไปสู่ความเสี่ยงโรคต่างๆ', desc: 'จำแนกเป็น ปกติ · เตือน · เสี่ยงสูง'      },
              { icon: Moon,     label: 'ติดตามสุขภาพส่วนตัว',                          desc: 'บันทึกและวิเคราะห์ข้อมูลการนอนหลับของคุณ' },
            ].map(({ icon: Icon, label, desc }) => (
              <div key={label} className="flex items-start gap-4">
                <div className="p-2 bg-sky-500/20 rounded-lg mt-0.5">
                  <Icon className="w-4 h-4 text-sky-400" />
                </div>
                <div>
                  <p className="font-semibold text-white">{label}</p>
                  <p className="text-sm text-slate-400">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-slate-600 text-xs">© 2026 SnoreSense · เทคโนโลยีสุขภาพ</p>
      </div>

      {/* ── แผงขวา — ฟอร์มเข้าสู่ระบบ ──────────────────────────────────── */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-16 bg-white">
        <div className="w-full max-w-md">
          {/* โลโก้มือถือ */}
          <div className="flex lg:hidden items-center gap-3 mb-10">
            <div className="p-2 bg-sky-500 rounded-xl">
              <Moon className="w-5 h-5 text-white" fill="white" />
            </div>
            <span className="text-xl font-bold text-slate-800">SnoreSense</span>
          </div>

          <h2 className="text-3xl font-bold text-slate-900">ยินดีต้อนรับกลับ</h2>
          <p className="text-slate-500 mt-2 text-sm">ลงชื่อเข้าใช้เพื่อดูแดชบอร์ดสุขภาพการนอนหลับของคุณ</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
            {/* อีเมล */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">อีเมล</label>
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); clearErr('email'); }}
                placeholder="อีเมลของคุณ"
                className={inputCls(errors.email)}
              />
              {errors.email && (
                <p className="text-red-500 text-xs mt-1">{errors.email}</p>
              )}
            </div>

            {/* รหัสผ่าน */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">รหัสผ่าน</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); clearErr('password'); }}
                  placeholder="••••••••"
                  className={`${inputCls(errors.password)} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-red-500 text-xs mt-1">{errors.password}</p>
              )}
            </div>

            {/* Server auth error */}
            {authErr && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
                {authErr}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-sky-500 hover:bg-sky-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-colors text-sm mt-2"
            >
              {loading
                ? <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    กำลังเข้าสู่ระบบ...
                  </span>
                : 'เข้าสู่ระบบ'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">
            ยังไม่มีบัญชี?{' '}
            <Link to="/register" className="text-sky-600 font-semibold hover:underline">
              สมัครสมาชิก
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
