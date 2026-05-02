import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

/**
 * Connects to the Socket.io server using the user's JWT.
 *
 * Architecture note:
 *   This context does NOT stream audio or poll continuously.
 *   It only listens for discrete "newSnoreEvent" emissions that the
 *   backend fires once per snore episode (after AI analysis finishes).
 *
 * Exposed values:
 *   isConnected  — boolean, live connection status
 *   lastEvent    — most recent newSnoreEvent payload (or null)
 *   socket       — raw socket instance (for advanced consumers)
 */
export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastEvent,   setLastEvent]   = useState(null);

  useEffect(() => {
    if (!user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setIsConnected(false);
      return;
    }

    const token = localStorage.getItem('ss_token');
    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 8,
      reconnectionDelay: 2000,
    });

    socket.on('connect',       () => setIsConnected(true));
    socket.on('disconnect',    () => setIsConnected(false));
    socket.on('connect_error', (err) => {
      console.warn('[Socket] connect_error:', err.message);
      setIsConnected(false);
    });

    // Single discrete event per snore episode — no audio data, only metadata
    socket.on('newSnoreEvent', (payload) => {
      setLastEvent({ ...payload, receivedAt: new Date().toISOString() });
    });

    socketRef.current = socket;
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user]);

  return (
    <SocketContext.Provider value={{ isConnected, lastEvent, socket: socketRef.current }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
};
