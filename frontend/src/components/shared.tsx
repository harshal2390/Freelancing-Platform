import { isAxiosError } from 'axios';
import { ImageIcon, Loader2Icon, MoonIcon, ShieldCheckIcon, SunIcon } from 'lucide-react';
import { useTheme } from 'next-themes';
import { useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api, toApiError, type ApiError } from '@/lib/axios';
import { cn, getCloudinaryThumbnail } from '@/lib/utils';

/** Brand mark + name. Links home. */
export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('flex items-center gap-2 font-semibold tracking-tight', className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <ShieldCheckIcon className="size-5" />
      </span>
      <span className="text-lg">FreelanceHub</span>
    </Link>
  );
}

/** Switches between light and dark mode (the choice is saved in localStorage). */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}

/** "Asha Patel" → "AP" for avatars. */
export function getInitials(fullName: string) {
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

/**
 * Shows each backend field error under its input and toasts anything else.
 * `renamed` maps API field names to form field names when they differ
 * (e.g. the API's `budgetCents` is the form's `budget` in dollars).
 */
export function showFormErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  renamed: Record<string, Path<T>> = {},
) {
  const { message, fieldErrors } = error as ApiError;
  const fields = Object.entries(fieldErrors ?? {});
  fields.forEach(([field, text]) =>
    setError(renamed[field] ?? (field as Path<T>), { message: text }),
  );
  if (fields.length === 0) toast.error(message);
}

// ---------- Image upload (Cloudinary, D-014) ----------

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface UploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string;
}

/**
 * 1. Ask our API for a signature. 2. Send the file straight to Cloudinary with it.
 * 3. Get back the image URL. The file never goes through our server.
 */
async function uploadImageToCloudinary(file: File, kind: 'avatar' | 'job'): Promise<string> {
  const { data: sig } = await api.post<UploadSignature>(
    kind === 'avatar' ? '/uploads/avatar-signature' : '/uploads/job-image-signature',
  );

  const form = new FormData();
  form.append('file', file);
  form.append('api_key', sig.apiKey);
  form.append('timestamp', String(sig.timestamp));
  form.append('signature', sig.signature);
  form.append('folder', sig.folder);
  form.append('allowed_formats', sig.allowedFormats);

  // Plain fetch, NOT our axios instance: that one would send our login token to Cloudinary.
  const response = await fetch(`https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`, {
    method: 'POST',
    body: form,
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? 'Upload failed. Please try again.');
  return body.secure_url as string;
}

interface ImageUploadProps {
  kind: 'avatar' | 'job';
  value: string | null;
  onChange: (url: string | null) => void;
  /** Shown in the round avatar when there is no photo (e.g. initials). */
  fallback?: ReactNode;
}

/** Pick → check type and size → upload to Cloudinary → preview. Used by profiles and jobs. */
export function ImageUpload({ kind, value, onChange, fallback }: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);

  const onFilePicked = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // so picking the same file again still triggers a change
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      toast.error('Choose a JPG, PNG or WebP image');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('The image must be 2 MB or smaller');
      return;
    }

    setIsUploading(true);
    try {
      onChange(await uploadImageToCloudinary(file, kind));
      toast.success('Image uploaded. Save to keep it.');
    } catch (error) {
      toast.error(
        error instanceof Error && !isAxiosError(error) ? error.message : toApiError(error).message,
      );
    } finally {
      setIsUploading(false);
    }
  };

  const isAvatar = kind === 'avatar';
  const preview = (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      disabled={isUploading}
      aria-label={value ? 'Change image' : 'Upload image'}
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden border bg-muted text-muted-foreground transition-colors hover:border-primary',
        isAvatar ? 'size-24 rounded-full' : 'aspect-video w-full rounded-xl border-dashed',
      )}
    >
      {value ? (
        <img
          src={
            isAvatar
              ? getCloudinaryThumbnail(value, 192, 192)
              : getCloudinaryThumbnail(value, 960, 540)
          }
          alt=""
          className="size-full object-cover"
        />
      ) : isAvatar ? (
        (fallback ?? <ImageIcon className="size-6" />)
      ) : (
        <span className="flex flex-col items-center gap-2 text-sm">
          <ImageIcon className="size-8" />
          Add a cover image
        </span>
      )}
      {isUploading && (
        <span className="absolute inset-0 flex items-center justify-center bg-background/70">
          <Loader2Icon className="size-6 animate-spin" />
        </span>
      )}
    </button>
  );

  return (
    <div className={cn('flex gap-4', isAvatar ? 'items-center' : 'flex-col')}>
      {preview}
      <div className="space-y-2">
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            {isUploading ? 'Uploading…' : value ? 'Change' : 'Upload'}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isUploading}
              onClick={() => onChange(null)}
            >
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">JPG, PNG or WebP, max 2 MB.</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ALLOWED_IMAGE_TYPES.join(',')}
        className="hidden"
        onChange={onFilePicked}
      />
    </div>
  );
}
