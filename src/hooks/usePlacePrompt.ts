import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaceSettings, ServicePlace } from '../types/models';
import { isGeolocationSupported, readLocationQuietly } from '../utils/location';
import {
  allowPlaceChecks,
  findPlaceByName,
  isPlaceSnoozed,
  matchPlace,
  placeChecksAllowed,
  readStartLink,
  rememberTimerEnded,
  snoozePlace,
  takeTimerJustEnded,
} from '../utils/servicePlaces';

const CHECK_EVERY_MS = 60_000;
/** After this long off screen, an unanswered question is dropped and checked again. */
const PROMPT_STALE_MS = 5 * 60_000;

/** 'needs_ok' = places exist but nobody has agreed to location checks on this device yet */
export type PlaceCheckStatus = 'on' | 'needs_ok' | 'blocked' | 'unsupported';

interface PlacePrompt {
  place: ServicePlace;
  from: 'location' | 'link';
  shownAt: number;
}

interface UsePlacePromptOptions {
  ready: boolean;
  places: ServicePlace[];
  settings: PlaceSettings;
  /** True when no timer is running or paused */
  timerIdle: boolean;
  /** Starts the timer unless one is already going; resolves to whether it started */
  startTimerAtPlace: (placeName: string) => Promise<boolean>;
  onTimerAlreadyActive: () => void;
  onNotify: (msg: string) => void;
}

/**
 * Asks "You're at [place]. Start your service timer?" when the app is on screen at a saved place,
 * or when a start-timer link is opened. Location is read only while the app is visible, only after
 * the person has saved a place on this device, and never leaves it.
 */
export function usePlacePrompt(options: UsePlacePromptOptions) {
  const { ready, places, settings, timerIdle } = options;
  const [prompt, setPrompt] = useState<PlacePrompt | null>(null);
  const [checkStatus, setCheckStatus] = useState<PlaceCheckStatus>(() =>
    !isGeolocationSupported() ? 'unsupported' : placeChecksAllowed() ? 'on' : 'needs_ok'
  );

  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const checking = useRef(false);

  const checksWanted =
    ready && places.length > 0 && settings.ask_on_arrival && timerIdle && checkStatus === 'on';

  const checkNow = useCallback(async () => {
    if (checking.current || document.visibilityState !== 'visible') return;
    checking.current = true;
    const result = await readLocationQuietly();
    checking.current = false;

    if (result.status === 'denied') {
      // Stay quiet until the app is reopened or the person turns it back on
      setCheckStatus('blocked');
      return;
    }
    // The app may have changed while the phone was finding its location
    const now = latest.current;
    if (result.status !== 'ok' || !now.timerIdle || !now.settings.ask_on_arrival) return;

    const match = matchPlace(now.places, result.fix);
    if (match === 'unsure') return;
    const justEnded = takeTimerJustEnded();
    if (match === 'away') {
      setPrompt((curr) => (curr?.from === 'location' ? null : curr));
      return;
    }
    if (justEnded) snoozePlace(match.at.id);
    if (isPlaceSnoozed(match.at.id)) return;

    if (now.settings.auto_start) {
      if (await now.startTimerAtPlace(match.at.name)) {
        now.onNotify(`Timer started at ${match.at.name}`);
      }
      return;
    }
    setPrompt((curr) =>
      curr?.from === 'link' || curr?.place.id === match.at.id
        ? curr
        : { place: match.at, from: 'location', shownAt: Date.now() }
    );
  }, []);

  useEffect(() => {
    if (!checksWanted) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      setPrompt((curr) =>
        curr?.from === 'location' && Date.now() - curr.shownAt > PROMPT_STALE_MS ? null : curr
      );
      void checkNow();
    };
    void checkNow();
    const id = window.setInterval(() => void checkNow(), CHECK_EVERY_MS);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // Re-check straight away when a place is added or moved
  }, [checksWanted, checkNow, places]);

  // Remember when a timer ends, so stopping it at a place doesn't ask to start another
  const wasIdle = useRef<boolean | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (wasIdle.current === false && timerIdle) rememberTimerEnded();
    wasIdle.current = timerIdle;
  }, [ready, timerIdle]);

  // Start-timer links, opened fresh or while the app is already open
  useEffect(() => {
    if (!ready) return;
    const openLink = () => {
      const name = readStartLink(window.location.hash);
      if (name === null) return;
      // Clear it so reopening the app later doesn't ask again
      window.history.replaceState(
        window.history.state,
        '',
        window.location.pathname + window.location.search
      );
      const now = latest.current;
      const place = findPlaceByName(now.places, name);
      if (!place) {
        now.onNotify("That link doesn't match a saved place here");
      } else if (!now.timerIdle) {
        now.onTimerAlreadyActive();
      } else {
        setPrompt({ place, from: 'link', shownAt: Date.now() });
      }
    };
    openLink();
    window.addEventListener('hashchange', openLink);
    return () => window.removeEventListener('hashchange', openLink);
  }, [ready]);

  const acceptPrompt = useCallback(async () => {
    if (!prompt) return;
    setPrompt(null);
    const now = latest.current;
    if (await now.startTimerAtPlace(prompt.place.name)) {
      now.onNotify('Service timer started');
    } else {
      now.onTimerAlreadyActive();
    }
  }, [prompt]);

  const dismissPrompt = useCallback(() => {
    if (prompt) snoozePlace(prompt.place.id);
    setPrompt(null);
  }, [prompt]);

  /** Called after the person has read why and location worked on this device. */
  const turnOnChecks = useCallback(() => {
    allowPlaceChecks();
    setCheckStatus('on');
  }, []);

  // Never show the question over a running timer, or for a place that has since been removed
  const promptPlace =
    prompt && timerIdle ? (places.find((p) => p.id === prompt.place.id) ?? null) : null;
  const promptFromLink = prompt?.from === 'link';

  return { promptPlace, promptFromLink, acceptPrompt, dismissPrompt, checkStatus, turnOnChecks };
}
