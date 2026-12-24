import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CUSTOM_THEME,
  clampSurfaceOpacity,
  clampWallpaperBlur,
  estimateDataUrlKb,
  hasHeicMagicBytes,
  hexToAccentTokens,
  normalizeHex,
  resolveActiveAccentHex,
  sanitizeCustomTheme,
} from '../themeSkin';

describe('themeSkin utilities', () => {
  it('normalizes 3-char and 6-char hex codes and falls back safely on invalid input', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex('#2C4A3E')).toBe('#2c4a3e');
    expect(normalizeHex('not-a-color')).toBe('#2c4a3e');
  });

  it('clamps surface opacity and wallpaper blur within safe readable bounds', () => {
    expect(clampSurfaceOpacity(10)).toBe(55);
    expect(clampSurfaceOpacity(120)).toBe(95);
    expect(clampSurfaceOpacity(78)).toBe(78);

    expect(clampWallpaperBlur(-5)).toBe(0);
    expect(clampWallpaperBlur(99)).toBe(24);
    expect(clampWallpaperBlur(8)).toBe(8);
  });

  it('sanitizes persisted settings and rejects non-image data URLs', () => {
    const clean = sanitizeCustomTheme({
      accentPreset: 'ocean',
      customAccentHex: '#123',
      wallpaperDataUrl: 'javascript:alert(1)',
      surfaceOpacity: 20,
      wallpaperBlur: 50,
    });

    expect(clean.accentPreset).toBe('ocean');
    expect(clean.customAccentHex).toBe('#112233');
    expect(clean.wallpaperDataUrl).toBeNull();
    expect(clean.surfaceOpacity).toBe(55);
    expect(clean.wallpaperBlur).toBe(24);
  });

  it('generates distinct accessible HSL accent tokens for light and dark mode', () => {
    const light = hexToAccentTokens('#2b5876', 'light');
    const dark = hexToAccentTokens('#2b5876', 'dark');

    expect(light.accent).toMatch(/^hsl\(/);
    expect(dark.accent).toMatch(/^hsl\(/);
    expect(light.accent).not.toBe(dark.accent);
    expect(dark.accentSoft).toContain('/ 0.16');
  });

  it('resolves preset, photo-matched, and custom accent hex values', () => {
    expect(resolveActiveAccentHex({ ...DEFAULT_CUSTOM_THEME, accentPreset: 'terracotta' })).toBe(
      '#b05d33'
    );
    expect(
      resolveActiveAccentHex({
        ...DEFAULT_CUSTOM_THEME,
        accentPreset: 'photo',
        photoAccentHex: '#446688',
      })
    ).toBe('#446688');
    expect(
      resolveActiveAccentHex({
        ...DEFAULT_CUSTOM_THEME,
        accentPreset: 'custom',
        customAccentHex: '#884422',
      })
    ).toBe('#884422');
    expect(estimateDataUrlKb('data:image/webp;base64,' + 'A'.repeat(4096))).toBe(3);
  });

  it('detects HEIC/HEIF ISO BMFF magic bytes accurately', () => {
    const heicHeader = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63,
    ]); // ....ftypheic
    const jpegHeader = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    expect(hasHeicMagicBytes(heicHeader)).toBe(true);
    expect(hasHeicMagicBytes(jpegHeader)).toBe(false);
  });
});
