import { createContext, useContext, useState, useCallback } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ss_user')); } catch { return null; }
  });

  const persist = (userData) => {
    localStorage.setItem('ss_user', JSON.stringify(userData));
    setUser(userData);
  };

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('ss_token', data.token);
    persist(data.user);
  }, []);

  // Used by Register to avoid a second API round-trip after signup
  const setSession = useCallback((token, userData) => {
    localStorage.setItem('ss_token', token);
    persist(userData);
  }, []);

  // Re-fetch full profile from server and sync local state
  const refreshUser = useCallback(async () => {
    const { data } = await api.get('/users/me');
    persist(data);
    return data;
  }, []);

  // Merge partial updates into local state without a network call
  const patchUser = useCallback((partial) => {
    setUser((prev) => {
      const next = { ...prev, ...partial };
      localStorage.setItem('ss_user', JSON.stringify(next));
      return next;
    });
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('ss_token');
    localStorage.removeItem('ss_user');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, login, setSession, refreshUser, patchUser, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
