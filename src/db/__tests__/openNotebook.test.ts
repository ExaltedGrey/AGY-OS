import path from 'node:path';
import initSqlJs from 'sql.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotebookOpenError, SQLiteClient } from '../sqliteClient';
import * as storage from '../storage';

vi.mock('../storage', () => ({
  bumpDatabaseRevision: vi.fn(() => '1'),
  clearDatabaseBytes: vi.fn(),
  loadDatabaseBytes: vi.fn(),
  readDatabaseRevision: vi.fn(() => null),
  requestPersistentStorage: vi.fn(),
  saveDatabaseBytes: vi.fn(async () => true),
  setAsideDatabaseBytes: vi.fn(),
}));

const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');

describe('opening the saved notebook', () => {
  beforeEach(() => vi.clearAllMocks());

  it('starts and saves an empty notebook only when nothing was saved before', async () => {
    vi.mocked(storage.loadDatabaseBytes).mockResolvedValue(null);
    await new SQLiteClient().init(wasmPath);
    expect(storage.saveDatabaseBytes).toHaveBeenCalledTimes(1);
  });

  it('stops without saving anything when the notes cannot be read', async () => {
    vi.mocked(storage.loadDatabaseBytes).mockRejectedValue(new Error('storage lost'));
    const client = new SQLiteClient();
    const error = await client.init(wasmPath).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(NotebookOpenError);
    expect((error as NotebookOpenError).damagedFile).toBeNull();
    await client.flushNow();
    expect(() => client.getDatabase()).toThrow();
    expect(storage.saveDatabaseBytes).not.toHaveBeenCalled();
  });

  it('stops and hands back the file when the notes are damaged', async () => {
    const damaged = new TextEncoder().encode('this is not a notebook'.repeat(100));
    vi.mocked(storage.loadDatabaseBytes).mockResolvedValue(damaged);
    const error = await new SQLiteClient().init(wasmPath).catch((err: unknown) => err);
    expect((error as NotebookOpenError).damagedFile).toBe(damaged);
    expect(storage.saveDatabaseBytes).not.toHaveBeenCalled();
  });

  it('opens a good saved notebook without saving over it', async () => {
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const source = new SQLiteClient();
    source.initWithDatabase(SQL);
    source.getDatabase().run(`INSERT INTO app_meta VALUES ('kept', 'yes')`);
    vi.mocked(storage.loadDatabaseBytes).mockResolvedValue(source.exportBinary());
    const db = await new SQLiteClient().init(wasmPath);
    expect(db.exec(`SELECT value FROM app_meta WHERE key = 'kept'`)[0].values).toEqual([['yes']]);
    expect(storage.saveDatabaseBytes).not.toHaveBeenCalled();
  });
});
