import { BookOpen, HardDriveDownload, RotateCcw } from 'lucide-react';
import React, { useState } from 'react';
import { NotebookOpenError } from '../db/sqliteClient';

interface NotebookErrorScreenProps {
  error: Error;
  onDownloadDamaged: () => void;
  onStartNew: () => Promise<void>;
}

export const NotebookErrorScreen: React.FC<NotebookErrorScreenProps> = ({
  error,
  onDownloadDamaged,
  onStartNew,
}) => {
  const [confirmNew, setConfirmNew] = useState(false);
  const [failed, setFailed] = useState(false);

  const notesExist = error instanceof NotebookOpenError;
  const damaged = notesExist && error.damagedFile !== null;

  const handleStartNew = async () => {
    setFailed(false);
    try {
      await onStartNew();
    } catch {
      setFailed(true);
    }
  };

  return (
    <div className="empty-state" style={{ minHeight: '100vh' }} role="alert">
      <div className="empty-icon">
        <BookOpen size={24} />
      </div>
      <h1 className="empty-title">
        {notesExist ? "Your notes couldn't be opened" : "Fieldnotes couldn't start"}
      </h1>
      <p className="empty-desc">
        {!notesExist && error.message}
        {notesExist &&
          !damaged &&
          "Your phone or browser didn't let Fieldnotes read your saved notes just now. Nothing was changed or erased. Close other Fieldnotes windows, then try again. Restarting your device can help too."}
        {damaged &&
          "The saved file on this device looks damaged. Nothing was erased. Try again first. If that doesn't work, download the file so it can be looked at, then start a new notebook and restore your latest backup."}
      </p>
      <div className="empty-actions">
        <button
          type="button"
          id="btn-open-retry"
          className="btn btn-primary"
          onClick={() => window.location.reload()}
        >
          <RotateCcw size={15} />
          Try Again
        </button>
        {damaged && (
          <>
            <button
              type="button"
              id="btn-download-damaged"
              className="btn btn-secondary"
              onClick={onDownloadDamaged}
            >
              <HardDriveDownload size={15} />
              Download the File
            </button>
            {!confirmNew && (
              <button
                type="button"
                id="btn-start-new"
                className="btn btn-ghost"
                onClick={() => setConfirmNew(true)}
              >
                Start a New Notebook
              </button>
            )}
          </>
        )}
      </div>
      {confirmNew && (
        <>
          <p className="empty-desc">
            You&apos;ll start with an empty notebook. The damaged file stays on this device, but
            Fieldnotes can&apos;t show it, so download it first.
          </p>
          <div className="empty-actions">
            <button
              type="button"
              id="btn-confirm-start-new"
              className="btn btn-danger"
              onClick={() => void handleStartNew()}
            >
              Start New
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmNew(false)}>
              Cancel
            </button>
          </div>
        </>
      )}
      {failed && (
        <div className="error-banner">
          That didn&apos;t work, and nothing was changed. Please try again.
        </div>
      )}
    </div>
  );
};
