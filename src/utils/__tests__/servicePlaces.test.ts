import { beforeEach, describe, expect, it } from 'vitest';
import type { ServicePlace } from '../../types/models';
import {
  JUST_ENDED_MS,
  SNOOZE_MS,
  buildStartLink,
  distanceMeters,
  findPlaceByName,
  isPlaceSnoozed,
  matchPlace,
  parsePlaceSettings,
  parseServicePlaces,
  readStartLink,
  rememberTimerEnded,
  snoozePlace,
  takeTimerJustEnded,
} from '../servicePlaces';

// Made-up points in the open ocean
const hall: ServicePlace = {
  id: 'hall',
  name: 'Sample Hall',
  lat: 10,
  lng: -40,
  radius_m: 150,
  created_at: '2026-01-01T00:00:00.000Z',
};
const cart: ServicePlace = { ...hall, id: 'cart', name: 'Sample Cart', lat: 10.001, radius_m: 250 };

const fixAt = (lat: number, accuracyMeters = 20) => ({ lat, lng: -40, accuracyMeters });

describe('saved service places', () => {
  beforeEach(() => window.localStorage.clear());

  it('measures distance and picks the nearest place within its radius', () => {
    expect(distanceMeters(hall, cart)).toBeCloseTo(111.2, 0);
    expect(matchPlace([hall, cart], fixAt(10.0002))).toEqual({ at: hall });
    expect(matchPlace([hall, cart], fixAt(10.0009))).toEqual({ at: cart });
    expect(matchPlace([hall, cart], fixAt(10.02))).toBe('away');
  });

  it('stays unsure when the location is too vague', () => {
    expect(matchPlace([hall], fixAt(10, 800))).toBe('unsure');
    expect(matchPlace([hall], fixAt(10, 0))).toBe('unsure');
    expect(matchPlace([hall, cart], fixAt(10.05, 200))).toBe('unsure');
  });

  it('ignores damaged saved data instead of failing', () => {
    expect(parseServicePlaces(null)).toEqual([]);
    expect(parseServicePlaces('not json')).toEqual([]);
    expect(
      parseServicePlaces(JSON.stringify([hall, null, { ...hall, lat: 'x' }, { ...hall, name: ' ' }]))
    ).toEqual([hall]);
    expect(parsePlaceSettings('not json')).toEqual({ ask_on_arrival: true, auto_start: false });
    expect(parsePlaceSettings('{}').auto_start).toBe(false);
  });

  it('keeps the place name after the # in start links and only matches saved names', () => {
    const link = buildStartLink('https://example.com/app/?x=1#old', 'Hall & Café #2');
    expect(new URL(link).search).toBe('');
    expect(new URL(link).pathname).toBe('/app/');
    expect(readStartLink(new URL(link).hash)).toBe('Hall & Café #2');
    expect(readStartLink('#other=1')).toBeNull();
    expect(findPlaceByName([hall], '  sample   HALL ')).toBe(hall);
    expect(findPlaceByName([hall], 'Somewhere else')).toBeNull();
    expect(findPlaceByName([hall], '')).toBeNull();
  });

  it('stays quiet at a dismissed place for three hours', () => {
    const now = 1_000_000_000_000;
    snoozePlace('hall', now);
    expect(isPlaceSnoozed('hall', now + SNOOZE_MS - 1)).toBe(true);
    expect(isPlaceSnoozed('hall', now + SNOOZE_MS)).toBe(false);
    expect(isPlaceSnoozed('cart', now)).toBe(false);
    // A clock that jumps back can't silence the place for longer than that
    expect(isPlaceSnoozed('hall', now - 1)).toBe(false);
  });

  it('notices once that a timer just ended', () => {
    const now = 1_000_000_000_000;
    rememberTimerEnded(now);
    expect(takeTimerJustEnded(now + 1000)).toBe(true);
    expect(takeTimerJustEnded(now + 1000)).toBe(false);
    rememberTimerEnded(now);
    expect(takeTimerJustEnded(now + JUST_ENDED_MS)).toBe(false);
  });
});
