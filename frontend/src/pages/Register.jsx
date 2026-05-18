import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Moon, Eye, EyeOff, UserPlus, CheckCircle2, User, Mail, Lock, Hash, Weight } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';

const Field = ({ label, hint, icon: Icon, children }) => (
  <div>
    <label className="block text-sm font-medium text-slate-700 mb-1.5">
      {label}
      {hint && <span className="ml-1.5 text-slate-400 font-normal text-xs">{hint}</span>}
    </label>
    <div className="relative">
      {Icon && (
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
      )}
      {children}
    </div>
  </div>
);

export default function Register() {
  const navigate    = useNavigate();
  const { setSession } = useAuth();

  const [form, setForm] = useState({
    name:            '',
    email:           '',
    password:        '',
    confirmPassword: '',
    age:             '',
    weight:          '',
    deviceId:        '',
  });
  const [showPw,      setShowPw]      = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState('');
  const [success,     setSuccess]     = useState(false);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const validate = () => {
    if (!form.name.trim())  return 'กรุณากรอกชื่อ-นามสกุล';
    if (!form.email.trim()) return 'กรุณากรอกอีเมล';
    if (form.password.length < 6) return 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร';
    if (form.password !== form.confirmPassword) return 'รหัสผ่านและการยืนยันรหัสผ่านไม่ตรงกัน';
    if (form.age && (isNaN(Number(form.age)) || Number(form.age) < 1 || Number(form.age) > 120))
      return 'อายุต้องเป็นตัวเลขระหว่าง 1–120 ปี';
    if (form.weight && (isNaN(Number(form.weight)) || Number(form.weight) < 1 || Number(form.weight) > 500))
      return 'น้ำหนักต้องเป็นตัวเลขที่ถูกต้อง (กิโลกรัม)';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', {
        name:     form.name.trim(),
        email:    form.email.trim(),
        password: form.password,
        age:      form.age    ? Number(form.age)    : undefined,
        weight:   form.weight ? Number(form.weight) : undefined,
        deviceId: form.deviceId.trim() || undefined,
      });

      setSuccess(true);
      toast.success('สมัครสมาชิกสำเร็จ! กำลังนำคุณไปยังแดชบอร์ด...');
      setTimeout(() => {
        setSession(data.token, data.user);
        navigate('/', { replace: true });
      }, 1800);
    } catch (err) {
      const msg = err.response?.data?.error || 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  // ── Success screen ──────────────────────────────────────────────────────────
  if (success) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 max-w-sm w-full text-center py-12 px-8">
          <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800">สมัครสมาชิกสำเร็จ!</h2>
          <p className="text-slate-500 text-sm mt-2">กำลังพาคุณไปยังแดชบอร์ด...</p>
          <div className="mt-6 h-1 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-sky-500 rounded-full animate-[grow_1.8s_linear_forwards]" />
          </div>
        </div>
      </div>
    );
  }

  const iconClass = (hasIcon) =>
    `w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 placeholder-slate-300
     focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent transition
     ${hasIcon ? 'pl-9' : ''}`;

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

          {/* Medical disclaimer */}
          <div className="border border-white/10 rounded-xl p-4 bg-white/5">
            <p className="text-xs text-slate-400 leading-relaxed">
              ข้อมูลอายุและน้ำหนักช่วยให้ระบบวิเคราะห์ความเสี่ยงได้แม่นยำยิ่งขึ้น
              และไม่ถูกเปิดเผยต่อบุคคลที่สาม
            </p>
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
          <p className="text-slate-500 text-sm mb-6">กรอกข้อมูลด้านล่างเพื่อสร้างบัญชีใหม่</p>

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* ชื่อ-นามสกุล */}
            <Field label="ชื่อ-นามสกุล" icon={User}>
              <input
                type="text"
                value={form.name}
                onChange={set('name')}
                placeholder="ชื่อ นามสกุล"
                required
                className={iconClass(true)}
              />
            </Field>

            {/* อีเมล */}
            <Field label="อีเมล" icon={Mail}>
              <input
                type="email"
                value={form.email}
                onChange={set('email')}
                placeholder="your@email.com"
                required
                className={iconClass(true)}
              />
            </Field>

            {/* รหัสผ่าน */}
            <Field label="รหัสผ่าน" icon={Lock}>
              <input
                type={showPw ? 'text' : 'password'}
                value={form.password}
                onChange={set('password')}
                placeholder="อย่างน้อย 6 ตัวอักษร"
                required
                className={`${iconClass(true)} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPw((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </Field>

            {/* ยืนยันรหัสผ่าน */}
            <Field label="ยืนยันรหัสผ่าน" icon={Lock}>
              <input
                type={showConfirm ? 'text' : 'password'}
                value={form.confirmPassword}
                onChange={set('confirmPassword')}
                placeholder="กรอกรหัสผ่านอีกครั้ง"
                required
                className={`${iconClass(true)} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </Field>

            {/* อายุ + น้ำหนัก — optional, side by side */}
            <div className="grid grid-cols-2 gap-3">
              <Field label="อายุ" hint="(ไม่บังคับ)" icon={Hash}>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={form.age}
                  onChange={set('age')}
                  placeholder="ปี"
                  className={iconClass(true)}
                />
              </Field>
              <Field label="น้ำหนัก" hint="(ไม่บังคับ)" icon={Weight}>
                <input
                  type="number"
                  min="1"
                  step="0.1"
                  value={form.weight}
                  onChange={set('weight')}
                  placeholder="กก."
                  className={iconClass(true)}
                />
              </Field>
            </div>
            <p className="text-xs text-slate-400 -mt-2">
              ข้อมูลเหล่านี้ช่วยเพิ่มความแม่นยำในการวิเคราะห์ความเสี่ยงด้านสุขภาพการนอนหลับ
            </p>

            {/* Device ID — optional */}
            <Field label="Device ID" hint="(ไม่บังคับ)">
              <input
                type="text"
                value={form.deviceId}
                onChange={set('deviceId')}
                placeholder="ESP32-DEVICE-001"
                className={iconClass(false)}
              />
            </Field>
            <p className="text-xs text-slate-400 -mt-2">
              รหัสอุปกรณ์ ESP32 ของคุณ — สามารถเพิ่มภายหลังได้ในการตั้งค่า
            </p>

            {/* Error */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 flex items-start gap-2">
                <span className="flex-shrink-0 mt-0.5">⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-sky-500 hover:bg-sky-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl transition-colors text-sm !mt-6"
            >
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
