import { AdminUser } from '../types';
import { getFirebaseAuth } from './firebase';
import {
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  setPersistence,
  browserLocalPersistence,
  User,
} from 'firebase/auth';

export interface AuthState {
  isAuthenticated: boolean;
  user: AdminUser | null;
  loading: boolean;
}

export function mapFirebaseUserToAdmin(fbUser: User): AdminUser {
  return {
    email: fbUser.email || '',
    name: fbUser.displayName || 'Administrator',
    role: 'superadmin',
  };
}

function formatAuthError(code?: string, fallbackMessage?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please verify your Firebase administrator credentials.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This administrator account has been disabled in Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Too many failed login attempts. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase Authentication. Please check your internet connection.';
    default:
      return fallbackMessage || 'Authentication failed. Please verify your administrator credentials.';
  }
}

export const authService = {
  async login(
    email: string,
    password: string
  ): Promise<{ success: boolean; user?: AdminUser; error?: string }> {
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      return { success: false, error: 'Email and password are required.' };
    }

    try {
      const auth = getFirebaseAuth();
      await setPersistence(auth, browserLocalPersistence);
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      return {
        success: true,
        user: mapFirebaseUserToAdmin(cred.user),
      };
    } catch (err: any) {
      return {
        success: false,
        error: formatAuthError(err?.code, err?.message),
      };
    }
  },

  async logout(): Promise<void> {
    const auth = getFirebaseAuth();
    await fbSignOut(auth);
  },
};
