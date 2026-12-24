import { PIONEER_PRESETS, type ActiveTimerState, type PioneerSettings } from '../types/models';

export function getMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return getMonthKey(d);
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function formatDurationMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatStopwatch(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function computeElapsedMs(timer: ActiveTimerState, nowMs: number = Date.now()): number {
  const base = Math.max(0, timer.accumulated_ms || 0);
  if (timer.running && timer.started_at_ms !== null) {
    return base + Math.max(0, nowMs - timer.started_at_ms);
  }
  return base;
}

export function getMonthlyGoalHours(settings: PioneerSettings): number | null {
  if (settings.role === 'custom') {
    return settings.custom_goal_hours > 0 ? settings.custom_goal_hours : null;
  }
  return PIONEER_PRESETS[settings.role]?.monthlyHours ?? null;
}

/**
 * Jehovah's Witnesses service year runs September 1 through August 31.
 */
export function getServiceYearRange(monthKey: string): {
  startDate: string;
  endDate: string;
  label: string;
} {
  const [year, month] = monthKey.split('-').map(Number);
  const startYear = month >= 9 ? year : year - 1;
  const endYear = startYear + 1;
  return {
    startDate: `${startYear}-09-01`,
    endDate: `${endYear}-08-31`,
    label: `Sep ${startYear} – Aug ${endYear}`,
  };
}

export function formatMonthlyReportText(
  monthKey: string,
  totalMinutes: number,
  activeBibleStudies: number,
  goalHours: number | null
): string {
  const monthLabel = formatMonthLabel(monthKey);
  const lines = [
    `${monthLabel} — Field Service Report`,
    `Hours: ${formatDurationMinutes(totalMinutes)}`,
    `Bible Studies: ${activeBibleStudies}`,
  ];
  if (goalHours && goalHours > 0) {
    const pct = Math.round((totalMinutes / (goalHours * 60)) * 100);
    lines.push(`Monthly Goal: ${goalHours}h (${pct}%)`);
  }
  return lines.join('\n');
}
