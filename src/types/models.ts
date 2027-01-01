export type ContactStatus = 'return_visit' | 'bible_study' | 'not_at_home' | 'inactive';

export type VisitOutcome = 'spoke' | 'study_conducted' | 'not_at_home' | 'letter_or_call';

export type SortOption = 'due_first' | 'updated_desc' | 'name_asc' | 'territory_asc';

export type ThemeMode = 'light' | 'dark';

export interface Contact {
  id: string;
  name: string;
  status: ContactStatus;
  address: string;
  apartment: string;
  gps_lat: number | null;
  gps_lng: number | null;
  territory: string;
  best_time: string;
  language: string;
  phone: string;
  publication: string;
  current_lesson: string;
  lesson_progress: number;
  lesson_total: number;
  visited_date: string | null;
  next_visit_date: string | null;
  notes: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContactSummary extends Contact {
  visit_count: number;
  last_visit_date: string | null;
  last_scriptures: string;
  last_next_question: string;
}

export interface Visit {
  id: string;
  contact_id: string;
  visit_date: string;
  outcome: VisitOutcome;
  scriptures: string;
  publication_placed: string;
  next_question: string;
  notes: string;
  created_at: string;
}

export interface NewVisitInput {
  contact_id: string;
  visit_date: string;
  outcome: VisitOutcome;
  scriptures: string;
  publication_placed: string;
  next_question: string;
  notes: string;
}

export interface SmartFilter {
  type: 'all' | 'due' | 'status' | 'territory' | 'tag';
  value?: string;
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface TerritoryCount {
  territory: string;
  count: number;
}

export interface BacklinkItem {
  contact_id: string;
  contact_name: string;
  status: ContactStatus;
  snippet: string;
}

export interface BackupMeta {
  last_backup_at: string | null;
  last_modified_at: string | null;
  has_unsaved_changes_since_backup: boolean;
  db_size_bytes: number;
  contact_count: number;
  visit_count: number;
}

export interface PublicationPreset {
  name: string;
  totalLessons: number;
  lessonPrefix: string;
}

export const PUBLICATION_PRESETS: PublicationPreset[] = [
  { name: 'Enjoy Life Forever! (Book)', totalLessons: 60, lessonPrefix: 'Lesson' },
  { name: 'Enjoy Life Forever! (Brochure)', totalLessons: 3, lessonPrefix: 'Lesson' },
  { name: 'Listen to God and Live Forever', totalLessons: 16, lessonPrefix: 'Section' },
  { name: 'Good News From God!', totalLessons: 15, lessonPrefix: 'Lesson' },
  { name: 'Custom Study', totalLessons: 12, lessonPrefix: 'Part' },
];

export const STATUS_META: Record<
  ContactStatus,
  { label: string; shortLabel: string; colorVar: string }
> = {
  bible_study: {
    label: 'Bible Study',
    shortLabel: 'Study',
    colorVar: 'var(--status-study)',
  },
  return_visit: {
    label: 'Return Visit',
    shortLabel: 'RV',
    colorVar: 'var(--status-rv)',
  },
  not_at_home: {
    label: 'Not at Home',
    shortLabel: 'NAH',
    colorVar: 'var(--status-nah)',
  },
  inactive: {
    label: 'Archive',
    shortLabel: 'Archived',
    colorVar: 'var(--status-inactive)',
  },
};

export const OUTCOME_META: Record<VisitOutcome, { label: string; shortLabel: string }> = {
  study_conducted: { label: 'Bible Study Conducted', shortLabel: 'Study' },
  spoke: { label: 'Return Visit — Spoke', shortLabel: 'Spoke' },
  not_at_home: { label: 'Not at Home', shortLabel: 'Not at Home' },
  letter_or_call: { label: 'Phone / Letter / Message', shortLabel: 'Call / Msg' },
};

export type TimeEntrySource = 'timer' | 'manual';

export interface TimeEntry {
  id: string;
  entry_date: string; // 'YYYY-MM-DD'
  duration_minutes: number;
  note: string;
  source: TimeEntrySource;
  created_at: string;
}

export interface NewTimeEntryInput {
  entry_date: string;
  duration_minutes: number;
  note: string;
  source: TimeEntrySource;
}

export type PioneerRole = 'none' | 'aux_15' | 'aux_30' | 'regular_50' | 'custom';

export interface PioneerSettings {
  role: PioneerRole;
  custom_goal_hours: number;
}

export interface ActiveTimerState {
  running: boolean;
  started_at_ms: number | null;
  accumulated_ms: number;
  note: string;
}

export const PIONEER_PRESETS: Record<
  PioneerRole,
  { label: string; monthlyHours: number | null; serviceYearHours: number | null }
> = {
  none: { label: 'Publisher (No Monthly Goal)', monthlyHours: null, serviceYearHours: null },
  aux_15: { label: 'Auxiliary Pioneer (15 hrs)', monthlyHours: 15, serviceYearHours: null },
  aux_30: { label: 'Auxiliary Pioneer (30 hrs)', monthlyHours: 30, serviceYearHours: null },
  regular_50: { label: 'Regular Pioneer (50 hrs)', monthlyHours: 50, serviceYearHours: 600 },
  custom: { label: 'Custom Monthly Goal', monthlyHours: null, serviceYearHours: null },
};

export type AccentPresetId =
  | 'sage'
  | 'ocean'
  | 'terracotta'
  | 'olive'
  | 'rose'
  | 'slate'
  | 'photo'
  | 'custom';

export interface CustomThemeSettings {
  accentPreset: AccentPresetId;
  customAccentHex: string;
  photoAccentHex: string | null;
  wallpaperDataUrl: string | null;
  surfaceOpacity: number; // 55..95 (%)
  wallpaperBlur: number; // 0..24 (px)
}

export const ACCENT_PRESETS: Array<{
  id: Exclude<AccentPresetId, 'photo' | 'custom'>;
  label: string;
  hex: string;
}> = [
  { id: 'sage', label: 'Forest Sage', hex: '#2c4a3e' },
  { id: 'ocean', label: 'Ocean Slate', hex: '#2b5876' },
  { id: 'terracotta', label: 'Terracotta', hex: '#b05d33' },
  { id: 'olive', label: 'Olive Moss', hex: '#4f6234' },
  { id: 'rose', label: 'Dusty Rose', hex: '#964b5c' },
  { id: 'slate', label: 'Deep Slate', hex: '#3e4c59' },
];



// ---- Saved service places (arrival prompt) ----

export interface ServicePlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
  created_at: string;
}

export interface ServicePlaceInput {
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
}

export interface PlaceSettings {
  ask_on_arrival: boolean;
  auto_start: boolean;
}

export const DEFAULT_PLACE_SETTINGS: PlaceSettings = {
  ask_on_arrival: true,
  auto_start: false,
};

export const DEFAULT_PLACE_RADIUS_M = 150;

export const PLACE_RADIUS_OPTIONS: Array<{ meters: number; label: string }> = [
  { meters: 100, label: 'Very close (about 330 ft)' },
  { meters: 150, label: 'Nearby (about 500 ft)' },
  { meters: 250, label: 'Wider (about 800 ft)' },
  { meters: 400, label: 'Big area (about ¼ mile)' },
];
