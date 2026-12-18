import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getAuth, Auth, setPersistence, browserLocalPersistence } from 'firebase/auth';
import { getAnalytics, isSupported as isAnalyticsSupported, Analytics } from 'firebase/analytics';

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyD1qK6yZ05wSJ9gll07h1qfXnCMhxRQ7I8',
  authDomain: 'registration-85051.firebaseapp.com',
  projectId: 'registration-85051',
  storageBucket: 'registration-85051.firebasestorage.app',
  messagingSenderId: '103495380347',
  appId: '1:103495380347:web:a00b4999bd2c75a7c161de',
  measurementId: 'G-6ENLRYPXVC',
};

const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY || DEFAULT_FIREBASE_CONFIG.apiKey,
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || DEFAULT_FIREBASE_CONFIG.authDomain,
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_CONFIG.projectId,
  storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || DEFAULT_FIREBASE_CONFIG.storageBucket,
  messagingSenderId: import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || DEFAULT_FIREBASE_CONFIG.messagingSenderId,
  appId: import.meta.env?.VITE_FIREBASE_APP_ID || DEFAULT_FIREBASE_CONFIG.appId,
  measurementId: import.meta.env?.VITE_FIREBASE_MEASUREMENT_ID || DEFAULT_FIREBASE_CONFIG.measurementId,
};

export const isFirebaseConfigured = (): boolean => {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.projectId &&
      firebaseConfig.apiKey !== 'YOUR_FIREBASE_API_KEY'
  );
};

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let analytics: Analytics | null = null;

if (isFirebaseConfigured()) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    db = getFirestore(app);
    auth = getAuth(app);

    if (typeof window !== 'undefined') {
      setPersistence(auth, browserLocalPersistence).catch((err) => {
        console.warn('Firebase Auth persistence warning:', err);
      });

      isAnalyticsSupported()
        .then((supported) => {
          if (supported && app) {
            analytics = getAnalytics(app);
          }
        })
        .catch(() => {
          // Analytics unsupported in current environment
        });
    }
  } catch (err) {
    console.error('Firebase initialization error:', err);
  }
}

export function getFirebaseFirestore(): Firestore {
  if (!db) {
    throw new Error('Firebase Firestore is not initialized. Check your Firebase configuration.');
  }
  return db;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    throw new Error('Firebase Authentication is not initialized. Check your Firebase configuration.');
  }
  return auth;
}

export { app, db, auth, analytics };
