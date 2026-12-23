export type RegistrationCategory =
  | 'Masterclass – Makeup Seminar'
  | 'Red Carpet – Award Show'
  | 'Runway – Makeup Comp.'
  | 'Privileged Pass – VIP Guest'
  | 'Special Guest'
  | 'Chief Guest';

export type PageantCategory = 'Mr' | 'Miss' | 'Mrs' | RegistrationCategory | string;

export type ParticipationTrack = 
  | 'Modeling'
  | 'Makeup Artist'
  | 'Makeup Competition'
  | 'Fashion Show'
  | 'Devi And Diva Casting'
  | 'Other';

export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Professional';

export type RegistrationStatus = 'pending' | 'approved' | 'rejected' | 'waitlisted';

export interface ParticipantAward {
  id: string;
  awardName: string;
  category: string;
  description: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Registration {
  id: string; // e.g. ICG-2026-REG-1042
  fullName: string;
  dob: string;
  category: RegistrationCategory | PageantCategory | string;
  email: string;
  phone: string;
  city: string;
  state: string;
  interestedIn: ParticipationTrack[];
  experienceLevel: ExperienceLevel;
  portfolioUrl?: string;
  idProofUrl?: string;
  paymentUrl?: string;
  videoLink?: string;
  shortIntroduction?: string;
  photoUrl?: string;
  termsAccepted: boolean;
  status: RegistrationStatus;
  awards?: ParticipantAward[];
  createdAt: string;
  notes?: string;
}

export type VerificationStatus = 'verified' | 'unverified' | 'revoked' | 'under_review';

export const CERTIFICATE_FIXED_EVENT_DATE = '21 December 2026';
export const CERTIFICATE_FIXED_VENUE = 'City Palace Banquet, New Delhi';

export type CertificateResourceType = 'image' | 'raw';

export interface CertificateRecord {
  id: string; // Normalized Firestore document ID derived from certificateNumber
  certificateNumber: string; // Unique Certificate ID entered by admin
  participantName: string; // Participant full name
  awardReceived?: string; // Optional award conferred to certificate holder
  eventDate: string; // Fixed: "21 December 2026"
  venue: string; // Fixed: "City Palace Banquet, New Delhi"
  certificateUrl: string; // Cloudinary secure_url
  cloudinaryPublicId: string; // Cloudinary public_id
  cloudinaryResourceType: CertificateResourceType; // 'image' for JPG/JPEG/PNG, 'raw' for PDF
  deliveryType?: string; // Cloudinary delivery type (e.g. 'upload')
  accessMode?: string; // Cloudinary access mode (e.g. 'public', 'authenticated')
  fileFormat: string; // e.g. 'jpg', 'jpeg', 'png', 'pdf'
  fileName?: string;
  fileSize?: number;
  cloudinaryDeleteToken?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AwardRecord {
  id: string; // Unique Award Number, e.g. ICG-AWD-2026-992
  recipientName: string;
  awardTitle: string; // e.g. "Best Makeup Artist & Creative Transformation of the Year"
  associatedCertificateNumber?: string; // e.g. ICG-2026-CERT-0412
  category: string; // e.g. "Makeup Competition & Seminar"
  eventName: string; // "Iconic Creation Of God 2026"
  eventDate: string; // "21 December 2026"
  issueDate: string; // "21 December 2026"
  guestOfHonour: string; // "Jividha Sharma — Acclaimed Bollywood Actress"
  organizers: string; // "Deven Jha & Ritu Jha"
  presenters: string; // "Janta Live News & Deven Jha Productions"
  status: VerificationStatus;
  recipientPhotoUrl?: string;
  pdfUrl?: string;
  qrCodeUrl?: string;
  revocationReason?: string;
  createdAt: string;
}

export type EnquiryStatus = 'pending' | 'in_progress' | 'resolved';

export interface ContactEnquiry {
  id: string; // e.g. ICG-ENQ-2026-001
  fullName: string;
  email: string;
  phone: string;
  subject: string;
  enquiryType: 'Registration' | 'Sponsorship' | 'Media' | 'Certificate Verification' | 'Award Inquiry' | 'General';
  message: string;
  status: EnquiryStatus;
  createdAt: string;
}

export interface SiteSettings {
  eventName: string;
  eventTagline: string;
  presentedBy: string;
  eventDate: string;
  eventTime: string;
  eventLocation: string;
  organizers: {
    devenJha: {
      name: string;
      title: string;
      bio: string;
      photoUrl: string;
      verified: boolean;
    };
    rituJha: {
      name: string;
      title: string;
      bio: string;
      photoUrl: string;
      verified: boolean;
    };
  };
  celebrityGuest: {
    name: string;
    title: string;
    bio: string;
    quote: string;
    photoUrl: string;
  };
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  socialHandles: {
    instagramJantaLive: string;
    instagramDevenJha: string;
    facebook: string;
    youtube: string;
  };
  partnerWebsites: {
    jantaLiveNews: string;
    devenJhaProductions: string;
  };
  filmProject: {
    title: string;
    production: string;
    description: string;
    bannerUrl: string;
  };
}

export interface AdminUser {
  email: string;
  name: string;
  role: 'superadmin' | 'editor';
}
