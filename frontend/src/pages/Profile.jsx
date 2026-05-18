import { useEffect, useState } from 'react';
import { Save, UserCircle, Mail, Calendar, Activity } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

const inputCls = (disabled) =>
  `w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-800 placeholder-slate-300
   focus:outline-none focus:ring-2 focus:ring-sky-400 focus:border-transparent transition
   ${disabled ? 'bg-slate-100 opacity-60 cursor-not-allowed' : 'bg-slate-50 focus:bg-white'}`;

const Label = ({ children, hint }) => (
  <label className="block text-sm font-medium text-slate-700 mb-1.5">
    {children}
    {hint && <span className="ml-1.5 text-slate-400 font-normal text-xs">{hint}</span>}
  </label>
);

const StatPill = ({ label, value, color }) =>
  value ? (
    <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${color}`}>
      {label} {value}
    </span>
  ) : null;

export default function Profile() {
  const { user, refreshUser, patchUser } = useAuth();

  const [form, setForm] = useState({
    name:   user?.name   ?? '',
    age:    user?.age    != null ? String(user.age)    : '',
    weight: user?.weight != null ? String(user.weight) : '',
  });
  const [fetching,   setFetching]   = useState(true);
  const [loading,    setLoading]    = useState(false);
  const [nameError,  setNameError]  = useState('');

  // Hydrate form with fresh server data on mount
  useEffect(() => {
    refreshUser()
      .then((data) =>
        setForm({
          name:   data.name   ?? '',
          age:    data.age    != null ? String(data.age)    : '',
          weight: data.weight != null ? String(data.weight) : '',
        })
      )
      .catch(() => {})
      .finally(() => setFetching(false));
  }, [refreshUser]);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setNameError('');

    if (!form.name.trim()) {
      setNameError('ชื่อไม่สามารถเว้นว่างได้');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.put('/users/me', {
        name:   form.name.trim(),
        age:    form.age    ? Number(form.age)    : null,
        weight: form.weight ? Number(form.weight) : null,
      });
      patchUser(data);
      toast.success('บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว ✓');
    } catch (err) {
      toast.error(err.response?.data?.error || 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoading(false);
    }
  };

  const initials = user?.name
    ?.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) ?? 'U';

  const memberSince = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('th-TH', {
        day: 'numeric', month: 'long', year: 'numeric',
      })
    : null;

  return (
    <div className="flex-1 overflow-y-auto">

      {/* ── Header ───────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-10 bg-slate-50/80 backdrop-blur border-b border-slate-100 px-6 py-4">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-xl font-bold text-slate-800">โปรไฟล์</h1>
          <p className="text-xs text-slate-400 mt-0.5">จัดการข้อมูลส่วนตัวของคุณ</p>
        </div>
      </header>

      <main className="px-6 py-6 max-w-2xl mx-auto space-y-5">

        {/* ── Identity card ─────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
          <div className="flex items-start gap-5">
            {/* Avatar */}
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-400 to-sky-600 flex items-center justify-center text-white text-xl font-bold flex-shrink-0 shadow-md shadow-sky-200">
              {initials}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <p className="text-lg font-bold text-slate-800 truncate">
                {user?.name ?? '—'}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1">
                <span className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Mail className="w-3 h-3 flex-shrink-0" />
                  {user?.email}
                </span>
                {memberSince && (
                  <span className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Calendar className="w-3 h-3 flex-shrink-0" />
                    สมาชิกตั้งแต่ {memberSince}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2 mt-3">
                <StatPill label="อายุ"    value={user?.age    ? `${user.age} ปี`    : null} color="bg-sky-50 text-sky-700" />
                <StatPill label="น้ำหนัก" value={user?.weight ? `${user.weight} กก.` : null} color="bg-emerald-50 text-emerald-700" />
                {user?.espDeviceId && (
                  <span className="flex items-center gap-1 text-[11px] bg-violet-50 text-violet-700 px-2.5 py-0.5 rounded-full font-medium">
                    <Activity className="w-3 h-3" /> เชื่อมต่อ ESP32 แล้ว
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ── Edit form ─────────────────────────────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-100 bg-sky-50/50">
            <div className="p-2 bg-white/70 rounded-xl">
              <UserCircle className="w-5 h-5 text-sky-600" />
            </div>
            <div>
              <h2 className="font-semibold text-slate-800 text-base">แก้ไขข้อมูลส่วนตัว</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ชื่อ อายุ และน้ำหนักช่วยให้ระบบวิเคราะห์ความเสี่ยงได้แม่นยำยิ่งขึ้น
              </p>
            </div>
          </div>

          <div className="px-6 py-6">
            {fetching ? (
              <div className="flex items-center justify-center gap-3 py-10 text-slate-400">
                <div className="w-5 h-5 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm">กำลังโหลดข้อมูล...</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>

                {/* อีเมล — read only */}
                <div>
                  <Label>อีเมล</Label>
                  <input
                    type="email"
                    value={user?.email ?? ''}
                    readOnly
                    className={inputCls(true)}
                  />
                  <p className="text-[11px] text-slate-400 mt-1">อีเมลไม่สามารถเปลี่ยนแปลงได้</p>
                </div>

                {/* ชื่อ-นามสกุล */}
                <div>
                  <Label>ชื่อ-นามสกุล</Label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={set('name')}
                    placeholder="ชื่อ นามสกุล"
                    className={inputCls(false)}
                  />
                  {nameError && (
                    <p className="text-red-500 text-xs mt-1">{nameError}</p>
                  )}
                </div>

                {/* อายุ + น้ำหนัก */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label hint="(ไม่บังคับ)">อายุ</Label>
                    <div className="relative">
                      <input
                        type="number" min="1" max="120"
                        value={form.age} onChange={set('age')}
                        placeholder="ปี" className={inputCls(false)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">ปี</span>
                    </div>
                  </div>
                  <div>
                    <Label hint="(ไม่บังคับ)">น้ำหนัก</Label>
                    <div className="relative">
                      <input
                        type="number" min="1" step="0.1"
                        value={form.weight} onChange={set('weight')}
                        placeholder="กก." className={inputCls(false)}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 pointer-events-none">กก.</span>
                    </div>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-2 bg-sky-500 hover:bg-sky-600 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    {loading ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

      </main>
    </div>
  );
}
