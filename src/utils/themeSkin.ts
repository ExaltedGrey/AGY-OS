import {
  ACCENT_PRESETS,
  type AccentPresetId,
  type CustomThemeSettings,
  type ThemeMode,
} from '../types/models';

export const DEFAULT_CUSTOM_THEME: CustomThemeSettings = {
  accentPreset: 'sage',
  customAccentHex: '#2c4a3e',
  photoAccentHex: null,
  wallpaperDataUrl: null,
  surfaceOpacity: 82,
  wallpaperBlur: 6,
};

export function clampSurfaceOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CUSTOM_THEME.surfaceOpacity;
  return Math.max(55, Math.min(95, Math.round(value)));
}

export function clampWallpaperBlur(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CUSTOM_THEME.wallpaperBlur;
  return Math.max(0, Math.min(24, Math.round(value)));
}

export function isValidHex(hex: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(hex.trim());
}

export function normalizeHex(hex: string, fallback = '#2c4a3e'): string {
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function sanitizeCustomTheme(raw: Partial<CustomThemeSettings>): CustomThemeSettings {
  const validPresets: AccentPresetId[] = [
    'sage',
    'ocean',
    'terracotta',
    'olive',
    'rose',
    'slate',
    'photo',
    'custom',
  ];
  const preset: AccentPresetId =
    raw.accentPreset && validPresets.includes(raw.accentPreset) ? raw.accentPreset : 'sage';

  return {
    accentPreset: preset,
    customAccentHex: normalizeHex(raw.customAccentHex ?? DEFAULT_CUSTOM_THEME.customAccentHex),
    photoAccentHex:
      typeof raw.photoAccentHex === 'string' && isValidHex(raw.photoAccentHex)
        ? normalizeHex(raw.photoAccentHex)
        : null,
    wallpaperDataUrl:
      typeof raw.wallpaperDataUrl === 'string' && raw.wallpaperDataUrl.startsWith('data:image/')
        ? raw.wallpaperDataUrl
        : null,
    surfaceOpacity: clampSurfaceOpacity(
      raw.surfaceOpacity ?? DEFAULT_CUSTOM_THEME.surfaceOpacity
    ),
    wallpaperBlur: clampWallpaperBlur(raw.wallpaperBlur ?? DEFAULT_CUSTOM_THEME.wallpaperBlur),
  };
}

function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const norm = normalizeHex(hex);
  const r = parseInt(norm.slice(1, 3), 16) / 255;
  const g = parseInt(norm.slice(3, 5), 16) / 255;
  const b = parseInt(norm.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return {
    h: Math.round(h),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export interface AccentTokenSet {
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
  borderFocus: string;
  bgActive: string;
}

export function resolveActiveAccentHex(settings: CustomThemeSettings): string {
  if (settings.accentPreset === 'custom') {
    return normalizeHex(settings.customAccentHex);
  }
  if (settings.accentPreset === 'photo' && settings.photoAccentHex) {
    return normalizeHex(settings.photoAccentHex);
  }
  const found = ACCENT_PRESETS.find((p) => p.id === settings.accentPreset);
  return found?.hex ?? '#2c4a3e';
}

/**
 * Generates readable, accessible Light & Dark mode CSS tokens from any base hex color.
 */
export function hexToAccentTokens(hex: string, mode: ThemeMode): AccentTokenSet {
  const { h, s, l } = hexToHsl(hex);
  const sat = Math.max(18, Math.min(72, s));

  if (mode === 'dark') {
    const lightBase = Math.max(58, Math.min(70, l < 55 ? 63 : l));
    return {
      accent: `hsl(${h} ${sat}% ${lightBase}%)`,
      accentHover: `hsl(${h} ${sat}% ${Math.min(78, lightBase + 7)}%)`,
      accentSoft: `hsl(${h} ${sat}% ${lightBase}% / 0.16)`,
      accentText: `hsl(${h} ${sat}% ${Math.min(82, lightBase + 10)}%)`,
      borderFocus: `hsl(${h} ${sat}% ${lightBase}%)`,
      bgActive: `hsl(${h} ${sat}% ${lightBase}% / 0.16)`,
    };
  }

  const lightBase = Math.max(24, Math.min(44, l > 48 ? 36 : l));
  return {
    accent: `hsl(${h} ${sat}% ${lightBase}%)`,
    accentHover: `hsl(${h} ${sat}% ${Math.max(18, lightBase - 7)}%)`,
    accentSoft: `hsl(${h} ${sat}% ${lightBase}% / 0.11)`,
    accentText: `hsl(${h} ${sat}% ${Math.max(20, lightBase - 4)}%)`,
    borderFocus: `hsl(${h} ${sat}% ${lightBase}%)`,
    bgActive: `hsl(${h} ${sat}% ${lightBase}% / 0.11)`,
  };
}

export function applyCustomThemeToDocument(
  settings: CustomThemeSettings,
  mode: ThemeMode
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDefaultSage = settings.accentPreset === 'sage';

  if (isDefaultSage) {
    root.style.removeProperty('--accent');
    root.style.removeProperty('--accent-hover');
    root.style.removeProperty('--accent-soft');
    root.style.removeProperty('--accent-text');
    root.style.removeProperty('--border-focus');
    root.style.removeProperty('--bg-active');
  } else {
    const tokens = hexToAccentTokens(resolveActiveAccentHex(settings), mode);
    root.style.setProperty('--accent', tokens.accent);
    root.style.setProperty('--accent-hover', tokens.accentHover);
    root.style.setProperty('--accent-soft', tokens.accentSoft);
    root.style.setProperty('--accent-text', tokens.accentText);
    root.style.setProperty('--border-focus', tokens.borderFocus);
    root.style.setProperty('--bg-active', tokens.bgActive);
  }

  const opacity = clampSurfaceOpacity(settings.surfaceOpacity);
  const blur = clampWallpaperBlur(settings.wallpaperBlur);
  root.style.setProperty('--skin-surface-opacity', `${opacity}%`);
  root.style.setProperty('--skin-surface-strong', `${Math.min(97, opacity + 8)}%`);
  root.style.setProperty('--skin-wallpaper-blur', `${blur}px`);

  if (settings.wallpaperDataUrl) {
    root.setAttribute('data-has-wallpaper', 'true');
  } else {
    root.removeAttribute('data-has-wallpaper');
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function extractDominantHexFromCanvas(sourceCanvas: HTMLCanvasElement): string {
  const sampleSize = 32;
  const sample = document.createElement('canvas');
  sample.width = sampleSize;
  sample.height = sampleSize;
  const ctx = sample.getContext('2d');
  if (!ctx) return '#2c4a3e';

  ctx.drawImage(sourceCanvas, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  let bestR = 44;
  let bestG = 74;
  let bestB = 62;
  let totalWeight = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 128) continue;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lum = (max + min) / 510;
    const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));

    // Favor mid-tone, moderately saturated pixels over pure white skies or black shadows
    if (lum < 0.14 || lum > 0.88) continue;
    const weight = 0.25 + sat * 2.2;
    sumR += r * weight;
    sumG += g * weight;
    sumB += b * weight;
    totalWeight += weight;
  }

  if (totalWeight > 0) {
    bestR = sumR / totalWeight;
    bestG = sumG / totalWeight;
    bestB = sumB / totalWeight;
  }

  return rgbToHex(bestR, bestG, bestB);
}

export function estimateDataUrlKb(dataUrl: string | null): number {
  if (!dataUrl) return 0;
  const commaIdx = dataUrl.indexOf(',');
  const base64Len = commaIdx >= 0 ? dataUrl.length - commaIdx - 1 : dataUrl.length;
  return Math.max(1, Math.round((base64Len * 0.75) / 1024));
}

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'heim', 'heis']);

export function hasHeicMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  // ISO BMFF box header: bytes [4..7] === 'ftyp', bytes [8..11] === major brand
  const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
  if (ftyp !== 'ftyp') return false;
  const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]).toLowerCase();
  return HEIF_BRANDS.has(brand);
}

export async function isHeicBlob(file: Blob & { name?: string }): Promise<boolean> {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  if (
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence' ||
    name.endsWith('.heic') ||
    name.endsWith('.heif')
  ) {
    return true;
  }
  try {
    const headerBuf = await file.slice(0, 16).arrayBuffer();
    return hasHeicMagicBytes(new Uint8Array(headerBuf));
  } catch {
    return false;
  }
}

function decodeBlobToImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const el = new Image();
    el.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(el);
    };
    el.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Native image decode failed'));
    };
    el.src = objectUrl;
  });
}

async function convertHeicToJpegBlob(blob: Blob): Promise<Blob> {
  const { heicTo } = await import('heic-to');
  return heicTo({
    blob,
    type: 'image/jpeg',
    quality: 0.9,
  });
}

export async function processWallpaperFile(
  file: File
): Promise<{ dataUrl: string; dominantHex: string; sizeKb: number }> {
  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  const heicDetected = await isHeicBlob(file);

  // Android Google Photos & Files pickers sometimes return an empty MIME type; allow image/*,
  // recognized image extensions, HEIC magic bytes, or empty MIME to attempt decoding.
  const hasImageExt = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(name);
  if (mime && !mime.startsWith('image/') && !heicDetected && !hasImageExt) {
    throw new Error('Please choose a valid photo (JPG, PNG, WebP, or HEIC).');
  }

  let img: HTMLImageElement;
  if (heicDetected) {
    // Try native decode first (iOS/macOS Safari handles HEIC natively & instantaneously),
    // then fall back to client-side heic-to decoding on Chrome/Android/Windows/Firefox.
    try {
      img = await decodeBlobToImage(file);
    } catch {
      try {
        const converted = await convertHeicToJpegBlob(file);
        img = await decodeBlobToImage(converted);
      } catch {
        throw new Error(
          'Could not convert this HEIC photo. Please try another image or export it as JPG.'
        );
      }
    }
  } else {
    try {
      img = await decodeBlobToImage(file);
    } catch {
      // Fallback: some Google Photos HEIC files have unusual headers/extensions — try heic-to
      try {
        const converted = await convertHeicToJpegBlob(file);
        img = await decodeBlobToImage(converted);
      } catch {
        throw new Error('Could not decode this image. Please try a JPG, PNG, WebP, or HEIC photo.');
      }
    }
  }

  const maxEdge = 1600;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxEdge || height > maxEdge) {
    if (width >= height) {
      height = Math.max(1, Math.round((height * maxEdge) / width));
      width = maxEdge;
    } else {
      width = Math.max(1, Math.round((width * maxEdge) / height));
      height = maxEdge;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not available in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const dominantHex = extractDominantHexFromCanvas(canvas);

  // Prefer WebP for smaller footprint, fall back to JPEG cleanly
  let dataUrl = canvas.toDataURL('image/webp', 0.8);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  }

  // If still large (> 350 KB), compress slightly further
  if (estimateDataUrlKb(dataUrl) > 350) {
    const outMime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
    dataUrl = canvas.toDataURL(outMime, 0.65);
  }

  return {
    dataUrl,
    dominantHex,
    sizeKb: estimateDataUrlKb(dataUrl),
  };
}
