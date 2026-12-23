import { SiteSettings } from '../types';
import { getFirebaseFirestore } from './firebase';
import { INITIAL_SITE_SETTINGS } from './seedData';
import { doc, getDoc, setDoc } from 'firebase/firestore';

const SETTINGS_COLLECTION = 'siteSettings';
const SETTINGS_DOC_ID = 'global';
const NEW_EVENT_VENUE = 'City Palace Banquet Hall, Delhi';

function isLegacyDelhiNcrValue(val?: string): boolean {
  if (!val) return false;
  return /^(delhi\s*\/?\s*ncr(\s*,\s*india)?)$/i.test(val.trim());
}

export const settingsService = {
  async getSettings(): Promise<SiteSettings> {
    const db = getFirebaseFirestore();
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID));
    if (snap.exists()) {
      const data = snap.data() as SiteSettings;
      return {
        ...data,
        eventLocation: isLegacyDelhiNcrValue(data.eventLocation)
          ? NEW_EVENT_VENUE
          : data.eventLocation,
        contactAddress: isLegacyDelhiNcrValue(data.contactAddress)
          ? NEW_EVENT_VENUE
          : data.contactAddress,
      };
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
