import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  Search,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Download,
  AlertCircle,
  Loader2,
  Calendar,
  MapPin,
  User,
  Hash,
  FileText,
  Image as ImageIcon,
  X,
  Award,
} from 'lucide-react';
import { SEO } from '../components/common/SEO';
import { CertificateRecord } from '../types';
import { certificateService } from '../services/certificateService';
import {
  downloadCertificateFromUrl,
  fetchCertificateBlob,
} from '../services/cloudinaryCertificateService';

type VerificationState = 'idle' | 'verified' | 'invalid' | 'error';

export const CertificateVerification: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('id') || '';

  const [inputVal, setInputVal] = useState(initialQuery);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationState, setVerificationState] = useState<VerificationState>('idle');
  const [record, setRecord] = useState<CertificateRecord | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const activeBlobUrlRef = useRef<string | null>(null);

  const clearPdfBlobState = () => {
    if (activeBlobUrlRef.current) {
      URL.revokeObjectURL(activeBlobUrlRef.current);
      activeBlobUrlRef.current = null;
    }
    setPdfBlob(null);
    setPdfBlobUrl(null);
  };

  useEffect(() => {
    return () => {
      if (activeBlobUrlRef.current) {
        URL.revokeObjectURL(activeBlobUrlRef.current);
      }
    };
  }, []);

  const isRecordPdf = (cert: CertificateRecord | null) =>
    cert !== null &&
    (cert.cloudinaryResourceType === 'raw' || cert.fileFormat.toLowerCase() === 'pdf');

  const loadPdfForPreview = async (cert: CertificateRecord) => {
    clearPdfBlobState();
    setPreviewLoaded(false);
    setPreviewError(null);

    const fetched = await fetchCertificateBlob(cert.certificateUrl, true);
    if (!fetched.ok || !fetched.blobUrl || !fetched.blob) {
      setPreviewError(
        fetched.error ||
          'Unable to load certificate PDF preview. The file may currently be restricted on the hosting server.'
      );
      setPreviewLoaded(true);
      return;
    }

    activeBlobUrlRef.current = fetched.blobUrl;
    setPdfBlob(fetched.blob);
    setPdfBlobUrl(fetched.blobUrl);
    setPreviewLoaded(true);
  };

  const runVerification = async (rawId: string) => {
    const trimmed = rawId.trim();
    if (!trimmed) {
      setInputError('Please enter a Certificate ID to verify.');
      setVerificationState('idle');
      setRecord(null);
      clearPdfBlobState();
      return;
    }

    setInputError(null);
    setFetchError(null);
    setDownloadError(null);
    setPreviewLoaded(false);
    setPreviewError(null);
    clearPdfBlobState();
    setIsVerifying(true);

    try {
      const matched = await certificateService.verifyByNumber(trimmed);
      if (matched) {
        setRecord(matched);
        setVerificationState('verified');
        setIsVerifying(false);

        if (isRecordPdf(matched)) {
          await loadPdfForPreview(matched);
        }
      } else {
        setRecord(null);
        setVerificationState('invalid');
        setIsVerifying(false);
      }
    } catch (err: any) {
      setRecord(null);
      setVerificationState('error');
      setFetchError(
        err?.message || 'Unable to verify certificate right now. Please try again shortly.'
      );
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim()) {
      runVerification(initialQuery);
    }
  }, []);

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputVal.trim();
    if (!trimmed) {
      setInputError('Please enter a Certificate ID to verify.');
      setVerificationState('idle');
      setRecord(null);
      clearPdfBlobState();
      return;
    }
    setSearchParams({ id: trimmed });
    runVerification(trimmed);
  };

  const handleReset = () => {
    setInputVal('');
    setInputError(null);
    setFetchError(null);
    setDownloadError(null);
    setPreviewError(null);
    clearPdfBlobState();
    setVerificationState('idle');
    setRecord(null);
    setSearchParams({});
    inputRef.current?.focus();
  };

  const handleDownloadCertificate = async () => {
    if (!record) return;
    setDownloadError(null);
    setIsDownloading(true);

    const res = await downloadCertificateFromUrl(
      record.certificateUrl,
      record.certificateNumber,
      record.fileFormat,
      record.cloudinaryResourceType,
      pdfBlob || undefined
    );

    setIsDownloading(false);
    if (!res.ok) {
      setDownloadError(
        res.error || 'Unable to fetch certificate file for download.'
      );
    }
  };

  const handleViewCertificate = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!record) return;
    if (isRecordPdf(record) && previewError && !pdfBlobUrl) {
      e.preventDefault();
      setDownloadError(previewError);
    }
  };

  const isPdf = isRecordPdf(record);
  const viewHref = isPdf && pdfBlobUrl ? pdfBlobUrl : record?.certificateUrl || '#';

  return (
    <div className="flex flex-col w-full min-h-screen">
      <SEO
        title="Certificate Verification | Iconic Creation Of God"
        description="Verify official event certificates issued by Iconic Creation Of God using your Certificate ID."
        canonical="https://registration.jantalive.in/verify-certificate"
      />

      {/* Header & Search Console */}
      <section className="w-full px-margin-mobile lg:px-margin pt-10 pb-8 md:pt-14 md:pb-10">
        <div className="max-w-3xl mx-auto text-center flex flex-col items-center">
          <div className="inline-flex items-center gap-space-xs px-space-md py-1 rounded-full bg-surface-container-high border border-primary/30 shadow-sm mb-space-md">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-primary font-bold">
              Official Verification Portal
            </span>
          </div>

          <h1 className="font-display-lg text-display-lg-mobile lg:text-display-lg text-on-surface tracking-wide text-center font-semibold">
            Certificate <span className="text-primary italic font-serif">Verification</span>
          </h1>

          <p className="font-body-md lg:font-body-lg text-body-md lg:text-body-lg text-on-surface-variant max-w-2xl mt-space-sm text-center">
            Enter your Certificate ID below to verify authenticity and view or download your official certificate.
          </p>

          {/* Verification Input Form */}
          <form
            onSubmit={handleFormSubmit}
            noValidate
            className="w-full mt-space-lg p-space-sm bg-surface-container-low border border-outline-variant/50 rounded-2xl shadow-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-space-sm"
          >
            <div className="flex-1 min-w-0 flex items-center gap-space-sm px-space-md py-3 bg-surface-container rounded-xl border border-outline-variant/40 focus-within:border-primary transition-colors">
              <Search className="w-5 h-5 text-primary shrink-0" />
              <label htmlFor="certificate-id-input" className="sr-only">
                Certificate ID
              </label>
              <input
                ref={inputRef}
                id="certificate-id-input"
                type="text"
                value={inputVal}
                onChange={(e) => {
                  setInputVal(e.target.value);
                  if (inputError) setInputError(null);
                }}
                placeholder="Enter Certificate ID"
                autoComplete="off"
                spellCheck={false}
                className="w-full min-w-0 bg-transparent border-0 font-body-md text-on-surface placeholder:text-outline focus:outline-none tracking-wider uppercase font-semibold"
              />
              {inputVal && (
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Clear Certificate ID"
                  className="p-1 rounded-full text-outline hover:text-on-surface transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              id="btn-verify-certificate"
              type="submit"
              disabled={isVerifying}
              className="w-full sm:w-auto px-6 lg:px-8 py-3.5 rounded-xl bg-gradient-to-r from-primary-container via-primary to-primary-container text-black font-label-md lg:font-label-lg text-xs sm:text-sm uppercase tracking-wider font-bold shadow-gold-glow hover:brightness-105 transition-all flex items-center justify-center gap-2 shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Verify Certificate</span>
                </>
              )}
            </button>
          </form>

          {inputError && (
            <p role="alert" className="mt-3 text-xs sm:text-sm font-medium text-rose-600 dark:text-rose-400">
              {inputError}
            </p>
          )}
        </div>
      </section>

      {/* Verification Output Section */}
      <section className="w-full px-margin-mobile lg:px-margin pb-space-xl flex-1">
        <div className="max-w-4xl mx-auto">
          {/* Loading State */}
          {isVerifying && (
            <div
              role="status"
              aria-live="polite"
              className="p-8 sm:p-10 rounded-3xl bg-surface-container border border-outline-variant/40 shadow-xl flex flex-col items-center justify-center text-center gap-3"
            >
              <div className="w-12 h-12 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin" />
              </div>
              <p className="font-title-lg text-title-lg text-on-surface font-semibold">
                Verifying Certificate...
              </p>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Fetching official certificate record from the database.
              </p>
            </div>
          )}

          {/* VERIFIED RESULT + LIVE CERTIFICATE PREVIEW */}
          {!isVerifying && verificationState === 'verified' && record && (
            <div id="certificate-verified-result" className="flex flex-col gap-space-lg">
              {/* Participant & Event Verification Card */}
              <div className="p-6 sm:p-8 rounded-3xl bg-surface-container border border-emerald-500/45 shadow-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-outline-variant/30">
                  <div>
                    <span className="font-label-sm text-label-sm uppercase tracking-widest text-outline block">
                      Official Verification Result
                    </span>
                    <h2 className="font-headline-md text-headline-md text-on-surface font-bold mt-1">
                      Verified Certificate Details
                    </h2>
                  </div>

                  <div
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-500/50 text-emerald-700 dark:text-emerald-300 self-start sm:self-auto shrink-0"
                    aria-label="VERIFIED"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-label-md text-xs sm:text-sm uppercase tracking-widest font-extrabold">
                      VERIFIED
                    </span>
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-6">
                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-surface-container text-primary flex items-center justify-center shrink-0 border border-outline-variant/30">
                      <User className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-label-sm text-[11px] uppercase tracking-wider text-outline block">
                        Participant Name
                      </span>
                      <span className="font-title-lg text-base sm:text-lg text-on-surface font-bold block break-words mt-0.5">
                        {record.participantName}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-surface-container text-primary flex items-center justify-center shrink-0 border border-outline-variant/30">
                      <Hash className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-label-sm text-[11px] uppercase tracking-wider text-outline block">
                        Certificate Number
                      </span>
                      <span className="font-mono text-base sm:text-lg text-primary font-bold block break-all mt-0.5">
                        {record.certificateNumber}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-surface-container text-primary flex items-center justify-center shrink-0 border border-outline-variant/30">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-label-sm text-[11px] uppercase tracking-wider text-outline block">
                        Event Date
                      </span>
                      <span className="font-body-md text-on-surface font-semibold block break-words mt-0.5">
                        {record.eventDate}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-surface-container text-primary flex items-center justify-center shrink-0 border border-outline-variant/30">
                      <MapPin className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-label-sm text-[11px] uppercase tracking-wider text-outline block">
                        Venue
                      </span>
                      <span className="font-body-md text-on-surface font-semibold block break-words mt-0.5">
                        {record.venue}
                      </span>
                    </div>
                  </div>

                  {record.awardReceived && (
                    <div className="p-4 rounded-2xl bg-surface-container-low border border-primary/35 sm:col-span-2 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 border border-primary/30">
                        <Award className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-label-sm text-[11px] uppercase tracking-wider text-outline block">
                          Award Received
                        </span>
                        <span className="font-title-lg text-base sm:text-lg text-primary font-bold block break-words mt-0.5">
                          {record.awardReceived}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="mt-6 pt-5 border-t border-outline-variant/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <a
                    id="btn-view-certificate"
                    href={viewHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleViewCertificate}
                    className="flex-1 py-3.5 px-5 rounded-xl bg-gradient-to-r from-primary-container via-primary to-primary-container text-black font-label-md text-xs sm:text-sm uppercase tracking-wider font-bold shadow-gold-glow hover:brightness-105 transition-all flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>View Certificate</span>
                  </a>

                  <button
                    type="button"
                    id="btn-download-certificate"
                    disabled={isDownloading}
                    onClick={handleDownloadCertificate}
                    className="flex-1 py-3.5 px-5 rounded-xl bg-surface-container-high border border-outline-variant/50 text-on-surface hover:border-primary hover:text-primary font-label-md text-xs sm:text-sm uppercase tracking-wider font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isDownloading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Downloading...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download Certificate</span>
                      </>
                    )}
                  </button>
                </div>

                {downloadError && (
                  <div
                    role="alert"
                    className="mt-4 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 text-rose-700 dark:text-rose-300 text-xs sm:text-sm flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{downloadError}</span>
                  </div>
                )}
              </div>

              {/* Live Certificate Preview Card */}
              <div
                id="certificate-live-preview"
                className="rounded-3xl bg-surface-container border border-outline-variant/40 shadow-2xl overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-surface-container-low border-b border-outline-variant/30 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {isPdf ? (
                      <FileText className="w-4 h-4 text-primary shrink-0" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-primary shrink-0" />
                    )}
                    <span className="font-label-md text-xs sm:text-sm uppercase tracking-wider font-bold text-on-surface truncate">
                      Certificate Preview ({record.fileFormat.toUpperCase()})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap justify-end">
                    {record.awardReceived && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/15 border border-primary/30 text-primary text-xs font-semibold">
                        <Award className="w-3.5 h-3.5 shrink-0" />
                        <span>{record.awardReceived}</span>
                      </span>
                    )}
                    <span className="font-mono text-xs text-primary font-semibold shrink-0">
                      {record.certificateNumber}
                    </span>
                  </div>
                </div>

                <div className="relative w-full min-h-[260px] bg-surface-container-lowest p-3 sm:p-6">
                  {!previewLoaded && !previewError && (
                    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 text-on-surface-variant bg-surface-container-lowest/85">
                      <Loader2 className="w-6 h-6 animate-spin text-primary" />
                      <span className="text-xs sm:text-sm">Loading certificate preview...</span>
                    </div>
                  )}

                  {previewError ? (
                    <div className="py-10 px-4 text-center flex flex-col items-center gap-3">
                      <AlertCircle className="w-9 h-9 text-rose-500 shrink-0" />
                      <div className="space-y-1 max-w-lg">
                        <p className="font-semibold text-sm text-on-surface">
                          Certificate File Could Not Be Loaded
                        </p>
                        <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                          {previewError}
                        </p>
                      </div>
                      {isPdf && (
                        <button
                          type="button"
                          onClick={() => loadPdfForPreview(record)}
                          className="mt-1 px-4 py-2 rounded-xl bg-surface-container-high border border-outline-variant/40 text-xs font-bold uppercase text-primary hover:border-primary"
                        >
                          Retry Loading PDF
                        </button>
                      )}
                    </div>
                  ) : isPdf ? (
                    pdfBlobUrl ? (
                      <div className="flex flex-col gap-3">
                        <div className="w-full h-[460px] sm:h-[600px] lg:h-[680px] rounded-2xl overflow-hidden border border-outline-variant/30 bg-white">
                          <iframe
                            title={`Certificate PDF for ${record.participantName} (${record.certificateNumber})`}
                            src={pdfBlobUrl}
                            className="w-full h-full border-0"
                          />
                        </div>
                        <p className="text-xs text-on-surface-variant text-center sm:hidden">
                          If your mobile browser does not display embedded PDFs inline, tap{' '}
                          <strong className="text-on-surface">View Certificate</strong> or{' '}
                          <strong className="text-on-surface">Download Certificate</strong> above.
                        </p>
                      </div>
                    ) : null
                  ) : (
                    <div className="w-full flex items-center justify-center">
                      <img
                        src={record.certificateUrl}
                        alt={`Certificate for ${record.participantName} (${record.certificateNumber})`}
                        onLoad={() => setPreviewLoaded(true)}
                        onError={() => {
                          setPreviewLoaded(true);
                          setPreviewError(
                            'Unable to load the certificate image from Cloudinary. Please try again or contact support.'
                          );
                        }}
                        className="w-auto max-w-full max-h-[680px] h-auto object-contain rounded-xl border border-outline-variant/30 shadow-md"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* INVALID CERTIFICATE */}
          {!isVerifying && verificationState === 'invalid' && (
            <div
              id="certificate-invalid-result"
              role="alert"
              className="p-6 sm:p-10 rounded-3xl bg-surface-container border border-rose-500/45 shadow-2xl flex flex-col items-center text-center"
            >
              <div className="w-16 h-16 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4">
                <XCircle className="w-9 h-9" />
              </div>

              <span className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/40 text-rose-700 dark:text-rose-300 font-label-md text-xs sm:text-sm uppercase tracking-widest font-extrabold mb-3">
                INVALID CERTIFICATE
              </span>

              <p className="font-body-md text-body-md text-on-surface-variant max-w-md mt-1 leading-relaxed">
                No certificate found with this ID. Please check your Certificate ID and try again.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-6 py-2.5 rounded-full bg-primary-container text-black font-label-md text-xs uppercase font-bold tracking-wider hover:brightness-105 transition-all"
                >
                  Try Another ID
                </button>
                <Link
                  to="/contact"
                  className="px-6 py-2.5 rounded-full bg-surface-container-high border border-outline-variant/40 text-on-surface hover:text-primary font-label-md text-xs uppercase font-semibold tracking-wider transition-all"
                >
                  Contact Support
                </Link>
              </div>
            </div>
          )}

          {/* FETCH ERROR STATE */}
          {!isVerifying && verificationState === 'error' && (
            <div
              role="alert"
              className="p-6 sm:p-8 rounded-3xl bg-surface-container border border-amber-500/40 shadow-xl flex flex-col items-center text-center gap-3"
            >
              <AlertCircle className="w-10 h-10 text-amber-500" />
              <h2 className="font-title-lg text-title-lg text-on-surface font-semibold">
                Verification Service Unavailable
              </h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant max-w-md">
                {fetchError}
              </p>
              <button
                type="button"
                onClick={() => runVerification(inputVal)}
                className="mt-2 px-6 py-2.5 rounded-full bg-primary-container text-black text-xs uppercase font-bold tracking-wider"
              >
                Retry Verification
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
