/**
 * ════════════════════════════════════════════════════════════════════
 *  services/api.js — บริการ HTTP สำหรับติดต่อกับ Backend API
 * ════════════════════════════════════════════════════════════════════
 *
 * ทำไมต้องมี Service Layer?
 * ─────────────────────────────────────────────────────────────────
 * ถ้า Component เรียก api.get('/snore-logs') โดยตรง:
 *   - URL กระจายอยู่ทุก Component → แก้ไขยาก
 *   - ทดสอบ Component ไม่ได้โดยไม่มี network
 *   - เปลี่ยน API version หรือ URL ต้องแก้ทุก Component
 *
 * แนวทางที่ดีกว่า: รวม API calls ทั้งหมดไว้ที่เดียว
 *   - Component เรียกผ่าน function ที่ชัดเจน เช่น getTonightLogs()
 *   - แก้ไข URL หรือ Logic ที่ไฟล์เดียว
 *   - Mock ได้ง่ายเวลาทดสอบ
 * ════════════════════════════════════════════════════════════════════
 */

import axios from 'axios';

// ── Axios Instance ─────────────────────────────────────────────────────────
// VITE_BACKEND_URL อ่านจาก .env — เปลี่ยน IP เดียวได้ทั้งระบบ
// ถ้าไม่ได้กำหนด ใช้ '/api' → Vite proxy จะส่งต่อให้ localhost:3001
const baseURL = import.meta.env.VITE_BACKEND_URL
  ? `${import.meta.env.VITE_BACKEND_URL}/api`
  : '/api';

const api = axios.create({ baseURL });

// ── Request Interceptor: แนบ JWT Token ทุก request ─────────────────────────
// Interceptor ทำงานก่อนที่ request จะถูกส่งออกไป
// ใช้ localStorage เพราะ token อาจเปลี่ยนได้ (login ใหม่) — อ่านทุกครั้ง
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ss_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ── Response Interceptor: จัดการ 401 ทั่วทั้งแอป ───────────────────────────
// ถ้า token หมดอายุหรือไม่ถูกต้อง → ล้าง storage และ redirect ไป login
// ทำที่เดียวแทนที่จะจัดการใน Component แต่ละตัว
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('ss_token');
      localStorage.removeItem('ss_user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ════════════════════════════════════════════════════════════════════
//  Named API Functions — เรียกใช้แทน api.get('/url') โดยตรง
// ════════════════════════════════════════════════════════════════════

// ── Auth ──────────────────────────────────────────────────────────────────────
export const login    = (email, password)     => api.post('/auth/login',    { email, password });
export const register = (data)                => api.post('/auth/register', data);
export const getMe    = ()                    => api.get('/auth/me');

// ── User & Device ─────────────────────────────────────────────────────────────
export const updateProfile = (data)           => api.put('/users/me',      data);
export const linkDevice    = (espDeviceId)    => api.post('/users/device', { espDeviceId });

// ── Sleep Data ────────────────────────────────────────────────────────────────
export const getTonightLogs       = ()        => api.get('/snore-logs/tonight');
export const getWeeklyLogs        = ()        => api.get('/snore-logs/weekly');
export const getVolumeHistogram   = (period)  => api.get(`/snore-logs/volume-histogram?period=${period}`);
export const getSnoreLogs         = (params)  => api.get('/snore-logs',   { params });
export const deleteSnoreLog       = (id)      => api.delete(`/snore-logs/${id}`);
export const getSessions          = (params)  => api.get('/sessions',     { params });
export const getSessionById       = (id)      => api.get(`/sessions/${id}`);

// export default ช่วยให้ component เก่าที่ import { default } ยังใช้งานได้
export default api;
