import { MapPin, Play } from 'lucide-react';
import React from 'react';

interface PlacePromptBannerProps {
  placeName: string;
  /** Opened from a start-timer link, so the app hasn't checked where the person is */
  fromLink: boolean;
  onStart: () => void;
  onDismiss: () => void;
}

export const PlacePromptBanner: React.FC<PlacePromptBannerProps> = ({
  placeName,
  fromLink,
  onStart,
  onDismiss,
}) => (
  <section className="place-prompt" role="alert" aria-label="Start service timer">
    <MapPin size={18} className="place-prompt-icon" />
    <div className="place-prompt-text">
      <strong>{fromLink ? `${placeName}.` : `You're at ${placeName}.`}</strong> Start your service timer?
    </div>
    <div className="place-prompt-actions">
      <button
        type="button"
        id="btn-place-prompt-dismiss"
        className="btn btn-secondary"
        onClick={onDismiss}
      >
        Dismiss
      </button>
      <button
        type="button"
        id="btn-place-prompt-start"
        className="btn btn-primary"
        onClick={onStart}
      >
        <Play size={14} />
        Start
      </button>
    </div>
  </section>
);
