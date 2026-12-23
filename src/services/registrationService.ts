import { ParticipantAward, Registration, RegistrationStatus } from '../types';
import { getFirebaseFirestore } from './firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';

const REGISTRATIONS_COLLECTION = 'registrations';
const REGISTRATIONS_INDEX_COLLECTION = 'registrations_index';

async function sha256Hex(value: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(value);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic encoding if subtle crypto is unavailable in an insecure test context
  return Array.from(value)
    .map((ch) => ch.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('');
}

async function getUniquenessDocIds(email: string, phone: string): Promise<{
  emailDocId: string;
  phoneDocId: string;
  cleanEmail: string;
  cleanPhone: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.replace(/\D/g, '');
  const [emailHash, phoneHash] = await Promise.all([
    sha256Hex(`email:${cleanEmail}`),
    sha256Hex(`phone:${cleanPhone}`),
  ]);
  return {
    emailDocId: `email_${emailHash}`,
    phoneDocId: `phone_${phoneHash}`,
    cleanEmail,
    cleanPhone,
  };
}

function sortNewestFirst(records: Registration[]): Registration[] {
  return [...records].sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });
}

export const registrationService = {
  async getAll(): Promise<Registration[]> {
    const db = getFirebaseFirestore();
    const querySnapshot = await getDocs(collection(db, REGISTRATIONS_COLLECTION));
    const list: Registration[] = [];
    querySnapshot.forEach((docSnap) => {
      list.push(docSnap.data() as Registration);
    });
    return sortNewestFirst(list);
  },

  async checkDuplicate(
    email: string,
    phone: string
  ): Promise<{ duplicate: boolean; error?: string }> {
    const db = getFirebaseFirestore();
    const { emailDocId, phoneDocId, cleanEmail, cleanPhone } = await getUniquenessDocIds(
      email,
      phone
    );

    const [emailSnap, phoneSnap] = await Promise.all([
      getDoc(doc(db, REGISTRATIONS_INDEX_COLLECTION, emailDocId)),
      getDoc(doc(db, REGISTRATIONS_INDEX_COLLECTION, phoneDocId)),
    ]);

    if (phoneSnap.exists() || emailSnap.exists()) {
      return {
        duplicate: true,
        error: `A registration with this mobile number (+91 ${cleanPhone}) or email (${cleanEmail}) already exists.`,
      };
    }

    return { duplicate: false };
  },

  async submit(
    data: Omit<Registration, 'id' | 'createdAt' | 'status'>
  ): Promise<{ success: boolean; registration?: Registration; error?: string }> {
    try {
      const db = getFirebaseFirestore();
      const { emailDocId, phoneDocId, cleanEmail, cleanPhone } = await getUniquenessDocIds(
        data.email,
        data.phone
      );

      const dupCheck = await this.checkDuplicate(cleanEmail, cleanPhone);
      if (dupCheck.duplicate) {
        return { success: false, error: dupCheck.error };
      }

      const randomSuffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
      const newId = `ICG-2026-REG-${randomSuffix}`;
      const now = new Date().toISOString();

      const newRecord: Registration = {
        ...data,
        id: newId,
        email: cleanEmail,
        phone: cleanPhone,
        status: 'pending',
        createdAt: now,
      };

      const batch = writeBatch(db);
      batch.set(doc(db, REGISTRATIONS_COLLECTION, newId), newRecord);
      batch.set(doc(db, REGISTRATIONS_INDEX_COLLECTION, emailDocId), {
        type: 'email',
        createdAt: now,
      });
      batch.set(doc(db, REGISTRATIONS_INDEX_COLLECTION, phoneDocId), {
        type: 'phone',
        createdAt: now,
      });
      await batch.commit();

      return {
        success: true,
        registration: newRecord,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to save registration to Firestore. Please try again.',
      };
    }
  },

  async updateStatus(id: string, status: RegistrationStatus): Promise<void> {
    const db = getFirebaseFirestore();
    await updateDoc(doc(db, REGISTRATIONS_COLLECTION, id), { status });
  },

  async update(id: string, updates: Partial<Registration>): Promise<void> {
    const db = getFirebaseFirestore();
    await updateDoc(doc(db, REGISTRATIONS_COLLECTION, id), updates);
  },

  async updateAwards(id: string, awards: ParticipantAward[]): Promise<ParticipantAward[]> {
    const db = getFirebaseFirestore();
    const sanitizedAwards: ParticipantAward[] = awards.map((award) => ({
      id: award.id,
      awardName: award.awardName.trim(),
      category: award.category.trim(),
      description: award.description.trim(),
      createdAt: award.createdAt,
      ...(award.updatedAt ? { updatedAt: award.updatedAt } : {}),
    }));
    await updateDoc(doc(db, REGISTRATIONS_COLLECTION, id), {
      awards: sanitizedAwards,
    });
    return sanitizedAwards;
  },

  async delete(id: string, record?: Registration): Promise<void> {
    const db = getFirebaseFirestore();
    await deleteDoc(doc(db, REGISTRATIONS_COLLECTION, id));

    if (record?.email || record?.phone) {
      try {
        const { emailDocId, phoneDocId } = await getUniquenessDocIds(
          record.email || '',
          record.phone || ''
        );
        await Promise.allSettled([
          record.email ? deleteDoc(doc(db, REGISTRATIONS_INDEX_COLLECTION, emailDocId)) : Promise.resolve(),
          record.phone ? deleteDoc(doc(db, REGISTRATIONS_INDEX_COLLECTION, phoneDocId)) : Promise.resolve(),
        ]);
      } catch {
        // Non-blocking cleanup for legacy records
      }
    }
  },

  exportToCSV(records: Registration[]): void {
    if (records.length === 0) return;
    const headers = [
      'Registration ID',
      'Full Name',
      'Category',
      'Email',
      'Mobile Number',
      'Date of Birth',
      'City',
      'State',
      'Interested In',
      'Experience Level',
      'Portfolio URL',
      'Awards',
      'Status',
      'Submission Date',
    ];

    const rows = records.map((r) => {
      const awardsSummary =
        r.awards && r.awards.length > 0
          ? r.awards
              .map((a) => {
                const details = [a.category, a.description].filter(Boolean).join(' - ');
                return details ? `${a.awardName} (${details})` : a.awardName;
              })
              .join(' | ')
          : 'No Award';

      return [
        `"${r.id}"`,
        `"${r.fullName}"`,
        `"${r.category}"`,
        `"${r.email}"`,
        `"+91 ${r.phone}"`,
        `"${r.dob}"`,
        `"${r.city}"`,
        `"${r.state}"`,
        `"${r.interestedIn.join(', ')}"`,
        `"${r.experienceLevel}"`,
        `"${r.portfolioUrl || 'N/A'}"`,
        `"${awardsSummary.replace(/"/g, '""')}"`,
        `"${r.status}"`,
        `"${new Date(r.createdAt).toLocaleDateString()}"`,
      ];
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `ICG_Registrations_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },
};
