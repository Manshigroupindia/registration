import React, { useState, useEffect, useRef } from 'react';
import {
  certificateService,
  normalizeCertificateNumber,
} from '../../services/certificateService';
import {
  uploadCertificateToCloudinary,
  validateCertificateFile,
  deleteCloudinaryAssetByToken,
  downloadCertificateFromUrl,
  fetchCertificateBlob,
} from '../../services/cloudinaryCertificateService';
import {
  CertificateRecord,
  CertificateResourceType,
  CERTIFICATE_FIXED_EVENT_DATE,
  CERTIFICATE_FIXED_VENUE,
} from '../../types';
import { AdminNavbar } from '../../components/layout/AdminNavbar';
import { AdminSidebar } from '../../components/layout/AdminSidebar';
import {
  FileCheck2,
  Search,
  Plus,
  Trash2,
  Pencil,
  Eye,
  UploadCloud,
  FileText,
  Image as ImageIcon,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Download,
  Lock,
  Award,
} from 'lucide-react';

interface UploadedFileState {
  certificateUrl: string;
  cloudinaryPublicId: string;
  cloudinaryResourceType: CertificateResourceType;
  deliveryType?: string;
  accessMode?: string;
  fileFormat: string;
  fileName: string;
  fileSize: number;
  cloudinaryDeleteToken?: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AdminCertificates: React.FC = () => {
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');

  // Form visibility & mode
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CertificateRecord | null>(null);

  // Form fields
  const [certificateNumber, setCertificateNumber] = useState('');
  const [participantName, setParticipantName] = useState('');
  const [awardReceived, setAwardReceived] = useState('');
  const [uploadedFile, setUploadedFile] = useState<UploadedFileState | null>(null);

  // Local preview & upload progress state
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string>('');
  const [localPreviewType, setLocalPreviewType] = useState<'image' | 'pdf' | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Notifications
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // View & Delete modals
  const [viewRecord, setViewRecord] = useState<CertificateRecord | null>(null);
  const [viewPdfBlobUrl, setViewPdfBlobUrl] = useState<string | null>(null);
  const [viewPdfLoading, setViewPdfLoading] = useState(false);
  const [viewPdfError, setViewPdfError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CertificateRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [uploadAccessWarning, setUploadAccessWarning] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formCardRef = useRef<HTMLDivElement>(null);
  const tempDeleteTokenRef = useRef<string | undefined>(undefined);

  const revokeLocalPreview = () => {
    if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(localPreviewUrl);
    }
  };

  useEffect(() => {
    return () => {
      if (localPreviewUrl && localPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  useEffect(() => {
    if (!viewRecord) {
      if (viewPdfBlobUrl) {
        URL.revokeObjectURL(viewPdfBlobUrl);
        setViewPdfBlobUrl(null);
      }
      setViewPdfLoading(false);
      setViewPdfError(null);
      return;
    }

    const pdf =
      viewRecord.cloudinaryResourceType === 'raw' ||
      viewRecord.fileFormat.toLowerCase() === 'pdf';
    if (!pdf) {
      setViewPdfLoading(false);
      setViewPdfError(null);
      return;
    }

    let cancelled = false;
    setViewPdfLoading(true);
    setViewPdfError(null);

    fetchCertificateBlob(viewRecord.certificateUrl, true).then((res) => {
      if (cancelled) {
        if (res.blobUrl) URL.revokeObjectURL(res.blobUrl);
        return;
      }
      setViewPdfLoading(false);
      if (res.ok && res.blobUrl) {
        setViewPdfBlobUrl(res.blobUrl);
      } else {
        setViewPdfError(
          res.error || 'Unable to fetch certificate PDF from Cloudinary.'
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [viewRecord]);

  const fetchRecords = async () => {
    setLoadingList(true);
    try {
      const data = await certificateService.getAll();
      setCertificates(data);
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err?.message || 'Failed to load certificates from Firestore.',
      });
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const resetFormState = async (cleanupUnsavedToken = true) => {
    if (cleanupUnsavedToken && tempDeleteTokenRef.current) {
      await deleteCloudinaryAssetByToken(tempDeleteTokenRef.current);
      tempDeleteTokenRef.current = undefined;
    }
    revokeLocalPreview();
    setEditingRecord(null);
    setCertificateNumber('');
    setParticipantName('');
    setAwardReceived('');
    setUploadedFile(null);
    setLocalPreviewUrl('');
    setLocalPreviewType(null);
    setIsUploading(false);
    setUploadProgress(0);
    setUploadError(null);
    setUploadAccessWarning(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleOpenAddForm = async () => {
    await resetFormState(true);
    setNotification(null);
    setIsFormOpen(true);
    window.setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const handleOpenEditForm = async (record: CertificateRecord) => {
    await resetFormState(true);
    setNotification(null);
    setEditingRecord(record);
    setCertificateNumber(record.certificateNumber);
    setParticipantName(record.participantName);
    setAwardReceived(record.awardReceived || '');
    setUploadedFile({
      certificateUrl: record.certificateUrl,
      cloudinaryPublicId: record.cloudinaryPublicId,
      cloudinaryResourceType: record.cloudinaryResourceType,
      deliveryType: record.deliveryType,
      accessMode: record.accessMode,
      fileFormat: record.fileFormat,
      fileName: record.fileName || `${record.certificateNumber}.${record.fileFormat}`,
      fileSize: record.fileSize || 0,
      cloudinaryDeleteToken: record.cloudinaryDeleteToken,
    });
    setLocalPreviewUrl(record.certificateUrl);
    setLocalPreviewType(
      record.cloudinaryResourceType === 'raw' || record.fileFormat === 'pdf' ? 'pdf' : 'image'
    );
    setIsFormOpen(true);
    window.setTimeout(() => {
      formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleCancelForm = async () => {
    await resetFormState(true);
    setIsFormOpen(false);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setNotification(null);

    const validation = validateCertificateFile(file);
    if (!validation.valid) {
      setUploadError(validation.error || 'Invalid certificate file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    // Clean up any previous unsaved temporary upload before starting new one
    if (tempDeleteTokenRef.current) {
      await deleteCloudinaryAssetByToken(tempDeleteTokenRef.current);
      tempDeleteTokenRef.current = undefined;
    }

    // Show immediate local preview of selected file before saving
    revokeLocalPreview();
    const objectUrl = URL.createObjectURL(file);
    setLocalPreviewUrl(objectUrl);
    setLocalPreviewType(validation.resourceType === 'raw' ? 'pdf' : 'image');

    setIsUploading(true);
    setUploadProgress(0);

    try {
      const result = await uploadCertificateToCloudinary(file, (pct) => {
        setUploadProgress(pct);
      });

      tempDeleteTokenRef.current = result.deleteToken;
      setUploadedFile({
        certificateUrl: result.secureUrl,
        cloudinaryPublicId: result.publicId,
        cloudinaryResourceType: result.resourceType,
        deliveryType: result.deliveryType,
        accessMode: result.accessMode,
        fileFormat: result.format,
        fileName: result.fileName,
        fileSize: result.fileSize,
        cloudinaryDeleteToken: result.deleteToken,
      });
      if (!result.isPubliclyAccessible && result.accessError) {
        setUploadAccessWarning(result.accessError);
      } else {
        setUploadAccessWarning(null);
      }
      setUploadProgress(100);
    } catch (err: any) {
      setUploadError(err?.message || 'Cloudinary upload failed. Please try again.');
      // Restore previous preview when editing if replacement upload failed
      if (editingRecord) {
        revokeLocalPreview();
        setLocalPreviewUrl(editingRecord.certificateUrl);
        setLocalPreviewType(
          editingRecord.cloudinaryResourceType === 'raw' || editingRecord.fileFormat === 'pdf'
            ? 'pdf'
            : 'image'
        );
      } else {
        revokeLocalPreview();
        setLocalPreviewUrl('');
        setLocalPreviewType(null);
        setUploadedFile(null);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveCertificate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotification(null);

    const normalizedNum = normalizeCertificateNumber(certificateNumber);
    const trimmedName = participantName.trim();

    if (!normalizedNum) {
      setNotification({ type: 'error', message: 'Please enter a Certificate Number.' });
      return;
    }

    if (!trimmedName) {
      setNotification({ type: 'error', message: 'Please enter the Participant Name.' });
      return;
    }

    if (isUploading) {
      setNotification({
        type: 'error',
        message: 'Please wait for the certificate upload to complete before saving.',
      });
      return;
    }

    if (!uploadedFile?.certificateUrl) {
      setNotification({
        type: 'error',
        message: 'Please upload a valid certificate file (JPG, JPEG, PNG, or PDF).',
      });
      return;
    }

    // Client-side duplicate check for immediate feedback
    const isDuplicate = certificates.some((c) => {
      const sameNumber = normalizeCertificateNumber(c.certificateNumber) === normalizedNum;
      if (!sameNumber) return false;
      if (editingRecord && c.id === editingRecord.id) return false;
      return true;
    });

    if (isDuplicate) {
      setNotification({
        type: 'error',
        message: `Certificate Number "${normalizedNum}" already exists. Duplicate Certificate IDs are not allowed.`,
      });
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        certificateNumber: normalizedNum,
        participantName: trimmedName,
        awardReceived: awardReceived.trim() || undefined,
        certificateUrl: uploadedFile.certificateUrl,
        cloudinaryPublicId: uploadedFile.cloudinaryPublicId,
        cloudinaryResourceType: uploadedFile.cloudinaryResourceType,
        deliveryType: uploadedFile.deliveryType,
        accessMode: uploadedFile.accessMode,
        fileFormat: uploadedFile.fileFormat,
        fileName: uploadedFile.fileName,
        fileSize: uploadedFile.fileSize,
        cloudinaryDeleteToken: uploadedFile.cloudinaryDeleteToken,
      };

      const res = editingRecord
        ? await certificateService.update(editingRecord, payload)
        : await certificateService.create(payload);

      if (!res.success) {
        setNotification({
          type: 'error',
          message: res.error || 'Failed to save certificate record.',
        });
        return;
      }

      // Saved successfully: keep the Cloudinary asset!
      tempDeleteTokenRef.current = undefined;
      const savedAction = editingRecord ? 'updated' : 'added';
      await resetFormState(false);
      setIsFormOpen(false);
      await fetchRecords();
      setNotification({
        type: 'success',
        message: `Certificate "${normalizedNum}" for ${trimmedName} successfully ${savedAction}.`,
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err?.message || 'An unexpected error occurred while saving.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setNotification(null);

    try {
      const res = await certificateService.delete(deleteTarget);
      if (!res.success) {
        setNotification({
          type: 'error',
          message: res.error || 'Failed to delete certificate.',
        });
        setDeleteTarget(null);
        return;
      }

      if (editingRecord?.id === deleteTarget.id) {
        await resetFormState(false);
        setIsFormOpen(false);
      }

      const deletedNum = deleteTarget.certificateNumber;
      setDeleteTarget(null);
      await fetchRecords();
      setNotification({
        type: 'success',
        message: `Certificate "${deletedNum}" has been permanently deleted.`,
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        message: err?.message || 'Failed to delete certificate.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredCertificates = certificates.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.certificateNumber.toLowerCase().includes(q) ||
      c.participantName.toLowerCase().includes(q) ||
      Boolean(c.awardReceived && c.awardReceived.toLowerCase().includes(q))
    );
  });

  const isPdfRecord = (record: CertificateRecord) =>
    record.cloudinaryResourceType === 'raw' || record.fileFormat.toLowerCase() === 'pdf';

  return (
    <div className="flex min-h-screen bg-surface">
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminNavbar title="Certificate Management" />

        <main className="p-space-lg lg:p-space-xl flex flex-col gap-space-lg max-w-7xl w-full">
          {/* Status Notification Banner */}
          {notification && (
            <div
              role="alert"
              className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
                notification.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {notification.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 text-rose-600 dark:text-rose-400" />
                )}
                <span>{notification.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotification(null)}
                aria-label="Dismiss message"
                className="p-1 rounded-lg hover:bg-black/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Controls Bar: Search & Add Certificate Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-space-md bg-surface-container rounded-3xl p-space-md border border-outline-variant/30 shadow-lg">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-outline" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Certificate Number, Name, or Award..."
                className="w-full pl-10 pr-space-md py-2.5 bg-surface-container-high rounded-xl text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-primary border border-outline-variant/30"
              />
            </div>

            <button
              type="button"
              id="btn-add-certificate"
              onClick={handleOpenAddForm}
              className="px-space-lg py-2.5 rounded-xl bg-primary-container text-on-primary-container font-label-sm text-xs uppercase font-bold hover:bg-primary shadow-sm flex items-center justify-center gap-2 transition-colors shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Add Certificate</span>
            </button>
          </div>

          {/* Add / Edit Certificate Form */}
          {isFormOpen && (
            <div
              ref={formCardRef}
              className="bg-surface-container rounded-3xl border border-primary/40 shadow-2xl p-space-lg lg:p-space-xl flex flex-col gap-space-md"
            >
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-outline-variant/30">
                <div>
                  <span className="font-label-sm text-label-sm text-primary uppercase font-bold tracking-wider">
                    {editingRecord ? 'Update Existing Record' : 'New Certificate Record'}
                  </span>
                  <h2 className="font-headline-md text-headline-md text-on-surface font-bold mt-0.5">
                    {editingRecord
                      ? `Edit Certificate — ${editingRecord.certificateNumber}`
                      : 'Add New Certificate'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleCancelForm}
                  aria-label="Close certificate form"
                  className="p-2 rounded-full bg-surface-container-high text-outline hover:text-on-surface transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveCertificate} className="flex flex-col gap-space-md">
                {/* Editable Fields: Certificate Number, Participant Name & Award Received */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md items-start">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="admin-cert-number"
                      className="font-label-sm text-xs uppercase text-outline font-semibold"
                    >
                      Certificate Number *
                    </label>
                    <input
                      id="admin-cert-number"
                      type="text"
                      required
                      value={certificateNumber}
                      onChange={(e) => setCertificateNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. ICG-2026-001"
                      className="p-3 rounded-xl bg-surface-container-high text-on-surface font-mono font-bold text-sm border border-outline-variant/40 uppercase focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>

                  <div className="flex flex-col gap-space-md">
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="admin-participant-name"
                        className="font-label-sm text-xs uppercase text-outline font-semibold"
                      >
                        Participant Name *
                      </label>
                      <input
                        id="admin-participant-name"
                        type="text"
                        required
                        value={participantName}
                        onChange={(e) => setParticipantName(e.target.value)}
                        placeholder="Enter participant's full name"
                        className="p-3 rounded-xl bg-surface-container-high text-on-surface text-sm border border-outline-variant/40 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="admin-award-received"
                        className="font-label-sm text-xs uppercase text-outline font-semibold flex items-center gap-1.5"
                      >
                        <Award className="w-3.5 h-3.5 text-primary" />
                        <span>Award Received (Optional)</span>
                      </label>
                      <input
                        id="admin-award-received"
                        type="text"
                        value={awardReceived}
                        onChange={(e) => setAwardReceived(e.target.value)}
                        placeholder="e.g. Best Makeup Artist"
                        className="p-3 rounded-xl bg-surface-container-high text-on-surface text-sm border border-outline-variant/40 focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  </div>
                </div>

                {/* Fixed Fields: Event Date & Venue (Non-editable) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="admin-event-date"
                      className="font-label-sm text-xs uppercase text-outline font-semibold flex items-center gap-1.5"
                    >
                      <Lock className="w-3 h-3 text-primary" />
                      <span>Event Date (Fixed)</span>
                    </label>
                    <input
                      id="admin-event-date"
                      type="text"
                      value={CERTIFICATE_FIXED_EVENT_DATE}
                      readOnly
                      disabled
                      className="p-3 rounded-xl bg-surface-container-low text-on-surface-variant text-sm border border-outline-variant/30 opacity-85 cursor-not-allowed font-medium"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="admin-event-venue"
                      className="font-label-sm text-xs uppercase text-outline font-semibold flex items-center gap-1.5"
                    >
                      <Lock className="w-3 h-3 text-primary" />
                      <span>Venue (Fixed)</span>
                    </label>
                    <input
                      id="admin-event-venue"
                      type="text"
                      value={CERTIFICATE_FIXED_VENUE}
                      readOnly
                      disabled
                      className="p-3 rounded-xl bg-surface-container-low text-on-surface-variant text-sm border border-outline-variant/30 opacity-85 cursor-not-allowed font-medium"
                    />
                  </div>
                </div>

                {/* Certificate Upload */}
                <div className="flex flex-col gap-2">
                  <label
                    htmlFor="admin-cert-upload"
                    className="font-label-sm text-xs uppercase text-outline font-semibold"
                  >
                    Upload Certificate (JPG, JPEG, PNG, or PDF • Max 10 MB) *
                  </label>

                  <div className="relative border-2 border-dashed border-outline-variant/60 hover:border-primary/60 rounded-2xl p-4 sm:p-5 bg-surface-container-low transition-colors">
                    <input
                      id="admin-cert-upload"
                      ref={fileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      onChange={handleFileSelect}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-surface-container-high border border-outline-variant/40 flex items-center justify-center shrink-0 text-primary">
                        {isUploading ? (
                          <Loader2 className="w-6 h-6 animate-spin" />
                        ) : uploadedFile ? (
                          <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                        ) : (
                          <UploadCloud className="w-6 h-6" />
                        )}
                      </div>

                      <div className="flex-1 text-center sm:text-left min-w-0">
                        <p className="text-sm font-semibold text-on-surface truncate">
                          {uploadedFile?.fileName || 'Click or drag certificate file here'}
                        </p>
                        <p className="text-xs text-on-surface-variant mt-0.5">
                          Supported formats: JPG, JPEG, PNG, PDF (up to 10 MB)
                        </p>
                      </div>

                      <span className="px-4 py-2 rounded-xl bg-surface-container-high border border-outline-variant/50 text-xs font-bold uppercase tracking-wider text-primary shrink-0 pointer-events-none">
                        {uploadedFile ? 'Replace File' : 'Choose File'}
                      </span>
                    </div>

                    {/* Upload Progress Bar */}
                    {isUploading && (
                      <div className="mt-4 pt-3 border-t border-outline-variant/30">
                        <div className="flex justify-between text-xs text-on-surface-variant mb-1.5">
                          <span>Uploading to Cloudinary...</span>
                          <span className="font-bold text-primary">{uploadProgress}%</span>
                        </div>
                        <div className="w-full h-2 bg-surface-container-high rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-primary-container to-primary transition-all duration-150"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Upload Error */}
                    {uploadError && (
                      <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{uploadError}</span>
                      </div>
                    )}

                    {/* Cloudinary Public Delivery Warning */}
                    {uploadAccessWarning && !uploadError && (
                      <div className="mt-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                        <span>{uploadAccessWarning}</span>
                      </div>
                    )}
                  </div>

                  {/* Preview of Selected / Uploaded Certificate Before Saving */}
                  {localPreviewUrl && !uploadError && (
                    <div className="mt-2 p-4 rounded-2xl bg-surface-container-low border border-outline-variant/40 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-on-surface min-w-0">
                          {localPreviewType === 'pdf' ? (
                            <FileText className="w-4 h-4 text-primary shrink-0" />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-primary shrink-0" />
                          )}
                          <span className="truncate">
                            Certificate Preview {uploadedFile?.fileFormat ? `(${uploadedFile.fileFormat.toUpperCase()})` : ''}
                          </span>
                          {uploadedFile?.fileSize ? (
                            <span className="text-outline font-normal shrink-0">
                              • {formatBytes(uploadedFile.fileSize)}
                            </span>
                          ) : null}
                        </div>
                        {uploadedFile && !isUploading && (
                          <span className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400 shrink-0">
                            Ready to Save
                          </span>
                        )}
                      </div>

                      {localPreviewType === 'image' ? (
                        <div className="w-full rounded-xl overflow-hidden bg-surface-container-lowest border border-outline-variant/30 flex items-center justify-center p-2">
                          <img
                            src={localPreviewUrl}
                            alt="Selected Certificate Preview"
                            className="max-h-72 w-auto max-w-full object-contain rounded-lg"
                          />
                        </div>
                      ) : (
                        <div className="w-full h-72 rounded-xl overflow-hidden bg-surface-container-lowest border border-outline-variant/30">
                          <iframe
                            title="Selected Certificate PDF Preview"
                            src={localPreviewUrl}
                            className="w-full h-full border-0"
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Form Actions */}
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleCancelForm}
                    disabled={isSaving}
                    className="px-6 py-3 rounded-xl bg-surface-container-high border border-outline-variant/40 text-on-surface text-xs uppercase font-bold tracking-wider hover:bg-surface-variant transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    id="btn-save-certificate"
                    disabled={isSaving || isUploading || !uploadedFile}
                    className="px-8 py-3 rounded-xl bg-primary-container text-on-primary-container font-label-md text-xs uppercase font-bold tracking-wider hover:bg-primary shadow-gold-glow transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="w-4 h-4" />
                        <span>Save Certificate</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Uploaded Certificates Table */}
          <div className="bg-surface-container rounded-3xl border border-outline-variant/30 shadow-2xl overflow-hidden">
            <div className="px-space-lg py-4 border-b border-outline-variant/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-primary" />
                <h3 className="font-title-lg text-title-lg text-on-surface font-bold">
                  Uploaded Certificates ({filteredCertificates.length})
                </h3>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-sm">
                <thead>
                  <tr className="bg-surface-container-high border-b border-surface-variant/40 text-outline uppercase font-label-sm text-xs">
                    <th className="py-3 px-space-md whitespace-nowrap">Certificate ID</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Participant Name</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Event Date</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Venue</th>
                    <th className="py-3 px-space-md whitespace-nowrap">Certificate File</th>
                    <th className="py-3 px-space-md text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-variant/30">
                  {loadingList ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-outline">
                        <div className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin text-primary" />
                          <span>Loading certificates...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredCertificates.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-outline">
                        {search.trim()
                          ? 'No certificates match your search.'
                          : 'No certificates uploaded yet. Click "Add Certificate" to create one.'}
                      </td>
                    </tr>
                  ) : (
                    filteredCertificates.map((c) => {
                      const pdf = isPdfRecord(c);
                      return (
                        <tr
                          key={c.id}
                          className="hover:bg-surface-container-high/60 transition-colors"
                        >
                          <td className="py-3.5 px-space-md font-mono text-primary font-bold whitespace-nowrap">
                            {c.certificateNumber}
                          </td>
                          <td className="py-3.5 px-space-md">
                            <div className="font-semibold text-on-surface">{c.participantName}</div>
                            {c.awardReceived && (
                              <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-primary/15 border border-primary/30 text-primary text-[11px] font-semibold">
                                <Award className="w-3 h-3 shrink-0" />
                                <span>{c.awardReceived}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-space-md text-xs text-on-surface-variant whitespace-nowrap">
                            {c.eventDate}
                          </td>
                          <td className="py-3.5 px-space-md text-xs text-on-surface-variant">
                            {c.venue}
                          </td>
                          <td className="py-3.5 px-space-md">
                            <div className="inline-flex items-center gap-2">
                              {pdf ? (
                                <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center text-primary shrink-0">
                                  <FileText className="w-4 h-4" />
                                </div>
                              ) : (
                                <img
                                  src={c.certificateUrl}
                                  alt={c.certificateNumber}
                                  className="w-8 h-8 rounded-lg object-cover border border-outline-variant/40 shrink-0"
                                />
                              )}
                              <div className="flex flex-col min-w-0">
                                <span className="text-[11px] font-bold uppercase text-primary">
                                  {(c.fileFormat || (pdf ? 'PDF' : 'IMAGE')).toUpperCase()}
                                </span>
                                {c.fileName && (
                                  <span className="text-[11px] text-outline truncate max-w-[140px]">
                                    {c.fileName}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-space-md text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewRecord(c)}
                                className="p-2 rounded-lg bg-surface-container-high hover:bg-surface-variant text-on-surface hover:text-primary transition-colors"
                                title="View Certificate"
                                aria-label={`View ${c.certificateNumber}`}
                              >
                                <Eye className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEditForm(c)}
                                className="p-2 rounded-lg bg-surface-container-high hover:bg-surface-variant text-on-surface hover:text-primary transition-colors"
                                title="Edit Certificate"
                                aria-label={`Edit ${c.certificateNumber}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => setDeleteTarget(c)}
                                className="p-2 rounded-lg bg-surface-container-high hover:bg-error-container text-outline hover:text-on-error-container transition-colors"
                                title="Delete Certificate"
                                aria-label={`Delete ${c.certificateNumber}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </main>
      </div>

      {/* VIEW CERTIFICATE MODAL */}
      {viewRecord && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="relative max-w-4xl w-full bg-surface-container rounded-3xl border border-primary/40 shadow-2xl overflow-hidden my-6 flex flex-col">
            <div className="px-5 py-4 bg-surface-container-low border-b border-outline-variant/30 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="font-mono text-xs text-primary font-bold block">
                  {viewRecord.certificateNumber}
                </span>
                <h3 className="font-title-lg text-base sm:text-lg text-on-surface font-bold truncate">
                  {viewRecord.participantName}
                </h3>
                {viewRecord.awardReceived && (
                  <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-primary/15 border border-primary/30 text-primary text-xs font-semibold">
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    <span>{viewRecord.awardReceived}</span>
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <a
                  href={viewPdfBlobUrl || viewRecord.certificateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-surface-container-high border border-outline-variant/40 text-xs font-bold uppercase text-on-surface hover:text-primary inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Tab</span>
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await downloadCertificateFromUrl(
                      viewRecord.certificateUrl,
                      viewRecord.certificateNumber,
                      viewRecord.fileFormat,
                      viewRecord.cloudinaryResourceType
                    );
                    if (!res.ok) {
                      setViewPdfError(
                        res.error || 'Unable to download certificate file from Cloudinary.'
                      );
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold uppercase hover:bg-primary inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewRecord(null)}
                  aria-label="Close preview"
                  className="p-2 rounded-xl bg-surface-container-high text-outline hover:text-on-surface"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 bg-surface-container-lowest flex flex-col gap-4">
              <div className={`grid grid-cols-1 ${viewRecord.awardReceived ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 text-xs`}>
                {viewRecord.awardReceived && (
                  <div className="p-3 rounded-xl bg-surface-container border border-primary/30">
                    <span className="text-outline uppercase block">Award Received</span>
                    <span className="font-bold text-primary mt-0.5 block">
                      {viewRecord.awardReceived}
                    </span>
                  </div>
                )}
                <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/30">
                  <span className="text-outline uppercase block">Event Date</span>
                  <span className="font-semibold text-on-surface mt-0.5 block">
                    {viewRecord.eventDate}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-surface-container border border-outline-variant/30">
                  <span className="text-outline uppercase block">Venue</span>
                  <span className="font-semibold text-on-surface mt-0.5 block">
                    {viewRecord.venue}
                  </span>
                </div>
              </div>

              {isPdfRecord(viewRecord) ? (
                viewPdfLoading ? (
                  <div className="w-full h-[360px] rounded-2xl border border-outline-variant/30 bg-surface-container flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                    <Loader2 className="w-6 h-6 animate-spin text-primary" />
                    <span className="text-xs">Checking Cloudinary PDF accessibility...</span>
                  </div>
                ) : viewPdfError ? (
                  <div className="w-full p-6 rounded-2xl border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200 flex flex-col items-center text-center gap-3">
                    <AlertCircle className="w-8 h-8 text-rose-500" />
                    <p className="text-xs sm:text-sm max-w-xl leading-relaxed">{viewPdfError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        const rec = viewRecord;
                        setViewRecord(null);
                        handleOpenEditForm(rec);
                      }}
                      className="px-4 py-2 rounded-xl bg-primary-container text-on-primary-container text-xs font-bold uppercase hover:bg-primary"
                    >
                      Replace / Re-upload File
                    </button>
                  </div>
                ) : viewPdfBlobUrl ? (
                  <div className="w-full h-[440px] sm:h-[540px] rounded-2xl overflow-hidden border border-outline-variant/30 bg-white">
                    <iframe
                      title={`Certificate ${viewRecord.certificateNumber}`}
                      src={viewPdfBlobUrl}
                      className="w-full h-full border-0"
                    />
                  </div>
                ) : null
              ) : (
                <div className="w-full rounded-2xl overflow-hidden border border-outline-variant/30 bg-surface-container flex items-center justify-center p-2">
                  <img
                    src={viewRecord.certificateUrl}
                    alt={`Certificate for ${viewRecord.participantName}`}
                    className="max-h-[540px] w-auto max-w-full object-contain rounded-xl"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-surface-container rounded-3xl border border-error/50 p-space-lg text-center flex flex-col gap-space-md shadow-2xl">
            <h3 className="font-headline-md text-headline-md text-error font-bold">
              Delete Certificate
            </h3>
            <p className="text-body-sm text-on-surface-variant">
              Are you sure you want to permanently delete certificate{' '}
              <code className="text-primary font-mono font-bold">
                {deleteTarget.certificateNumber}
              </code>{' '}
              for <strong className="text-on-surface">{deleteTarget.participantName}</strong>?
              Public verification for this ID will stop immediately.
            </p>
            <div className="flex justify-center gap-space-sm mt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-space-lg py-2.5 rounded-full bg-surface-container-high text-on-surface text-xs uppercase font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-space-lg py-2.5 rounded-full bg-error-container text-on-error-container text-xs uppercase font-bold flex items-center gap-1.5 disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
