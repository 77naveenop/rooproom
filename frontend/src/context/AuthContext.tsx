import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, clearTokens, getAccessToken, setTokens } from '../lib/api';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  roles: string[];
  permissions: string[];
  isAdmin: boolean;
  affiliateStatus: string | null;
  referralCode: string | null;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (identifier: string, password: string) => Promise<UserProfile>;
  register: (data: { name: string; email: string; phone?: string; password: string }) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const USER_CACHE_KEY = 'rooproom_user_cache';

function readCachedUser(): UserProfile | null {
  if (!getAccessToken()) return null;
  try {
    const raw = sessionStorage.getItem(USER_CACHE_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: UserProfile | null) {
  try {
    if (user) sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(USER_CACHE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const cached = readCachedUser();
  const [user, setUser] = useState<UserProfile | null>(cached);
  const [loading, setLoading] = useState(!cached && Boolean(getAccessToken()));

  const refreshUser = async () => {
    if (!getAccessToken()) {
      writeCachedUser(null);
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: UserProfile }>('/auth/me');
      setUser(data.user);
      writeCachedUser(data.user);
    } catch {
      clearTokens();
      writeCachedUser(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
    const onExpired = () => {
      writeCachedUser(null);
      setUser(null);
      setLoading(false);
    };
    window.addEventListener('rooproom:auth-expired', onExpired);
    return () => window.removeEventListener('rooproom:auth-expired', onExpired);
  }, []);

  const login = async (identifier: string, password: string) => {
    const data = await apiFetch<{ accessToken: string; refreshToken: string; user: UserProfile }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      }
    );
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    writeCachedUser(data.user);
    return data.user;
  };

  const register = async (input: { name: string; email: string; phone?: string; password: string }) => {
    const data = await apiFetch<{ accessToken: string; refreshToken: string; user: UserProfile }>(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    writeCachedUser(data.user);
    return data.user;
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('rooproom_refresh_token');
    await apiFetch('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
    clearTokens();
    writeCachedUser(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
