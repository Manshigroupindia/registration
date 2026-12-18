import { CertificateResourceType } from '../types';

const CLOUDINARY_CLOUD_NAME = 'hxsdbjbn';
const CLOUDINARY_UPLOAD_PRESET = 'certificates';
const CLOUDINARY_API_KEY = '931298818712772';
const MAX_CERTIFICATE_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'pdf']);
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);

export interface CertificateFileValidation {
  valid: boolean;
  resourceType?: CertificateResourceType;
  format?: string;
  error?: string;
}

export interface CertificateAccessCheckResult {
  accessible: boolean;
  status?: number;
  cldError?: string;
  reason?: string;
}

export interface CloudinaryCertificateUploadResult {
  secureUrl: string;
  publicId: string;
  resourceType: CertificateResourceType;
  deliveryType: string;
  accessMode: string;
  format: string;
  fileName: string;
  fileSize: number;
  deleteToken?: string;
  isPubliclyAccessible: boolean;
  accessError?: string;
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() || '' : '';
}

export function validateCertificateFile(file: File): CertificateFileValidation {
  if (!file) {
    return { valid: false, error: 'Please select a certificate file to upload.' };
  }

  if (file.size <= 0) {
    return { valid: false, error: 'The selected file is empty.' };
  }

  if (file.size > MAX_CERTIFICATE_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File "${file.name}" exceeds the maximum allowed size of 10 MB.`,
    };
  }

  const ext = getFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  const isPdf = mime === 'application/pdf' || (!mime && ext === 'pdf') || ext === 'pdf';
  const isImage =
    ALLOWED_IMAGE_MIME_TYPES.has(mime) ||
    ((!mime || mime === 'application/octet-stream') &&
      (ext === 'jpg' || ext === 'jpeg' || ext === 'png'));

  if (!ALLOWED_EXTENSIONS.has(ext) && !ALLOWED_IMAGE_MIME_TYPES.has(mime) && mime !== 'application/pdf') {
    return {
      valid: false,
      error: 'Unsupported file format. Only JPG, JPEG, PNG, and PDF files are allowed.',
    };
  }

  if (isPdf) {
    return {
      valid: true,
      resourceType: 'raw',
      format: 'pdf',
    };
  }

  if (isImage) {
    const normalizedFormat =
      ext && ALLOWED_EXTENSIONS.has(ext) ? ext : mime === 'image/png' ? 'png' : 'jpg';
    return {
      valid: true,
      resourceType: 'image',
      format: normalizedFormat,
    };
  }

  return {
    valid: false,
    error: 'Unsupported file format. Only JPG, JPEG, PNG, and PDF files are allowed.',
  };
}

function formatCloudinaryAccessFailure(status: number, cldError?: string, isPdf = false): string {
  const errDetail = cldError ? ` (${cldError})` : '';
  if (status === 401 || status === 403) {
    if (isPdf) {
      return `HTTP ${status}${errDetail}: Cloudinary blocked public delivery for this PDF. In Cloudinary Console (cloud "${CLOUDINARY_CLOUD_NAME}"), enable Settings -> Security -> "Allow delivery of PDF and ZIP files", and ensure the "${CLOUDINARY_UPLOAD_PRESET}" upload preset uses Public access mode.`;
    }
    return `HTTP ${status}${errDetail}: Cloudinary blocked public delivery for this asset. Ensure the "${CLOUDINARY_UPLOAD_PRESET}" upload preset uses Public access mode and Delivery type "Upload".`;
  }
  return `HTTP ${status}${errDetail}: Certificate file is currently unavailable from Cloudinary.`;
}

/**
 * Checks whether a Cloudinary asset URL is publicly readable without authentication.
 */
export async function checkCertificateUrlAccess(
  url: string,
  isPdf = false
): Promise<CertificateAccessCheckResult> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) {
    return { accessible: false, reason: 'Certificate URL is missing.' };
  }

  try {
    const res = await fetch(cleanUrl, {
      method: 'HEAD',
      mode: 'cors',
      cache: 'no-store',
    });

    if (res.ok) {
      return { accessible: true, status: res.status };
    }

    const cldError = res.headers.get('x-cld-error') || undefined;
    return {
      accessible: false,
      status: res.status,
      cldError,
      reason: formatCloudinaryAccessFailure(res.status, cldError, isPdf),
    };
  } catch (err: any) {
    return {
      accessible: false,
      reason: err?.message || 'Network error while verifying certificate accessibility.',
    };
  }
}

export function uploadCertificateToCloudinary(
  file: File,
  onProgress?: (percent: number) => void
): Promise<CloudinaryCertificateUploadResult> {
  return new Promise((resolve, reject) => {
    const validation = validateCertificateFile(file);
    if (!validation.valid || !validation.resourceType || !validation.format) {
      reject(new Error(validation.error || 'Invalid certificate file.'));
      return;
    }

    const resourceType = validation.resourceType;
    const fallbackFormat = validation.format;
    const isPdf = fallbackFormat === 'pdf';

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
    formData.append('api_key', CLOUDINARY_API_KEY);

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
      true
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.round((event.loaded / event.total) * 100);
        onProgress(percent);
      }
    };

    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          if (!res.secure_url || !res.public_id) {
            reject(new Error('Cloudinary upload succeeded but returned incomplete metadata.'));
            return;
          }

          const deliveryType = String(res.type || 'upload');
          const accessMode = String(res.access_mode || 'public');
          const accessCheck = await checkCertificateUrlAccess(res.secure_url, isPdf);

          let accessError = accessCheck.accessible ? undefined : accessCheck.reason;
          if (!accessError && (deliveryType !== 'upload' || accessMode === 'authenticated')) {
            accessError = `Uploaded with deliveryType="${deliveryType}" and accessMode="${accessMode}". Public certificate delivery requires deliveryType="upload" and accessMode="public".`;
          }

          resolve({
            secureUrl: res.secure_url,
            publicId: res.public_id,
            resourceType: (res.resource_type as CertificateResourceType) || resourceType,
            deliveryType,
            accessMode,
            format: String(res.format || fallbackFormat).toLowerCase(),
            fileName: file.name,
            fileSize: Number(res.bytes) || file.size,
            deleteToken: typeof res.delete_token === 'string' ? res.delete_token : undefined,
            isPubliclyAccessible: accessCheck.accessible && !accessError,
            accessError,
          });
        } catch {
          reject(new Error('Failed to parse Cloudinary upload response.'));
        }
      } else {
        let errorMessage = `Cloudinary upload failed (HTTP ${xhr.status}).`;
        try {
          const errRes = JSON.parse(xhr.responseText);
          if (errRes?.error?.message) {
            errorMessage = errRes.error.message;
          }
        } catch {}
        reject(new Error(errorMessage));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading certificate to Cloudinary. Please retry.'));
    };

    xhr.send(formData);
  });
}

/**
 * Best-effort cleanup of a newly uploaded Cloudinary asset using its short-lived delete_token
 * (when returned by the unsigned preset). Never requires or exposes the Cloudinary API Secret.
 */
export async function deleteCloudinaryAssetByToken(deleteToken?: string): Promise<boolean> {
  if (!deleteToken) return false;
  try {
    const formData = new FormData();
    formData.append('token', deleteToken);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/delete_by_token`, {
      method: 'POST',
      body: formData,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export interface FetchCertificateBlobResult {
  ok: boolean;
  blob?: Blob;
  blobUrl?: string;
  status?: number;
  cldError?: string;
  error?: string;
}

/**
 * Fetches a certificate file as a verified Blob and returns a same-origin blob: URL
 * so PDF previewing and file downloading behave reliably and never display a silent 401 frame.
 */
export async function fetchCertificateBlob(
  certificateUrl: string,
  isPdf = false
): Promise<FetchCertificateBlobResult> {
  const cleanUrl = (certificateUrl || '').trim();
  if (!cleanUrl) {
    return { ok: false, error: 'Certificate file URL is missing.' };
  }

  try {
    const response = await fetch(cleanUrl, { mode: 'cors' });
    if (!response.ok) {
      const cldError = response.headers.get('x-cld-error') || undefined;
      return {
        ok: false,
        status: response.status,
        cldError,
        error: formatCloudinaryAccessFailure(response.status, cldError, isPdf),
      };
    }

    const rawBlob = await response.blob();
    const typedBlob = isPdf
      ? new Blob([rawBlob], { type: 'application/pdf' })
      : rawBlob;
    const blobUrl = URL.createObjectURL(typedBlob);

    return {
      ok: true,
      blob: typedBlob,
      blobUrl,
      status: response.status,
    };
  } catch (err: any) {
    return {
      ok: false,
      error:
        err?.message ||
        'Network or CORS error while fetching the certificate file from Cloudinary.',
    };
  }
}

export async function downloadCertificateFromUrl(
  certificateUrl: string,
  certificateNumber: string,
  fileFormat?: string,
  resourceType?: CertificateResourceType,
  preloadedBlob?: Blob
): Promise<{ ok: boolean; error?: string }> {
  const cleanUrl = (certificateUrl || '').trim();
  if (!cleanUrl && !preloadedBlob) {
    return { ok: false, error: 'Certificate file URL is missing.' };
  }

  const extFromFormat = (fileFormat || '').trim().toLowerCase().replace(/^\./, '');
  const extFromUrl = cleanUrl.split('?')[0].split('.').pop()?.toLowerCase() || '';
  const finalExt =
    extFromFormat ||
    (ALLOWED_EXTENSIONS.has(extFromUrl) ? extFromUrl : resourceType === 'raw' ? 'pdf' : 'jpg');

  const isPdf = finalExt === 'pdf' || resourceType === 'raw';

  const safeBaseName = (certificateNumber || 'Certificate')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  const downloadFileName = `${safeBaseName}_Certificate.${finalExt}`;

  if (preloadedBlob) {
    const objectUrl = URL.createObjectURL(preloadedBlob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return { ok: true };
  }

  const fetched = await fetchCertificateBlob(cleanUrl, isPdf);
  if (fetched.ok && fetched.blobUrl) {
    const link = document.createElement('a');
    link.href = fetched.blobUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(fetched.blobUrl!), 1500);
    return { ok: true };
  }

  // Only attempt fl_attachment fallback if it's a Cloudinary image asset and not a 401/403 access failure
  if (
    fetched.status !== 401 &&
    fetched.status !== 403 &&
    cleanUrl.includes('/res.cloudinary.com/') &&
    cleanUrl.includes('/image/upload/')
  ) {
    const attachmentUrl = cleanUrl.replace('/image/upload/', '/image/upload/fl_attachment/');
    const opened = window.open(attachmentUrl, '_blank', 'noopener,noreferrer');
    if (opened) {
      return { ok: true };
    }
  }

  return {
    ok: false,
    error:
      fetched.error ||
      'Unable to fetch certificate file for download.',
  };
}
