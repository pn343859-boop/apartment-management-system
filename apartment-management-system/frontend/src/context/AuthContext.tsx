import React, { createContext, useContext, useState, useEffect } from 'react';
import i18n from '../i18n';
import apiClient from '../services/api.client';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'RESIDENT' | 'STAFF' | 'SECURITY';
  buildingId?: string | null;
  flatId?: string | null;
  language?: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  language: string;
  login: (token: string, user: User) => void;
  logout: () => void;
  changeLanguage: (lang: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [language, setLanguageState] = useState<string>(() => {
    return localStorage.getItem('apart_language') || i18n.language || 'en';
  });

  useEffect(() => {
    const syncAuth = () => {
      const savedToken = localStorage.getItem('apart_token');
      const savedUser = localStorage.getItem('apart_user');
      const savedLang = localStorage.getItem('apart_language') || 'en';

      if (savedToken && savedUser) {
        try {
          const parsedUser = JSON.parse(savedUser) as User;
          setToken(savedToken);
          setUser(parsedUser);

          // If user has a saved language in profile, prioritize it
          const activeLang = parsedUser.language || savedLang;
          setLanguageState(activeLang);
          if (i18n.language !== activeLang) {
            i18n.changeLanguage(activeLang);
          }
          localStorage.setItem('apart_language', activeLang);
        } catch (e) {
          console.error('Failed to parse stored user', e);
        }
      } else {
        setToken(null);
        setUser(null);
        setLanguageState(savedLang);
        if (i18n.language !== savedLang) {
          i18n.changeLanguage(savedLang);
        }
      }
    };

    syncAuth();

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'apart_token' || e.key === 'apart_user' || e.key === 'apart_language') {
        syncAuth();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const changeLanguage = async (newLang: string) => {
    setLanguageState(newLang);
    localStorage.setItem('apart_language', newLang);
    await i18n.changeLanguage(newLang);

    if (user) {
      const updatedUser: User = { ...user, language: newLang };
      setUser(updatedUser);
      localStorage.setItem('apart_user', JSON.stringify(updatedUser));

      // Asynchronously sync to backend profile
      try {
        await apiClient.patch('/auth/me/language', { language: newLang });
      } catch (err) {
        // Silently preserve client-side persistence if offline
        console.warn('Backend language sync deferred:', err);
      }
    }
  };

  const login = (newToken: string, newUser: User) => {
    // If incoming user has a language preference from database, switch to it
    const preferredLang = newUser.language || localStorage.getItem('apart_language') || 'en';
    const updatedUser = { ...newUser, language: preferredLang };

    localStorage.setItem('apart_token', newToken);
    localStorage.setItem('apart_user', JSON.stringify(updatedUser));
    localStorage.setItem('apart_language', preferredLang);

    setToken(newToken);
    setUser(updatedUser);
    setLanguageState(preferredLang);
    i18n.changeLanguage(preferredLang);
  };

  const logout = () => {
    localStorage.removeItem('apart_token');
    localStorage.removeItem('apart_user');
    // NOTE: Keep apart_language in localStorage so application remains in selected language
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token,
        language,
        login,
        logout,
        changeLanguage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
