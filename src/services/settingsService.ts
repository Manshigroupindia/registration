import { SiteSettings } from '../types';
import { getFirebaseFirestore } from './firebase';
import { INITIAL_SITE_SETTINGS } from './seedData';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const SETTINGS_COLLECTION = 'siteSettings';
const SETTINGS_DOC_ID = 'global';

export const settingsService = {
  async getSettings(): Promise<SiteSettings> {
    const db = getFirebaseFirestore();
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID));
    if (snap.exists()) {
      return snap.data() as SiteSettings;
    }
    return INITIAL_SITE_SETTINGS;
  },

  async updateSettings(updates: Partial<SiteSettings>): Promise<SiteSettings> {
    const db = getFirebaseFirestore();
    const current = await this.getSettings();
    const merged: SiteSettings = {
      ...current,
      ...updates,
      organizers: {
        ...current.organizers,
        ...(updates.organizers || {}),
      },
      celebrityGuest: {
        ...current.celebrityGuest,
        ...(updates.celebrityGuest || {}),
      },
      socialHandles: {
        ...current.socialHandles,
        ...(updates.socialHandles || {}),
      },
      partnerWebsites: {
        ...current.partnerWebsites,
        ...(updates.partnerWebsites || {}),
      },
      filmProject: {
        ...current.filmProject,
        ...(updates.filmProject || {}),
      },
    };

    await setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), merged);
    return merged;
  },
};
