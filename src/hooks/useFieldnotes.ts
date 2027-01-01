import { useCallback, useEffect, useMemo, useState } from 'react';
import { repository } from '../db/repository';
import { seedSampleMinistryData } from '../db/seedData';
import { NotebookOpenError, sqliteClient } from '../db/sqliteClient';
import { DB_REVISION_KEY } from '../db/storage';
import type {
  ActiveTimerState,
  BacklinkItem,
  BackupMeta,
  Contact,
  ContactStatus,
  ContactSummary,
  CustomThemeSettings,
  NewTimeEntryInput,
  NewVisitInput,
  PioneerSettings,
  PlaceSettings,
  ServicePlace,
  ServicePlaceInput,
  SmartFilter,
  SortOption,
  TagCount,
  TerritoryCount,
  ThemeMode,
  TimeEntry,
  Visit,
} from '../types/models';
import { DEFAULT_PLACE_SETTINGS } from '../types/models';
import { getTodayISO } from '../utils/date';
import { clearPlaceMemory } from '../utils/servicePlaces';
import { exportObsidianZip } from '../utils/markdown';
import { applyCustomThemeToDocument, DEFAULT_CUSTOM_THEME } from '../utils/themeSkin';
import {
  computeElapsedMs,
  formatDurationMinutes,
  getMonthKey,
  getServiceYearRange,
} from '../utils/time';
import { decryptVault, encryptVault, isEncryptedVaultBytes } from '../utils/vaultCrypto';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useFieldnotes() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<Error | null>(null);
  const [version, setVersion] = useState(0);

  const [contacts, setContacts] = useState<ContactSummary[]>([]);
  const [territories, setTerritories] = useState<TerritoryCount[]>([]);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [backupMeta, setBackupMeta] = useState<BackupMeta>({
    last_backup_at: null,
    last_modified_at: null,
    has_unsaved_changes_since_backup: false,
    db_size_bytes: 0,
    contact_count: 0,
    visit_count: 0,
  });

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getMonthKey());
  const [pioneerSettings, setPioneerSettings] = useState<PioneerSettings>({
    role: 'none',
    custom_goal_hours: 50,
  });
  const [activeTimer, setActiveTimer] = useState<ActiveTimerState>({
    running: false,
    started_at_ms: null,
    accumulated_ms: 0,
    note: '',
  });
  const [servicePlaces, setServicePlaces] = useState<ServicePlace[]>([]);
  const [placeSettings, setPlaceSettings] = useState<PlaceSettings>(DEFAULT_PLACE_SETTINGS);
  const [customTheme, setCustomTheme] = useState<CustomThemeSettings>(DEFAULT_CUSTOM_THEME);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [filter, setFilter] = useState<SmartFilter>({ type: 'all' });
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('due_first');
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('fieldnotes_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage access errors in sandboxed/file:// contexts
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem('fieldnotes_theme', theme);
    } catch {
      // Ignore storage access errors
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#161716' : '#FAF8F5');
    }
  }, [theme]);

  useEffect(() => {
    applyCustomThemeToDocument(customTheme, theme);
  }, [customTheme, theme]);

  // Tick every second only while the live service timer is running
  useEffect(() => {
    if (!activeTimer.running) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeTimer.running]);

  const refreshAll = useCallback(() => {
    const all = repository.listContacts();
    setContacts(all);
    setTerritories(repository.listTerritories());
    setTags(repository.listTags());
    setDueCount(repository.countDueFollowUps());
    setBackupMeta(repository.getBackupMeta());
    setPioneerSettings(repository.getPioneerSettings());
    setActiveTimer(repository.getActiveTimer());
    setServicePlaces((prev) => {
      // Keep the same array when nothing changed, so edits elsewhere don't trigger location checks
      const next = repository.getServicePlaces();
      return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
    });
    setPlaceSettings(repository.getPlaceSettings());
    setCustomTheme(repository.getCustomTheme());
    setVersion((v) => v + 1);
    setSelectedContactId((prev) => {
      if (prev && all.some((c) => c.id === prev)) return prev;
      return all[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const wasmUrl = `${import.meta.env.BASE_URL}sql-wasm.wasm`;
    sqliteClient
      .init(wasmUrl)
      .then(() => {
        if (cancelled) return;
        refreshAll();
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setInitError(err instanceof Error ? err : new Error('Failed to initialize SQLite.'));
      });
    return () => {
      cancelled = true;
    };
  }, [refreshAll]);

  const damagedFile = initError instanceof NotebookOpenError ? initError.damagedFile : null;

  const downloadDamagedFile = useCallback(() => {
    if (!damagedFile) return;
    triggerDownload(
      new Blob([damagedFile.slice().buffer as ArrayBuffer], { type: 'application/x-sqlite3' }),
      `fieldnotes-recovery-${getTodayISO()}.sqlite`
    );
  }, [damagedFile]);

  const startNewNotebook = useCallback(async () => {
    await sqliteClient.setAsideDamagedNotebook();
    window.location.reload();
  }, []);

  // Keep this window in step with any other open window of the app (e.g. a tab and the installed app)
  const syncFromOtherWindow = useCallback(async () => {
    if (await sqliteClient.reloadIfChangedElsewhere()) refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!ready) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') void syncFromOtherWindow();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_REVISION_KEY) void syncFromOtherWindow();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('storage', onStorage);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('storage', onStorage);
    };
  }, [ready, syncFromOtherWindow]);

  const filteredContacts = useMemo(() => {
    if (!ready) return [];
    const today = getTodayISO();
    let list = [...contacts];

    if (filter.type === 'due') {
      list = list.filter(
        (c) => c.status !== 'inactive' && c.next_visit_date !== null && c.next_visit_date <= today
      );
    } else if (filter.type === 'status' && filter.value) {
      list = list.filter((c) => c.status === filter.value);
    } else if (filter.type === 'territory' && filter.value) {
      const target = filter.value.toLowerCase();
      list = list.filter((c) => c.territory.trim().toLowerCase() === target);
    } else if (filter.type === 'tag' && filter.value) {
      const matchingIds = repository.getContactIdsWithTag(filter.value);
      list = list.filter((c) => matchingIds.has(c.id));
    }

    if (searchQuery.trim()) {
      const matchingIds = repository.searchContactIds(searchQuery);
      list = list.filter((c) => matchingIds.has(c.id));
    }

    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      if (sortBy === 'due_first') {
        const aDue = a.next_visit_date ?? '9999-12-31';
        const bDue = b.next_visit_date ?? '9999-12-31';
        if (aDue !== bDue) return aDue.localeCompare(bDue);
        return b.updated_at.localeCompare(a.updated_at);
      }
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'territory_asc') {
        const t = (a.territory || 'zzz').localeCompare(b.territory || 'zzz');
        return t !== 0 ? t : a.name.localeCompare(b.name);
      }
      return b.updated_at.localeCompare(a.updated_at);
    });

    return list;
  }, [contacts, filter, ready, searchQuery, sortBy]);

  const selectedContact: ContactSummary | null = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) ?? null,
    [contacts, selectedContactId]
  );

  const selectedVisits: Visit[] = useMemo(() => {
    if (!ready || !selectedContactId) return [];
    return repository.listVisitsForContact(selectedContactId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedContactId, version]);

  const selectedBacklinks: BacklinkItem[] = useMemo(() => {
    if (!ready || !selectedContact) return [];
    return repository.getBacklinks(selectedContact.id, selectedContact.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedContact, version]);

  const statusCounts = useMemo(() => {
    const counts: Record<ContactStatus, number> = {
      bible_study: 0,
      return_visit: 0,
      not_at_home: 0,
      inactive: 0,
    };
    for (const c of contacts) {
      counts[c.status] = (counts[c.status] ?? 0) + 1;
    }
    return counts;
  }, [contacts]);

  const createContact = useCallback(
    (initial?: Partial<Omit<Contact, 'id' | 'created_at' | 'updated_at'>>) => {
      const created = repository.createContact(initial ?? { name: '', status: 'return_visit' });
      refreshAll();
      setSelectedContactId(created.id);
      setFilter({ type: 'all' });
      setSearchQuery('');
      return created;
    },
    [refreshAll]
  );

  const updateContact = useCallback(
    (id: string, patch: Partial<Omit<Contact, 'id' | 'created_at' | 'updated_at'>>) => {
      repository.updateContact(id, patch);
      refreshAll();
    },
    [refreshAll]
  );

  const deleteContact = useCallback(
    (id: string) => {
      repository.deleteContact(id);
      refreshAll();
      showToast('Contact deleted');
    },
    [refreshAll, showToast]
  );

  const addVisit = useCallback(
    (input: NewVisitInput, nextVisitDate?: string | null) => {
      repository.addVisit(input);
      if (nextVisitDate !== undefined) {
        repository.updateContact(input.contact_id, { next_visit_date: nextVisitDate });
      }
      refreshAll();
      showToast('Visit & note saved');
    },
    [refreshAll, showToast]
  );

  const updateVisit = useCallback(
    (visitId: string, patch: Partial<Omit<Visit, 'id' | 'contact_id' | 'created_at'>>) => {
      repository.updateVisit(visitId, patch);
      refreshAll();
    },
    [refreshAll]
  );

  const deleteVisit = useCallback(
    (visitId: string) => {
      repository.deleteVisit(visitId);
      refreshAll();
      showToast('Visit removed');
    },
    [refreshAll, showToast]
  );

  const openWikilink = useCallback(
    (targetName: string) => {
      const existing = repository.findContactByName(targetName);
      if (existing) {
        setSelectedContactId(existing.id);
        setFilter({ type: 'all' });
        setSearchQuery('');
        return existing.id;
      }
      const created = repository.createContact({ name: targetName, status: 'return_visit' });
      refreshAll();
      setSelectedContactId(created.id);
      setFilter({ type: 'all' });
      setSearchQuery('');
      showToast(`Created linked contact "${targetName}"`);
      return created.id;
    },
    [refreshAll, showToast]
  );

  const loadSampleData = useCallback(() => {
    const firstId = seedSampleMinistryData(repository);
    refreshAll();
    setSelectedContactId(firstId);
    showToast('Sample ministry notes loaded');
  }, [refreshAll, showToast]);

  const exportEncryptedVault = useCallback(
    async (passphrase: string) => {
      repository.recordBackupCompleted();
      await sqliteClient.flushNow();
      const raw = sqliteClient.exportBinary();
      const encrypted = await encryptVault(raw, passphrase);
      const stamp = getTodayISO();
      triggerDownload(
        new Blob([encrypted.buffer as ArrayBuffer], { type: 'application/octet-stream' }),
        `fieldnotes-backup-${stamp}.fnvault`
      );
      refreshAll();
      showToast('Encrypted vault exported (.fnvault)');
    },
    [refreshAll, showToast]
  );

  const exportRawSqlite = useCallback(async () => {
    repository.recordBackupCompleted();
    await sqliteClient.flushNow();
    const raw = sqliteClient.exportBinary();
    const stamp = getTodayISO();
    triggerDownload(
      new Blob([raw.buffer as ArrayBuffer], { type: 'application/x-sqlite3' }),
      `fieldnotes-${stamp}.sqlite`
    );
    refreshAll();
    showToast('SQLite database exported (.sqlite)');
  }, [refreshAll, showToast]);

  const exportMarkdownBundle = useCallback(async () => {
    const allContacts = repository.listContacts();
    const visitsMap = repository.listAllVisitsGrouped();
    const zipBlob = await exportObsidianZip(allContacts, visitsMap);
    const stamp = getTodayISO();
    triggerDownload(zipBlob, `fieldnotes-obsidian-${stamp}.zip`);
    showToast('Obsidian Markdown bundle exported (.zip)');
  }, [showToast]);

  const importBackupFile = useCallback(
    async (file: File, passphrase?: string) => {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);

      let sqliteBytes: Uint8Array;
      if (isEncryptedVaultBytes(bytes)) {
        if (!passphrase) {
          throw new Error('This is an encrypted .fnvault file — please enter its passphrase.');
        }
        sqliteBytes = await decryptVault(bytes, passphrase);
      } else {
        sqliteBytes = bytes;
      }

      await sqliteClient.importBinary(sqliteBytes);
      refreshAll();
      showToast('Backup restored successfully');
    },
    [refreshAll, showToast]
  );

  const resetAllData = useCallback(async () => {
    await sqliteClient.resetDatabase();
    clearPlaceMemory();
    refreshAll();
    setSelectedContactId(null);
    showToast('Local database cleared');
  }, [refreshAll, showToast]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'light' ? 'dark' : 'light'));
  }, []);

  // ---- Service Time & Pioneer Actions ----

  const currentMonthKey = getMonthKey();

  const monthTimeEntries: TimeEntry[] = useMemo(() => {
    if (!ready) return [];
    return repository.listTimeEntriesForMonth(selectedMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedMonth, version]);

  const monthTotalMinutes = useMemo(() => {
    if (!ready) return 0;
    return repository.getMonthTotalMinutes(selectedMonth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedMonth, version]);

  const currentMonthTotalMinutes = useMemo(() => {
    if (!ready) return 0;
    return repository.getMonthTotalMinutes(currentMonthKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, currentMonthKey, version]);

  const serviceYearInfo = useMemo(() => getServiceYearRange(selectedMonth), [selectedMonth]);

  const serviceYearTotalMinutes = useMemo(() => {
    if (!ready) return 0;
    return repository.getRangeTotalMinutes(serviceYearInfo.startDate, serviceYearInfo.endDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, serviceYearInfo, version]);

  const timerElapsedMs = useMemo(
    () => computeElapsedMs(activeTimer, nowMs),
    [activeTimer, nowMs]
  );

  const startTimer = useCallback(
    (initialNote?: string) => {
      const now = Date.now();
      const next: ActiveTimerState = {
        running: true,
        started_at_ms: now,
        accumulated_ms: activeTimer.accumulated_ms,
        note: initialNote !== undefined ? initialNote : activeTimer.note,
      };
      repository.saveActiveTimer(next);
      setActiveTimer(next);
      setNowMs(now);
      showToast('Service timer started');
    },
    [activeTimer.accumulated_ms, activeTimer.note, showToast]
  );

  /** Starts the timer only if nothing is running or paused; resolves to whether it started. */
  const startTimerAtPlace = useCallback(
    async (placeName: string) => {
      await syncFromOtherWindow();
      const current = repository.getActiveTimer();
      if (current.running || current.accumulated_ms > 0) {
        setActiveTimer(current);
        return false;
      }
      const now = Date.now();
      const next: ActiveTimerState = {
        running: true,
        started_at_ms: now,
        accumulated_ms: 0,
        note: current.note.trim() ? current.note : placeName,
      };
      repository.saveActiveTimer(next);
      setActiveTimer(next);
      setNowMs(now);
      return true;
    },
    [syncFromOtherWindow]
  );

  const pauseTimer = useCallback(() => {
    if (!activeTimer.running) return;
    const elapsed = computeElapsedMs(activeTimer, Date.now());
    const next: ActiveTimerState = {
      running: false,
      started_at_ms: null,
      accumulated_ms: elapsed,
      note: activeTimer.note,
    };
    repository.saveActiveTimer(next);
    setActiveTimer(next);
    showToast('Timer paused');
  }, [activeTimer, showToast]);

  const resumeTimer = useCallback(() => {
    if (activeTimer.running) return;
    const now = Date.now();
    const next: ActiveTimerState = {
      running: true,
      started_at_ms: now,
      accumulated_ms: activeTimer.accumulated_ms,
      note: activeTimer.note,
    };
    repository.saveActiveTimer(next);
    setActiveTimer(next);
    setNowMs(now);
  }, [activeTimer]);

  const updateTimerNote = useCallback(
    (note: string) => {
      const next: ActiveTimerState = { ...activeTimer, note };
      repository.saveActiveTimer(next);
      setActiveTimer(next);
    },
    [activeTimer]
  );

  const stopAndSaveTimer = useCallback(() => {
    const elapsed = computeElapsedMs(activeTimer, Date.now());
    const minutes = Math.max(1, Math.round(elapsed / 60000));
    const today = getTodayISO();
    repository.addTimeEntry({
      entry_date: today,
      duration_minutes: minutes,
      note: activeTimer.note,
      source: 'timer',
    });
    const cleared: ActiveTimerState = {
      running: false,
      started_at_ms: null,
      accumulated_ms: 0,
      note: '',
    };
    repository.saveActiveTimer(cleared);
    setSelectedMonth(today.slice(0, 7));
    refreshAll();
    showToast(`Saved ${formatDurationMinutes(minutes)} to ${today.slice(0, 7)}`);
  }, [activeTimer, refreshAll, showToast]);

  const discardTimer = useCallback(() => {
    const cleared: ActiveTimerState = {
      running: false,
      started_at_ms: null,
      accumulated_ms: 0,
      note: '',
    };
    repository.saveActiveTimer(cleared);
    setActiveTimer(cleared);
    showToast('Timer reset');
  }, [showToast]);

  const addServicePlace = useCallback(
    (input: ServicePlaceInput) => {
      const saved = repository.addServicePlace(input);
      refreshAll();
      showToast(`Saved ${saved.name}`);
    },
    [refreshAll, showToast]
  );

  const updateServicePlace = useCallback(
    (id: string, input: ServicePlaceInput) => {
      repository.updateServicePlace(id, input);
      refreshAll();
      showToast('Place updated');
    },
    [refreshAll, showToast]
  );

  const deleteServicePlace = useCallback(
    (id: string) => {
      repository.deleteServicePlace(id);
      refreshAll();
      showToast('Place removed');
    },
    [refreshAll, showToast]
  );

  const updatePlaceSettings = useCallback((settings: PlaceSettings) => {
    repository.savePlaceSettings(settings);
    setPlaceSettings(settings);
  }, []);

  const addTimeEntry = useCallback(
    (input: NewTimeEntryInput) => {
      const saved = repository.addTimeEntry(input);
      setSelectedMonth(saved.entry_date.slice(0, 7));
      refreshAll();
      showToast(`Added ${formatDurationMinutes(saved.duration_minutes)}`);
    },
    [refreshAll, showToast]
  );

  const updateTimeEntry = useCallback(
    (id: string, patch: Partial<Pick<TimeEntry, 'entry_date' | 'duration_minutes' | 'note'>>) => {
      repository.updateTimeEntry(id, patch);
      refreshAll();
      showToast('Time entry updated');
    },
    [refreshAll, showToast]
  );

  const deleteTimeEntry = useCallback(
    (id: string) => {
      repository.deleteTimeEntry(id);
      refreshAll();
      showToast('Time entry deleted');
    },
    [refreshAll, showToast]
  );

  const updatePioneerSettings = useCallback(
    (settings: PioneerSettings) => {
      repository.savePioneerSettings(settings);
      setPioneerSettings(settings);
      refreshAll();
    },
    [refreshAll]
  );

  const updateCustomTheme = useCallback(
    (patch: Partial<CustomThemeSettings>) => {
      setCustomTheme((prev) => {
        const next: CustomThemeSettings = { ...prev, ...patch };
        repository.saveCustomTheme(next);
        return next;
      });
    },
    []
  );

  const resetCustomTheme = useCallback(() => {
    const next = { ...DEFAULT_CUSTOM_THEME };
    repository.saveCustomTheme(next);
    setCustomTheme(next);
    showToast('Theme reset to default');
  }, [showToast]);

  return {
    ready,
    initError,
    downloadDamagedFile,
    startNewNotebook,
    contacts,
    filteredContacts,
    selectedContact,
    selectedContactId,
    setSelectedContactId,
    selectedVisits,
    selectedBacklinks,
    territories,
    tags,
    dueCount,
    statusCounts,
    backupMeta,
    filter,
    setFilter,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    theme,
    setTheme,
    toggleTheme,
    customTheme,
    updateCustomTheme,
    resetCustomTheme,
    toast,
    showToast,
    createContact,
    updateContact,
    deleteContact,
    addVisit,
    updateVisit,
    deleteVisit,
    openWikilink,
    loadSampleData,
    exportEncryptedVault,
    exportRawSqlite,
    exportMarkdownBundle,
    importBackupFile,
    resetAllData,
    selectedMonth,
    setSelectedMonth,
    monthTimeEntries,
    monthTotalMinutes,
    currentMonthTotalMinutes,
    serviceYearInfo,
    serviceYearTotalMinutes,
    pioneerSettings,
    updatePioneerSettings,
    activeTimer,
    timerElapsedMs,
    startTimer,
    pauseTimer,
    resumeTimer,
    startTimerAtPlace,
    servicePlaces,
    addServicePlace,
    updateServicePlace,
    deleteServicePlace,
    placeSettings,
    updatePlaceSettings,
    updateTimerNote,
    stopAndSaveTimer,
    discardTimer,
    addTimeEntry,
    updateTimeEntry,
    deleteTimeEntry,
  };
}
