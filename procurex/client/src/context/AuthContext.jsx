import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import api, { setSubscriptionBlockedHandler } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [subscriptionBlock, setSubscriptionBlock] = useState(null);

  useEffect(() => {
    setSubscriptionBlockedHandler((payload) => {
      setSubscriptionBlock(payload);
    });
  }, []);

  const refreshMe = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      setUser(null);
      setSubscriptionBlock(null);
      setLoading(false);
      return null;
    }
    try {
      const { data } = await api.get('/auth/me');
      localStorage.setItem('user', JSON.stringify(data));
      setUser(data);
      if (data.company && data.company.subscriptionAccessible === false) {
        setSubscriptionBlock({
          subscriptionStatus: data.company.subscriptionStatus,
          licenseExpiry: data.company.licenseExpiry,
          companyName: data.company.name,
          message: data.company.subscriptionReason,
        });
      } else {
        setSubscriptionBlock(null);
      }
      return data;
    } catch {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email, password, companySlug = '') => {
    const payload = { email, password };
    if (companySlug && companySlug.trim()) payload.companySlug = companySlug.trim();
    const { data } = await api.post('/auth/login', payload);
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    setSubscriptionBlock(null);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      if (localStorage.getItem('token')) await api.post('/auth/logout');
    } catch {
      // ignore network error during logout
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setSubscriptionBlock(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, subscriptionBlock, setSubscriptionBlock, login, logout, refreshMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
