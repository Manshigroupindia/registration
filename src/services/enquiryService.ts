import { ContactEnquiry, EnquiryStatus } from '../types';
import { getFirebaseFirestore } from './firebase';
import { collection, doc, setDoc, getDocs, updateDoc, deleteDoc } from 'firebase/firestore';

const ENQUIRIES_COLLECTION = 'enquiries';

function sortNewestFirst(records: ContactEnquiry[]): ContactEnquiry[] {
  return [...records].sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });
}

export const enquiryService = {
  async getAll(): Promise<ContactEnquiry[]> {
    const db = getFirebaseFirestore();
    const querySnapshot = await getDocs(collection(db, ENQUIRIES_COLLECTION));
    const list: ContactEnquiry[] = [];
    querySnapshot.forEach((docSnap) => {
      list.push(docSnap.data() as ContactEnquiry);
    });
    return sortNewestFirst(list);
  },

  async submit(
    data: Omit<ContactEnquiry, 'id' | 'createdAt' | 'status'>
  ): Promise<{ success: boolean; enquiry?: ContactEnquiry; error?: string }> {
    try {
      const db = getFirebaseFirestore();
      const uniqueSuffix = `${Date.now().toString().slice(-5)}${Math.floor(10 + Math.random() * 89)}`;
      const newId = `ICG-ENQ-2026-${uniqueSuffix}`;

      const newEnquiry: ContactEnquiry = {
        ...data,
        fullName: data.fullName.trim(),
        email: data.email.trim(),
        phone: data.phone.replace(/\D/g, ''),
        subject: data.subject.trim(),
        message: data.message.trim(),
        id: newId,
        status: 'pending',
        createdAt: new Date().toISOString(),
      };

      await setDoc(doc(db, ENQUIRIES_COLLECTION, newId), newEnquiry);
      return { success: true, enquiry: newEnquiry };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to save enquiry to Firestore.',
      };
    }
  },

  async updateStatus(id: string, status: EnquiryStatus): Promise<void> {
    const db = getFirebaseFirestore();
    await updateDoc(doc(db, ENQUIRIES_COLLECTION, id), { status });
  },

  async delete(id: string): Promise<void> {
    const db = getFirebaseFirestore();
    await deleteDoc(doc(db, ENQUIRIES_COLLECTION, id));
  },
};
