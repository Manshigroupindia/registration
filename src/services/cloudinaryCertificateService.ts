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

export interface CloudinaryCertificateUploadResult {
  secureUrl: string;
  publicId: string;
  resourceType: CertificateResourceType;
  format: string;
  fileName: string;
  fileSize: number;
  deleteToken?: string;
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
    ((!mime || mime === 'application/octet-stream') && (ext === 'jpg' || ext === 'jpeg' || ext === 'png'));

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
    const normalizedFormat = ext && ALLOWED_EXTENSIONS.has(ext) ? ext : mime === 'image/png' ? 'png' : 'jpg';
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

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const res = JSON.parse(xhr.responseText);
          if (!res.secure_url || !res.public_id) {
            reject(new Error('Cloudinary upload succeeded but returned incomplete metadata.'));
            return;
          }

          resolve({
            secureUrl: res.secure_url,
            publicId: res.public_id,
            resourceType: (res.resource_type as CertificateResourceType) || resourceType,
            format: String(res.format || fallbackFormat).toLowerCase(),
            fileName: file.name,
            fileSize: Number(res.bytes) || file.size,
            deleteToken: typeof res.delete_token === 'string' ? res.delete_token : undefined,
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

export async function downloadCertificateFromUrl(
  certificateUrl: string,
  certificateNumber: string,
  fileFormat?: string,
  resourceType?: CertificateResourceType
): Promise<{ ok: boolean; error?: string }> {
  const cleanUrl = (certificateUrl || '').trim();
  if (!cleanUrl) {
    return { ok: false, error: 'Certificate file URL is missing.' };
  }

  const extFromFormat = (fileFormat || '').trim().toLowerCase().replace(/^\./, '');
  const extFromUrl = cleanUrl.split('?')[0].split('.').pop()?.toLowerCase() || '';
  const finalExt =
    extFromFormat ||
    (ALLOWED_EXTENSIONS.has(extFromUrl) ? extFromUrl : resourceType === 'raw' ? 'pdf' : 'jpg');

  const safeBaseName = (certificateNumber || 'Certificate')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  const downloadFileName = `${safeBaseName}_Certificate.${finalExt}`;

  try {
    const response = await fetch(cleanUrl, { mode: 'cors' });
    if (!response.ok) {
      throw new Error(`Unable to fetch certificate file (HTTP ${response.status}).`);
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    return { ok: true };
  } catch (err: any) {
    // Fallback for Cloudinary image resources using fl_attachment
    if (cleanUrl.includes('/res.cloudinary.com/') && cleanUrl.includes('/image/upload/')) {
      const attachmentUrl = cleanUrl.replace('/image/upload/', '/image/upload/fl_attachment/');
      const opened = window.open(attachmentUrl, '_blank', 'noopener,noreferrer');
      if (opened) {
        return { ok: true };
      }
    }
    return {
      ok: false,
      error:
        err?.message ||
        'Could not download the certificate directly. Please try opening it via View Certificate.',
    };
  }
}
