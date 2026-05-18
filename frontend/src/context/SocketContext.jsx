/**
 * ════════════════════════════════════════════════════════════════════
 *  context/SocketContext.jsx — React Context สำหรับ Socket.io
 * ════════════════════════════════════════════════════════════════════
 *
 * React Context คืออะไร?
 * ─────────────────────────────────────────────────────────────────
 * Context = ที่เก็บ "global state" ที่ทุก Component ในต้นไม้สามารถ
 * อ่านได้โดยไม่ต้องส่ง props ผ่านทุกชั้น (Props Drilling)
 *
 * ไฟล์นี้ทำอะไร?
 * ─────────────────────────────────────────────────────────────────
 * 1. สร้าง Socket.io connection เมื่อผู้ใช้ login (ผ่าน createSocket จาก services)
 * 2. ติดตามสถานะ: isConnected, lastEvent
 * 3. ทำลาย connection เมื่อผู้ใช้ logout
 * 4. ทุก Component ที่ต้องการ socket ใช้ useSocket() hook
 *
 * ทำไม Socket อยู่ใน Context ไม่ใช่แค่ Module?
 * ─────────────────────────────────────────────────────────────────
 * Socket ต้องการ JWT token → token มาจาก AuthContext
 * Context เชื่อมกับ Lifecycle ของ React → ปิดการเชื่อมต่ออัตโนมัติเมื่อ logout
 * ════════════════════════════════════════════════════════════════════
 */

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth }        from './AuthContext';
import { createSocket }   from '../services/socket'; // ← factory จาก service layer

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { user }     = useAuth();
  const socketRef    = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent,   setLastEvent]   = useState(null);

  // ใช้ user.id (primitive number) แทน user object เป็น dependency
  // เหตุผล: user object ถูกสร้าง reference ใหม่ทุกครั้งที่ patchUser/setUser ถูกเรียก
  // (เช่นตอนผูก ESP32, refreshUser, หรือ AuthProvider re-render)
  // ถ้าใช้ [user] → useEffect re-run ทุกครั้ง → socket disconnect+reconnect ไม่หยุด
  // ใช้ [userId] → re-run เฉพาะเมื่อผู้ใช้เปลี่ยน identity จริง (login/logout/switch)
  const userId = user?.id ?? null;

  useEffect(() => {
    // ถ้าไม่มี user (ยังไม่ได้ login / logout แล้ว) → ตัดการเชื่อมต่อ
    if (userId == null) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setIsConnected(false);
      return;
    }

    // ดึง token จาก localStorage แล้วสร้าง socket ผ่าน factory
    const token  = localStorage.getItem('ss_token');
    const socket = createSocket(token); // ← logic การ connect อยู่ใน services/socket.js

    socket.on('connect',       () => setIsConnected(true));
    socket.on('disconnect',    () => setIsConnected(false));
    socket.on('connect_error', (err) => {
      console.warn('⚠️ [Socket] เชื่อมต่อไม่สำเร็จ:', err.message);
      setIsConnected(false);
    });

    // รับ event การแจ้งเตือนใหม่จาก ESP32 (ผ่าน AI analysis flow)
    socket.on('newSnoreEvent', (payload) => {
      setLastEvent({ ...payload, receivedAt: new Date().toISOString() });
    });

    socketRef.current = socket;

    // Cleanup: ตัดการเชื่อมต่อเมื่อ userId เปลี่ยน (logout) หรือ component unmount
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [userId]);

  return (
    <SocketContext.Provider value={{
      isConnected,
      lastEvent,
      socket: socketRef.current, // raw socket สำหรับ hooks ที่ต้องการ listen event เพิ่มเติม
    }}>
      {children}
    </SocketContext.Provider>
  );
};

// Custom Hook: ใช้แทน useContext(SocketContext) โดยตรง
// พร้อม error message ที่ชัดเจนถ้าใช้นอก Provider
export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket ต้องใช้ภายใน SocketProvider เท่านั้น');
  return ctx;
};
