import { describe, expect, it } from 'vitest';
import {
  computeElapsedMs,
  formatDurationMinutes,
  formatMonthlyReportText,
  formatStopwatch,
  getMonthlyGoalHours,
  getServiceYearRange,
  shiftMonthKey,
} from '../time';

describe('time utilities', () => {
  it('formats durations cleanly for minutes, whole hours, and mixed hours/minutes', () => {
    expect(formatDurationMinutes(0)).toBe('0m');
    expect(formatDurationMinutes(45)).toBe('45m');
    expect(formatDurationMinutes(60)).toBe('1h');
    expect(formatDurationMinutes(135)).toBe('2h 15m');
  });

  it('formats stopwatch milliseconds as HH:MM:SS', () => {
    expect(formatStopwatch(0)).toBe('00:00:00');
    expect(formatStopwatch(65_000)).toBe('00:01:05');
    expect(formatStopwatch((2 * 3600 + 5 * 60 + 9) * 1000)).toBe('02:05:09');
  });

  it('computes elapsed timer milliseconds accurately for running and paused timers', () => {
    const running = {
      running: true,
      started_at_ms: 1_000_000,
      accumulated_ms: 30_000,
      note: 'Morning group',
    };
    expect(computeElapsedMs(running, 1_060_000)).toBe(90_000);

    const paused = {
      running: false,
      started_at_ms: null,
      accumulated_ms: 90_000,
      note: '',
    };
    expect(computeElapsedMs(paused, 2_000_000)).toBe(90_000);
  });

  it('shifts month keys cleanly across year boundaries', () => {
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
  });

  it('computes Sep–Aug service year ranges accurately', () => {
    expect(getServiceYearRange('2026-12')).toEqual({
      startDate: '2026-09-01',
      endDate: '2027-08-31',
      label: 'Sep 2026 – Aug 2027',
    });
    expect(getServiceYearRange('2026-08')).toEqual({
      startDate: '2025-09-01',
      endDate: '2026-08-31',
      label: 'Sep 2025 – Aug 2026',
    });
  });

  it('resolves pioneer goals and formats monthly report text', () => {
    expect(getMonthlyGoalHours({ role: 'regular_50', custom_goal_hours: 40 })).toBe(50);
    expect(getMonthlyGoalHours({ role: 'aux_30', custom_goal_hours: 40 })).toBe(30);
    expect(getMonthlyGoalHours({ role: 'custom', custom_goal_hours: 40 })).toBe(40);
    expect(getMonthlyGoalHours({ role: 'none', custom_goal_hours: 40 })).toBeNull();

    const report = formatMonthlyReportText('2026-12', 3030, 2, 50);
    expect(report).toContain('December 2026 — Field Service Report');
    expect(report).toContain('Hours: 50h 30m');
    expect(report).toContain('Bible Studies: 2');
    expect(report).toContain('Monthly Goal: 50h (101%)');
  });
});
