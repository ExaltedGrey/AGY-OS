import path from 'node:path';
import initSqlJs from 'sql.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDaysISO, getTodayISO } from '../../utils/date';
import { FieldnotesRepository } from '../repository';
import { SQLiteClient } from '../sqliteClient';

describe('FieldnotesRepository (SQLite)', () => {
  let client: SQLiteClient;
  let repo: FieldnotesRepository;

  beforeEach(async () => {
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    client = new SQLiteClient();
    client.initWithDatabase(SQL);
    repo = new FieldnotesRepository(client);
  });

  it('creates, updates, and deletes contacts with cascade visit deletion', () => {
    const created = repo.createContact({
      name: 'David Chen',
      status: 'return_visit',
      territory: 'Oak Park',
      address: '92 Maplewood Ave',
      next_visit_date: getTodayISO(),
      notes: 'Interested in resurrection hope #hope #oak-park',
    });

    repo.addVisit({
      contact_id: created.id,
      visit_date: getTodayISO(),
      outcome: 'spoke',
      scriptures: 'John 5:28, 29',
      publication_placed: 'Enjoy Life Forever! Brochure',
      next_question: 'How does the Bible comfort those who grieve?',
      notes: 'Warm conversation.',
    });

    const list = repo.listContacts();
    expect(list).toHaveLength(1);
    expect(list[0].visit_count).toBe(1);
    expect(list[0].last_scriptures).toBe('John 5:28, 29');
    expect(repo.countDueFollowUps()).toBe(1);

    repo.updateContact(created.id, { status: 'bible_study', lesson_progress: 2 });
    expect(repo.getContactById(created.id)?.status).toBe('bible_study');

    repo.deleteContact(created.id);
    expect(repo.listContacts()).toHaveLength(0);
    expect(repo.listVisitsForContact(created.id)).toHaveLength(0);
  });

  it('resolves [[wikilinks]] backlinks, #tags, territories, and unified search', () => {
    const maria = repo.createContact({
      name: 'Maria Santos',
      status: 'bible_study',
      territory: 'Northside',
      notes: 'Lives with [[Carlos Santos]] #family #study',
    });

    const carlos = repo.createContact({
      name: 'Carlos Santos',
      status: 'return_visit',
      territory: 'Northside',
      notes: 'Husband of [[Maria Santos]] #science',
      next_visit_date: addDaysISO(5),
    });

    repo.addVisit({
      contact_id: carlos.id,
      visit_date: getTodayISO(),
      outcome: 'spoke',
      scriptures: 'Heb 3:4',
      publication_placed: '',
      next_question: 'Was life designed?',
      notes: '',
    });

    const backlinksToMaria = repo.getBacklinks(maria.id, maria.name);
    expect(backlinksToMaria).toHaveLength(1);
    expect(backlinksToMaria[0].contact_name).toBe('Carlos Santos');

    expect(repo.listTerritories()).toEqual([{ territory: 'Northside', count: 2 }]);
    expect(repo.listTags().map((t) => t.tag)).toContain('science');
    expect(repo.getContactIdsWithTag('family').has(maria.id)).toBe(true);

    // Search matches visit scripture even when not in contact notes
    const searchHits = repo.searchContactIds('Heb 3:4');
    expect(searchHits.has(carlos.id)).toBe(true);
    expect(searchHits.has(maria.id)).toBe(false);
  });

  it('round-trips binary SQLite export and import cleanly', async () => {
    repo.createContact({
      name: 'Elena Rostova',
      status: 'return_visit',
      territory: 'West End',
      gps_lat: 34.052235,
      gps_lng: -118.243683,
      notes: 'Prefers evening visits #evening',
    });

    const binary = client.exportBinary();
    expect(binary.byteLength).toBeGreaterThan(0);

    // Import into a brand new client instance
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const freshClient = new SQLiteClient();
    freshClient.initWithDatabase(SQL);
    await freshClient.importBinary(binary);

    const freshRepo = new FieldnotesRepository(freshClient);
    const contacts = freshRepo.listContacts();
    expect(contacts).toHaveLength(1);
    expect(contacts[0].name).toBe('Elena Rostova');
    expect(contacts[0].territory).toBe('West End');
    expect(contacts[0].gps_lat).toBe(34.052235);
    expect(contacts[0].gps_lng).toBe(-118.243683);
  });

  it('tracks visited_date, edits visits, and finds [[wikilink]] backlinks in visit notes', () => {
    const maria = repo.createContact({ name: 'Maria Santos', status: 'bible_study' });
    const carlos = repo.createContact({
      name: 'Carlos Santos',
      status: 'return_visit',
      visited_date: '2026-11-10',
    });

    const visit = repo.addVisit({
      contact_id: carlos.id,
      visit_date: '2026-11-24',
      outcome: 'spoke',
      scriptures: 'Heb 3:4',
      publication_placed: '',
      next_question: 'Was life designed?',
      notes: 'Chatted while [[Maria Santos]] was cooking.',
    });

    expect(repo.getContactById(carlos.id)?.visited_date).toBe('2026-11-24');
    expect(repo.getBacklinks(maria.id, maria.name)).toHaveLength(1);

    repo.updateVisit(visit.id, { notes: 'Updated note mentioning [[Maria Santos]] #science' });
    expect(repo.listVisitsForContact(carlos.id)[0].notes).toContain('Updated note');
  });

  it('persists time entries, monthly/service-year totals, pioneer goals, and active timer across SQLite round-trips', async () => {
    const first = repo.addTimeEntry({
      entry_date: '2026-12-05',
      duration_minutes: 120,
      note: 'Morning group',
      source: 'timer',
    });
    repo.addTimeEntry({
      entry_date: '2026-12-12',
      duration_minutes: 90,
      note: 'Bible studies',
      source: 'manual',
    });
    repo.addTimeEntry({
      entry_date: '2026-10-15',
      duration_minutes: 180,
      note: 'Earlier in service year',
      source: 'manual',
    });

    expect(repo.getMonthTotalMinutes('2026-12')).toBe(210);
    expect(repo.getRangeTotalMinutes('2026-09-01', '2027-08-31')).toBe(390);
    expect(repo.listTimeEntriesForMonth('2026-12')).toHaveLength(2);

    repo.updateTimeEntry(first.id, { duration_minutes: 150, note: 'Updated morning group' });
    expect(repo.getMonthTotalMinutes('2026-12')).toBe(240);

    repo.savePioneerSettings({ role: 'regular_50', custom_goal_hours: 50 });
    repo.saveActiveTimer({
      running: true,
      started_at_ms: 1700000000000,
      accumulated_ms: 60000,
      note: 'Cart witnessing',
    });

    // Verify binary SQLite export/import retains all time & pioneer data
    const binary = client.exportBinary();
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const freshClient = new SQLiteClient();
    freshClient.initWithDatabase(SQL);
    await freshClient.importBinary(binary);

    const freshRepo = new FieldnotesRepository(freshClient);
    expect(freshRepo.getMonthTotalMinutes('2026-12')).toBe(240);
    expect(freshRepo.getPioneerSettings()).toEqual({ role: 'regular_50', custom_goal_hours: 50 });
    expect(freshRepo.getActiveTimer()).toEqual({
      running: true,
      started_at_ms: 1700000000000,
      accumulated_ms: 60000,
      note: 'Cart witnessing',
    });

    freshRepo.deleteTimeEntry(first.id);
    expect(freshRepo.getMonthTotalMinutes('2026-12')).toBe(90);
  });

  it('persists custom theme & photo skin across SQLite round-trips and deletes wallpaper cleanly', async () => {
    const sampleDataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    repo.saveCustomTheme({
      accentPreset: 'photo',
      customAccentHex: '#335577',
      photoAccentHex: '#4a6b5d',
      wallpaperDataUrl: sampleDataUrl,
      surfaceOpacity: 76,
      wallpaperBlur: 10,
    });

    const binary = client.exportBinary();
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const freshClient = new SQLiteClient();
    freshClient.initWithDatabase(SQL);
    await freshClient.importBinary(binary);

    const freshRepo = new FieldnotesRepository(freshClient);
    expect(freshRepo.getCustomTheme()).toEqual({
      accentPreset: 'photo',
      customAccentHex: '#335577',
      photoAccentHex: '#4a6b5d',
      wallpaperDataUrl: sampleDataUrl,
      surfaceOpacity: 76,
      wallpaperBlur: 10,
    });

    freshRepo.saveCustomTheme({
      ...freshRepo.getCustomTheme(),
      wallpaperDataUrl: null,
      photoAccentHex: null,
      accentPreset: 'sage',
    });
    expect(freshRepo.getCustomTheme().wallpaperDataUrl).toBeNull();
    expect(freshRepo.getMeta('custom_theme_wallpaper')).toBeNull();
  });

  it('saves, edits, and removes service places without touching the timer or time entries', () => {
    const timer = { running: true, started_at_ms: 1_700_000_000_000, accumulated_ms: 5000, note: 'Cart' };
    repo.saveActiveTimer(timer);
    repo.addTimeEntry({ entry_date: '2026-10-03', duration_minutes: 90, note: '', source: 'manual' });
    expect(repo.getServicePlaces()).toEqual([]);
    expect(repo.getPlaceSettings()).toEqual({ ask_on_arrival: true, auto_start: false });

    const place = repo.addServicePlace({ name: '  Sample  Hall ', lat: 10, lng: -40, radius_m: 150 });
    expect(place.name).toBe('Sample Hall');
    repo.updateServicePlace(place.id, { name: 'Sample Cart', lat: 11, lng: -41, radius_m: 250 });
    expect(repo.getServicePlaces()).toEqual([
      { ...place, name: 'Sample Cart', lat: 11, lng: -41, radius_m: 250 },
    ]);
    repo.savePlaceSettings({ ask_on_arrival: false, auto_start: true });
    expect(repo.getPlaceSettings()).toEqual({ ask_on_arrival: false, auto_start: true });
    repo.deleteServicePlace(place.id);
    expect(repo.getServicePlaces()).toEqual([]);

    expect(repo.getActiveTimer()).toEqual(timer);
    expect(repo.getMonthTotalMinutes('2026-10')).toBe(90);
  });
});
