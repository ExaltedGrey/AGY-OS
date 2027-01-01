import { Link2, LocateFixed, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import React, { useState } from 'react';
import type { PlaceCheckStatus } from '../hooks/usePlacePrompt';
import {
  DEFAULT_PLACE_RADIUS_M,
  PLACE_RADIUS_OPTIONS,
  type PlaceSettings,
  type ServicePlace,
  type ServicePlaceInput,
} from '../types/models';
import { captureCurrentGPS } from '../utils/location';
import {
  MAX_PIN_ACCURACY_M,
  PLACE_NAME_MAX,
  buildStartLink,
  cleanPlaceName,
  findPlaceByName,
} from '../utils/servicePlaces';
import { copyTextToClipboard } from '../utils/shareContact';

export interface ServicePlacesCardProps {
  places: ServicePlace[];
  settings: PlaceSettings;
  checkStatus: PlaceCheckStatus;
  onTurnOnChecks: () => void;
  onUpdateSettings: (settings: PlaceSettings) => void;
  onAddPlace: (input: ServicePlaceInput) => void;
  onUpdatePlace: (id: string, input: ServicePlaceInput) => void;
  onDeletePlace: (id: string) => void;
  onNotify: (msg: string) => void;
}

interface PlaceDraft {
  id: string | null; // null = a new place
  name: string;
  radius_m: number;
  point: { lat: number; lng: number } | null;
}

const NEW_DRAFT: PlaceDraft = {
  id: null,
  name: '',
  radius_m: DEFAULT_PLACE_RADIUS_M,
  point: null,
};

export const ServicePlacesCard: React.FC<ServicePlacesCardProps> = ({
  places,
  settings,
  checkStatus,
  onTurnOnChecks,
  onUpdateSettings,
  onAddPlace,
  onUpdatePlace,
  onDeletePlace,
  onNotify,
}) => {
  const [draft, setDraft] = useState<PlaceDraft | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openDraft = (next: PlaceDraft | null) => {
    setDraft(next);
    setError(null);
  };

  const locate = async (): Promise<{ lat: number; lng: number } | null> => {
    setLocating(true);
    setError(null);
    try {
      const fix = await captureCurrentGPS();
      if (fix.accuracyMeters > MAX_PIN_ACCURACY_M) {
        setError(
          "Your phone isn't sure enough of this spot yet. Step outside or wait a moment, then try again."
        );
        return null;
      }
      onTurnOnChecks();
      return { lat: fix.lat, lng: fix.lng };
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find your location.');
      return null;
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft || locating) return;
    const name = cleanPlaceName(draft.name);
    if (!name) {
      setError('Give this place a name.');
      return;
    }
    if (findPlaceByName(places, name, draft.id ?? undefined)) {
      setError('You already have a place with that name.');
      return;
    }
    const point = draft.point ?? (await locate());
    if (!point) return;
    const input = { name, radius_m: draft.radius_m, lat: point.lat, lng: point.lng };
    if (draft.id) onUpdatePlace(draft.id, input);
    else onAddPlace(input);
    openDraft(null);
  };

  const handleMoveHere = async () => {
    const point = await locate();
    if (!point) return;
    setDraft((curr) => (curr ? { ...curr, point } : curr));
    onNotify('Spot updated. Tap Save to keep it.');
  };

  const handleTurnOn = async () => {
    if (await locate()) onNotify("Fieldnotes will ask when you're at a saved place");
  };

  const handleCopyLink = async (name: string) => {
    try {
      await copyTextToClipboard(buildStartLink(window.location.href, name));
      onNotify('Start link copied');
    } catch {
      onNotify('Could not copy the link');
    }
  };

  const savedName = draft?.id ? places.find((p) => p.id === draft.id)?.name : undefined;

  return (
    <section className="transfer-card" aria-label="Saved places">
      <div className="section-header" style={{ marginBottom: '2px' }}>
        <h3>
          <MapPin size={15} style={{ color: 'var(--accent)' }} />
          Saved Places
        </h3>
        {!draft && checkStatus !== 'unsupported' && (
          <button
            type="button"
            id="btn-add-place"
            className="btn btn-secondary btn-sm"
            onClick={() => openDraft(NEW_DRAFT)}
          >
            <Plus size={13} />
            Save This Spot
          </button>
        )}
      </div>

      {checkStatus === 'unsupported' ? (
        <p>This browser can&apos;t share its location, so saved places won&apos;t work here.</p>
      ) : (
        places.length === 0 &&
        !draft && (
          <p>
            Save the hall, a cart spot or anywhere you begin service. When you open Fieldnotes
            there, it offers to start your timer.
          </p>
        )
      )}

      {draft && (
        <form onSubmit={(e) => void handleSave(e)} className="place-form">
          <label className="field-group">
            <span className="field-label">Name</span>
            <input
              id="input-place-name"
              type="text"
              className="input"
              placeholder="e.g. Kingdom Hall, Cart spot…"
              maxLength={PLACE_NAME_MAX}
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              autoFocus
            />
          </label>
          <label className="field-group">
            <span className="field-label">How close counts as being there</span>
            <select
              id="select-place-radius"
              className="select"
              value={draft.radius_m}
              onChange={(e) => setDraft({ ...draft, radius_m: Number(e.target.value) })}
            >
              {PLACE_RADIUS_OPTIONS.map((option) => (
                <option key={option.meters} value={option.meters}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          {!draft.id && (
            <p id="place-location-reason">
              Be at the spot when you save it. Your phone may ask to share your location:
              Fieldnotes uses it to pin this place, then to check whether you&apos;re at a saved
              place while the app is open on screen. Your location stays on this device.
            </p>
          )}

          {error && (
            <div className="error-banner" role="alert">
              {error}
            </div>
          )}

          <div className="inline-row">
            <button
              type="submit"
              id="btn-save-place"
              className="btn btn-primary"
              disabled={locating}
            >
              {draft.id ? null : <LocateFixed size={14} />}
              {locating ? 'Finding your spot…' : draft.id ? 'Save' : 'Pin & Save'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => openDraft(null)}>
              Cancel
            </button>
          </div>

          {draft.id && savedName && (
            <div className="inline-row place-form-extras">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={locating}
                onClick={() => void handleMoveHere()}
              >
                <LocateFixed size={13} />
                Move to Where I Am
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => void handleCopyLink(savedName)}
                title="Opens Fieldnotes and asks to start the timer here. It never starts it by itself."
              >
                <Link2 size={13} />
                Copy Start Link
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  if (draft.id) onDeletePlace(draft.id);
                  openDraft(null);
                }}
              >
                <Trash2 size={13} />
                Remove
              </button>
            </div>
          )}
        </form>
      )}

      {places.length > 0 && (
        <>
          <ul className="place-list">
            {places.map((place) => (
              <li key={place.id} className="place-row">
                <span className="place-row-name">{place.name}</span>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() =>
                    openDraft({
                      id: place.id,
                      name: place.name,
                      radius_m: place.radius_m,
                      point: { lat: place.lat, lng: place.lng },
                    })
                  }
                  aria-label={`Edit ${place.name}`}
                >
                  <Pencil size={14} />
                </button>
              </li>
            ))}
          </ul>

          <label className="place-toggle">
            <input
              id="toggle-place-ask"
              type="checkbox"
              checked={settings.ask_on_arrival}
              onChange={(e) => onUpdateSettings({ ...settings, ask_on_arrival: e.target.checked })}
            />
            <span>Ask to start my timer when I open Fieldnotes at a saved place</span>
          </label>
          {settings.ask_on_arrival && (
            <label className="place-toggle">
              <input
                id="toggle-place-auto"
                type="checkbox"
                checked={settings.auto_start}
                onChange={(e) => onUpdateSettings({ ...settings, auto_start: e.target.checked })}
              />
              <span>Start it without asking</span>
            </label>
          )}

          {settings.ask_on_arrival && (checkStatus === 'needs_ok' || checkStatus === 'blocked') && (
            <div className="callout-box warm">
              <MapPin size={16} style={{ color: 'var(--warm)', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong>Location is off for Fieldnotes</strong>
                <p>
                  {checkStatus === 'blocked'
                    ? "It can't tell when you're at a saved place. Allow location for Fieldnotes in your phone or browser settings, then tap below."
                    : "To ask when you're at a saved place, Fieldnotes needs your location while it's open on screen. It stays on this device."}
                </p>
                <button
                  type="button"
                  id="btn-place-turn-on"
                  className="btn btn-secondary btn-sm"
                  style={{ marginTop: '8px' }}
                  disabled={locating}
                  onClick={() => void handleTurnOn()}
                >
                  {locating ? 'Checking…' : 'Turn On Location'}
                </button>
                {error && !draft && (
                  <p role="alert" style={{ color: 'var(--danger)' }}>
                    {error}
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
