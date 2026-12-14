import type { Request, Response } from 'express';
import { createUploadSignature, UPLOAD_FOLDERS } from '../services/upload.service';

/** POST /api/uploads/avatar-signature (any logged-in user) */
export function signAvatarUpload(_req: Request, res: Response): void {
  res.json(createUploadSignature(UPLOAD_FOLDERS.avatar));
}

/** POST /api/uploads/job-image-signature (employers only) */
export function signJobImageUpload(_req: Request, res: Response): void {
  res.json(createUploadSignature(UPLOAD_FOLDERS.job));
}
