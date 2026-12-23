import {
  CertificateRecord,
  CertificateResourceType,
  CERTIFICATE_FIXED_EVENT_DATE,
  CERTIFICATE_FIXED_VENUE,
} from '../types';
import { auth, getFirebaseFirestore } from './firebase';
import { deleteCloudinaryAssetByToken } from './cloudinaryCertificateService';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';

const CERTIFICATES_COLLECTION = 'certificates';

export function normalizeCertificateNumber(raw: string): string {
  return raw.trim().toUpperCase();
}

export function toCertificateDocId(certificateNumber: string): string {
  return normalizeCertificateNumber(certificateNumber).replace(/\//g, '__');
}

function normalizeRecord(raw: Record<string, any>, fallbackDocId?: string): CertificateRecord | null {
  const certificateNumber = String(raw.certificateNumber || raw.id || fallbackDocId || '').trim();
  const participantName = String(raw.participantName || '').trim();
  const awardReceived = raw.awardReceived ? String(raw.awardReceived).trim() : '';
  const certificateUrl = String(raw.certificateUrl || '').trim();

  if (!certificateNumber || !participantName || !certificateUrl) {
    return null;
  }

  const fileFormat =
    String(raw.fileFormat || '').toLowerCase() ||
    (certificateUrl.toLowerCase().includes('.pdf') ? 'pdf' : 'jpg');

  const resourceType: CertificateResourceType =
    raw.cloudinaryResourceType === 'raw' || fileFormat === 'pdf' ? 'raw' : 'image';

  return {
    id: String(raw.id || toCertificateDocId(certificateNumber)),
    certificateNumber,
    participantName,
    ...(awardReceived ? { awardReceived } : {}),
    eventDate: CERTIFICATE_FIXED_EVENT_DATE,
    venue: CERTIFICATE_FIXED_VENUE,
    certificateUrl,
    cloudinaryPublicId: String(raw.cloudinaryPublicId || ''),
    cloudinaryResourceType: resourceType,
    deliveryType: raw.deliveryType ? String(raw.deliveryType) : 'upload',
    accessMode: raw.accessMode ? String(raw.accessMode) : undefined,
    fileFormat,
    fileName: raw.fileName ? String(raw.fileName) : undefined,
    fileSize: typeof raw.fileSize === 'number' ? raw.fileSize : undefined,
    cloudinaryDeleteToken: raw.cloudinaryDeleteToken ? String(raw.cloudinaryDeleteToken) : undefined,
    createdAt: String(raw.createdAt || new Date().toISOString()),
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : undefined,
  };
}

function sortNewestFirst(records: CertificateRecord[]): CertificateRecord[] {
  return [...records].sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    return tB - tA;
  });
}

function ensureAdminFirebaseAuth(): { ok: boolean; error?: string } {
  if (!auth?.currentUser) {
    return {
      ok: false,
      error: 'Administrator Firebase session is not authenticated. Please log in again.',
    };
  }
  return { ok: true };
}

export interface SaveCertificatePayload {
  certificateNumber: string;
  participantName: string;
  awardReceived?: string;
  certificateUrl: string;
  cloudinaryPublicId: string;
  cloudinaryResourceType: CertificateResourceType;
  deliveryType?: string;
  accessMode?: string;
  fileFormat: string;
  fileName?: string;
  fileSize?: number;
  cloudinaryDeleteToken?: string;
}

export const certificateService = {
  async getAll(): Promise<CertificateRecord[]> {
    const db = getFirebaseFirestore();
    const snapshot = await getDocs(collection(db, CERTIFICATES_COLLECTION));
    const records: CertificateRecord[] = [];
    snapshot.forEach((docSnap) => {
      const normalized = normalizeRecord(docSnap.data(), docSnap.id);
      if (normalized) {
        records.push(normalized);
      }
    });
    return sortNewestFirst(records);
  },

  async verifyByNumber(certificateNumber: string): Promise<CertificateRecord | null> {
    const normalized = normalizeCertificateNumber(certificateNumber);
    if (!normalized) return null;

    const db = getFirebaseFirestore();
    const docId = toCertificateDocId(normalized);
    const snap = await getDoc(doc(db, CERTIFICATES_COLLECTION, docId));
    if (!snap.exists()) {
      return null;
    }
    return normalizeRecord(snap.data(), snap.id);
  },

  async create(
    payload: SaveCertificatePayload
  ): Promise<{ success: boolean; certificate?: CertificateRecord; error?: string }> {
    const normalizedNumber = normalizeCertificateNumber(payload.certificateNumber);
    const cleanParticipant = payload.participantName.trim();
    const cleanAward = (payload.awardReceived || '').trim();

    if (!normalizedNumber) {
      return { success: false, error: 'Certificate Number is required.' };
    }
    if (!cleanParticipant) {
      return { success: false, error: 'Participant Name is required.' };
    }
    if (!payload.certificateUrl) {
      return { success: false, error: 'Please upload a certificate file before saving.' };
    }

    const authCheck = ensureAdminFirebaseAuth();
    if (!authCheck.ok) {
      return { success: false, error: authCheck.error };
    }

    const docId = toCertificateDocId(normalizedNumber);
    const now = new Date().toISOString();

    const newRecord: CertificateRecord = {
      id: docId,
      certificateNumber: normalizedNumber,
      participantName: cleanParticipant,
      ...(cleanAward ? { awardReceived: cleanAward } : {}),
      eventDate: CERTIFICATE_FIXED_EVENT_DATE,
      venue: CERTIFICATE_FIXED_VENUE,
      certificateUrl: payload.certificateUrl,
      cloudinaryPublicId: payload.cloudinaryPublicId,
      cloudinaryResourceType: payload.cloudinaryResourceType,
      deliveryType: payload.deliveryType || 'upload',
      ...(payload.accessMode ? { accessMode: payload.accessMode } : {}),
      fileFormat: payload.fileFormat.toLowerCase(),
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      ...(payload.cloudinaryDeleteToken ? { cloudinaryDeleteToken: payload.cloudinaryDeleteToken } : {}),
      createdAt: now,
      updatedAt: now,
    };

    try {
      const db = getFirebaseFirestore();
      const docRef = doc(db, CERTIFICATES_COLLECTION, docId);
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        return {
          success: false,
          error: `Certificate Number "${normalizedNumber}" already exists. Duplicate Certificate IDs are not allowed.`,
        };
      }

      await setDoc(docRef, newRecord);
      return { success: true, certificate: newRecord };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to save certificate to Firestore.',
      };
    }
  },

  async update(
    existingRecord: CertificateRecord,
    payload: SaveCertificatePayload
  ): Promise<{ success: boolean; certificate?: CertificateRecord; error?: string }> {
    const normalizedNumber = normalizeCertificateNumber(payload.certificateNumber);
    const cleanParticipant = payload.participantName.trim();
    const cleanAward = (payload.awardReceived || '').trim();

    if (!normalizedNumber) {
      return { success: false, error: 'Certificate Number is required.' };
    }
    if (!cleanParticipant) {
      return { success: false, error: 'Participant Name is required.' };
    }
    if (!payload.certificateUrl) {
      return { success: false, error: 'Please upload a certificate file before saving.' };
    }

    const authCheck = ensureAdminFirebaseAuth();
    if (!authCheck.ok) {
      return { success: false, error: authCheck.error };
    }

    const oldDocId = existingRecord.id;
    const newDocId = toCertificateDocId(normalizedNumber);
    const fileReplaced =
      payload.certificateUrl !== existingRecord.certificateUrl ||
      payload.cloudinaryPublicId !== existingRecord.cloudinaryPublicId;

    const updatedRecord: CertificateRecord = {
      id: newDocId,
      certificateNumber: normalizedNumber,
      participantName: cleanParticipant,
      ...(cleanAward ? { awardReceived: cleanAward } : {}),
      eventDate: CERTIFICATE_FIXED_EVENT_DATE,
      venue: CERTIFICATE_FIXED_VENUE,
      certificateUrl: payload.certificateUrl,
      cloudinaryPublicId: payload.cloudinaryPublicId,
      cloudinaryResourceType: payload.cloudinaryResourceType,
      deliveryType: payload.deliveryType || 'upload',
      ...(payload.accessMode ? { accessMode: payload.accessMode } : {}),
      fileFormat: payload.fileFormat.toLowerCase(),
      fileName: payload.fileName,
      fileSize: payload.fileSize,
      ...(payload.cloudinaryDeleteToken ? { cloudinaryDeleteToken: payload.cloudinaryDeleteToken } : {}),
      createdAt: existingRecord.createdAt,
      updatedAt: new Date().toISOString(),
    };

    try {
      const db = getFirebaseFirestore();
      const newDocRef = doc(db, CERTIFICATES_COLLECTION, newDocId);

      if (newDocId !== oldDocId) {
        const conflictSnap = await getDoc(newDocRef);
        if (conflictSnap.exists()) {
          return {
            success: false,
            error: `Certificate Number "${normalizedNumber}" already exists. Duplicate Certificate IDs are not allowed.`,
          };
        }
        await setDoc(newDocRef, updatedRecord);
        await deleteDoc(doc(db, CERTIFICATES_COLLECTION, oldDocId));
      } else {
        await setDoc(newDocRef, updatedRecord);
      }

      if (fileReplaced && existingRecord.cloudinaryDeleteToken) {
        await deleteCloudinaryAssetByToken(existingRecord.cloudinaryDeleteToken);
      }

      return { success: true, certificate: updatedRecord };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to update certificate in Firestore.',
      };
    }
  },

  async delete(record: CertificateRecord): Promise<{ success: boolean; error?: string }> {
    const authCheck = ensureAdminFirebaseAuth();
    if (!authCheck.ok) {
      return { success: false, error: authCheck.error };
    }

    try {
      const db = getFirebaseFirestore();
      await deleteDoc(doc(db, CERTIFICATES_COLLECTION, record.id));
      if (record.cloudinaryDeleteToken) {
        await deleteCloudinaryAssetByToken(record.cloudinaryDeleteToken);
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Failed to delete certificate from Firestore.',
      };
    }
  },
};
