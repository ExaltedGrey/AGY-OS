import {
  Check,
  ImagePlus,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import {
  ACCENT_PRESETS,
  type CustomThemeSettings,
  type ThemeMode,
} from '../types/models';
import { estimateDataUrlKb, processWallpaperFile } from '../utils/themeSkin';

interface ThemeModalProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onSetTheme: (mode: ThemeMode) => void;
  customTheme: CustomThemeSettings;
  onUpdateCustomTheme: (patch: Partial<CustomThemeSettings>) => void;
  onResetCustomTheme: () => void;
  onNotify: (msg: string) => void;
}

export const ThemeModal: React.FC<ThemeModalProps> = ({
  open,
  onClose,
  theme,
  onSetTheme,
  customTheme,
  onUpdateCustomTheme,
  onResetCustomTheme,
  onNotify,
}) => {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const wallpaperKb = estimateDataUrlKb(customTheme.wallpaperDataUrl);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setProcessing(true);
    try {
      const result = await processWallpaperFile(file);
      onUpdateCustomTheme({
        wallpaperDataUrl: result.dataUrl,
        photoAccentHex: result.dominantHex,
      });
      onNotify(`Photo skin applied (${result.sizeKb} KB)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply photo.');
    } finally {
      setProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = () => {
    onUpdateCustomTheme({
      wallpaperDataUrl: null,
      photoAccentHex: null,
      accentPreset: customTheme.accentPreset === 'photo' ? 'sage' : customTheme.accentPreset,
    });
    onNotify('Photo skin removed');
  };

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Appearance and custom skin"
      onClick={onClose}
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Palette size={18} style={{ color: 'var(--accent)' }} />
            Appearance &amp; Skin
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {error && <div className="error-banner">{error}</div>}

          {/* 1. Light / Dark Mode */}
          <div className="transfer-card">
            <div className="field-label-row">
              <h3 style={{ margin: 0 }}>Color Mode</h3>
              <div className="segmented" role="tablist" aria-label="Color mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={theme === 'light'}
                  className={theme === 'light' ? 'active' : ''}
                  onClick={() => onSetTheme('light')}
                >
                  <Sun size={12} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                  Light
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={theme === 'dark'}
                  className={theme === 'dark' ? 'active' : ''}
                  onClick={() => onSetTheme('dark')}
                >
                  <Moon size={12} style={{ marginRight: '4px', verticalAlign: '-1px' }} />
                  Dark
                </button>
              </div>
            </div>
          </div>

          {/* 2. Custom Photo Skin */}
          <div className="transfer-card">
            <div className="field-label-row">
              <h3 style={{ margin: 0 }}>
                <ImagePlus size={15} style={{ color: 'var(--accent)' }} />
                Photo Skin (Background Wallpaper)
              </h3>
              {customTheme.wallpaperDataUrl && (
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  {wallpaperKb} KB
                </span>
              )}
            </div>
            <p>
              Pick any photo from your phone or computer. It is compressed locally on your device
              and displayed behind frosted-glass panels — nothing is ever uploaded.
            </p>

            <input
              ref={fileInputRef}
              id="input-wallpaper-file"
              type="file"
              accept="image/*,image/heic,image/heif,.heic,.heif"
              onChange={(e) => void handleFileSelected(e)}
              style={{ display: 'none' }}
            />

            {customTheme.wallpaperDataUrl ? (
              <div className="wallpaper-preview-wrap">
                <div
                  className="wallpaper-preview-thumb"
                  style={{ backgroundImage: `url(${customTheme.wallpaperDataUrl})` }}
                />
                <div className="inline-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={processing}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus size={14} />
                    {processing ? 'Converting & optimizing…' : 'Change Photo'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={processing}
                    onClick={handleRemovePhoto}
                  >
                    <Trash2 size={14} />
                    Remove Photo
                  </button>
                </div>

                {/* Live Readability & Blur Sliders */}
                <div className="skin-sliders">
                  <label className="skin-slider-row">
                    <div className="field-label-row">
                      <span className="field-label">Glass Readability (Opacity)</span>
                      <span className="skin-slider-val">{customTheme.surfaceOpacity}%</span>
                    </div>
                    <input
                      id="slider-surface-opacity"
                      type="range"
                      min={55}
                      max={95}
                      step={1}
                      value={customTheme.surfaceOpacity}
                      onChange={(e) =>
                        onUpdateCustomTheme({ surfaceOpacity: Number(e.target.value) })
                      }
                      className="skin-range"
                    />
                  </label>

                  <label className="skin-slider-row">
                    <div className="field-label-row">
                      <span className="field-label">Photo Blur</span>
                      <span className="skin-slider-val">{customTheme.wallpaperBlur}px</span>
                    </div>
                    <input
                      id="slider-wallpaper-blur"
                      type="range"
                      min={0}
                      max={24}
                      step={1}
                      value={customTheme.wallpaperBlur}
                      onChange={(e) =>
                        onUpdateCustomTheme({ wallpaperBlur: Number(e.target.value) })
                      }
                      className="skin-range"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <button
                type="button"
                id="btn-choose-wallpaper"
                className="wallpaper-drop-btn"
                disabled={processing}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={20} style={{ color: 'var(--accent)' }} />
                <span>{processing ? 'Converting & optimizing photo…' : 'Choose Photo from Device'}</span>
                <small>JPG, PNG, WebP, or HEIC (iPhone / Google Photos) · 100% private</small>
              </button>
            )}
          </div>

          {/* 3. Accent Color Swatches */}
          <div className="transfer-card">
            <h3>Accent Color</h3>
            <div className="swatch-grid">
              {ACCENT_PRESETS.map((preset) => {
                const selected = customTheme.accentPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`swatch-btn ${selected ? 'active' : ''}`}
                    onClick={() => onUpdateCustomTheme({ accentPreset: preset.id })}
                    title={preset.label}
                  >
                    <span className="swatch-circle" style={{ background: preset.hex }}>
                      {selected && <Check size={13} color="#ffffff" strokeWidth={2.8} />}
                    </span>
                    <span className="swatch-label">{preset.label}</span>
                  </button>
                );
              })}

              {customTheme.photoAccentHex && (
                <button
                  type="button"
                  className={`swatch-btn ${customTheme.accentPreset === 'photo' ? 'active' : ''}`}
                  onClick={() => onUpdateCustomTheme({ accentPreset: 'photo' })}
                  title="Match dominant color from your photo"
                >
                  <span
                    className="swatch-circle"
                    style={{ background: customTheme.photoAccentHex }}
                  >
                    {customTheme.accentPreset === 'photo' ? (
                      <Check size={13} color="#ffffff" strokeWidth={2.8} />
                    ) : (
                      <Sparkles size={12} color="#ffffff" />
                    )}
                  </span>
                  <span className="swatch-label">Match Photo</span>
                </button>
              )}

              <label
                className={`swatch-btn ${customTheme.accentPreset === 'custom' ? 'active' : ''}`}
                title="Pick any custom color"
              >
                <span
                  className="swatch-circle custom-swatch-circle"
                  style={{ background: customTheme.customAccentHex }}
                >
                  <input
                    type="color"
                    value={customTheme.customAccentHex}
                    onChange={(e) =>
                      onUpdateCustomTheme({
                        accentPreset: 'custom',
                        customAccentHex: e.target.value,
                      })
                    }
                    className="swatch-color-input"
                    aria-label="Pick custom accent color"
                  />
                  {customTheme.accentPreset === 'custom' && (
                    <Check size={13} color="#ffffff" strokeWidth={2.8} style={{ pointerEvents: 'none' }} />
                  )}
                </span>
                <span className="swatch-label">Custom</span>
              </label>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '6px',
              borderTop: '1px solid var(--border-subtle)',
              gap: '12px',
            }}
          >
            <button
              type="button"
              id="btn-reset-theme"
              className="btn btn-ghost btn-sm"
              onClick={onResetCustomTheme}
            >
              <RotateCcw size={13} />
              Reset to Default
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
