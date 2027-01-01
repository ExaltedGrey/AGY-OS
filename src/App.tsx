import { BookOpen, CheckCircle2, HelpCircle, Plus, Smartphone, Sparkles, Timer, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BackupModal } from './components/BackupModal';
import { CommandPalette } from './components/CommandPalette';
import { ContactDetail } from './components/ContactDetail';
import { ContactList } from './components/ContactList';
import { GuideModal, type GuideTab } from './components/GuideModal';
import { PlacePromptBanner } from './components/PlacePromptBanner';
import { ServiceTimeView } from './components/ServiceTimeView';
import { Sidebar } from './components/Sidebar';
import { ThemeModal } from './components/ThemeModal';
import { useFieldnotes } from './hooks/useFieldnotes';
import { usePlacePrompt } from './hooks/usePlacePrompt';
import { formatStopwatch } from './utils/time';

export function App() {
  const fn = useFieldnotes();

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1060 : false
  );
  const [activeSection, setActiveSection] = useState<'contacts' | 'time'>('contacts');
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideTab>('how_to_use');
  const [themeOpen, setThemeOpen] = useState(false);

  const openGuide = (tab: GuideTab = 'how_to_use') => {
    setGuideTab(tab);
    setGuideOpen(true);
  };

  const openServiceTime = () => {
    setActiveSection('time');
    setMobileView('detail');
  };

  const placePrompt = usePlacePrompt({
    ready: fn.ready,
    places: fn.servicePlaces,
    settings: fn.placeSettings,
    timerIdle: !fn.activeTimer.running && fn.activeTimer.accumulated_ms === 0,
    startTimerAtPlace: fn.startTimerAtPlace,
    onTimerAlreadyActive: () => {
      openServiceTime();
      setSidebarOpen(false);
      fn.showToast('You already have a timer going');
    },
    onNotify: fn.showToast,
  });

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectContact = (id: string) => {
    fn.setSelectedContactId(id);
    setActiveSection('contacts');
    setMobileView('detail');
  };

  const handleNewContact = () => {
    fn.createContact({ name: '', status: 'return_visit' });
    setActiveSection('contacts');
    setMobileView('detail');
  };

  const handleClickTag = (tag: string) => {
    fn.setFilter({ type: 'tag', value: tag });
    setActiveSection('contacts');
    setMobileView('list');
  };

  const handleClickWikilink = (name: string) => {
    fn.openWikilink(name);
    setActiveSection('contacts');
    setMobileView('detail');
  };

  if (fn.initError) {
    return (
      <div className="empty-state" style={{ height: '100vh' }}>
        <div className="empty-icon">
          <BookOpen size={24} />
        </div>
        <h1 className="empty-title">Could not start SQLite database</h1>
        <p className="empty-desc">{fn.initError}</p>
      </div>
    );
  }

  if (!fn.ready) {
    return (
      <div className="empty-state" style={{ height: '100vh' }}>
        <div className="empty-icon">
          <BookOpen size={24} />
        </div>
        <p className="empty-desc">Opening local SQLite notebook…</p>
      </div>
    );
  }

  const showFloatingTimerPill =
    activeSection !== 'time' && (fn.activeTimer.running || fn.timerElapsedMs > 0);

  return (
    <div className="app-shell" data-mobile-view={mobileView} data-section={activeSection}>
      {fn.customTheme.wallpaperDataUrl && (
        <div
          className="app-wallpaper-layer"
          style={{ backgroundImage: `url(${fn.customTheme.wallpaperDataUrl})` }}
          aria-hidden="true"
        />
      )}
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activeSection={activeSection}
        onOpenServiceTime={openServiceTime}
        currentMonthTotalMinutes={fn.currentMonthTotalMinutes}
        timerRunning={fn.activeTimer.running}
        timerElapsedMs={fn.timerElapsedMs}
        filter={fn.filter}
        onSelectFilter={(next) => {
          fn.setFilter(next);
          setActiveSection('contacts');
          setMobileView('list');
        }}
        totalCount={fn.contacts.length}
        dueCount={fn.dueCount}
        statusCounts={fn.statusCounts}
        territories={fn.territories}
        tags={fn.tags}
        backupMeta={fn.backupMeta}
        theme={fn.theme}
        onToggleTheme={fn.toggleTheme}
        onOpenThemeModal={() => setThemeOpen(true)}
        onNewContact={handleNewContact}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenBackupModal={() => setBackupOpen(true)}
        onOpenGuideModal={openGuide}
      />

      {activeSection === 'time' ? (
        <ServiceTimeView
          selectedMonth={fn.selectedMonth}
          onSelectMonth={fn.setSelectedMonth}
          entries={fn.monthTimeEntries}
          monthTotalMinutes={fn.monthTotalMinutes}
          serviceYearLabel={fn.serviceYearInfo.label}
          serviceYearTotalMinutes={fn.serviceYearTotalMinutes}
          activeBibleStudies={fn.statusCounts.bible_study}
          pioneerSettings={fn.pioneerSettings}
          onUpdatePioneerSettings={fn.updatePioneerSettings}
          activeTimer={fn.activeTimer}
          timerElapsedMs={fn.timerElapsedMs}
          onStartTimer={() => fn.startTimer()}
          onPauseTimer={fn.pauseTimer}
          onResumeTimer={fn.resumeTimer}
          onUpdateTimerNote={fn.updateTimerNote}
          onStopAndSaveTimer={fn.stopAndSaveTimer}
          onDiscardTimer={fn.discardTimer}
          onAddTimeEntry={fn.addTimeEntry}
          onUpdateTimeEntry={fn.updateTimeEntry}
          onDeleteTimeEntry={fn.deleteTimeEntry}
          servicePlaces={{
            places: fn.servicePlaces,
            settings: fn.placeSettings,
            checkStatus: placePrompt.checkStatus,
            onTurnOnChecks: placePrompt.turnOnChecks,
            onUpdateSettings: fn.updatePlaceSettings,
            onAddPlace: fn.addServicePlace,
            onUpdatePlace: fn.updateServicePlace,
            onDeletePlace: fn.deleteServicePlace,
          }}
          onOpenSidebar={() => setSidebarOpen(true)}
          onNotify={fn.showToast}
        />
      ) : (
        <>
          <ContactList
            contacts={fn.filteredContacts}
            totalContacts={fn.contacts.length}
            selectedId={fn.selectedContactId}
            onSelect={handleSelectContact}
            filter={fn.filter}
            searchQuery={fn.searchQuery}
            onSearchChange={fn.setSearchQuery}
            sortBy={fn.sortBy}
            onSortChange={fn.setSortBy}
            onOpenSidebar={() => setSidebarOpen(true)}
            onNewContact={handleNewContact}
            onLoadSample={() => {
              fn.loadSampleData();
              setMobileView('detail');
            }}
            onOpenGuide={openGuide}
          />

          {fn.selectedContact ? (
            <ContactDetail
              contact={fn.selectedContact}
              visits={fn.selectedVisits}
              backlinks={fn.selectedBacklinks}
              onUpdate={fn.updateContact}
              onDelete={(id) => {
                fn.deleteContact(id);
                setMobileView('list');
              }}
              onAddVisit={fn.addVisit}
              onUpdateVisit={fn.updateVisit}
              onDeleteVisit={fn.deleteVisit}
              onClickTag={handleClickTag}
              onClickWikilink={handleClickWikilink}
              onSelectContact={handleSelectContact}
              onBackMobile={() => setMobileView('list')}
              onNotify={fn.showToast}
            />
          ) : (
            <main className="detail-pane">
              <div className="empty-state">
                <div className="empty-icon">
                  <BookOpen size={26} />
                </div>
                <h2 className="empty-title">Welcome to Fieldnotes</h2>
                <p className="empty-desc">
                  A calm, private notebook for Return Visits and Bible Studies. Your notes stay
                  strictly on this device in local SQLite — nobody else can see them. Remember to
                  save an encrypted backup whenever you add important notes or switch devices.
                </p>
                <div className="empty-actions">
                  <button
                    type="button"
                    id="btn-empty-new"
                    className="btn btn-primary"
                    onClick={handleNewContact}
                  >
                    <Plus size={15} />
                    New Return Visit
                  </button>
                  <button
                    type="button"
                    id="btn-empty-timer"
                    className="btn btn-secondary"
                    onClick={openServiceTime}
                  >
                    <Timer size={15} />
                    Service Time
                  </button>
                  {fn.contacts.length === 0 && (
                    <button
                      type="button"
                      id="btn-load-sample"
                      className="btn btn-secondary"
                      onClick={() => {
                        fn.loadSampleData();
                        setMobileView('detail');
                      }}
                    >
                      <Sparkles size={15} />
                      Load Sample Notes
                    </button>
                  )}
                  <button
                    type="button"
                    id="btn-empty-restore"
                    className="btn btn-secondary"
                    onClick={() => setBackupOpen(true)}
                  >
                    <Upload size={15} />
                    Restore Backup
                  </button>
                  <button
                    type="button"
                    id="btn-empty-guide"
                    className="btn btn-ghost"
                    onClick={() => openGuide('how_to_use')}
                  >
                    <HelpCircle size={15} />
                    How to Use
                  </button>
                  <button
                    type="button"
                    id="btn-empty-install"
                    className="btn btn-ghost"
                    onClick={() => openGuide('install')}
                  >
                    <Smartphone size={15} />
                    Install on Device
                  </button>
                </div>
              </div>
            </main>
          )}
        </>
      )}

      {placePrompt.promptPlace && (
        <PlacePromptBanner
          placeName={placePrompt.promptPlace.name}
          fromLink={placePrompt.promptFromLink}
          onStart={() => void placePrompt.acceptPrompt()}
          onDismiss={placePrompt.dismissPrompt}
        />
      )}

      {showFloatingTimerPill && (
        <button
          type="button"
          className="floating-timer-pill"
          onClick={openServiceTime}
          title="Return to Service Timer"
        >
          <span
            className={`timer-status-dot ${fn.activeTimer.running ? 'running' : 'paused'}`}
          />
          <Timer size={14} />
          <span className="floating-timer-clock">{formatStopwatch(fn.timerElapsedMs)}</span>
          <span className="floating-timer-label">
            {fn.activeTimer.running ? 'In service' : 'Paused'}
          </span>
        </button>
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        contacts={fn.contacts}
        territories={fn.territories}
        tags={fn.tags}
        theme={fn.theme}
        onSelectContact={handleSelectContact}
        onSelectTerritory={(territory) => {
          fn.setFilter({ type: 'territory', value: territory });
          setActiveSection('contacts');
          setMobileView('list');
        }}
        onSelectTag={handleClickTag}
        onNewContact={handleNewContact}
        onOpenServiceTime={openServiceTime}
        onOpenBackup={() => setBackupOpen(true)}
        onOpenGuide={openGuide}
        onOpenThemeModal={() => setThemeOpen(true)}
        onToggleTheme={fn.toggleTheme}
      />

      <BackupModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        backupMeta={fn.backupMeta}
        onExportEncrypted={fn.exportEncryptedVault}
        onExportSqlite={fn.exportRawSqlite}
        onExportMarkdown={fn.exportMarkdownBundle}
        onImportFile={fn.importBackupFile}
        onResetAll={fn.resetAllData}
      />

      <GuideModal
        open={guideOpen}
        initialTab={guideTab}
        onClose={() => setGuideOpen(false)}
        onOpenBackup={() => setBackupOpen(true)}
      />

      <ThemeModal
        open={themeOpen}
        onClose={() => setThemeOpen(false)}
        theme={fn.theme}
        onSetTheme={fn.setTheme}
        customTheme={fn.customTheme}
        onUpdateCustomTheme={fn.updateCustomTheme}
        onResetCustomTheme={fn.resetCustomTheme}
        onNotify={fn.showToast}
      />

      {fn.toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={15} />
          <span>{fn.toast}</span>
        </div>
      )}
    </div>
  );
}

export default App;
