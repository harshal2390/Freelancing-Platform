import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';

/** Cloudinary folders, one per kind of image. */
export const UPLOAD_FOLDERS = {
  avatar: 'freelancehub/avatars',
  job: 'freelancehub/jobs',
} as const;

const ALLOWED_FORMATS = 'jpg,jpeg,png,webp';

export interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string;
}

/**
 * Lets the browser upload ONE image straight to Cloudinary (D-014).
 * The signature is made from the upload settings + our API secret, so Cloudinary only
 * accepts an upload with exactly these settings (this folder, these formats), and only
 * for about one hour (Cloudinary checks the timestamp). The secret itself is never sent.
 */
export function createUploadSignature(folder: string): UploadSignature {
  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request(
    { allowed_formats: ALLOWED_FORMATS, folder, timestamp },
    env.cloudinary.apiSecret,
  );

  return {
    cloudName: env.cloudinary.cloudName,
    apiKey: env.cloudinary.apiKey,
    timestamp,
    signature,
    folder,
    allowedFormats: ALLOWED_FORMATS,
  };
}
