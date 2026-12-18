import { AwardRecord } from '../types';
import { getFirebaseFirestore } from './firebase';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  deleteField,
} from 'firebase/firestore';

const AWARDS_COLLECTION = 'awards';

function sortNewestFirst(records: AwardRecord[]): AwardRecord[] {
  return [...records].sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });
}

export const awardService = {
  async getAll(): Promise<AwardRecord[]> {
    const db = getFirebaseFirestore();
    const querySnapshot = await getDocs(collection(db, AWARDS_COLLECTION));
    const list: AwardRecord[] = [];
    querySnapshot.forEach((docSnap) => {
      list.push(docSnap.data() as AwardRecord);
    });
    return sortNewestFirst(list);
  },

  async create(
    data: Omit<AwardRecord, 'createdAt'>
  ): Promise<{ success: boolean; award?: AwardRecord; error?: string }> {
    const cleanId = data.id.trim().toUpperCase();
    if (!cleanId) {
      return { success: false, error: 'Award Number is required.' };
    }

    try {
      const db = getFirebaseFirestore();
      const docRef = doc(db, AWARDS_COLLECTION, cleanId);
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        return { success: false, error: `Award Number "${cleanId}" already exists.` };
      }

      const newAward: AwardRecord = {
        ...data,
        id: cleanId,
        createdAt: new Date().toISOString(),
      };

      // Remove undefined optional fields before writing to Firestore
      const cleanPayload = Object.fromEntries(
        Object.entries(newAward).filter(([, value]) => value !== undefined)
      );

      await setDoc(docRef, cleanPayload);
      return { success: true, award: newAward };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to save award record to Firestore.',
      };
    }
  },

  async update(id: string, updates: Partial<AwardRecord>): Promise<void> {
    const db = getFirebaseFirestore();
    await updateDoc(doc(db, AWARDS_COLLECTION, id), updates);
  },

  async revoke(id: string, reason: string): Promise<void> {
    const db = getFirebaseFirestore();
    await updateDoc(doc(db, AWARDS_COLLECTION, id), {
      status: 'revoked',
      revocationReason: reason,
    });
  },

  async restore(id: string): Promise<void> {
    const db = getFirebaseFirestore();
    await updateDoc(doc(db, AWARDS_COLLECTION, id), {
      status: 'verified',
      revocationReason: deleteField(),
    });
  },

  async delete(id: string): Promise<void> {
    const db = getFirebaseFirestore();
    await deleteDoc(doc(db, AWARDS_COLLECTION, id));
  },
};
