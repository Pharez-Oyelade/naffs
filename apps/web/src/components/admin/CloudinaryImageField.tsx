'use client';

import { Upload } from 'lucide-react';
import { useId, useState, type ChangeEvent } from 'react';
import {
  buildCloudinaryImageUrl,
  type CloudinaryAsset,
  type CloudinarySignUploadInput,
} from '@naffs/shared';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface SignedUploadResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  publicId?: string;
  signature: string;
  uploadUrl: string;
}

interface CloudinaryImageFieldProps {
  label: string;
  folder: CloudinarySignUploadInput['folder'];
  value: CloudinaryAsset | undefined;
  onChange: (next: CloudinaryAsset | undefined) => void;
  required?: boolean;
  aspectHint?: string;
}

export function CloudinaryImageField({
  label,
  folder,
  value,
  onChange,
  required,
  aspectHint,
}: CloudinaryImageFieldProps) {
  const baseId = useId();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Only image files (WebP, AVIF, PNG, JPEG) are allowed.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Please keep images under 5 MB to protect mobile bandwidth and free-tier quotas.');
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      let publicId = '';
      let width = 1200;
      let height = 675;

      // Read natural dimensions locally as a reliable fallback
      const localDims = await new Promise<{ w: number; h: number }>((resolve) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new window.Image();
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve({ w: img.naturalWidth || 1200, h: img.naturalHeight || 675 });
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          resolve({ w: 1200, h: 675 });
        };
        img.src = objectUrl;
      });
      width = localDims.w;
      height = localDims.h;

      try {
        const signed = await apiFetch<SignedUploadResponse>('/admin/media/sign-upload', {
          method: 'POST',
          body: JSON.stringify({ folder }),
        });

        const formData = new FormData();
        formData.append('file', file);
        formData.append('api_key', signed.apiKey);
        formData.append('timestamp', String(signed.timestamp));
        formData.append('folder', signed.folder);
        formData.append('signature', signed.signature);
        if (signed.publicId) {
          formData.append('public_id', signed.publicId);
        }

        const uploadRes = await fetch(signed.uploadUrl, {
          method: 'POST',
          body: formData,
        });
        if (!uploadRes.ok) {
          throw new Error('Cloudinary upload failed');
        }

        const uploaded = (await uploadRes.json()) as {
          public_id: string;
          width: number;
          height: number;
        };
        publicId = uploaded.public_id;
        width = uploaded.width || width;
        height = uploaded.height || height;
      } catch (signErr) {
        // Automatic local dev disk fallback when Cloudinary credentials are not configured yet
        if (signErr instanceof ApiClientError && signErr.code === 'CLOUDINARY_NOT_CONFIGURED') {
          const localRes = await fetch(
            `/api/v1/admin/media/local-image?folder=${encodeURIComponent(folder)}`,
            {
              method: 'POST',
              credentials: 'include',
              headers: {
                'Content-Type': file.type || 'application/octet-stream',
              },
              body: file,
            },
          );
          if (!localRes.ok) {
            const payload = (await localRes.json().catch(() => null)) as {
              message?: string;
            } | null;
            throw new Error(payload?.message ?? 'Local image upload failed');
          }
          const localUploaded = (await localRes.json()) as { publicId: string };
          publicId = localUploaded.publicId;
        } else {
          throw signErr;
        }
      }

      onChange({
        publicId,
        width,
        height,
        altText: value?.altText || file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        caption: value?.caption,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? `${err.message} (You can still enter an image URL manually below.)`
          : 'Upload failed. You can still enter an image URL manually below.',
      );
    } finally {
      setUploading(false);
    }
  }

  function updateField(patch: Partial<CloudinaryAsset>) {
    const current: CloudinaryAsset = value ?? {
      publicId: '',
      width: 1200,
      height: 675,
      altText: '',
    };
    const next = { ...current, ...patch };
    if (!next.publicId && !next.altText && !required) {
      onChange(undefined);
      return;
    }
    onChange(next);
  }

  const previewUrl = value?.publicId
    ? buildCloudinaryImageUrl(cloudName, value.publicId, { width: 600 })
    : null;

  return (
    <fieldset className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)] p-4">
      <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
        {label} {required ? <span aria-hidden="true">*</span> : null}
      </legend>

      {aspectHint ? (
        <p className="text-xs text-[var(--text-secondary)]">{aspectHint}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label
          htmlFor={`${baseId}-file`}
          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-slate-400 bg-white px-3.5 py-2 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          {uploading ? 'Uploading…' : 'Upload Image'}
        </label>
        <input
          id={`${baseId}-file`}
          type="file"
          accept="image/*"
          disabled={uploading}
          onChange={handleFileSelect}
          className="visually-hidden"
        />
        {value && !required ? (
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="text-xs font-semibold text-red-800 underline"
          >
            Remove image
          </button>
        ) : null}
      </div>

      {uploadError ? (
        <p role="alert" className="text-xs font-medium text-red-800">
          {uploadError}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor={`${baseId}-pid`}>Public URL</Label>
          <Input
            id={`${baseId}-pid`}
            required={required}
            value={value?.publicId ?? ''}
            onChange={(e) => updateField({ publicId: e.target.value })}
            placeholder="Auto-filled on upload, or paste an image URL"
            className="mt-1"
          />
        </div>

        <div>
          <Label htmlFor={`${baseId}-w`}>Width (px)</Label>
          <Input
            id={`${baseId}-w`}
            type="number"
            min={1}
            required={Boolean(value?.publicId || required)}
            value={value?.width ?? 1200}
            onChange={(e) => updateField({ width: Number(e.target.value) || 1200 })}
            className="mt-1"
          />
        </div>

        <div>
          <Label htmlFor={`${baseId}-h`}>Height (px)</Label>
          <Input
            id={`${baseId}-h`}
            type="number"
            min={1}
            required={Boolean(value?.publicId || required)}
            value={value?.height ?? 675}
            onChange={(e) => updateField({ height: Number(e.target.value) || 675 })}
            className="mt-1"
          />
        </div>

        <div className="sm:col-span-2">
          <Label htmlFor={`${baseId}-alt`}>Accessible Alt Text (required for screen readers)</Label>
          <Input
            id={`${baseId}-alt`}
            required={Boolean(value?.publicId || required)}
            value={value?.altText ?? ''}
            onChange={(e) => updateField({ altText: e.target.value })}
            placeholder="Describe key details and dates shown in the artwork"
            className="mt-1"
          />
        </div>
      </div>

      {previewUrl ? (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={value?.altText || 'Image preview'}
            width={value?.width ?? 600}
            height={value?.height ?? 338}
            className="max-h-48 w-auto rounded object-contain"
          />
        </div>
      ) : null}
    </fieldset>
  );
}
