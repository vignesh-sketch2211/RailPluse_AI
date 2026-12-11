import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../api/axios';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => localStorage.getItem('railmadad_token'));
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('railmadad_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('railmadad_token')));

  const logout = useCallback(() => {
    localStorage.removeItem('railmadad_token');
    localStorage.removeItem('railmadad_user');
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => logout();
    window.addEventListener('railmadad:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('railmadad:unauthorized', handleUnauthorized);
  }, [logout]);

  useEffect(() => {
    const verifySession = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      if (!navigator.onLine && user) {
        // Allow offline viewing & queued submissions while disconnected on moving trains
        setLoading(false);
        return;
      }

      try {
        const { data } = await api.get('/auth/me');
        if (data?.user) {
          setUser(data.user);
          localStorage.setItem('railmadad_user', JSON.stringify(data.user));
        }
      } catch (err) {
        if (err.response?.status === 401) {
          logout();
        }
      } finally {
        setLoading(false);
      }
    };

    verifySession();
  }, [token, logout]);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('railmadad_token', data.token);
    localStorage.setItem('railmadad_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('railmadad_token', data.token);
    localStorage.setItem('railmadad_user', JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    return data.user;
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
