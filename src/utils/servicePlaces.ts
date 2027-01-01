import {
  DEFAULT_PLACE_RADIUS_M,
  DEFAULT_PLACE_SETTINGS,
  type PlaceSettings,
  type ServicePlace,
} from '../types/models';
import type { GPSResult } from './location';

export const PLACE_NAME_MAX = 60;
export const SNOOZE_MS = 3 * 60 * 60 * 1000;
/** A timer that ended this recently means the person is likely still where they stopped it. */
export const JUST_ENDED_MS = 15 * 60 * 1000;
/** Pins taken with a vaguer fix than this would prompt in the wrong spot. */
export const MAX_PIN_ACCURACY_M = 150;

const MIN_RADIUS_M = 50;
const MAX_RADIUS_M = 2000;
const START_LINK_KEY = 'start-timer';

// Only place ids and times are kept here, never names or coordinates.
const SNOOZE_KEY = 'fieldnotes_place_snooze';
const ENDED_KEY = 'fieldnotes_timer_ended_at';
const CHECKS_OK_KEY = 'fieldnotes_place_checks_ok';

// ---- Reading saved data safely ----

export function cleanPlaceName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, PLACE_NAME_MAX).trim();
}

function samePlaceName(a: string, b: string): boolean {
  return cleanPlaceName(a).toLowerCase() === cleanPlaceName(b).toLowerCase();
}

export function clampRadius(meters: number): number {
  if (!Number.isFinite(meters)) return DEFAULT_PLACE_RADIUS_M;
  return Math.min(MAX_RADIUS_M, Math.max(MIN_RADIUS_M, Math.round(meters)));
}

export function parseServicePlaces(raw: string | null): ServicePlace[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item: Partial<ServicePlace> | null) => {
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') return [];
      const name = cleanPlaceName(item.name);
      if (!name || !isValidPoint(item.lat, item.lng)) return [];
      return [
        {
          id: item.id,
          name,
          lat: item.lat as number,
          lng: item.lng as number,
          radius_m: clampRadius(Number(item.radius_m)),
          created_at: typeof item.created_at === 'string' ? item.created_at : '',
        },
      ];
    });
  } catch {
    return [];
  }
}

export function parsePlaceSettings(raw: string | null): PlaceSettings {
  if (!raw) return { ...DEFAULT_PLACE_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<PlaceSettings> | null;
    return {
      ask_on_arrival: parsed?.ask_on_arrival !== false,
      auto_start: parsed?.auto_start === true,
    };
  } catch {
    return { ...DEFAULT_PLACE_SETTINGS };
  }
}

function isValidPoint(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

export function findPlaceByName(
  places: ServicePlace[],
  name: string,
  exceptId?: string
): ServicePlace | null {
  if (!cleanPlaceName(name)) return null;
  return places.find((p) => p.id !== exceptId && samePlaceName(p.name, name)) ?? null;
}

// ---- Matching a location to a place (all on the device) ----

export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type PlaceMatch = { at: ServicePlace } | 'away' | 'unsure';

/** A fix vaguer than a place's own radius can't say whether the person is there. */
export function matchPlace(places: ServicePlace[], fix: GPSResult): PlaceMatch {
  if (!(fix.accuracyMeters > 0)) return 'unsure';
  const checkable = places.filter((p) => fix.accuracyMeters <= p.radius_m);
  const nearest = checkable
    .map((place) => ({ place, distance: distanceMeters(place, fix) }))
    .filter(({ place, distance }) => distance <= place.radius_m)
    .sort((a, b) => a.distance - b.distance)[0];
  if (nearest) return { at: nearest.place };
  return checkable.length === places.length ? 'away' : 'unsure';
}

// ---- Start-timer link ----

/**
 * The name sits after the "#" so the browser never sends it to the web server.
 * Opening the link only asks; it can't start or reset a timer.
 */
export function buildStartLink(appUrl: string, placeName: string): string {
  const url = new URL(appUrl);
  url.search = '';
  url.hash = new URLSearchParams({ [START_LINK_KEY]: cleanPlaceName(placeName) }).toString();
  return url.toString();
}

/** Returns the requested place name, or null when this isn't a start-timer link. */
export function readStartLink(hash: string): string | null {
  return new URLSearchParams(hash.replace(/^#/, '')).get(START_LINK_KEY);
}

// ---- Small device-only memory (localStorage) ----

function readItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeItem(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage access errors
  }
}

function readSnoozes(now: number): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(readItem(SNOOZE_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        // The upper bound keeps a changed phone clock from silencing a place for good
        ([, until]) => typeof until === 'number' && until > now && until <= now + SNOOZE_MS
      )
    );
  } catch {
    return {};
  }
}

export function snoozePlace(placeId: string, now = Date.now()): void {
  writeItem(SNOOZE_KEY, JSON.stringify({ ...readSnoozes(now), [placeId]: now + SNOOZE_MS }));
}

export function isPlaceSnoozed(placeId: string, now = Date.now()): boolean {
  return placeId in readSnoozes(now);
}

export function rememberTimerEnded(now = Date.now()): void {
  writeItem(ENDED_KEY, String(now));
}

/** True once after a timer ends, so stopping it doesn't bring the question straight back. */
export function takeTimerJustEnded(now = Date.now()): boolean {
  const endedAt = Number(readItem(ENDED_KEY) ?? 0);
  writeItem(ENDED_KEY, null);
  return endedAt > 0 && now - endedAt >= 0 && now - endedAt < JUST_ENDED_MS;
}

/** Whether the person already agreed to location checks for places on this device. */
export function placeChecksAllowed(): boolean {
  return readItem(CHECKS_OK_KEY) === '1';
}

export function allowPlaceChecks(): void {
  writeItem(CHECKS_OK_KEY, '1');
}

export function clearPlaceMemory(): void {
  writeItem(SNOOZE_KEY, null);
  writeItem(ENDED_KEY, null);
  writeItem(CHECKS_OK_KEY, null);
}
