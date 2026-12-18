import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { authService, AuthState, mapFirebaseUserToAdmin } from '../services/authService';
import { auth } from '../services/firebase';

interface AuthContextType extends AuthState {
  login: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AuthState>(() => {
    if (typeof window === 'undefined' || !auth) {
      return { isAuthenticated: false, user: null, loading: false };
    }
    return { isAuthenticated: false, user: null, loading: true };
  });

  useEffect(() => {
    if (!auth) {
      setState({ isAuthenticated: false, user: null, loading: false });
      return;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      (fbUser) => {
        if (fbUser) {
          setState({
            isAuthenticated: true,
            user: mapFirebaseUserToAdmin(fbUser),
            loading: false,
          });
        } else {
          setState({
            isAuthenticated: false,
            user: null,
            loading: false,
          });
        }
      },
      () => {
        setState({ isAuthenticated: false, user: null, loading: false });
      }
    );

    return () => unsubscribe();
  }, []);

  const login = async (email: string, pass: string) => {
    setState((prev) => ({ ...prev, loading: true }));
    const res = await authService.login(email, pass);
    if (res.success && res.user) {
      setState({ isAuthenticated: true, user: res.user, loading: false });
      return { success: true };
    }
    setState((prev) => ({ ...prev, loading: false }));
    return { success: false, error: res.error };
  };

  const logout = async () => {
    await authService.logout();
    setState({ isAuthenticated: false, user: null, loading: false });
  };

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
