import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  PIONEER_PRESETS,
  type ActiveTimerState,
  type NewTimeEntryInput,
  type PioneerRole,
  type PioneerSettings,
  type TimeEntry,
} from '../types/models';
import { ServicePlacesCard, type ServicePlacesCardProps } from './ServicePlacesCard';
import { formatShortDate, getTodayISO } from '../utils/date';
import {
  formatDurationMinutes,
  formatMonthLabel,
  formatMonthlyReportText,
  formatStopwatch,
  getMonthKey,
  getMonthlyGoalHours,
  shiftMonthKey,
} from '../utils/time';

interface ServiceTimeViewProps {
  selectedMonth: string;
  onSelectMonth: (monthKey: string) => void;
  entries: TimeEntry[];
  monthTotalMinutes: number;
  serviceYearLabel: string;
  serviceYearTotalMinutes: number;
  activeBibleStudies: number;
  pioneerSettings: PioneerSettings;
  onUpdatePioneerSettings: (settings: PioneerSettings) => void;
  activeTimer: ActiveTimerState;
  timerElapsedMs: number;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onUpdateTimerNote: (note: string) => void;
  onStopAndSaveTimer: () => void;
  onDiscardTimer: () => void;
  onAddTimeEntry: (input: NewTimeEntryInput) => void;
  onUpdateTimeEntry: (
    id: string,
    patch: Partial<Pick<TimeEntry, 'entry_date' | 'duration_minutes' | 'note'>>
  ) => void;
  onDeleteTimeEntry: (id: string) => void;
  servicePlaces: Omit<ServicePlacesCardProps, 'onNotify'>;
  onOpenSidebar: () => void;
  onNotify: (msg: string) => void;
}

const QUICK_ADD_PRESETS = [
  { label: '+30m', minutes: 30 },
  { label: '+1h', minutes: 60 },
  { label: '+1h 30m', minutes: 90 },
  { label: '+2h', minutes: 120 },
];

export const ServiceTimeView: React.FC<ServiceTimeViewProps> = ({
  selectedMonth,
  onSelectMonth,
  entries,
  monthTotalMinutes,
  serviceYearLabel,
  serviceYearTotalMinutes,
  activeBibleStudies,
  pioneerSettings,
  onUpdatePioneerSettings,
  activeTimer,
  timerElapsedMs,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onUpdateTimerNote,
  onStopAndSaveTimer,
  onDiscardTimer,
  onAddTimeEntry,
  onUpdateTimeEntry,
  onDeleteTimeEntry,
  servicePlaces,
  onOpenSidebar,
  onNotify,
}) => {
  // Manual Add Time form state
  const [entryDate, setEntryDate] = useState(getTodayISO());
  const [hoursInput, setHoursInput] = useState('1');
  const [minutesInput, setMinutesInput] = useState('0');
  const [manualNote, setManualNote] = useState('');

  // Inline edit state for existing time entries
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editHours, setEditHours] = useState('0');
  const [editMinutes, setEditMinutes] = useState('0');
  const [editNote, setEditNote] = useState('');

  const currentMonthKey = getMonthKey();
  const hasTimerActivity = activeTimer.running || timerElapsedMs > 0;
  const goalHours = getMonthlyGoalHours(pioneerSettings);
  const goalMinutes = goalHours ? goalHours * 60 : null;
  const monthPct = goalMinutes ? Math.min(100, Math.round((monthTotalMinutes / goalMinutes) * 100)) : 0;
  const remainingMinutes = goalMinutes ? Math.max(0, goalMinutes - monthTotalMinutes) : 0;

  const showServiceYear = pioneerSettings.role === 'regular_50';
  const serviceYearGoalMinutes = 600 * 60;
  const serviceYearPct = Math.min(
    100,
    Math.round((serviceYearTotalMinutes / serviceYearGoalMinutes) * 100)
  );

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const h = Math.max(0, Number.parseInt(hoursInput || '0', 10) || 0);
    const m = Math.max(0, Number.parseInt(minutesInput || '0', 10) || 0);
    const total = h * 60 + m;
    if (total <= 0) {
      onNotify('Enter at least 1 minute to add time');
      return;
    }
    onAddTimeEntry({
      entry_date: entryDate || getTodayISO(),
      duration_minutes: total,
      note: manualNote,
      source: 'manual',
    });
    setManualNote('');
  };

  const applyQuickPreset = (totalMinutes: number) => {
    setHoursInput(String(Math.floor(totalMinutes / 60)));
    setMinutesInput(String(totalMinutes % 60));
  };

  const startEdit = (entry: TimeEntry) => {
    setEditingId(entry.id);
    setEditDate(entry.entry_date);
    setEditHours(String(Math.floor(entry.duration_minutes / 60)));
    setEditMinutes(String(entry.duration_minutes % 60));
    setEditNote(entry.note);
  };

  const handleSaveEdit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const h = Math.max(0, Number.parseInt(editHours || '0', 10) || 0);
    const m = Math.max(0, Number.parseInt(editMinutes || '0', 10) || 0);
    const total = h * 60 + m;
    if (total <= 0) return;
    onUpdateTimeEntry(id, {
      entry_date: editDate || getTodayISO(),
      duration_minutes: total,
      note: editNote,
    });
    setEditingId(null);
  };

  const handleCopyReport = async () => {
    const text = formatMonthlyReportText(
      selectedMonth,
      monthTotalMinutes,
      activeBibleStudies,
      goalHours
    );
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement('textarea');
        el.value = text;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      onNotify('Monthly report copied to clipboard');
    } catch {
      onNotify('Could not copy report');
    }
  };

  return (
    <main className="detail-pane service-time-pane" aria-label="Service time and pioneer tracker">
      <div className="detail-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <button
            type="button"
            className="btn-icon mobile-only"
            onClick={onOpenSidebar}
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <span
            style={{
              fontWeight: 600,
              fontSize: '0.96rem',
              color: 'var(--text-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
            }}
          >
            <Timer size={16} style={{ color: 'var(--accent)' }} />
            Service Time
          </span>
        </div>

        <button
          type="button"
          id="btn-copy-monthly-report"
          className="btn btn-secondary btn-sm"
          onClick={() => void handleCopyReport()}
        >
          <Copy size={13} />
          Copy Report
        </button>
      </div>

      <div className="detail-scroll">
        <div className="detail-container">
          {/* 1. Live Service Timer Card */}
          <section className="timer-card" aria-label="Live service timer">
            <div className="timer-card-header">
              <div className="timer-status-row">
                <span
                  className={`timer-status-dot ${
                    activeTimer.running ? 'running' : hasTimerActivity ? 'paused' : ''
                  }`}
                />
                <span className="section-heading" style={{ margin: 0 }}>
                  {activeTimer.running
                    ? 'In Service — Timer Running'
                    : hasTimerActivity
                      ? 'Timer Paused'
                      : 'Service Timer'}
                </span>
              </div>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Keeps running if phone locks
              </span>
            </div>

            <div className="timer-display" aria-live="off">
              {formatStopwatch(timerElapsedMs)}
            </div>

            <input
              type="text"
              className="input"
              placeholder="Optional session note (e.g. Morning group, Door-to-door, Cart)…"
              value={activeTimer.note}
              onChange={(e) => onUpdateTimerNote(e.target.value)}
              aria-label="Timer session note"
            />

            <div className="timer-controls">
              {!hasTimerActivity ? (
                <button
                  type="button"
                  id="btn-start-timer"
                  className="btn btn-primary timer-main-btn"
                  onClick={onStartTimer}
                >
                  <Play size={16} />
                  Start Service Timer
                </button>
              ) : (
                <>
                  {activeTimer.running ? (
                    <button
                      type="button"
                      id="btn-pause-timer"
                      className="btn btn-secondary timer-main-btn"
                      onClick={onPauseTimer}
                    >
                      <Pause size={15} />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      id="btn-resume-timer"
                      className="btn btn-secondary timer-main-btn"
                      onClick={onResumeTimer}
                    >
                      <Play size={15} />
                      Resume
                    </button>
                  )}
                  <button
                    type="button"
                    id="btn-stop-save-timer"
                    className="btn btn-primary timer-main-btn"
                    onClick={onStopAndSaveTimer}
                  >
                    <Square size={14} />
                    Stop &amp; Save
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={onDiscardTimer}
                    title="Discard and reset timer"
                    aria-label="Discard timer"
                  >
                    <RotateCcw size={15} />
                  </button>
                </>
              )}
            </div>
          </section>

          {/* 2. Monthly Summary & Pioneer Goal Tracker */}
          <section className="pioneer-summary-card" aria-label="Monthly time summary">
            <div className="month-nav-row">
              <div className="month-nav-controls">
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => onSelectMonth(shiftMonthKey(selectedMonth, -1))}
                  aria-label="Previous month"
                >
                  <ChevronLeft size={17} />
                </button>
                <h2 className="month-heading">{formatMonthLabel(selectedMonth)}</h2>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => onSelectMonth(shiftMonthKey(selectedMonth, 1))}
                  aria-label="Next month"
                >
                  <ChevronRight size={17} />
                </button>
                {selectedMonth !== currentMonthKey && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onSelectMonth(currentMonthKey)}
                  >
                    This Month
                  </button>
                )}
              </div>

              <div className="pioneer-role-controls">
                <select
                  id="select-pioneer-role"
                  className="study-select"
                  value={pioneerSettings.role}
                  onChange={(e) =>
                    onUpdatePioneerSettings({
                      ...pioneerSettings,
                      role: e.target.value as PioneerRole,
                    })
                  }
                  aria-label="Pioneer goal preset"
                >
                  {(Object.keys(PIONEER_PRESETS) as PioneerRole[]).map((role) => (
                    <option key={role} value={role}>
                      {PIONEER_PRESETS[role].label}
                    </option>
                  ))}
                </select>
                {pioneerSettings.role === 'custom' && (
                  <input
                    type="number"
                    min={1}
                    max={250}
                    className="input"
                    style={{ width: '82px', padding: '5px 8px' }}
                    value={pioneerSettings.custom_goal_hours}
                    onChange={(e) =>
                      onUpdatePioneerSettings({
                        ...pioneerSettings,
                        custom_goal_hours: Math.max(1, Number.parseInt(e.target.value || '1', 10) || 1),
                      })
                    }
                    aria-label="Custom monthly goal hours"
                  />
                )}
              </div>
            </div>

            <div className="pioneer-metrics-row">
              <div>
                <div className="pioneer-big-total">{formatDurationMinutes(monthTotalMinutes)}</div>
                <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  {goalHours
                    ? remainingMinutes === 0
                      ? `Monthly goal of ${goalHours}h reached!`
                      : `${formatDurationMinutes(remainingMinutes)} remaining to reach ${goalHours}h`
                    : `${entries.length} ${entries.length === 1 ? 'session' : 'sessions'} logged · ${activeBibleStudies} active ${activeBibleStudies === 1 ? 'Bible study' : 'Bible studies'}`}
                </div>
              </div>
              {goalHours && (
                <div style={{ textAlign: 'right' }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '1.1rem',
                      fontWeight: 600,
                      color: 'var(--status-study)',
                    }}
                  >
                    {monthPct}%
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                    of {goalHours}h goal
                  </div>
                </div>
              )}
            </div>

            {goalHours && (
              <div
                className="progress-track"
                role="progressbar"
                aria-valuenow={monthPct}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="progress-fill" style={{ width: `${monthPct}%` }} />
              </div>
            )}

            {showServiceYear && (
              <div className="service-year-strip">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '12.5px',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>
                    Service Year ({serviceYearLabel}):{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {formatDurationMinutes(serviceYearTotalMinutes)}
                    </strong>{' '}
                    / 600h
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{serviceYearPct}%</span>
                </div>
                <div className="progress-track" style={{ height: '5px' }}>
                  <div className="progress-fill" style={{ width: `${serviceYearPct}%` }} />
                </div>
              </div>
            )}
          </section>

          {/* 3. Quick Add Time Card */}
          <section className="transfer-card" aria-label="Add time manually">
            <div className="section-header" style={{ marginBottom: '2px' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '7px' }}>
                <Plus size={15} style={{ color: 'var(--accent)' }} />
                Add Time
              </h3>
              <div className="quick-chips">
                {QUICK_ADD_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="quick-chip"
                    onClick={() => applyQuickPreset(p.minutes)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleManualSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="time-input-grid">
                <label className="field-group">
                  <span className="field-label">Hours</span>
                  <input
                    id="input-add-hours"
                    type="number"
                    min={0}
                    max={24}
                    className="input"
                    value={hoursInput}
                    onChange={(e) => setHoursInput(e.target.value)}
                  />
                </label>

                <label className="field-group">
                  <span className="field-label">Minutes</span>
                  <input
                    id="input-add-minutes"
                    type="number"
                    min={0}
                    max={59}
                    className="input"
                    value={minutesInput}
                    onChange={(e) => setMinutesInput(e.target.value)}
                  />
                </label>

                <label className="field-group">
                  <span className="field-label">Date</span>
                  <input
                    id="input-add-date"
                    type="date"
                    className="input"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                  />
                </label>
              </div>

              <div className="inline-row">
                <input
                  id="input-add-note"
                  type="text"
                  className="input"
                  placeholder="Optional note (e.g. Bible study, Cart witnessing, Informal)…"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                />
                <button type="submit" id="btn-submit-add-time" className="btn btn-primary">
                  <Plus size={14} />
                  Add Time
                </button>
              </div>
            </form>
          </section>

          {/* 4. Saved Places */}
          <ServicePlacesCard {...servicePlaces} onNotify={onNotify} />

          {/* 5. Monthly Session Log */}
          <section aria-label="Logged time entries">
            <div className="section-header">
              <h2 className="section-heading">
                <Clock size={13} /> {formatMonthLabel(selectedMonth)} Log ({entries.length})
              </h2>
            </div>

            {entries.length === 0 ? (
              <div
                style={{
                  padding: '24px 16px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px dashed var(--border-strong)',
                  textAlign: 'center',
                  color: 'var(--text-muted)',
                  fontSize: '13.5px',
                }}
              >
                No time logged for {formatMonthLabel(selectedMonth)} yet. Start the service timer
                above or add time manually.
              </div>
            ) : (
              <div className="visit-timeline">
                {entries.map((entry) =>
                  editingId === entry.id ? (
                    <form
                      key={entry.id}
                      className="visit-composer"
                      style={{ marginBottom: 0 }}
                      onSubmit={(e) => handleSaveEdit(e, entry.id)}
                    >
                      <div className="time-input-grid">
                        <label className="field-group">
                          <span className="field-label">Hours</span>
                          <input
                            type="number"
                            min={0}
                            max={24}
                            className="input"
                            value={editHours}
                            onChange={(e) => setEditHours(e.target.value)}
                          />
                        </label>
                        <label className="field-group">
                          <span className="field-label">Minutes</span>
                          <input
                            type="number"
                            min={0}
                            max={59}
                            className="input"
                            value={editMinutes}
                            onChange={(e) => setEditMinutes(e.target.value)}
                          />
                        </label>
                        <label className="field-group">
                          <span className="field-label">Date</span>
                          <input
                            type="date"
                            className="input"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            required
                          />
                        </label>
                      </div>
                      <input
                        type="text"
                        className="input"
                        placeholder="Note…"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                      />
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setEditingId(null)}
                        >
                          Cancel
                        </button>
                        <button type="submit" className="btn btn-primary btn-sm">
                          Save Changes
                        </button>
                      </div>
                    </form>
                  ) : (
                    <article key={entry.id} className="time-entry-row">
                      <div className="time-entry-left">
                        <span className="time-entry-duration">
                          {formatDurationMinutes(entry.duration_minutes)}
                        </span>
                        <div className="time-entry-meta">
                          <span className="time-entry-date">
                            <Calendar size={12} /> {formatShortDate(entry.entry_date)}
                          </span>
                          <span className="outcome-pill">
                            {entry.source === 'timer' ? 'Timer' : 'Manual'}
                          </span>
                          {entry.note && <span className="time-entry-note">{entry.note}</span>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => startEdit(entry)}
                          title="Edit time entry"
                          aria-label="Edit time entry"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => onDeleteTimeEntry(entry.id)}
                          title="Delete time entry"
                          aria-label="Delete time entry"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};
