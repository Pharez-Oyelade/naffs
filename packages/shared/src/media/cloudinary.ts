export interface CloudinaryTransformOptions {
  width?: number;
  quality?: 'auto' | 'auto:eco' | 'auto:good';
}

/**
 * Builds an optimized Cloudinary delivery URL enforcing `f_auto,q_auto` to preserve
 * free-tier bandwidth and deliver AVIF/WebP automatically on modern browsers.
 */
export function buildCloudinaryImageUrl(
  cloudName: string | undefined,
  publicId: string,
  options: CloudinaryTransformOptions = {},
): string {
  if (publicId.startsWith('http://') || publicId.startsWith('https://') || publicId.startsWith('/')) {
    return publicId;
  }

  const cleanCloud = (cloudName ?? '').trim();
  if (!cleanCloud) {
    return `/${publicId.replace(/^\/+/, '')}`;
  }

  const transforms = ['f_auto', `q_${options.quality ?? 'auto'}`];
  if (options.width && Number.isFinite(options.width) && options.width > 0) {
    transforms.push(`w_${Math.round(options.width)}`, 'c_limit');
  }

  const normalizedId = publicId.replace(/^\/+/, '');
  return `https://res.cloudinary.com/${encodeURIComponent(cleanCloud)}/image/upload/${transforms.join(',')}/${normalizedId}`;
}

export function buildCloudinarySrcSet(
  cloudName: string | undefined,
  publicId: string,
  widths: readonly number[] = [480, 768, 1200, 1600],
): string | undefined {
  if (
    !cloudName?.trim() ||
    publicId.startsWith('http://') ||
    publicId.startsWith('https://') ||
    publicId.startsWith('/')
  ) {
    return undefined;
  }

  return widths
    .map((w) => `${buildCloudinaryImageUrl(cloudName, publicId, { width: w })} ${w}w`)
    .join(', ');
}
