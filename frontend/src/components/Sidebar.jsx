import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, History, BookOpen, Settings, LogOut,
  Moon, ChevronRight, UserCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const NAV_ITEMS = [
  { to: '/',         icon: LayoutDashboard, label: 'แดชบอร์ด'       },
  { to: '/history',  icon: History,         label: 'ประวัติ'         },
  { to: '/reports',  icon: BookOpen,        label: 'คู่มือการใช้งาน' },
  { to: '/settings', icon: Settings,        label: 'การตั้งค่า'      },
  { to: '/profile',  icon: UserCircle,      label: 'โปรไฟล์'         },
];

const linkClass = ({ isActive }) =>
  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 group ${
    isActive
      ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30'
      : 'text-slate-400 hover:bg-white/5 hover:text-white'
  }`;

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => { logout(); navigate('/login'); };

  const initials = user?.name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) ?? 'U';

  return (
    <aside className="w-14 md:w-60 flex-shrink-0 bg-slate-900 flex flex-col h-screen sticky top-0 transition-all duration-200">

      {/* แบรนด์ */}
      <div className="px-3 md:px-5 pt-6 pb-5 flex items-center gap-3 border-b border-white/5">
        <div className="p-2 bg-sky-500 rounded-xl flex-shrink-0">
          <Moon className="w-5 h-5 text-white" fill="white" />
        </div>
        <div className="hidden md:block overflow-hidden">
          <p className="font-bold text-white text-base leading-tight truncate">SnoreSense</p>
          <p className="text-xs text-slate-500 truncate">ระบบติดตามสุขภาพการนอนหลับ</p>
        </div>
      </div>

      {/* เมนูนำทาง */}
      <nav className="flex-1 px-2 md:px-3 py-5 space-y-1 overflow-y-auto">
        <p className="hidden md:block text-[10px] font-semibold text-slate-600 uppercase tracking-widest px-3 mb-2">
          เมนู
        </p>
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === '/'} className={linkClass} title={label}>
            {({ isActive }) => (
              <>
                <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-300'}`} />
                <span className="hidden md:flex flex-1 items-center gap-1">{label}</span>
                {isActive && <ChevronRight className="hidden md:block w-3.5 h-3.5 opacity-70" />}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* ผู้ใช้ / ออกจากระบบ */}
      <div className="px-2 md:px-3 pb-5 pt-3 border-t border-white/5 space-y-1">
        <div className="flex items-center gap-3 px-3 py-2.5" title={user?.name}>
          <div className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 bg-sky-500/20 text-sky-400">
            {initials}
          </div>
          <div className="hidden md:block flex-1 min-w-0">
            <p className="text-white text-xs font-semibold truncate">{user?.name}</p>
            <p className="text-slate-500 text-[10px] truncate">{user?.email}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          title="ออกจากระบบ"
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:bg-white/5 hover:text-red-400 transition-all"
        >
          <LogOut className="w-4 h-4 flex-shrink-0" />
          <span className="hidden md:inline">ออกจากระบบ</span>
        </button>
      </div>
    </aside>
  );
}
